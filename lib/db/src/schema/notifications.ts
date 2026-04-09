import { pgTable, text, timestamp, boolean, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { employeesTable } from "./employees";

export const notificationTypeEnum = pgEnum("notification_type", [
  "LEAVE_SUBMITTED",
  "LEAVE_REVIEWED",
  "DOCS_REQUESTED",
  "EXAM_REQUESTED",
  "RESULT_SENT",
  "PENALTY_APPLIED",
  "CIRCULAR",
]);

export const notificationsTable = pgTable("notifications", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  employeeId: text("employee_id").notNull().references(() => employeesTable.id),
  titleEn: text("title_en").notNull(),
  titleAr: text("title_ar").notNull(),
  messageEn: text("message_en").notNull(),
  messageAr: text("message_ar").notNull(),
  type: notificationTypeEnum("type").notNull(),
  isRead: boolean("is_read").notNull().default(false),
  relatedLeaveId: text("related_leave_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertNotificationSchema = createInsertSchema(notificationsTable).omit({ id: true, createdAt: true });
export type InsertNotification = z.infer<typeof insertNotificationSchema>;
export type Notification = typeof notificationsTable.$inferSelect;
