import { pgTable, text, timestamp, boolean, integer, real, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { sickLeavesTable } from "./leaves";

export const documentTypeEnum = pgEnum("document_type", [
  "SICK_LEAVE_CERTIFICATE",
  "FINANCIAL_RECEIPT",
  "PRESCRIPTION",
  "LAB_RESULTS",
  "XRAY_IMAGING",
  "HOSPITAL_REPORT",
  "OTHER",
]);

export const uploadedDocumentsTable = pgTable("uploaded_documents", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  leaveId: text("leave_id").notNull().references(() => sickLeavesTable.id),
  fileName: text("file_name").notNull(),
  fileSize: integer("file_size").notNull(),
  fileType: text("file_type").notNull(),
  fileUrl: text("file_url").notNull(),
  documentType: documentTypeEnum("document_type"),
  aiClassification: text("ai_classification"),
  aiConfidence: real("ai_confidence"),
  extractedText: text("extracted_text"),
  hasStamp: boolean("has_stamp").notNull().default(false),
  hasDoctorSignature: boolean("has_doctor_signature").notNull().default(false),
  hasFacilityStamp: boolean("has_facility_stamp").notNull().default(false),
  hasMedicalRecordStamp: boolean("has_medical_record_stamp").notNull().default(false),
  isTampered: boolean("is_tampered").notNull().default(false),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertDocumentSchema = createInsertSchema(uploadedDocumentsTable).omit({ id: true, uploadedAt: true });
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type UploadedDocument = typeof uploadedDocumentsTable.$inferSelect;
