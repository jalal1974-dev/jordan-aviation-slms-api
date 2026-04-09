import { Router, type IRouter } from "express";
import { db, externalDoctorsTable, medicalFacilitiesTable } from "@workspace/db";
import { eq, ilike, or, and } from "drizzle-orm";
import { authenticateToken, authorizeRoles, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.get("/doctors", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const { search, rank, facilityId } = req.query as Record<string, string>;
  const conditions = [];
  if (search) {
    conditions.push(or(ilike(externalDoctorsTable.nameEn, `%${search}%`), ilike(externalDoctorsTable.nameAr, `%${search}%`)));
  }
  if (rank) conditions.push(eq(externalDoctorsTable.rank, rank as "GP" | "RESIDENT" | "SPECIALIST" | "CONSULTANT"));
  if (facilityId) conditions.push(eq(externalDoctorsTable.facilityId, facilityId));

  const doctors = await db
    .select()
    .from(externalDoctorsTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(externalDoctorsTable.nameEn);

  const doctorsWithFacility = await Promise.all(
    doctors.map(async (doc) => {
      const facility = doc.facilityId
        ? await db.select().from(medicalFacilitiesTable).where(eq(medicalFacilitiesTable.id, doc.facilityId))
        : [];
      return { ...doc, facility: facility[0] ?? null };
    }),
  );

  res.json({ success: true, data: doctorsWithFacility });
});

router.post(
  "/doctors",
  authenticateToken,
  authorizeRoles("HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const { nameEn, nameAr, rank, specialty, licenseNumber, facilityId } = req.body;
    if (!nameEn || !nameAr || !rank) {
      res.status(400).json({ success: false, message: "nameEn, nameAr, and rank are required" });
      return;
    }

    const [doctor] = await db.insert(externalDoctorsTable).values({ nameEn, nameAr, rank, specialty, licenseNumber, facilityId }).returning();
    res.status(201).json({ success: true, data: doctor });
  },
);

router.put(
  "/doctors/:id",
  authenticateToken,
  authorizeRoles("HR_MANAGER", "COMPANY_DOCTOR"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { nameEn, nameAr, rank, specialty, licenseNumber, facilityId, trustScore } = req.body;
    const updateData: Record<string, unknown> = {};
    if (nameEn) updateData.nameEn = nameEn;
    if (nameAr) updateData.nameAr = nameAr;
    if (rank) updateData.rank = rank;
    if (specialty !== undefined) updateData.specialty = specialty;
    if (licenseNumber !== undefined) updateData.licenseNumber = licenseNumber;
    if (facilityId !== undefined) updateData.facilityId = facilityId;
    if (trustScore !== undefined) updateData.trustScore = trustScore;

    const [updated] = await db.update(externalDoctorsTable).set(updateData).where(eq(externalDoctorsTable.id, id)).returning();
    if (!updated) {
      res.status(404).json({ success: false, message: "Doctor not found" });
      return;
    }
    res.json({ success: true, data: updated });
  },
);

export default router;
