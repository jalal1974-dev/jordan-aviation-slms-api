import { Router, type IRouter } from "express";
import {
  db,
  sickLeavesTable,
  employeesTable,
  departmentsTable,
  externalDoctorsTable,
  medicalFacilitiesTable,
  uploadedDocumentsTable,
  doctorDecisionsTable,
  examinationRequestsTable,
  notificationsTable,
  blacklistedEntitiesTable,
} from "@workspace/db";
import { eq, and, or, ilike, gte, lte, inArray, sql, count } from "drizzle-orm";
import { authenticateToken, authorizeRoles, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

async function getLeaveWithRelations(leaveId: string) {
  const [leave] = await db.select().from(sickLeavesTable).where(eq(sickLeavesTable.id, leaveId));
  if (!leave) return null;

  const [employee] = await db.select().from(employeesTable).where(eq(employeesTable.id, leave.employeeId));
  const dept = employee ? await db.select().from(departmentsTable).where(eq(departmentsTable.id, employee.departmentId)) : [];
  const doctor = leave.doctorId ? await db.select().from(externalDoctorsTable).where(eq(externalDoctorsTable.id, leave.doctorId)) : [];
  const facility = leave.facilityId ? await db.select().from(medicalFacilitiesTable).where(eq(medicalFacilitiesTable.id, leave.facilityId)) : [];
  const documents = await db.select().from(uploadedDocumentsTable).where(eq(uploadedDocumentsTable.leaveId, leaveId));
  const decision = await db.select().from(doctorDecisionsTable).where(eq(doctorDecisionsTable.leaveId, leaveId));
  const examination = await db.select().from(examinationRequestsTable).where(eq(examinationRequestsTable.leaveId, leaveId));

  const { password: _pw, ...safeEmployee } = employee ?? {};

  return {
    ...leave,
    employee: { ...safeEmployee, department: dept[0] ?? null },
    doctor: doctor[0] ?? null,
    facility: facility[0] ?? null,
    documents,
    decision: decision[0] ?? null,
    examination: examination[0] ?? null,
  };
}

router.get("/leaves", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const user = req.user!;
  const { status, employeeId, departmentId, doctorId, facilityId, fromDate, toDate, search, page = "1", limit = "20" } = req.query as Record<string, string>;
  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);
  const offset = (pageNum - 1) * limitNum;

  const conditions = [];

  if (user.role === "EMPLOYEE") {
    conditions.push(eq(sickLeavesTable.employeeId, user.id));
  } else if (user.role === "COMPANY_DOCTOR") {
    conditions.push(inArray(sickLeavesTable.status, ["UNDER_REVIEW", "SUBMITTED", "PROCESSING"]));
  }

  if (status) conditions.push(eq(sickLeavesTable.status, status as "SUBMITTED" | "PROCESSING" | "UNDER_REVIEW" | "DOCS_REQUESTED" | "EXAMINATION_REQUESTED" | "APPROVED" | "PARTIALLY_APPROVED" | "REJECTED"));
  if (employeeId) conditions.push(eq(sickLeavesTable.employeeId, employeeId));
  if (doctorId) conditions.push(eq(sickLeavesTable.doctorId, doctorId));
  if (facilityId) conditions.push(eq(sickLeavesTable.facilityId, facilityId));
  if (fromDate) conditions.push(gte(sickLeavesTable.fromDate, new Date(fromDate)));
  if (toDate) conditions.push(lte(sickLeavesTable.toDate, new Date(toDate)));

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const leaves = await db
    .select()
    .from(sickLeavesTable)
    .where(whereClause)
    .limit(limitNum)
    .offset(offset)
    .orderBy(sql`${sickLeavesTable.submittedAt} desc`);

  const [{ total }] = await db.select({ total: count() }).from(sickLeavesTable).where(whereClause);

  const leavesWithRelations = await Promise.all(leaves.map((l) => getLeaveWithRelations(l.id)));

  let filtered = leavesWithRelations;
  if (departmentId) {
    filtered = leavesWithRelations.filter((l) => l?.employee?.department?.id === departmentId);
  }
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(
      (l) =>
        l?.referenceNumber?.toLowerCase().includes(q) ||
        l?.employee?.nameEn?.toLowerCase().includes(q) ||
        l?.employee?.nameAr?.toLowerCase().includes(q),
    );
  }

  res.json({
    success: true,
    data: filtered,
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
  });
});

router.get("/leaves/:id", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const user = req.user!;

  const leave = await getLeaveWithRelations(id);
  if (!leave) {
    res.status(404).json({ success: false, message: "Leave not found" });
    return;
  }

  if (user.role === "EMPLOYEE" && leave.employeeId !== user.id) {
    res.status(403).json({ success: false, message: "Access denied" });
    return;
  }

  res.json({ success: true, data: leave });
});

