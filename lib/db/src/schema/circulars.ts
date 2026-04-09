import { pgTable, text, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const circularsTable = pgTable("circulars", {
  id: text("id").primaryKey().$defaultFn(() => crypto.randomUUID()),
  titleEn: text("title_en").notNull(),
  titleAr: text("title_ar").notNull(),
  contentEn: text("content_en").notNull(),
  contentAr: text("content_ar").notNull(),
  type: text("type").notNull().default("update"),
  isActive: boolean("is_active").notNull().default(true),
  createdBy: text("created_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertCircularSchema = createInsertSchema(circularsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertCircular = z.infer<typeof insertCircularSchema>;
export type Circular = typeof circularsTable.$inferSelect;
