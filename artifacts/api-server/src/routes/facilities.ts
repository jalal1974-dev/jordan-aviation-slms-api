import { Router, type IRouter } from "express";
import { db, medicalFacilitiesTable, blacklistedEntitiesTable } from "@workspace/db";
import { eq, ilike, or, and } from "drizzle-orm";
import { authenticateToken, authorizeRoles, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/facilities", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const { search, type, isBlocked } = req.query as Record<string, string>;
  const conditions = [];
  if (search) {
    conditions.push(or(ilike(medicalFacilitiesTable.nameEn, `%${search}%`), ilike(medicalFacilitiesTable.nameAr, `%${search}%`)));
  }
  if (type) conditions.push(eq(medicalFacilitiesTable.type, type as "GOVERNMENT_HOSPITAL" | "PRIVATE_HOSPITAL" | "PRIVATE_CLINIC" | "HEALTH_CENTER" | "PRIVATE_24H_CENTER" | "ROYAL_MEDICAL" | "UNIVERSITY_HOSPITAL" | "MILITARY_HOSPITAL"));
  if (isBlocked !== undefined) conditions.push(eq(medicalFacilitiesTable.isBlocked, isBlocked === "true"));

  const facilities = await db
    .select()
    .from(medicalFacilitiesTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(medicalFacilitiesTable.nameEn);

  res.json({ success: true, data: facilities });
});

router.post(
  "/facilities",
  authenticateToken,
  authorizeRoles("HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const { nameEn, nameAr, type, city, phone, address } = req.body;
    if (!nameEn || !nameAr || !type) {
      res.status(400).json({ success: false, message: "nameEn, nameAr, and type are required" });
      return;
    }

    const [facility] = await db.insert(medicalFacilitiesTable).values({ nameEn, nameAr, type, city, phone, address }).returning();
    res.status(201).json({ success: true, data: facility });
  },
);

router.put(
  "/facilities/:id",
  authenticateToken,
  authorizeRoles("HR_MANAGER", "COMPANY_DOCTOR"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { nameEn, nameAr, type, city, phone, address, trustScore } = req.body;
    const updateData: Record<string, unknown> = {};
    if (nameEn) updateData.nameEn = nameEn;
    if (nameAr) updateData.nameAr = nameAr;
    if (type) updateData.type = type;
    if (city !== undefined) updateData.city = city;
    if (phone !== undefined) updateData.phone = phone;
    if (address !== undefined) updateData.address = address;
    if (trustScore !== undefined) updateData.trustScore = trustScore;

    const [updated] = await db.update(medicalFacilitiesTable).set(updateData).where(eq(medicalFacilitiesTable.id, id)).returning();
    if (!updated) {
      res.status(404).json({ success: false, message: "Facility not found" });
      return;
    }
    res.json({ success: true, data: updated });
  },
);

router.put(
  "/facilities/:id/block",
  authenticateToken,
  authorizeRoles("HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const user = req.user!;
    const { blockReason } = req.body;

    const [facility] = await db.select().from(medicalFacilitiesTable).where(eq(medicalFacilitiesTable.id, id));
    if (!facility) {
      res.status(404).json({ success: false, message: "Facility not found" });
      return;
    }

    const newBlocked = !facility.isBlocked;
    const updateData: Record<string, unknown> = { isBlocked: newBlocked };
    if (newBlocked) {
      if (!blockReason) {
        res.status(400).json({ success: false, message: "blockReason is required when blocking" });
        return;
      }
      updateData.blockReason = blockReason;
      await db.insert(blacklistedEntitiesTable).values({
        entityType: "FACILITY",
        entityId: id,
        entityName: facility.nameEn,
        reason: blockReason,
        blockedBy: user.id,
        isActive: true,
      });
    } else {
      updateData.blockReason = null;
    }

    const [updated] = await db.update(medicalFacilitiesTable).set(updateData).where(eq(medicalFacilitiesTable.id, id)).returning();
    res.json({ success: true, data: updated });
  },
);

export default router;
