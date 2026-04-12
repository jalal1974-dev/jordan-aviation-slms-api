export interface ScoreRule {
  rule: string;
  description: string;
  descriptionAr: string;
  points: number;
  maxPoints: number;
  status: "pass" | "warn" | "fail";
}

export interface AiAnalysis {
  complianceScore: number;
  complianceBreakdown: ScoreRule[];
  justifiabilityScore: number;
  justifiabilityBreakdown: ScoreRule[];
  riskScore: number;
  riskBreakdown: ScoreRule[];
  documentationScore: number;
  documentationBreakdown: ScoreRule[];
  overallScore: number;
  overallRisk: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  flags: string[];
  flagsAr: string[];
  recommendations: string[];
  recommendationsAr: string[];
  analyzedAt: string;
}

export interface AnalysisInput {
  leave: {
    totalDays: number;
    fromDate: string | Date;
    toDate: string | Date;
    icdCode: string | null;
    diagnosis: string | null;
    isHospitalized: boolean;
    employeeComment: string | null;
    createdAt: string | Date;
  };
  doctor: {
    rank: string;
    isBlocked: boolean;
    totalLeaves: number;
    flaggedLeaves: number;
  } | null;
  facility: {
    name: string;
    isBlocked: boolean;
    totalLeaves: number;
    flaggedLeaves: number;
  } | null;
  history: {
    totalLeavesThisYear: number;
    totalDaysThisYear: number;
    leavesLast90Days: number;
    previousLeaves: Array<{
      fromDate: string;
      toDate: string;
      status: string;
    }>;
  };
  docs: {
    count: number;
    ocrConfidence: number;
    stampDetected: boolean;
    signatureDetected: boolean;
  };
}

const ICD_DAYS: Record<string, [number, number]> = {
  J00: [1, 5], J01: [2, 7], J02: [1, 5], J03: [2, 7], J06: [1, 5],
  J09: [5, 14], J10: [5, 14], J11: [3, 10], J18: [7, 21], J20: [3, 10],
  K29: [1, 5], K52: [1, 5], K59: [1, 3], M54: [3, 14], M79: [1, 7],
  R50: [1, 5], R51: [1, 3], S93: [3, 14], T14: [3, 21], Z34: [1, 90],
};

const MAX_DAYS_GP = 3;
const MAX_DAYS_SPEC = 7;
const MAX_ANNUAL = 14;
const DEADLINE_H = 48;
const MAX_QUARTER = 4;

function pct(p: number, m: number) { return m > 0 ? Math.round((p / m) * 100) : 0; }