router.post("/leaves", authenticateToken, authorizeRoles("EMPLOYEE"), async (req: AuthenticatedRequest, res): Promise<void> => {
  const user = req.user!;
  const { fromDate, toDate, employeeComment, symptoms, doctorId, facilityId, diagnosis, icdCode, isHospitalized, isChronicDisease } = req.body;

  if (!fromDate || !toDate) {
    res.status(400).json({ success: false, message: "fromDate and toDate are required" });
    return;
  }

  const from = new Date(fromDate);
  const to = new Date(toDate);
  const totalDays = Math.ceil((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)) + 1;

  const [{ maxRef }] = await db
    .select({ maxRef: count() })
    .from(sickLeavesTable);

  const refNum = String(maxRef + 1).padStart(4, "0");
  const year = new Date().getFullYear();
  const referenceNumber = `SL-${year}-${refNum}`;

  const [leave] = await db.insert(sickLeavesTable).values({
    referenceNumber,
    employeeId: user.id,
    fromDate: from,
    toDate: to,
    totalDays,
    status: "SUBMITTED",
    employeeComment: employeeComment ?? null,
    symptoms: symptoms ?? null,
    doctorId: doctorId ?? null,
    facilityId: facilityId ?? null,
    diagnosis: diagnosis ?? null,
    icdCode: icdCode ?? null,
    isHospitalized: isHospitalized ?? false,
    isChronicDisease: isChronicDisease ?? false,
  }).returning();

  if (!leave) {
    res.status(500).json({ success: false, message: "Failed to create leave" });
    return;
  }

  const doctors = await db
    .select()
    .from(employeesTable)
    .where(eq(employeesTable.role, "COMPANY_DOCTOR"));

  await Promise.all(
    doctors.map((d) =>
      db.insert(notificationsTable).values({
        employeeId: d.id,
        titleEn: "New Sick Leave Submitted",
        titleAr: "طلب إجازة مرضية جديد",
        messageEn: `Employee ${user.nameEn} submitted a sick leave request (${referenceNumber})`,
        messageAr: `قدّم الموظف ${user.nameEn} طلب إجازة مرضية (${referenceNumber})`,
        type: "LEAVE_SUBMITTED",
        relatedLeaveId: leave.id,
      }),
    ),
  );

  res.status(201).json({ success: true, data: leave });
});

router.put(
  "/leaves/:id/status",
  authenticateToken,
  authorizeRoles("COMPANY_DOCTOR", "HR_MANAGER"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { status } = req.body;

    const [updated] = await db
      .update(sickLeavesTable)
      .set({ status, reviewedAt: new Date() })
      .where(eq(sickLeavesTable.id, id))
      .returning();

    if (!updated) {
      res.status(404).json({ success: false, message: "Leave not found" });
      return;
    }

    await db.insert(notificationsTable).values({
      employeeId: updated.employeeId,
      titleEn: "Sick Leave Status Updated",
      titleAr: "تم تحديث حالة الإجازة المرضية",
      messageEn: `Your sick leave (${updated.referenceNumber}) status has been updated to ${status}`,
      messageAr: `تم تحديث حالة إجازتك المرضية (${updated.referenceNumber}) إلى ${status}`,
      type: "LEAVE_REVIEWED",
      relatedLeaveId: updated.id,
    });

    res.json({ success: true, data: updated });
  },
);

