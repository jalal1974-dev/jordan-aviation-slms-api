import { Router } from "express";
import { db } from "@workspace/db";
import { uploadedDocumentsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { authenticateToken, type AuthenticatedRequest } from "../middlewares/auth";

const router = Router();

router.post("/documents", authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { leaveId, fileName, fileSize, fileType, fileUrl, documentType } = req.body;
    if (!leaveId || !fileName || !fileSize || !fileType || !fileUrl) {
      res.status(400).json({ error: "Missing required fields" });
      return;
    }
    const [doc] = await db.insert(uploadedDocumentsTable).values({ leaveId, fileName, fileSize, fileType, fileUrl, documentType: documentType || null }).returning();
    res.status(201).json(doc);
  } catch (error) {
    console.error("Error saving document:", error);
    res.status(500).json({ error: "Failed to save document" });
  }
});

router.get("/documents/:leaveId", authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { leaveId } = req.params;
    const docs = await db.select().from(uploadedDocumentsTable).where(eq(uploadedDocumentsTable.leaveId, leaveId)).orderBy(uploadedDocumentsTable.uploadedAt);
    res.json(docs);
  } catch (error) {
    console.error("Error fetching documents:", error);
    res.status(500).json({ error: "Failed to fetch documents" });
  }
});

router.delete("/documents/:id", authenticateToken, async (req: AuthenticatedRequest, res) => {
  try {
    const { id } = req.params;
    const [deleted] = await db.delete(uploadedDocumentsTable).where(eq(uploadedDocumentsTable.id, id)).returning();
    if (!deleted) { res.status(404).json({ error: "Document not found" }); return; }
    res.json({ message: "Document deleted", document: deleted });
  } catch (error) {
    console.error("Error deleting document:", error);
    res.status(500).json({ error: "Failed to delete document" });
  }
});

export default router;
