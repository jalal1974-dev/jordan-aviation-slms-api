import { pgTable, text, timestamp, boolean, integer, json, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { employeesTable } from "./employees";
import { externalDoctorsTable } from "./doctors";
import { medicalFacilitiesTable } from "./facilities";

export const leaveStatusEnum = pgEnum("leave_status", [
  "SUBMITTED",
  "PROCESSING",
  "UNDER_REVIEW",
  "DOCS_REQUESTED",
  "EXAMINATION_REQUESTED",
  "APPROVED",
  "PARTIALLY_APPROVED",
  "REJECTED",
]);

export const sickLeavesTable = pgTable("sick_leaves", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  referenceNumber: text("reference_number").notNull().unique(),
  employeeId: text("employee_id").notNull().references(() => employeesTable.id),
  doctorId: text("doctor_id").references(() => externalDoctorsTable.id),
  facilityId: text("facility_id").references(() => medicalFacilitiesTable.id),
  fromDate: timestamp("from_date", { withTimezone: true }).notNull(),
  toDate: timestamp("to_date", { withTimezone: true }).notNull(),
  totalDays: integer("total_days").notNull(),
  approvedDays: integer("approved_days"),
  rejectedDays: integer("rejected_days"),
  status: leaveStatusEnum("status").notNull().default("SUBMITTED"),
  employeeComment: text("employee_comment"),
  symptoms: text("symptoms"),
  diagnosis: text("diagnosis"),
  icdCode: text("icd_code"),
  isHospitalized: boolean("is_hospitalized").notNull().default(false),
  isChronicDisease: boolean("is_chronic_disease").notNull().default(false),
  aiAnalysis: json("ai_analysis"),
  resultEmailSent: boolean("result_email_sent").notNull().default(false),
  resultEmailSentAt: timestamp("result_email_sent_at", { withTimezone: true }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertSickLeaveSchema = createInsertSchema(sickLeavesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertSickLeave = z.infer<typeof insertSickLeaveSchema>;
export type SickLeave = typeof sickLeavesTable.$inferSelect;