router.post(
  "/leaves/:id/decision",
  authenticateToken,
  authorizeRoles("COMPANY_DOCTOR"),
  async (req: AuthenticatedRequest, res): Promise<void> => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const user = req.user!;
    const {
      decision,
      medicalAssessment,
      isMedicallyJustified,
      instructionsToEmployee,
      recommendationsToAdmin,
      approvedFromDate,
      approvedToDate,
      rejectionReasons,
      overrideReason,
      blacklistDoctor,
      blacklistDoctorReason,
      blacklistFacility,
      blacklistFacilityReason,
      examinationRequest,
    } = req.body;

    const [leave] = await db.select().from(sickLeavesTable).where(eq(sickLeavesTable.id, id));
    if (!leave) {
      res.status(404).json({ success: false, message: "Leave not found" });
      return;
    }

    await db.insert(doctorDecisionsTable).values({
      leaveId: id,
      decision,
      medicalAssessment: medicalAssessment ?? null,
      isMedicallyJustified: isMedicallyJustified ?? null,
      instructionsToEmployee: instructionsToEmployee ?? null,
      recommendationsToAdmin: recommendationsToAdmin ?? null,
      approvedFromDate: approvedFromDate ? new Date(approvedFromDate) : null,
      approvedToDate: approvedToDate ? new Date(approvedToDate) : null,
      rejectionReasons: rejectionReasons ?? [],
      overrideReason: overrideReason ?? null,
      blacklistDoctor: blacklistDoctor ?? false,
      blacklistDoctorReason: blacklistDoctorReason ?? null,
      blacklistFacility: blacklistFacility ?? false,
      blacklistFacilityReason: blacklistFacilityReason ?? null,
      decidedBy: user.id,
    });

    let newStatus: "APPROVED" | "PARTIALLY_APPROVED" | "REJECTED" | "EXAMINATION_REQUESTED" | "DOCS_REQUESTED" | "UNDER_REVIEW" = "UNDER_REVIEW";
    const leaveUpdate: Record<string, unknown> = { decidedAt: new Date() };

    if (decision === "APPROVE_ALL" || decision === "APPROVE_OVERRIDE") {
      newStatus = "APPROVED";
      leaveUpdate.approvedDays = leave.totalDays;
      leaveUpdate.rejectedDays = 0;
    } else if (decision === "APPROVE_PARTIAL") {
      newStatus = "PARTIALLY_APPROVED";
      if (approvedFromDate && approvedToDate) {
        const from = new Date(approvedFromDate);
        const to = new Date(approvedToDate);
        const approvedDays = Math.ceil((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        leaveUpdate.approvedDays = approvedDays;
        leaveUpdate.rejectedDays = leave.totalDays - approvedDays;
      }
    } else if (decision === "REJECT") {
      newStatus = "REJECTED";
      leaveUpdate.approvedDays = 0;
      leaveUpdate.rejectedDays = leave.totalDays;
    } else if (decision === "REQUEST_EXAMINATION") {
      newStatus = "EXAMINATION_REQUESTED";
      if (examinationRequest) {
        await db.insert(examinationRequestsTable).values({
          leaveId: id,
          examDate: new Date(examinationRequest.examDate),
          examTime: examinationRequest.examTime,
          location: examinationRequest.location,
          locationAr: examinationRequest.locationAr ?? null,
          purpose: examinationRequest.purpose,
          mustBringItems: examinationRequest.mustBringItems ?? [],
          noteToEmployee: examinationRequest.noteToEmployee ?? null,
        });
      }
    } else if (decision === "REQUEST_DOCUMENTS") {
      newStatus = "DOCS_REQUESTED";
    } else if (decision === "REFER_COMMITTEE") {
      newStatus = "UNDER_REVIEW";
    }

    leaveUpdate.status = newStatus;
    await db.update(sickLeavesTable).set(leaveUpdate).where(eq(sickLeavesTable.id, id));

    if (blacklistDoctor && leave.doctorId) {
      const [doctor] = await db.select().from(externalDoctorsTable).where(eq(externalDoctorsTable.id, leave.doctorId));
      if (doctor) {
        await db.insert(blacklistedEntitiesTable).values({
          entityType: "DOCTOR",
          entityId: doctor.id,
          entityName: doctor.nameEn,
          reason: blacklistDoctorReason ?? "Flagged by company doctor",
          blockedBy: user.id,
          isActive: true,
        });
      }
    }

    if (blacklistFacility && leave.facilityId) {
      const [facility] = await db.select().from(medicalFacilitiesTable).where(eq(medicalFacilitiesTable.id, leave.facilityId));
      if (facility) {
        await db.insert(blacklistedEntitiesTable).values({
          entityType: "FACILITY",
          entityId: facility.id,
          entityName: facility.nameEn,
          reason: blacklistFacilityReason ?? "Flagged by company doctor",
          blockedBy: user.id,
          isActive: true,
        });
        await db.update(medicalFacilitiesTable).set({ isBlocked: true, blockReason: blacklistFacilityReason ?? "Flagged" }).where(eq(medicalFacilitiesTable.id, facility.id));
      }
    }

    const notifType = newStatus === "APPROVED" || newStatus === "PARTIALLY_APPROVED" || newStatus === "REJECTED" ? "RESULT_SENT" : "LEAVE_REVIEWED";
    await db.insert(notificationsTable).values({
      employeeId: leave.employeeId,
      titleEn: "Decision on Your Sick Leave",
      titleAr: "قرار بشأن إجازتك المرضية",
      messageEn: `A decision has been made on your sick leave request (${leave.referenceNumber}): ${decision}`,
      messageAr: `تم اتخاذ قرار بشأن طلب إجازتك المرضية (${leave.referenceNumber}): ${decision}`,
      type: notifType,
      relatedLeaveId: id,
    });

    const fullLeave = await getLeaveWithRelations(id);
    res.json({ success: true, data: fullLeave });
  },
);

export default router;
