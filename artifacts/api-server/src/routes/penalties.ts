import { Router, type IRouter } from "express";
import { db, employeeViolationsTable, employeesTable, sickLeavesTable, notificationsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { authenticateToken, authorizeRoles, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get(
  "/penalties",
  authenticateToken,
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const user = req.user!;
    const { employeeId, violationType, isRevoked } = req.query as Record<string, string>;
    const conditions = [];

    if (user.role === "EMPLOYEE") {
      conditions.push(eq(employeeViolationsTable.employeeId, user.id));
    } else if (user.role === "COMPANY_DOCTOR") {
      conditions.push(eq(employeeViolationsTable.employeeId, user.id));
    } else {
      if (employeeId) conditions.push(eq(employeeViolationsTable.employeeId, employeeId));
    }

    if (violationType) conditions.push(eq(employeeViolationsTable.violationType, violationType as any));
    if (isRevoked !== undefined) conditions.push(eq(employeeViolationsTable.isRevoked, isRevoked === "true"));

    const violations = await db
      .select()
      .from(employeeViolationsTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(employeeViolationsTable.appliedAt);

    const violationsWithDetails = await Promise.all(
      violations.map(async (v) => {
        const [employee] = await db.select().from(employeesTable).where(eq(employeesTable.id, v.employeeId));
        const [leave] = await db.select().from(sickLeavesTable).where(eq(sickLeavesTable.id, v.leaveId));
        const { password: _pw, ...safeEmployee } = employee ?? {};
        return { ...v, employee: safeEmployee, leave };
      }),
    );

    res.json({ success: true, data: violationsWithDetails });
  },
);

router.post(
  "/penalties",
  authenticateToken,
  authorizeRoles("HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const user = req.user!;
    const { employeeId, leaveId, violationType } = req.body;
    if (!employeeId || !leaveId || !violationType) {
      res.status(400).json({ success: false, message: "employeeId, leaveId, and violationType are required" });
      return;
    }

    const existingViolations = await db
      .select()
      .from(employeeViolationsTable)
      .where(and(eq(employeeViolationsTable.employeeId, employeeId), eq(employeeViolationsTable.isRevoked, false)));

    const violationNumber = existingViolations.length + 1;

    let penaltyDescriptionEn = "";
    let penaltyDescriptionAr = "";
    let salaryDeductionDays = 0;
    let unpaidDays = 0;

    if (violationNumber === 1) {
      penaltyDescriptionEn = "Written warning issued";
      penaltyDescriptionAr = "إنذار كتابي";
    } else if (violationNumber === 2) {
      penaltyDescriptionEn = "1 day salary deduction";
      penaltyDescriptionAr = "خصم يوم من الراتب";
      salaryDeductionDays = 1;
    } else {
      penaltyDescriptionEn = "3 days salary deduction and unpaid leave";
      penaltyDescriptionAr = "خصم 3 أيام من الراتب وإجازة غير مدفوعة";
      salaryDeductionDays = 3;
      unpaidDays = violationNumber - 2;
    }

    const [violation] = await db.insert(employeeViolationsTable).values({
      employeeId,
      leaveId,
      violationType,
      violationNumber,
      penaltyDescriptionEn,
      penaltyDescriptionAr,
      salaryDeductionDays,
      unpaidDays,
      appliedBy: user.id,
    }).returning();

    await db.insert(notificationsTable).values({
      employeeId,
      titleEn: "Penalty Applied",
      titleAr: "تم تطبيق عقوبة",
      messageEn: `A ${violationType.replace("_", " ")} penalty has been applied: ${penaltyDescriptionEn}`,
      messageAr: `تم تطبيق عقوبة: ${penaltyDescriptionAr}`,
      type: "PENALTY_APPLIED",
      relatedLeaveId: leaveId,
    });

    res.status(201).json({ success: true, data: violation });
  },
);

router.put(
  "/penalties/:id/revoke",
  authenticateToken,
  authorizeRoles("HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;

    const [updated] = await db
      .update(employeeViolationsTable)
      .set({ isRevoked: true })
      .where(eq(employeeViolationsTable.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ success: false, message: "Violation not found" });
      return;
    }

    await db.insert(notificationsTable).values({
      employeeId: updated.employeeId,
      titleEn: "Penalty Revoked",
      titleAr: "تم إلغاء العقوبة",
      messageEn: "A penalty applied to your record has been revoked",
      messageAr: "تم إلغاء عقوبة مسجلة في سجلاتك",
      type: "PENALTY_APPLIED",
      relatedLeaveId: updated.leaveId,
    });

    res.json({ success: true, data: updated });
  },
);

export default router;
