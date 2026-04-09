import { Router, type IRouter } from "express";
import {
  db,
  sickLeavesTable,
  employeesTable,
  departmentsTable,
  externalDoctorsTable,
  medicalFacilitiesTable,
  employeeViolationsTable,
} from "@workspace/db";
import { eq, count, sql, and, gte } from "drizzle-orm";
import { authenticateToken, authorizeRoles, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get(
  "/reports/overview",
  authenticateToken,
  authorizeRoles("HR_MANAGER", "HR_OFFICER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const [{ total }] = await db.select({ total: count() }).from(sickLeavesTable);
    const [{ approved }] = await db.select({ approved: count() }).from(sickLeavesTable).where(eq(sickLeavesTable.status, "APPROVED"));
    const [{ partiallyApproved }] = await db.select({ partiallyApproved: count() }).from(sickLeavesTable).where(eq(sickLeavesTable.status, "PARTIALLY_APPROVED"));
    const [{ rejected }] = await db.select({ rejected: count() }).from(sickLeavesTable).where(eq(sickLeavesTable.status, "REJECTED"));
    const [{ totalViolations }] = await db.select({ totalViolations: count() }).from(employeeViolationsTable).where(eq(employeeViolationsTable.isRevoked, false));

    const monthlyData = await db.execute(
      sql`SELECT DATE_TRUNC('month', submitted_at) as month, COUNT(*) as count
          FROM sick_leaves
          WHERE submitted_at >= NOW() - INTERVAL '12 months'
          GROUP BY month
          ORDER BY month ASC`,
    );

    res.json({
      success: true,
      data: {
        total,
        approved: Number(approved) + Number(partiallyApproved),
        rejected,
        pending: total - Number(approved) - Number(partiallyApproved) - Number(rejected),
        totalViolations,
        monthlyTrend: monthlyData.rows,
      },
    });
  },
);

router.get(
  "/reports/by-department",
  authenticateToken,
  authorizeRoles("HR_MANAGER", "HR_OFFICER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const departments = await db.select().from(departmentsTable);

    const deptStats = await Promise.all(
      departments.map(async (dept) => {
        const employees = await db.select({ id: employeesTable.id }).from(employeesTable).where(eq(employeesTable.departmentId, dept.id));
        const empIds = employees.map((e) => e.id);

        if (empIds.length === 0) {
          return { ...dept, leaveCount: 0, approvalRate: 0, avgDays: 0 };
        }

        const leaveRows = await db.execute(
          sql`SELECT COUNT(*) as total,
                SUM(CASE WHEN status IN ('APPROVED','PARTIALLY_APPROVED') THEN 1 ELSE 0 END) as approved,
                AVG(total_days) as avg_days
              FROM sick_leaves
              WHERE employee_id = ANY(${empIds})`,
        );

        const row = leaveRows.rows[0] as Record<string, unknown> ?? {};
        const leaveCount = Number(row["total"] ?? 0);
        const approvedCount = Number(row["approved"] ?? 0);
        return {
          ...dept,
          leaveCount,
          approvalRate: leaveCount > 0 ? (approvedCount / leaveCount) * 100 : 0,
          avgDays: Number(row["avg_days"] ?? 0),
        };
      }),
    );

    res.json({ success: true, data: deptStats });
  },
);

router.get(
  "/reports/by-doctor",
  authenticateToken,
  authorizeRoles("HR_MANAGER", "HR_OFFICER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const doctors = await db.select().from(externalDoctorsTable);
    const doctorStats = await Promise.all(
      doctors.map(async (doc) => {
        const [{ leaveCount }] = await db.select({ leaveCount: count() }).from(sickLeavesTable).where(eq(sickLeavesTable.doctorId, doc.id));
        const [{ flagged }] = await db
          .select({ flagged: count() })
          .from(sickLeavesTable)
          .where(and(eq(sickLeavesTable.doctorId, doc.id), eq(sickLeavesTable.status, "REJECTED")));
        return { ...doc, leaveCount, flaggedCount: flagged };
      }),
    );
    res.json({ success: true, data: doctorStats });
  },
);

router.get(
  "/reports/by-facility",
  authenticateToken,
  authorizeRoles("HR_MANAGER", "HR_OFFICER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const facilities = await db.select().from(medicalFacilitiesTable);
    const facilityStats = await Promise.all(
      facilities.map(async (f) => {
        const [{ leaveCount }] = await db.select({ leaveCount: count() }).from(sickLeavesTable).where(eq(sickLeavesTable.facilityId, f.id));
        return { ...f, leaveCount };
      }),
    );
    res.json({ success: true, data: facilityStats });
  },
);

router.get(
  "/reports/violations",
  authenticateToken,
  authorizeRoles("HR_MANAGER", "HR_OFFICER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const [{ first }] = await db.select({ first: count() }).from(employeeViolationsTable).where(and(eq(employeeViolationsTable.violationType, "FIRST_VIOLATION"), eq(employeeViolationsTable.isRevoked, false)));
    const [{ second }] = await db.select({ second: count() }).from(employeeViolationsTable).where(and(eq(employeeViolationsTable.violationType, "SECOND_VIOLATION"), eq(employeeViolationsTable.isRevoked, false)));
    const [{ third }] = await db.select({ third: count() }).from(employeeViolationsTable).where(and(eq(employeeViolationsTable.violationType, "THIRD_VIOLATION"), eq(employeeViolationsTable.isRevoked, false)));

    const monthlyTrend = await db.execute(
      sql`SELECT DATE_TRUNC('month', applied_at) as month, COUNT(*) as count
          FROM employee_violations WHERE is_revoked = false
          AND applied_at >= NOW() - INTERVAL '12 months'
          GROUP BY month ORDER BY month ASC`,
    );

    const topViolators = await db.execute(
      sql`SELECT employee_id, COUNT(*) as violation_count
          FROM employee_violations WHERE is_revoked = false
          GROUP BY employee_id ORDER BY violation_count DESC LIMIT 10`,
    );

    res.json({
      success: true,
      data: {
        byType: { FIRST_VIOLATION: first, SECOND_VIOLATION: second, THIRD_VIOLATION: third },
        monthlyTrend: monthlyTrend.rows,
        topViolators: topViolators.rows,
      },
    });
  },
);

export default router;
