import { pgTable, text, timestamp, boolean, integer, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { employeesTable } from "./employees";
import { sickLeavesTable } from "./leaves";

export const violationTypeEnum = pgEnum("violation_type", [
  "FIRST_VIOLATION",
  "SECOND_VIOLATION",
  "THIRD_VIOLATION",
]);

export const employeeViolationsTable = pgTable("employee_violations", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  employeeId: text("employee_id").notNull().references(() => employeesTable.id),
  leaveId: text("leave_id").notNull().references(() => sickLeavesTable.id),
  violationType: violationTypeEnum("violation_type").notNull(),
  violationNumber: integer("violation_number").notNull(),
  penaltyDescriptionEn: text("penalty_description_en"),
  penaltyDescriptionAr: text("penalty_description_ar"),
  salaryDeductionDays: integer("salary_deduction_days").notNull().default(0),
  unpaidDays: integer("unpaid_days").notNull().default(0),
  isRevoked: boolean("is_revoked").notNull().default(false),
  appliedBy: text("applied_by"),
  appliedAt: timestamp("applied_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertViolationSchema = createInsertSchema(employeeViolationsTable).omit({ id: true, appliedAt: true });
export type InsertViolation = z.infer<typeof insertViolationSchema>;
export type EmployeeViolation = typeof employeeViolationsTable.$inferSelect;
