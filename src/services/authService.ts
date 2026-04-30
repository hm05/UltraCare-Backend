import { captureServiceError } from "../utils/sentry";
import type { RegisterInput } from "../schemas/auth";
import type { Env } from "../env";
import { getDrizzle } from "../db/drizzle";
import { users, refreshTokens, activityLogs, doctors } from "../db/schema";
import { eq, and, isNull } from "drizzle-orm";
import type { InferSelectModel } from "drizzle-orm";
import {
  hashPassword,
  verifyPassword,
  generateAccessToken,
  generateRefreshToken,
  hashToken,
} from "../utils/crypto";

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: {
    id: string;
    email?: string;
    role: string;
    firstName?: string;
    lastName?: string;
    username?: string;
    organizationId?: string | null;
  };
  organizationSetupRequired?: boolean;
  changePasswordRequired?: boolean;
}

export interface ServiceResult<T> {
  data?: T;
  error?: string;
  status?: number;
}

type ProfileRow = InferSelectModel<typeof users>;

export const loginDoctorService = async (
  env: Env,
  email: string,
  password: string,
): Promise<ServiceResult<AuthResult>> => {
  try {
    const db = getDrizzle(env);

    const profile = await db.query.users.findFirst({
      where: eq(users.email, email), with: { doctor: true },
    });

    if (!profile) {
      return { error: "Invalid email or password", status: 401 };
    }

    const isValid = await verifyPassword(password, profile.passwordHash || "");
    if (!isValid) {
      return { error: "Invalid email or password", status: 401 };
    }

    const accessToken = await generateAccessToken(
      { sub: profile.id, role: profile.role ?? "doctor", orgId: profile.organizationId ?? null },
      env.JWT_SECRET
    );

    const { token: refreshToken, hash: tokenHash } = await generateRefreshToken();
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    await db.insert(refreshTokens).values({
      userId: profile.id,
      tokenHash,
      expiresAt,
    });

    return {
      data: {
        accessToken,
        refreshToken,
        expiresIn: 900,
        user: {
          id: profile.id,
          email: profile.email ?? undefined,
          role: profile.role ?? "doctor",
          firstName: (profile as any).doctor?.firstName ?? profile.username ?? "Doctor",
          lastName: (profile as any).doctor?.lastName ?? "",
          username: profile.username ?? undefined,
          organizationId: profile.organizationId ?? null,
        },
        organizationSetupRequired: !profile.organizationId,
      },
    };
  } catch (err) {
    captureServiceError(err, "loginDoctorService");
    return { error: "An unexpected error occurred during login", status: 500 };
  }
};

export const registerDoctorService = async (
  env: Env,
  input: RegisterInput,
): Promise<ServiceResult<{ message: string; userId: string }>> => {
  try {
    const { email, password, firstName, lastName, phone } = input;
    const db = getDrizzle(env);

    const existingUser = await db.query.users.findFirst({
      where: eq(users.email, email), with: { doctor: true },
    });

    if (existingUser) {
      return { error: "Email already registered", status: 400 };
    }

    const passwordHash = await hashPassword(password);

    const [newUser] = await db
      .insert(users)
      .values({
        email,
        passwordHash,
        emailVerified: true,
        username: `${firstName} ${lastName}`,
        role: "doctor",
        organizationId: null,
      })
      .returning();

    await db.insert(doctors).values({
      userId: newUser.id,
      firstName,
      lastName,
      phone: phone ?? null,
    });

    return {
      data: {
        message: "Registration successful. Please set up your organization.",
        userId: newUser.id,
      },
    };
  } catch (err) {
    captureServiceError(err, "registerDoctorService");
    return { error: "An unexpected error occurred during registration", status: 500 };
  }
};

export const loginStaffService = async (
  env: Env,
  username: string,
  password: string,
): Promise<ServiceResult<AuthResult>> => {
  try {
    const db = getDrizzle(env);

    const dbProfiles = await db.query.users.findMany({
      where: and(eq(users.username, username), eq(users.role, "staff")),
    });

    if (!dbProfiles?.length) {
      return { error: "Invalid username or password", status: 401 };
    }

    for (const profile of dbProfiles) {
      if (!profile.passwordHash) continue;

      const isValid = await verifyPassword(password, profile.passwordHash);
      if (!isValid) continue;

      const accessToken = await generateAccessToken(
        { sub: profile.id, role: profile.role ?? "staff", orgId: profile.organizationId ?? null },
        env.JWT_SECRET
      );

      const { token: refreshToken, hash: tokenHash } = await generateRefreshToken();
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      await db.insert(refreshTokens).values({
        userId: profile.id,
        tokenHash,
        expiresAt,
      });

      return {
        data: {
          accessToken,
          refreshToken,
          expiresIn: 900,
          user: {
            id: profile.id,
            email: profile.email ?? undefined,
            role: profile.role ?? "staff",
            firstName: profile.username ?? "Staff",
            lastName: "",
            username: profile.username ?? undefined,
            organizationId: profile.organizationId ?? null,
          },
          changePasswordRequired: profile.changePasswordOnLogin ?? false,
        },
      };
    }

    return { error: "Invalid username or password", status: 401 };
  } catch (err) {
    captureServiceError(err, "loginStaffService");
    return { error: "An unexpected error occurred during login", status: 500 };
  }
};

