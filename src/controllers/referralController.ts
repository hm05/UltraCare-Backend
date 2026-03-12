import type { Context } from "hono";
import Handlebars from "handlebars";
import type { AppBindings } from "../types/app";
import { getSupabaseAdmin } from "../db";
import {
    createReferralDoctorSchema,
    updateReferralDoctorSchema,
    dateRangeQuerySchema,
} from "../schemas/referral";
import { generateHtml } from "../utils/pdfExport";
import { generateReferralDashboardExcel, generateReferralDoctorExcel } from "../utils/excelExport";

type AppContext = Context<AppBindings>;

function validationErrorResponse(c: AppContext, error: any) {
    const errors = error.flatten().fieldErrors;
    return c.json(
        {
            error: "Validation failed",
            details: errors,
        },
        400,
    );
}

/**
 * Register or update a referral doctor
 */
export const registerReferralDoctor = async (c: AppContext) => {
    try {
        const json = await c.req.json().catch(() => ({}));
        const parsed = createReferralDoctorSchema.safeParse(json);

        if (!parsed.success) {
            return validationErrorResponse(c, parsed.error);
        }

        const { doctorName, hospitalName, designation, phone, referralPercentage } = parsed.data;
        const supabase = getSupabaseAdmin(c.env);
        const user = c.get("user");

        // Get user's organization
        const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (profileError || !profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        // Check if referral doctor already exists
        const { data: existing } = await supabase
            .from("referral_doctors")
            .select("id")
            .eq("organization_id", profile.organization_id)
            .eq("doctor_name", doctorName)
            .eq("hospital_name", hospitalName)
            .maybeSingle();

        if (existing) {
            // Update existing
            const { data, error } = await supabase
                .from("referral_doctors")
                .update({
                    designation,
                    phone: phone ?? null,
                    referral_percentage: referralPercentage,
                    updated_at: new Date().toISOString(),
                })
                .eq("id", existing.id)
                .select()
                .single();

            if (error) {
                console.error("Update referral doctor error:", error);
                return c.json({ error: "Unable to update referral doctor" }, 500);
            }

            return c.json({
                message: "Referral doctor updated successfully",
                doctor: data,
            });
        } else {
            // Create new
            const { data, error } = await supabase
                .from("referral_doctors")
                .insert({
                    organization_id: profile.organization_id,
                    doctor_name: doctorName,
                    hospital_name: hospitalName,
                    designation,
                    phone: phone ?? null,
                    referral_percentage: referralPercentage,
                })
                .select()
                .single();

            if (error) {
                console.error("Create referral doctor error:", error);
                return c.json({ error: "Unable to create referral doctor" }, 500);
            }

            return c.json(
                {
                    message: "Referral doctor registered successfully",
                    doctor: data,
                },
                201,
            );
        }
    } catch (err) {
        console.error("registerReferralDoctor handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * List all referral doctors sorted by patient count
 */
export const listReferralDoctors = async (c: AppContext) => {
    try {
        const supabase = getSupabaseAdmin(c.env);
        const user = c.get("user");

        const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (profileError || !profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        // Get all referral doctors
        const { data: doctors, error: doctorsError } = await supabase
            .from("referral_doctors")
            .select("*")
            .eq("organization_id", profile.organization_id);

        if (doctorsError) {
            console.error("List referral doctors error:", doctorsError);
            return c.json({ error: "Unable to fetch referral doctors" }, 500);
        }

        // Get patient counts and amounts for each doctor by matching referred_by field
        const doctorsWithCounts = await Promise.all(
            (doctors || []).map(async (doctor) => {
                // Prefer FK join; fall back to text matching for unbackfilled rows
                const { data: refCases, count } = await supabase
                    .from("cases")
                    .select("amount", { count: "exact" })
                    .eq("organization_id", profile.organization_id)
                    .or(`referral_doctor_id.eq.${doctor.id},and(referral_doctor_id.is.null,referred_by.eq.${doctor.doctor_name})`);

                const totalAmount = (refCases || []).reduce((sum, c) => sum + Number(c.amount ?? 0), 0);

                return {
                    id: doctor.id,
                    doctor_name: doctor.doctor_name,
                    hospital_name: doctor.hospital_name,
                    designation: doctor.designation,
                    phone: doctor.phone,
                    referral_percentage: doctor.referral_percentage,
                    case_count: count || 0,
                    total_amount: totalAmount,
                    created_at: doctor.created_at,
                    updated_at: doctor.updated_at,
                };
            }),
        );

        // Sort by case count descending
        doctorsWithCounts.sort((a, b) => b.case_count - a.case_count);

        return c.json({
            doctors: doctorsWithCounts,
        });
    } catch (err) {
        console.error("listReferralDoctors handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Get referral report for a specific doctor with date range
 */
export const getReferralReport = async (c: AppContext) => {
    try {
        const doctorId = c.req.param("doctorId");
        const query = c.req.query();
        const parsed = dateRangeQuerySchema.safeParse({
            startDate: query.startDate,
            endDate: query.endDate,
        });

        if (!parsed.success) {
            return validationErrorResponse(c, parsed.error);
        }

        const supabase = getSupabaseAdmin(c.env);
        const user = c.get("user");

        const { data: profile, error: profileError } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (profileError || !profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        // Get referral doctor details
        const { data: doctor, error: doctorError } = await supabase
            .from("referral_doctors")
            .select("*")
            .eq("id", doctorId)
            .eq("organization_id", profile.organization_id)
            .single();

        if (doctorError || !doctor) {
            return c.json({ error: "Referral doctor not found" }, 404);
        }

        // Build date range query
        let casesQuery = supabase
            .from("cases")
            .select(
                `
        id,
        case_number,
        service_type,
        amount,
        payment_mode,
        created_at,
        patient:patients (
          name
        )
      `,
            )
            .eq("organization_id", profile.organization_id)
            .eq("referred_by", doctor.doctor_name);

        if (parsed.data.startDate) {
            casesQuery = casesQuery.gte("created_at", `${parsed.data.startDate}T00:00:00.000Z`);
        }
        if (parsed.data.endDate) {
            casesQuery = casesQuery.lte("created_at", `${parsed.data.endDate}T23:59:59.999Z`);
        }

        const { data: cases, error: casesError } = await casesQuery;

        if (casesError) {
            console.error("Get referral report cases error:", casesError);
            return c.json({ error: "Unable to fetch referral data" }, 500);
        }

        // Calculate totals
        const totalAmount = (cases || []).reduce((sum, c) => sum + (c.amount || 0), 0);
        const referralAmount = (totalAmount * doctor.referral_percentage) / 100;

        const patients = (cases || []).map((caseItem) => {
            const patientData: any = Array.isArray(caseItem.patient) ? caseItem.patient[0] : caseItem.patient;
            return {
                caseNumber: caseItem.case_number || '—',
                patientName: patientData?.name || "Unknown",
                serviceType: caseItem.service_type,
                paymentMode: caseItem.payment_mode,
                amount: caseItem.amount || 0,
                date: caseItem.created_at,
            };
        });

        return c.json({
            doctor: {
                id: doctor.id,
                name: doctor.doctor_name,
                hospitalName: doctor.hospital_name,
                designation: doctor.designation,
                referralPercentage: doctor.referral_percentage,
            },
            dateRange: {
                startDate: parsed.data.startDate || "Beginning",
                endDate: parsed.data.endDate || "Now",
            },
            patients,
            totalAmount,
            referralAmount,
            patientCount: patients.length,
        });
    } catch (err) {
        console.error("getReferralReport handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Export individual referral doctor PDF
 */
export const exportReferralDoctorPDF = async (c: AppContext) => {
    try {
        const doctorId = c.req.param("doctorId");
        const query = c.req.query();

        // Reuse the getReferralReport logic to get data
        const supabase = getSupabaseAdmin(c.env);
        const user = c.get("user");

        const { data: profile } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (!profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        const { data: doctor } = await supabase
            .from("referral_doctors")
            .select("*")
            .eq("id", doctorId)
            .eq("organization_id", profile.organization_id)
            .single();

        if (!doctor) {
            return c.json({ error: "Referral doctor not found" }, 404);
        }

        let casesQuery = supabase
            .from("cases")
            .select(
                `
        id,
        case_number,
        service_type,
        amount,
        created_at,
        patient:patients (name)
      `,
            )
            .eq("organization_id", profile.organization_id)
            .eq("referred_by", doctor.doctor_name);

        if (query.startDate) {
            casesQuery = casesQuery.gte("created_at", `${query.startDate}T00:00:00.000Z`);
        }
        if (query.endDate) {
            casesQuery = casesQuery.lte("created_at", `${query.endDate}T23:59:59.999Z`);
        }

        const { data: cases } = await casesQuery;

        const totalAmount = (cases || []).reduce((sum, c) => sum + (c.amount || 0), 0);
        const referralAmount = (totalAmount * doctor.referral_percentage) / 100;

        const patients = (cases || []).map((caseItem, index) => {
            const patientData: any = Array.isArray(caseItem.patient) ? caseItem.patient[0] : caseItem.patient;
            return {
                index: index + 1,
                caseNumber: caseItem.case_number || '—',
                patientName: patientData?.name || "Unknown",
                serviceType: caseItem.service_type,
                amount: caseItem.amount || 0,
                date: caseItem.created_at,
            };
        });

        const html = generateHtml("referral-doctor-report.hbs", {
            doctorName: doctor.doctor_name,
            hospitalName: doctor.hospital_name,
            designation: doctor.designation,
            referralPercentage: doctor.referral_percentage,
            dateRange: {
                startDate: query.startDate || new Date(0).toISOString(),
                endDate: query.endDate || new Date().toISOString(),
            },
            patients,
            totalAmount,
            referralAmount,
        });

        const filename = `referral-${doctor.doctor_name.replace(/\s+/g, "-")}.html`;

        return new Response(html, {
            status: 200,
            headers: {
                "Content-Type": "text/html; charset=utf-8",
                "Content-Disposition": `attachment; filename="${filename}"`,
            },
        });
    } catch (err) {
        console.error("exportReferralDoctorPDF handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Export referral dashboard summary
 */
export const exportReferralDashboard = async (c: AppContext) => {
    try {
        const query = c.req.query();
        const format = query.format || "pdf"; // pdf or xlsx

        const supabase = getSupabaseAdmin(c.env);
        const user = c.get("user");

        const { data: profile } = await supabase
            .from("profiles")
            .select("organization_id")
            .eq("id", user.id)
            .single();

        if (!profile?.organization_id) {
            return c.json({ error: "Unable to resolve organization" }, 500);
        }

        const { data: doctors } = await supabase
            .from("referral_doctors")
            .select("*")
            .eq("organization_id", profile.organization_id);

        const doctorsWithStats = await Promise.all(
            (doctors || []).map(async (doctor) => {
                let casesQuery = supabase
                    .from("cases")
                    .select("amount", { count: "exact" })
                    .eq("organization_id", profile.organization_id)
                    .eq("referred_by", doctor.doctor_name);

                if (query.startDate) {
                    casesQuery = casesQuery.gte("created_at", `${query.startDate}T00:00:00.000Z`);
                }
                if (query.endDate) {
                    casesQuery = casesQuery.lte("created_at", `${query.endDate}T23:59:59.999Z`);
                }

                const { data: cases, count } = await casesQuery;

                const collectionAmount = (cases || []).reduce((sum, c) => sum + (c.amount || 0), 0);
                const shareAmount = (collectionAmount * doctor.referral_percentage) / 100;

                return {
                    doctorName: doctor.doctor_name,
                    hospitalName: doctor.hospital_name,
                    patientCount: count || 0,
                    collectionAmount,
                    sharePercentage: doctor.referral_percentage,
                    shareAmount,
                };
            }),
        );

        // Sort by patient count
        doctorsWithStats.sort((a, b) => b.patientCount - a.patientCount);

        const totals = {
            totalPatients: doctorsWithStats.reduce((sum, d) => sum + d.patientCount, 0),
            totalCollection: doctorsWithStats.reduce((sum, d) => sum + d.collectionAmount, 0),
            totalShare: doctorsWithStats.reduce((sum, d) => sum + d.shareAmount, 0),
        };

        if (format === "xlsx") {
            const buffer = await generateReferralDashboardExcel(doctorsWithStats);

            return new Response(buffer, {
                status: 200,
                headers: {
                    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    "Content-Disposition": 'attachment; filename="referral-dashboard.xlsx"',
                },
            });
        } else {
            // PDF (HTML)
            const html = generateHtml("referral-dashboard.hbs", {
                doctors: doctorsWithStats,
                dateRange: query.startDate && query.endDate
                    ? {
                        startDate: query.startDate,
                        endDate: query.endDate,
                    }
                    : null,
                totals,
            });

            return new Response(html, {
                status: 200,
                headers: {
                    "Content-Type": "text/html; charset=utf-8",
                    "Content-Disposition": 'attachment; filename="referral-dashboard.html"',
                },
            });
        }
    } catch (err) {
        console.error("exportReferralDashboard handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};

/**
 * Delete a referral doctor from the organization
 */
export const deleteReferralDoctor = async (c: AppContext) => {
    try {
        const doctorId = c.req.param("doctorId");
        if (!doctorId) return c.json({ error: "doctorId is required" }, 400);

        const supabase = getSupabaseAdmin(c.env);

        const { data, error } = await supabase
            .from("referral_doctors")
            .delete()
            .eq("id", doctorId)
            .select("id, doctor_name")
            .single();

        if (error || !data) {
            console.error("deleteReferralDoctor error:", error);
            return c.json({ error: error?.message ?? "Unable to delete referral doctor" }, 500);
        }

        return c.json({ message: "Referral doctor deleted", doctor: data });
    } catch (err) {
        console.error("deleteReferralDoctor handler error:", err);
        return c.json({ error: "Internal Server Error" }, 500);
    }
};
