import { Router } from "express";
import {
  db,
  sickLeavesTable,
  uploadedDocumentsTable,
  externalDoctorsTable,
  medicalFacilitiesTable,
} from "@workspace/db";
import { eq, and, gte, count, sql } from "drizzle-orm";
import { authenticateToken, type AuthenticatedRequest } from "../middlewares/auth";
import { extractFromDocument } from "../lib/ocr";
import { analyzeLeave, type AnalysisInput } from "../lib/ai";

const router = Router();

// POST /api/ocr/extract — Run OCR on a document image
router.post("/ocr/extract", authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { imageUrl, documentId } = req.body;
    if (!imageUrl) {
      res.status(400).json({ success: false, message: "imageUrl is required" });
      return;
    }

    const result = await extractFromDocument(imageUrl);

    // If documentId provided, update the document record with OCR results
    if (documentId) {
      await db.update(uploadedDocumentsTable).set({
        extractedText: result.rawText,
        aiConfidence: result.confidence,
        hasStamp: result.fields.stampDetected,
        hasDoctorSignature: result.fields.signatureDetected,
      }).where(eq(uploadedDocumentsTable.id, documentId));
    }

    res.json({ success: true, data: result });
  } catch (error: any) {
    console.error("[OCR] Error:", error);
    res.status(500).json({ success: false, message: error.message || "OCR processing failed" });
  }
});

// POST /api/ai/analyze — Run AI analysis on a sick leave
router.post("/ai/analyze", authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { leaveId } = req.body;
    if (!leaveId) {
      res.status(400).json({ success: false, message: "leaveId is required" });
      return;
    }

    const [leave] = await db.select().from(sickLeavesTable).where(eq(sickLeavesTable.id, leaveId));
    if (!leave) {
      res.status(404).json({ success: false, message: "Leave not found" });
      return;
    }

    // Get doctor info
    let doctorInfo: AnalysisInput["doctor"] = null;
    if (leave.doctorId) {
      const [doc] = await db.select().from(externalDoctorsTable).where(eq(externalDoctorsTable.id, leave.doctorId));
      if (doc) {
        const [leavesCount] = await db.select({ c: count() }).from(sickLeavesTable).where(eq(sickLeavesTable.doctorId, doc.id));
        doctorInfo = {
          rank: doc.rank,
          isBlocked: doc.isBlocked,
          totalLeaves: leavesCount.c,
          flaggedLeaves: 0,
        };
      }
    }

    // Get facility info
    let facilityInfo: AnalysisInput["facility"] = null;
    if (leave.facilityId) {
      const [fac] = await db.select().from(medicalFacilitiesTable).where(eq(medicalFacilitiesTable.id, leave.facilityId));
      if (fac) {
        const [leavesCount] = await db.select({ c: count() }).from(sickLeavesTable).where(eq(sickLeavesTable.facilityId, fac.id));
        facilityInfo = {
          name: fac.nameEn,
          isBlocked: fac.isBlocked,
          totalLeaves: leavesCount.c,
          flaggedLeaves: 0,
        };
      }
    }

    // Get employee history
    const yearStart = new Date(new Date().getFullYear(), 0, 1);
    const ninetyDaysAgo = new Date(Date.now() - 90 * 864e5);

    const yearLeaves = await db.select().from(sickLeavesTable).where(
      and(eq(sickLeavesTable.employeeId, leave.employeeId), gte(sickLeavesTable.fromDate, yearStart))
    );
    const last90 = yearLeaves.filter(l => new Date(l.fromDate) >= ninetyDaysAgo);
    const prevLeaves = yearLeaves.filter(l => l.id !== leaveId).map(l => ({
      fromDate: new Date(l.fromDate).toISOString(),
      toDate: new Date(l.toDate).toISOString(),
      status: l.status,
    }));

    const totalDaysThisYear = yearLeaves.filter(l => l.id !== leaveId && l.status !== "REJECTED").reduce((s, l) => s + l.totalDays, 0);

    // Get document info
    const docs = await db.select().from(uploadedDocumentsTable).where(eq(uploadedDocumentsTable.leaveId, leaveId));
    const bestDoc = docs.sort((a, b) => (b.aiConfidence ?? 0) - (a.aiConfidence ?? 0))[0];

    const input: AnalysisInput = {
      leave: {
        totalDays: leave.totalDays,
        fromDate: leave.fromDate,
        toDate: leave.toDate,
        icdCode: leave.icdCode,
        diagnosis: leave.diagnosis,
        isHospitalized: leave.isHospitalized,
        employeeComment: leave.employeeComment,
        createdAt: leave.createdAt,
      },
      doctor: doctorInfo,
      facility: facilityInfo,
      history: {
        totalLeavesThisYear: yearLeaves.filter(l => l.id !== leaveId).length,
        totalDaysThisYear,
        leavesLast90Days: last90.filter(l => l.id !== leaveId).length,
        previousLeaves: prevLeaves,
      },
      docs: {
        count: docs.length,
        ocrConfidence: bestDoc?.aiConfidence ?? 0,
        stampDetected: docs.some(d => d.hasStamp),
        signatureDetected: docs.some(d => d.hasDoctorSignature),
      },
    };

    const analysis = analyzeLeave(input);

    // Save to sick_leaves.aiAnalysis
    await db.update(sickLeavesTable).set({
      aiAnalysis: analysis,
    }).where(eq(sickLeavesTable.id, leaveId));

    res.json({ success: true, data: analysis });
  } catch (error: any) {
    console.error("[AI] Error:", error);
    res.status(500).json({ success: false, message: error.message || "AI analysis failed" });
  }
});

export default router;