function scoreCompliance(d: AnalysisInput): { score: number; breakdown: ScoreRule[] } {
  const b: ScoreRule[] = [];
  const dur = d.leave.totalDays;
  const rank = d.doctor?.rank ?? "UNKNOWN";
  const isGP = rank === "GENERAL_PRACTITIONER" || rank === "GP";
  const maxD = isGP ? MAX_DAYS_GP : rank === "SPECIALIST" ? MAX_DAYS_SPEC : 30;
  const durOk = dur <= maxD;
  b.push({ rule: "DURATION_LIMIT", description: `Duration ${dur}d within ${maxD}d limit (${rank})`, descriptionAr: `المدة ${dur} يوم ضمن الحد ${maxD} يوم`, points: durOk ? 15 : 0, maxPoints: 15, status: durOk ? "pass" : "fail" });

  const proj = d.history.totalDaysThisYear + dur;
  const balOk = proj <= MAX_ANNUAL;
  b.push({ rule: "ANNUAL_BALANCE", description: `Projected ${proj}d / ${MAX_ANNUAL}d annual`, descriptionAr: `${proj} يوم من ${MAX_ANNUAL} سنوي`, points: balOk ? 15 : proj <= MAX_ANNUAL + 3 ? 7 : 0, maxPoints: 15, status: balOk ? "pass" : proj <= MAX_ANNUAL + 3 ? "warn" : "fail" });

  let timely = true;
  if (d.leave.createdAt && d.leave.fromDate) {
    const h = (new Date(d.leave.createdAt).getTime() - new Date(d.leave.fromDate).getTime()) / 36e5;
    timely = h <= DEADLINE_H;
  }
  b.push({ rule: "SUBMISSION_TIMING", description: `Within ${DEADLINE_H}h deadline`, descriptionAr: `خلال ${DEADLINE_H} ساعة`, points: timely ? 10 : 0, maxPoints: 10, status: timely ? "pass" : "fail" });

  const docOk = !d.doctor?.isBlocked;
  b.push({ rule: "DOCTOR_STATUS", description: "Doctor not blacklisted", descriptionAr: "الطبيب غير محظور", points: docOk ? 15 : 0, maxPoints: 15, status: docOk ? "pass" : "fail" });

  const hasIcd = !!d.leave.icdCode;
  b.push({ rule: "ICD_CODE", description: "ICD-10 code provided", descriptionAr: "رمز ICD-10 مُقدم", points: hasIcd ? 10 : 0, maxPoints: 10, status: hasIcd ? "pass" : "fail" });

  let overlap = false;
  const ls = new Date(d.leave.fromDate).getTime();
  const le = new Date(d.leave.toDate).getTime();
  for (const p of d.history.previousLeaves) {
    if (p.status === "REJECTED") continue;
    if (ls <= new Date(p.toDate).getTime() && le >= new Date(p.fromDate).getTime()) { overlap = true; break; }
  }
  b.push({ rule: "NO_OVERLAP", description: "No overlap with existing leaves", descriptionAr: "لا تداخل مع إجازات سابقة", points: overlap ? 0 : 15, maxPoints: 15, status: overlap ? "fail" : "pass" });

  const qOk = d.history.leavesLast90Days < MAX_QUARTER;
  b.push({ rule: "QUARTERLY_FREQ", description: `${d.history.leavesLast90Days} in 90d (max ${MAX_QUARTER})`, descriptionAr: `${d.history.leavesLast90Days} في 90 يوم`, points: qOk ? 10 : 5, maxPoints: 10, status: qOk ? "pass" : "warn" });

  const hasDiag = !!d.leave.diagnosis;
  b.push({ rule: "DIAGNOSIS", description: "Diagnosis provided", descriptionAr: "التشخيص مُقدم", points: hasDiag ? 10 : 3, maxPoints: 10, status: hasDiag ? "pass" : "warn" });

  const pts = b.reduce((s, r) => s + r.points, 0);
  const mx = b.reduce((s, r) => s + r.maxPoints, 0);
  return { score: pct(pts, mx), breakdown: b };
}

function scoreJustifiability(d: AnalysisInput): { score: number; breakdown: ScoreRule[] } {
  const b: ScoreRule[] = [];
  let durMatch = true;
  if (d.leave.icdCode) {
    const prefix = d.leave.icdCode.replace(/\..+$/, "");
    const range = ICD_DAYS[prefix];
    if (range) durMatch = d.leave.totalDays >= range[0] && d.leave.totalDays <= range[1];
  }
  b.push({ rule: "DURATION_VS_DIAG", description: "Duration matches diagnosis", descriptionAr: "المدة تتناسب مع التشخيص", points: durMatch ? 30 : 10, maxPoints: 30, status: durMatch ? "pass" : "warn" });

  let specOk = true;
  if (d.doctor && d.leave.icdCode) {
    const isGP = d.doctor.rank === "GENERAL_PRACTITIONER" || d.doctor.rank === "GP";
    if (isGP && "STCIGO".includes(d.leave.icdCode[0]) && d.leave.totalDays > 3) specOk = false;
  }
  b.push({ rule: "DOCTOR_SPEC", description: "Doctor specialization appropriate", descriptionAr: "تخصص الطبيب مناسب", points: specOk ? 25 : 10, maxPoints: 25, status: specOk ? "pass" : "warn" });

  let hospOk = true;
  if (d.leave.isHospitalized && d.leave.totalDays < 2) hospOk = false;
  if (!d.leave.isHospitalized && d.leave.totalDays > 14) hospOk = false;
  b.push({ rule: "HOSP_CONSISTENCY", description: "Hospitalization consistent", descriptionAr: "التنويم متسق مع المدة", points: hospOk ? 25 : 10, maxPoints: 25, status: hospOk ? "pass" : "warn" });

  const hasNarr = !!d.leave.employeeComment && d.leave.employeeComment.length > 20;
  b.push({ rule: "NARRATIVE", description: "Medical context provided", descriptionAr: "سياق طبي كافٍ", points: hasNarr ? 20 : 10, maxPoints: 20, status: hasNarr ? "pass" : "warn" });

  const pts = b.reduce((s, r) => s + r.points, 0);
  const mx = b.reduce((s, r) => s + r.maxPoints, 0);
  return { score: pct(pts, mx), breakdown: b };
}

