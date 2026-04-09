import { Router, type IRouter } from "express";
import { db, employeesTable, departmentsTable, sickLeavesTable, employeeViolationsTable } from "@workspace/db";
import { eq, ilike, or, and, sql, count } from "drizzle-orm";
import { authenticateToken, authorizeRoles, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get(
  "/employees",
  authenticateToken,
  authorizeRoles("HR_MANAGER", "HR_OFFICER", "COMPANY_DOCTOR"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const { search, departmentId, role, page = "1", limit = "20" } = req.query as Record<string, string>;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = [];
    if (search) {
      conditions.push(
        or(
          ilike(employeesTable.nameEn, `%${search}%`),
          ilike(employeesTable.nameAr, `%${search}%`),
          ilike(employeesTable.email, `%${search}%`),
          ilike(employeesTable.employeeNumber, `%${search}%`),
        ),
      );
    }
    if (departmentId) conditions.push(eq(employeesTable.departmentId, departmentId));
    if (role) conditions.push(eq(employeesTable.role, role as "EMPLOYEE" | "COMPANY_DOCTOR" | "HR_MANAGER" | "HR_OFFICER"));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const employees = await db
      .select()
      .from(employeesTable)
      .where(whereClause)
      .limit(parseInt(limit))
      .offset(offset)
      .orderBy(employeesTable.createdAt);

    const [{ total }] = await db
      .select({ total: count() })
      .from(employeesTable)
      .where(whereClause);

    const employeesWithStats = await Promise.all(
      employees.map(async (emp) => {
        const [dept] = await db.select().from(departmentsTable).where(eq(departmentsTable.id, emp.departmentId));
        const [{ leaveCount }] = await db
          .select({ leaveCount: count() })
          .from(sickLeavesTable)
          .where(eq(sickLeavesTable.employeeId, emp.id));
        const [{ violationCount }] = await db
          .select({ violationCount: count() })
          .from(employeeViolationsTable)
          .where(and(eq(employeeViolationsTable.employeeId, emp.id), eq(employeeViolationsTable.isRevoked, false)));

        const { password: _pw, ...safeEmp } = emp;
        return { ...safeEmp, department: dept, leaveCount, violationCount };
      }),
    );

    res.json({
      success: true,
      data: employeesWithStats,
      pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) },
    });
  },
);

router.get("/employees/:id", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

  const [employee] = await db.select().from(employeesTable).where(eq(employeesTable.id, id));
  if (!employee) {
    res.status(404).json({ success: false, message: "Employee not found" });
    return;
  }

  const [dept] = await db.select().from(departmentsTable).where(eq(departmentsTable.id, employee.departmentId));
  const recentLeaves = await db
    .select()
    .from(sickLeavesTable)
    .where(eq(sickLeavesTable.employeeId, id))
    .limit(5)
    .orderBy(sql`${sickLeavesTable.submittedAt} desc`);
  const violations = await db
    .select()
    .from(employeeViolationsTable)
    .where(eq(employeeViolationsTable.employeeId, id));

  const { password: _pw, ...safeEmployee } = employee;
  res.json({ success: true, data: { ...safeEmployee, department: dept, recentLeaves, violations } });
});

router.put(
  "/employees/:id",
  authenticateToken,
  authorizeRoles("HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { nameEn, nameAr, departmentId, title, titleAr, isActive, phone } = req.body;

    const updateData: Record<string, unknown> = {};
    if (nameEn) updateData.nameEn = nameEn;
    if (nameAr) updateData.nameAr = nameAr;
    if (departmentId) updateData.departmentId = departmentId;
    if (title !== undefined) updateData.title = title;
    if (titleAr !== undefined) updateData.titleAr = titleAr;
    if (isActive !== undefined) updateData.isActive = isActive;
    if (phone !== undefined) updateData.phone = phone;

    const [updated] = await db
      .update(employeesTable)
      .set(updateData)
      .where(eq(employeesTable.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ success: false, message: "Employee not found" });
      return;
    }

    const { password: _pw, ...safeUpdated } = updated;
    res.json({ success: true, data: safeUpdated });
  },
);

export default router;
