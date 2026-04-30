import { eq, and, SQL, SQLWrapper } from "drizzle-orm";
import type { DrizzleDatabase } from "./drizzle";
import * as schema from "./schema";

const TABLES_WITH_ORG_ID = new Set<string>([
  "users",
  "patients",
  "cases",
  "organizationSettings",
  "reportTemplates",
  "referralDoctors",
  "activityLogs",
]);

type OrgFilteredTable = "users" | "patients" | "cases" | "organizationSettings" | "reportTemplates" | "referralDoctors" | "activityLogs";

export interface OrgRepository {
  query: any;
  select: any;
  insert(table: any): {
    values(data: any | any[]): any;
  };

  update(table: any): {
    set(values: any): {
      where(condition: any): any;
    };
  };

  delete(table: any): {
    where(condition: any): any;
  };

  transaction<T>(callback: (tx: OrgRepository) => Promise<T>): Promise<T>;
}

export function withOrgFilter(
  table: { organizationId: any },
  orgId: string,
  existingWhere?: SQL | SQLWrapper | undefined
): SQL | undefined {
  const orgFilter = eq(table.organizationId as any, orgId);
  return existingWhere ? and(existingWhere, orgFilter) : orgFilter;
}

export function createOrgRepository(
  orgId: string,
  db: DrizzleDatabase
): OrgRepository {
  if (!orgId) {
    throw new Error("createOrgRepository: organizationId is required.");
  }

  return {
    query: new Proxy({} as OrgRepository["query"], {
      get(_target, table: string) {
        const tableSchema = (schema as any)[table];
        if (!tableSchema) {
          return undefined;
        }

        const hasOrgId = TABLES_WITH_ORG_ID.has(table as OrgFilteredTable);

        if (!hasOrgId) {
          return (db.query as any)[table];
        }

        return {
          findMany: async (options?: any) => {
            return (db.query as any)[table].findMany({
              ...options,
              where: (fields: any, operators: any) => {
                const baseWhere = options?.where
                  ? typeof options.where === "function"
                    ? options.where(fields, operators)
                    : options.where
                  : undefined;
                return operators.and(baseWhere, operators.eq(fields.organizationId, orgId));
              },
            });
          },
          findFirst: async (options?: any) => {
            return (db.query as any)[table].findFirst({
              ...options,
              where: (fields: any, operators: any) => {
                const baseWhere = options?.where
                  ? typeof options.where === "function"
                    ? options.where(fields, operators)
                    : options.where
                  : undefined;
                return operators.and(baseWhere, operators.eq(fields.organizationId, orgId));
              },
            });
          },
        };
      },
    }),

    select: db.select.bind(db),

    insert(table: any) {
      const tableName = Object.keys(schema).find((key) => (schema as any)[key] === table);
      const hasOrgId = tableName && TABLES_WITH_ORG_ID.has(tableName as OrgFilteredTable);

      const builder = db.insert(table);

      if (!hasOrgId) {
        return builder;
      }

      return {
        ...builder,
        values: (data: any | any[]) => {
          if (Array.isArray(data)) {
            return builder.values(
              data.map((item) => ({ ...item, organizationId: orgId }))
            );
          }
          return builder.values({ ...data, organizationId: orgId });
        },
      };
    },

    update(table: any) {
      const tableName = Object.keys(schema).find((key) => (schema as any)[key] === table);
      const hasOrgId = tableName && TABLES_WITH_ORG_ID.has(tableName as OrgFilteredTable);

      const builder = db.update(table);

      if (!hasOrgId) {
        return builder;
      }

      const originalSet = builder.set.bind(builder);

      return {
        ...builder,
        set: (values: any) => {
          const setBuilder = originalSet(values);
          const originalWhere = setBuilder.where.bind(setBuilder);

          return {
            ...setBuilder,
            where: (whereClause: any) => {
              return originalWhere(and(whereClause, eq(table.organizationId, orgId)));
            },
          };
        },
      };
    },

    delete(table: any) {
      const tableName = Object.keys(schema).find((key) => (schema as any)[key] === table);
      const hasOrgId = tableName && TABLES_WITH_ORG_ID.has(tableName as OrgFilteredTable);

      const builder = db.delete(table);

      if (!hasOrgId) {
        return builder;
      }

      const originalWhere = builder.where.bind(builder);

      return {
        ...builder,
        where: (whereClause: any) => {
          return originalWhere(and(whereClause, eq(table.organizationId, orgId)));
        },
      };
    },

    transaction: async <T>(callback: (tx: OrgRepository) => Promise<T>) => {
      return db.transaction(async (tx) => {
        const scopedTx = createOrgRepository(orgId, tx as unknown as DrizzleDatabase);
        return callback(scopedTx);
      });
    },
  };
}

export function isOrgFilteredTable(table: string): table is OrgFilteredTable {
  return TABLES_WITH_ORG_ID.has(table as OrgFilteredTable);
}

export type { OrgFilteredTable };

/**
 * ┌─────────────────────────────────────────────────────────────────────────────┐
 * │ USAGE EXAMPLES                                                           │
 * └─────────────────────────────────────────────────────────────────────────────┘
 *
 * @example
 * ```ts
 * // 1. BASIC SELECT - Find all patients for an org
 * const repo = createOrgRepository(userOrgId, db);
 * const patients = await repo.query.patients?.findMany();
 *
 * // 2. SELECT WITH CONDITIONS
 * const cases = await repo.query.cases?.findMany({
 *   where: (fields, { eq, and }) => and(
 *     eq(fields.isDeleted, false),
 *     eq(fields.serviceType, "sonography")
 *   ),
 *   with: {
 *     patient: { columns: { name: true, phone: true } }
 *   },
 *   orderBy: [desc(casesSchema.createdAt)],
 *   limit: 20
 * });
 *
 * // 3. INSERT - Create new patient (auto-injects orgId)
 * const [newPatient] = await repo.insert(patients).values({
 *   name: "John Doe",
 *   phone: "+1234567890",
 *   sex: "male",
 *   dateOfBirth: new Date("1990-01-01")
 * });
 *
 * // 4. UPDATE - Update patient (auto-filters by orgId)
 * await repo.update(patients).set({
 *   name: "Jane Doe",
 *   phone: "+0987654321"
 * }).where(eq(patients.id, patientId));
 *
 * // 5. DELETE - Remove record (auto-filters by orgId)
 * await repo.delete(referralDoctors).where(eq(referralDoctors.id, doctorId));
 *
 * // 6. MANUAL FILTER - Using withOrgFilter helper
 * const result = await db.select()
 *   .from(cases)
 *   .where(withOrgFilter(cases, orgId, eq(cases.id, caseId)));
 *
 * // 7. TRANSACTION - Within org context
 * await repo.transaction(async (tx) => {
 *   const [newCase] = await tx.insert(cases).values({ patientId, serviceType });
 *   const patient = await tx.query.patients?.findFirst({
 *     where: (f, { eq }) => eq(f.id, patientId)
 *   });
 *   return newCase;
 * });
 * ```
 */