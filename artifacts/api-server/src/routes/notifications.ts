import { Router, type IRouter } from "express";
import { db, notificationsTable } from "@workspace/db";
import { eq, and, count, sql } from "drizzle-orm";
import { authenticateToken, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/notifications/unread-count", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const user = req.user!;
  const [{ total }] = await db
    .select({ total: count() })
    .from(notificationsTable)
    .where(and(eq(notificationsTable.employeeId, user.id), eq(notificationsTable.isRead, false)));
  res.json({ success: true, count: total });
});

router.put("/notifications/read-all", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const user = req.user!;
  await db.update(notificationsTable).set({ isRead: true }).where(eq(notificationsTable.employeeId, user.id));
  res.json({ success: true, message: "All notifications marked as read" });
});

router.get("/notifications", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const user = req.user!;
  const { isRead, type, page = "1", limit = "20" } = req.query as Record<string, string>;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const conditions = [eq(notificationsTable.employeeId, user.id)];
  if (isRead !== undefined) conditions.push(eq(notificationsTable.isRead, isRead === "true"));
  if (type) conditions.push(eq(notificationsTable.type, type as "LEAVE_SUBMITTED" | "LEAVE_REVIEWED" | "DOCS_REQUESTED" | "EXAM_REQUESTED" | "RESULT_SENT" | "PENALTY_APPLIED" | "CIRCULAR"));

  const notifications = await db
    .select()
    .from(notificationsTable)
    .where(and(...conditions))
    .limit(parseInt(limit))
    .offset(offset)
    .orderBy(sql`${notificationsTable.createdAt} desc`);

  const [{ total }] = await db.select({ total: count() }).from(notificationsTable).where(and(...conditions));

  res.json({
    success: true,
    data: notifications,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) },
  });
});

router.put("/notifications/:id/read", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const user = req.user!;

  const [notification] = await db.select().from(notificationsTable).where(eq(notificationsTable.id, id));
  if (!notification) {
    res.status(404).json({ success: false, message: "Notification not found" });
    return;
  }
  if (notification.employeeId !== user.id) {
    res.status(403).json({ success: false, message: "Access denied" });
    return;
  }

  const [updated] = await db.update(notificationsTable).set({ isRead: true }).where(eq(notificationsTable.id, id)).returning();
  res.json({ success: true, data: updated });
});

export default router;