function scoreRisk(d: AnalysisInput): { score: number; breakdown: ScoreRule[] } {
  const b: ScoreRule[] = [];
  let risk = 0;

  const f = d.history.totalLeavesThisYear;
  const fR = f >= 6 ? 20 : f >= 4 ? 15 : f >= 3 ? 8 : 0;
  risk += fR;
  b.push({ rule: "FREQUENCY", description: `${f} leaves this year`, descriptionAr: `${f} إجازات هذا العام`, points: fR, maxPoints: 20, status: fR >= 15 ? "fail" : fR >= 8 ? "warn" : "pass" });

  const sd = new Date(d.leave.fromDate).getDay();
  const ed = new Date(d.leave.toDate).getDay();
  const wkAdj = sd === 0 || sd === 6 || ed === 4 || ed === 5;
  const wR = wkAdj ? 10 : 0;
  risk += wR;
  b.push({ rule: "WEEKEND", description: wkAdj ? "Adjacent to weekend" : "Not near weekend", descriptionAr: wkAdj ? "ملاصقة لعطلة الأسبوع" : "غير ملاصقة للعطلة", points: wR, maxPoints: 15, status: wR > 0 ? "warn" : "pass" });

  let facR = 0;
  if (d.facility) {
    if (d.facility.isBlocked) facR = 20;
    else if (d.facility.totalLeaves > 0) {
      const rate = d.facility.flaggedLeaves / d.facility.totalLeaves;
      facR = rate > 0.3 ? 15 : rate > 0.15 ? 8 : 0;
    }
  }
  risk += facR;
  b.push({ rule: "FACILITY_TRUST", description: d.facility ? (d.facility.isBlocked ? "BLOCKED facility" : `Flag rate: ${d.facility.totalLeaves > 0 ? Math.round((d.facility.flaggedLeaves / d.facility.totalLeaves) * 100) : 0}%`) : "No facility", descriptionAr: d.facility ? (d.facility.isBlocked ? "منشأة محظورة" : "منشأة نشطة") : "لا منشأة", points: facR, maxPoints: 20, status: facR >= 15 ? "fail" : facR >= 8 ? "warn" : "pass" });

  let docR = 0;
  if (d.doctor) {
    if (d.doctor.isBlocked) docR = 20;
    else if (d.doctor.totalLeaves > 0) {
      const rate = d.doctor.flaggedLeaves / d.doctor.totalLeaves;
      docR = rate > 0.3 ? 15 : rate > 0.15 ? 8 : 0;
    }
  }
  risk += docR;
  b.push({ rule: "DOCTOR_TRUST", description: d.doctor ? (d.doctor.isBlocked ? "BLOCKED doctor" : `Flag rate: ${d.doctor.totalLeaves > 0 ? Math.round((d.doctor.flaggedLeaves / d.doctor.totalLeaves) * 100) : 0}%`) : "No doctor", descriptionAr: d.doctor ? (d.doctor.isBlocked ? "طبيب محظور" : "طبيب نشط") : "لا طبيب", points: docR, maxPoints: 20, status: docR >= 15 ? "fail" : docR >= 8 ? "warn" : "pass" });

  const usedPct = (d.history.totalDaysThisYear / MAX_ANNUAL) * 100;
  const balR = usedPct >= 90 ? 15 : usedPct >= 70 ? 8 : 0;
  risk += balR;
  b.push({ rule: "BALANCE", description: `${Math.round(usedPct)}% balance used`, descriptionAr: `${Math.round(usedPct)}% من الرصيد مستخدم`, points: balR, maxPoints: 15, status: balR >= 15 ? "fail" : balR >= 8 ? "warn" : "pass" });

  const sorted = [...d.history.previousLeaves].filter(p => p.status !== "REJECTED").sort((a, bb) => new Date(bb.toDate).getTime() - new Date(a.toDate).getTime());
  let proxR = 0;
  if (sorted.length > 0) {
    const gap = Math.ceil((new Date(d.leave.fromDate).getTime() - new Date(sorted[0].toDate).getTime()) / 864e5);
    if (gap >= 0 && gap < 3) proxR = 15;
    else if (gap < 7) proxR = 5;
  }
  risk += proxR;
  b.push({ rule: "PROXIMITY", description: "Gap to previous leave", descriptionAr: "الفجوة مع الإجازة السابقة", points: proxR, maxPoints: 15, status: proxR >= 15 ? "fail" : proxR >= 5 ? "warn" : "pass" });

  return { score: Math.min(risk, 100), breakdown: b };
}

