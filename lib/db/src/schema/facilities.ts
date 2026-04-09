import { pgTable, text, timestamp, boolean, real, integer, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const facilityTypeEnum = pgEnum("facility_type", [
  "GOVERNMENT_HOSPITAL",
  "PRIVATE_HOSPITAL",
  "PRIVATE_CLINIC",
  "HEALTH_CENTER",
  "PRIVATE_24H_CENTER",
  "ROYAL_MEDICAL",
  "UNIVERSITY_HOSPITAL",
  "MILITARY_HOSPITAL",
]);

export const medicalFacilitiesTable = pgTable("medical_facilities", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  nameEn: text("name_en").notNull(),
  nameAr: text("name_ar").notNull(),
  type: facilityTypeEnum("type").notNull(),
  trustScore: real("trust_score").notNull().default(0.5),
  totalLeaves: integer("total_leaves").notNull().default(0),
  flaggedLeaves: integer("flagged_leaves").notNull().default(0),
  isBlocked: boolean("is_blocked").notNull().default(false),
  blockReason: text("block_reason"),
  city: text("city"),
  phone: text("phone"),
  address: text("address"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertFacilitySchema = createInsertSchema(medicalFacilitiesTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertFacility = z.infer<typeof insertFacilitySchema>;
export type MedicalFacility = typeof medicalFacilitiesTable.$inferSelect;
