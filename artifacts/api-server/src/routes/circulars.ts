import { Router, type IRouter } from "express";
import { db, circularsTable, employeesTable, notificationsTable } from "@workspace/db";
import { eq, ilike, or, and } from "drizzle-orm";
import { authenticateToken, authorizeRoles, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/circulars", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const user = req.user!;
  const { type, isActive, search } = req.query as Record<string, string>;
  const conditions = [];

  if (user.role === "EMPLOYEE") {
    conditions.push(eq(circularsTable.isActive, true));
  } else if (isActive !== undefined) {
    conditions.push(eq(circularsTable.isActive, isActive === "true"));
  }

  if (type) conditions.push(eq(circularsTable.type, type));
  if (search) {
    conditions.push(or(ilike(circularsTable.titleEn, `%${search}%`), ilike(circularsTable.titleAr, `%${search}%`)));
  }

  const circulars = await db
    .select()
    .from(circularsTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(circularsTable.createdAt);

  res.json({ success: true, data: circulars });
});

router.post(
  "/circulars",
  authenticateToken,
  authorizeRoles("HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const user = req.user!;
    const { titleEn, titleAr, contentEn, contentAr, type } = req.body;
    if (!titleEn || !titleAr || !contentEn || !contentAr) {
      res.status(400).json({ success: false, message: "titleEn, titleAr, contentEn, contentAr are required" });
      return;
    }

    const [circular] = await db.insert(circularsTable).values({ titleEn, titleAr, contentEn, contentAr, type: type ?? "update", createdBy: user.id }).returning();

    const allEmployees = await db.select({ id: employeesTable.id }).from(employeesTable).where(eq(employeesTable.isActive, true));
    await Promise.all(
      allEmployees.map((emp) =>
        db.insert(notificationsTable).values({
          employeeId: emp.id,
          titleEn,
          titleAr,
          messageEn: contentEn.slice(0, 200),
          messageAr: contentAr.slice(0, 200),
          type: "CIRCULAR",
        }),
      ),
    );

    res.status(201).json({ success: true, data: circular });
  },
);

router.put(
  "/circulars/:id",
  authenticateToken,
  authorizeRoles("HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { titleEn, titleAr, contentEn, contentAr, type, isActive } = req.body;
    const updateData: Record<string, unknown> = {};
    if (titleEn) updateData.titleEn = titleEn;
    if (titleAr) updateData.titleAr = titleAr;
    if (contentEn) updateData.contentEn = contentEn;
    if (contentAr) updateData.contentAr = contentAr;
    if (type) updateData.type = type;
    if (isActive !== undefined) updateData.isActive = isActive;

    const [updated] = await db.update(circularsTable).set(updateData).where(eq(circularsTable.id, id)).returning();
    if (!updated) {
      res.status(404).json({ success: false, message: "Circular not found" });
      return;
    }
    res.json({ success: true, data: updated });
  },
);

router.delete(
  "/circulars/:id",
  authenticateToken,
  authorizeRoles("HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const [updated] = await db.update(circularsTable).set({ isActive: false }).where(eq(circularsTable.id, id)).returning();
    if (!updated) {
      res.status(404).json({ success: false, message: "Circular not found" });
      return;
    }
    res.json({ success: true, message: "Circular deactivated" });
  },
);

export default router;
