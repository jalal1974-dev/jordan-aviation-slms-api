import { pgTable, text, timestamp, real, integer, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { medicalFacilitiesTable } from "./facilities";

export const doctorRankEnum = pgEnum("doctor_rank", ["GP", "RESIDENT", "SPECIALIST", "CONSULTANT"]);

export const externalDoctorsTable = pgTable("external_doctors", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  nameEn: text("name_en").notNull(),
  nameAr: text("name_ar").notNull(),
  rank: doctorRankEnum("rank").notNull(),
  specialty: text("specialty"),
  trustScore: real("trust_score").notNull().default(0.5),
  totalLeaves: integer("total_leaves").notNull().default(0),
  flaggedLeaves: integer("flagged_leaves").notNull().default(0),
  licenseNumber: text("license_number"),
  facilityId: text("facility_id").references(() => medicalFacilitiesTable.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertDoctorSchema = createInsertSchema(externalDoctorsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertDoctor = z.infer<typeof insertDoctorSchema>;
export type ExternalDoctor = typeof externalDoctorsTable.$inferSelect;
