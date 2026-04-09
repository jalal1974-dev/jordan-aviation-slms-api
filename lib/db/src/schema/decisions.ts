import { pgTable, text, timestamp, boolean, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { sickLeavesTable } from "./leaves";

export const doctorDecisionTypeEnum = pgEnum("doctor_decision_type", [
  "APPROVE_ALL",
  "APPROVE_PARTIAL",
  "APPROVE_OVERRIDE",
  "REJECT",
  "REQUEST_EXAMINATION",
  "REQUEST_DOCUMENTS",
  "REFER_COMMITTEE",
]);

export const doctorDecisionsTable = pgTable("doctor_decisions", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  leaveId: text("leave_id").notNull().unique().references(() => sickLeavesTable.id),
  decision: doctorDecisionTypeEnum("decision").notNull(),
  medicalAssessment: text("medical_assessment"),
  isMedicallyJustified: text("is_medically_justified"),
  instructionsToEmployee: text("instructions_to_employee"),
  recommendationsToAdmin: text("recommendations_to_admin"),
  approvedFromDate: timestamp("approved_from_date", { withTimezone: true }),
  approvedToDate: timestamp("approved_to_date", { withTimezone: true }),
  rejectionReasons: text("rejection_reasons").array().notNull().default([]),
  overrideReason: text("override_reason"),
  blacklistDoctor: boolean("blacklist_doctor").notNull().default(false),
  blacklistDoctorReason: text("blacklist_doctor_reason"),
  blacklistFacility: boolean("blacklist_facility").notNull().default(false),
  blacklistFacilityReason: text("blacklist_facility_reason"),
  decidedBy: text("decided_by").notNull(),
  decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertDecisionSchema = createInsertSchema(doctorDecisionsTable).omit({ id: true, decidedAt: true });
export type InsertDecision = z.infer<typeof insertDecisionSchema>;
export type DoctorDecision = typeof doctorDecisionsTable.$inferSelect;
