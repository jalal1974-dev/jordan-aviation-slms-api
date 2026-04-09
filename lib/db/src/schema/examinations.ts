import { pgTable, text, timestamp, boolean, json, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { sickLeavesTable } from "./leaves";

export const examinationRequestsTable = pgTable("examination_requests", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  leaveId: text("leave_id").notNull().unique().references(() => sickLeavesTable.id),
  examDate: timestamp("exam_date", { withTimezone: true }).notNull(),
  examTime: text("exam_time").notNull(),
  location: text("location").notNull(),
  locationAr: text("location_ar"),
  purpose: text("purpose").notNull(),
  mustBringItems: text("must_bring_items").array().notNull().default([]),
  noteToEmployee: text("note_to_employee"),
  employeeConfirmed: boolean("employee_confirmed").notNull().default(false),
  employeeAttended: boolean("employee_attended"),
  findings: text("findings"),
  vitalSigns: json("vital_signs"),
  documentVerification: text("document_verification"),
  medicalOpinion: text("medical_opinion"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertExaminationSchema = createInsertSchema(examinationRequestsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertExamination = z.infer<typeof insertExaminationSchema>;
export type ExaminationRequest = typeof examinationRequestsTable.$inferSelect;