export const forgotPasswordService = async (
  env: Env,
  email: string,
): Promise<ServiceResult<{ message: string }>> => {
  try {
    const db = getDrizzle(env);

    const profile = await db.query.users.findFirst({
      where: eq(users.email, email), with: { doctor: true },
    });

    if (!profile) {
      return {
        data: {
          message: "If an account exists for this email, a password reset link has been sent.",
        },
      };
    }

    return {
      data: {
        message: "If an account exists for this email, a password reset link has been sent.",
      },
    };
  } catch (err) {
    captureServiceError(err, "forgotPasswordService");
    return { error: "An unexpected error occurred while sending reset email", status: 500 };
  }
};

export const adminResetPasswordService = async (
  env: Env,
  callerUserId: string,
  userId: string,
  newPassword: string,
): Promise<ServiceResult<{ message: string; userId?: string }>> => {
  try {
    const db = getDrizzle(env);

    const [callerProfile, targetProfile] = await Promise.all([
      db.query.users.findFirst({
        where: eq(users.id, callerUserId),
        columns: { organizationId: true },
      }),
      db.query.users.findFirst({
        where: eq(users.id, userId),
        columns: { organizationId: true },
      }),
    ]);

    if (callerProfile?.organizationId !== targetProfile?.organizationId) {
      captureServiceError(
        new Error("Cross-org password reset attempt"),
        "adminResetPasswordService",
        { issue: "cross_org_attempt" }
      );
      return { error: "Forbidden", status: 403 };
    }

    const passwordHash = await hashPassword(newPassword);

    await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, userId));

    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.userId, userId));

    return {
      data: {
        message: "Password reset successfully.",
        userId,
      },
    };
  } catch (err) {
    captureServiceError(err, "adminResetPasswordService");
    return { error: "An unexpected error occurred while resetting password", status: 500 };
  }
};

export const logoutService = async (
  env: Env,
  userId: string,
  organizationId: string | null,
): Promise<ServiceResult<{ message: string }>> => {
  try {
    const db = getDrizzle(env);

    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.userId, userId));

    if (organizationId) {
      await db.insert(activityLogs).values({
        organizationId,
        userId,
        action: "logged_out",
        entityType: "organization",
        entityId: organizationId,
        details: { timestamp: new Date().toISOString() },
      });
    }

    return {
      data: {
        message: "Logged out successfully",
      },
    };
  } catch (err) {
    captureServiceError(err, "logoutService");
    return { error: "An unexpected error occurred during logout", status: 500 };
  }
};

export const refreshTokenService = async (
  env: Env,
  refreshToken: string,
): Promise<ServiceResult<{ accessToken: string; expiresIn: number }>> => {
  try {
    const db = getDrizzle(env);

    const tokenHash = await hashToken(refreshToken);

    const tokenRecord = await db.query.refreshTokens.findFirst({
      where: and(
        eq(refreshTokens.tokenHash, tokenHash),
        isNull(refreshTokens.revokedAt)
      ),
    });

    if (!tokenRecord) {
      return { error: "Invalid refresh token", status: 401 };
    }

    if (new Date(tokenRecord.expiresAt) < new Date()) {
      return { error: "Refresh token expired", status: 401 };
    }

    const profile = await db.query.users.findFirst({
      where: eq(users.id, tokenRecord.userId),
    });

    if (!profile) {
      return { error: "User not found", status: 401 };
    }

    const accessToken = await generateAccessToken(
      { sub: profile.id, role: profile?.role ?? "unknown", orgId: profile?.organizationId ?? null },
      env.JWT_SECRET
    );

    return {
      data: {
        accessToken,
        expiresIn: 900,
      },
    };
  } catch (err) {
    captureServiceError(err, "refreshTokenService");
    return { error: "An unexpected error occurred while refreshing token", status: 500 };
  }
};

export const changePasswordService = async (
  env: Env,
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<ServiceResult<{ message: string }>> => {
  try {
    const db = getDrizzle(env);

    const profile = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });

    if (!profile || !profile.passwordHash) {
      return { error: "User not found", status: 404 };
    }

    const isValid = await verifyPassword(currentPassword, profile.passwordHash);
    if (!isValid) {
      return { error: "Current password is incorrect", status: 401 };
    }

    const newPasswordHash = await hashPassword(newPassword);

    await db
      .update(users)
      .set({ passwordHash: newPasswordHash, updatedAt: new Date() })
      .where(eq(users.id, userId));

    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.userId, userId));

    return {
      data: {
        message: "Password changed successfully. Please log in again.",
      },
    };
  } catch (err) {
    captureServiceError(err, "changePasswordService");
    return { error: "An unexpected error occurred while changing password", status: 500 };
  }
};