function scoreDocumentation(d: AnalysisInput): { score: number; breakdown: ScoreRule[] } {
  const b: ScoreRule[] = [];

  b.push({ rule: "DOC_UPLOADED", description: `${d.docs.count} document(s)`, descriptionAr: `${d.docs.count} مستند(ات)`, points: d.docs.count > 0 ? 30 : 0, maxPoints: 30, status: d.docs.count > 0 ? "pass" : "fail" });

  const conf = d.docs.ocrConfidence;
  const readPts = d.docs.count === 0 ? 0 : conf >= 70 ? 20 : conf >= 50 ? 15 : conf >= 30 ? 8 : 5;
  b.push({ rule: "READABILITY", description: `OCR confidence: ${conf.toFixed(0)}%`, descriptionAr: `دقة القراءة: ${conf.toFixed(0)}%`, points: readPts, maxPoints: 20, status: readPts >= 15 ? "pass" : readPts >= 8 ? "warn" : "fail" });

  b.push({ rule: "STAMP", description: d.docs.stampDetected ? "Stamp detected" : "No stamp detected", descriptionAr: d.docs.stampDetected ? "تم الكشف عن ختم" : "لم يُكشف عن ختم", points: d.docs.stampDetected ? 25 : 5, maxPoints: 25, status: d.docs.stampDetected ? "pass" : "warn" });

  b.push({ rule: "SIGNATURE", description: d.docs.signatureDetected ? "Signature detected" : "No signature", descriptionAr: d.docs.signatureDetected ? "توقيع موجود" : "لا توقيع", points: d.docs.signatureDetected ? 25 : 5, maxPoints: 25, status: d.docs.signatureDetected ? "pass" : "warn" });

  const pts = b.reduce((s, r) => s + r.points, 0);
  const mx = b.reduce((s, r) => s + r.maxPoints, 0);
  return { score: pct(pts, mx), breakdown: b };
}

export function analyzeLeave(input: AnalysisInput): AiAnalysis {
  const comp = scoreCompliance(input);
  const just = scoreJustifiability(input);
  const risk = scoreRisk(input);
  const docs = scoreDocumentation(input);

  const overall = Math.round((comp.score + just.score + (100 - risk.score) + docs.score) / 4);
  const overallRisk: AiAnalysis["overallRisk"] = risk.score >= 70 ? "CRITICAL" : risk.score >= 50 ? "HIGH" : risk.score >= 25 ? "MEDIUM" : "LOW";

  const flags: string[] = [];
  const flagsAr: string[] = [];
  const recommendations: string[] = [];
  const recommendationsAr: string[] = [];

  for (const r of [...comp.breakdown, ...just.breakdown, ...docs.breakdown]) {
    if (r.status === "fail") {
      flags.push(`FAIL: ${r.description}`);
      flagsAr.push(`فشل: ${r.descriptionAr}`);
    }
  }
  for (const r of risk.breakdown) {
    if (r.status === "fail") {
      flags.push(`HIGH RISK: ${r.description}`);
      flagsAr.push(`خطر عالٍ: ${r.descriptionAr}`);
    } else if (r.status === "warn") {
      flags.push(`WARNING: ${r.description}`);
      flagsAr.push(`تحذير: ${r.descriptionAr}`);
    }
  }

  if (risk.score >= 50) {
    recommendations.push("Consider requesting a medical examination");
    recommendationsAr.push("يُنصح بطلب فحص طبي");
  }
  if (comp.score < 60) {
    recommendations.push("Multiple compliance issues detected — review carefully");
    recommendationsAr.push("تم الكشف عن مشاكل امتثال متعددة — يرجى المراجعة بعناية");
  }
  if (docs.score < 50) {
    recommendations.push("Request additional documentation from employee");
    recommendationsAr.push("اطلب مستندات إضافية من الموظف");
  }
  if (flags.length === 0) {
    recommendations.push("Leave appears compliant — standard review recommended");
    recommendationsAr.push("الإجازة تبدو متوافقة — مراجعة عادية مُوصى بها");
  }

  return {
    complianceScore: comp.score,
    complianceBreakdown: comp.breakdown,
    justifiabilityScore: just.score,
    justifiabilityBreakdown: just.breakdown,
    riskScore: risk.score,
    riskBreakdown: risk.breakdown,
    documentationScore: docs.score,
    documentationBreakdown: docs.breakdown,
    overallScore: overall,
    overallRisk,
    flags,
    flagsAr,
    recommendations,
    recommendationsAr,
    analyzedAt: new Date().toISOString(),
  };
}
