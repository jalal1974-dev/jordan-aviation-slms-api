import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import employeesRouter from "./employees";
import leavesRouter from "./leaves";
import facilitiesRouter from "./facilities";
import doctorsRouter from "./doctors";
import circularsRouter from "./circulars";
import penaltiesRouter from "./penalties";
import notificationsRouter from "./notifications";
import reportsRouter from "./reports";
import documentsRouter from "./documents";
import ocrRouter from "./ocr";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(employeesRouter);
router.use(leavesRouter);
router.use(facilitiesRouter);
router.use(doctorsRouter);
router.use(circularsRouter);
router.use(penaltiesRouter);
router.use(notificationsRouter);
router.use(reportsRouter);
router.use(documentsRouter);
router.use(ocrRouter);

export default router;
