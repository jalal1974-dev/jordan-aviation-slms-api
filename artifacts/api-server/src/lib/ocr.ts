import Tesseract from "tesseract.js";
import sharp from "sharp";

export interface OcrResult {
  rawText: string;
  confidence: number;
  language: "ar" | "en";
  fields: {
    doctorName: string | null;
    facilityName: string | null;
    patientName: string | null;
    diagnosis: string | null;
    icdCode: string | null;
    startDate: string | null;
    endDate: string | null;
    durationDays: number | null;
    isHospitalized: boolean;
    stampDetected: boolean;
    signatureDetected: boolean;
  };
  fieldConfidences: Record<string, number>;
  processingTimeMs: number;
}

async function downloadImage(url: string): Promise<Buffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function preprocessImage(buf: Buffer): Promise<Buffer> {
  try {
    const meta = await sharp(buf).metadata();
    let pipe = sharp(buf);
    if (meta.width && meta.width < 1200) {
      pipe = pipe.resize({ width: 1500, fit: "inside", withoutEnlargement: false });
    }
    return await pipe.grayscale().normalize().sharpen({ sigma: 1.5 }).png().toBuffer();
  } catch {
    console.warn("[OCR] sharp preprocessing failed, using original");
    return buf;
  }
}

const P = {
  icd: /\b([A-Z]\d{2}(?:\.\d{1,4})?)\b/gi,
  dateFromAr: /(?:من تاريخ|بتاريخ|اعتبارا من|اعتباراً من)\s*[:.]?\s*(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/,
  dateToAr: /(?:إلى تاريخ|حتى تاريخ|لغاية|الى)\s*[:.]?\s*(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/,
  durationAr: /(\d+)\s*(?:يوم|أيام|ايام)/,
  durationEn: /(\d+)\s*(?:days?|working\s*days?)/i,
  doctorAr: /(?:الطبيب المعالج|الدكتور|الدكتوره|د\.)\s*[:.]?\s*([^\n\d]{3,40})/,
  doctorEn: /(?:Dr\.?|Doctor|Physician)\s*[:.]?\s*([A-Za-z\s.]{3,40})/i,
  facilityAr: /(?:مستشفى|مركز|عيادة)\s*([^\n]{3,50})/,
  facilityEn: /(?:Hospital|Clinic|Medical\s+Center)\s*[:.]?\s*([A-Za-z\s.]{3,50})/i,
  patientAr: /(?:اسم المريض|المريض|السيد|السيدة)\s*[:.]?\s*([^\n\d]{3,40})/,
  patientEn: /(?:Patient\s+Name|Patient|Name)\s*[:.]?\s*([A-Za-z\s.]{3,40})/i,
  diagnosisAr: /(?:التشخيص|تشخيص|الحالة المرضية)\s*[:.]?\s*([^\n]{3,100})/,
  diagnosisEn: /(?:Diagnosis|Medical\s+Condition|Assessment)\s*[:.]?\s*([^\n]{3,100})/i,
  hospitalAr: /(?:تنويم|إدخال|دخول|أقام في المستشفى)/,
  hospitalEn: /(?:hospitali[zs](?:ed|ation)|admitted|inpatient)/i,
  stampKw: /(?:ختم|طابع|stamp|seal|وزارة الصحة|نقابة الأطباء|Ministry of Health)/i,
  sigKw: /(?:توقيع|التوقيع|signature|signed)/i,
};

function toIso(d: string, m: string, y: string) {
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

function parseText(raw: string) {
  const t = raw.replace(/\s+/g, " ").trim();
  const fc: Record<string, number> = {};

  const icdMatches = t.match(P.icd)?.filter(c => "ABCDEFGHJKLMNOPQRSTUVWXYZ".includes(c[0].toUpperCase()));
  const icdCode = icdMatches?.[0]?.toUpperCase() ?? null;
  if (icdCode) fc.icdCode = 0.85;

  let startDate: string | null = null;
  let endDate: string | null = null;
  const fromAr = t.match(P.dateFromAr);
  const toAr = t.match(P.dateToAr);
  if (fromAr) { startDate = toIso(fromAr[1], fromAr[2], fromAr[3]); fc.startDate = 0.9; }
  if (toAr) { endDate = toIso(toAr[1], toAr[2], toAr[3]); fc.endDate = 0.9; }
  if (!startDate || !endDate) {
    const all: string[] = [];
    const re = /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/g;
    let m;
    while ((m = re.exec(t)) !== null) {
      const d = toIso(m[1], m[2], m[3]);
      if (!all.includes(d)) all.push(d);
    }
    all.sort();
    if (all.length >= 2) {
      startDate = startDate ?? all[0];
      endDate = endDate ?? all[all.length - 1];
      fc.startDate = fc.startDate ?? 0.6;
      fc.endDate = fc.endDate ?? 0.6;
    } else if (all.length === 1 && !startDate) {
      startDate = all[0];
      fc.startDate = 0.5;
    }
  }

  let durationDays: number | null = null;
  const durAr = t.match(P.durationAr);
  const durEn = t.match(P.durationEn);
  if (durAr) { durationDays = parseInt(durAr[1]); fc.durationDays = 0.85; }
  else if (durEn) { durationDays = parseInt(durEn[1]); fc.durationDays = 0.85; }
  else if (startDate && endDate) {
    const diff = Math.ceil((new Date(endDate).getTime() - new Date(startDate).getTime()) / 864e5) + 1;
    if (diff > 0 && diff < 365) { durationDays = diff; fc.durationDays = 0.7; }
  }

  const docAr = t.match(P.doctorAr);
  const docEn = t.match(P.doctorEn);
  const doctorName = docAr?.[1]?.trim() ?? docEn?.[1]?.trim() ?? null;
  if (doctorName) fc.doctorName = 0.75;

  const facAr = t.match(P.facilityAr);
  const facEn = t.match(P.facilityEn);
  const facilityName = facAr?.[0]?.trim() ?? facEn?.[0]?.trim() ?? null;
  if (facilityName) fc.facilityName = 0.75;

  const patAr = t.match(P.patientAr);
  const patEn = t.match(P.patientEn);
  const patientName = patAr?.[1]?.trim() ?? patEn?.[1]?.trim() ?? null;
  if (patientName) fc.patientName = 0.7;

  const diagAr = t.match(P.diagnosisAr);
  const diagEn = t.match(P.diagnosisEn);
  const diagnosis = diagAr?.[1]?.trim() ?? diagEn?.[1]?.trim() ?? null;
  if (diagnosis) fc.diagnosis = 0.7;

  const isHospitalized = P.hospitalAr.test(t) || P.hospitalEn.test(t);
  const stampDetected = P.stampKw.test(t);
  const signatureDetected = P.sigKw.test(t);

  return {
    fields: { doctorName, facilityName, patientName, diagnosis, icdCode, startDate, endDate, durationDays, isHospitalized, stampDetected, signatureDetected },
    fieldConfidences: fc,
  };
}

let ocrBusy = false;

export async function extractFromDocument(imageUrl: string): Promise<OcrResult> {
  if (ocrBusy) throw new Error("OCR is busy. Try again shortly.");
  ocrBusy = true;
  const t0 = Date.now();
  try {
    console.log("[OCR] Downloading:", imageUrl);
    const raw = await downloadImage(imageUrl);
    console.log("[OCR] Downloaded:", raw.length, "bytes");
    const processed = await preprocessImage(raw);
    console.log("[OCR] Preprocessed:", processed.length, "bytes");
    console.log("[OCR] Running Tesseract (ara+eng)...");
    const worker = await Tesseract.createWorker("ara+eng");
    const { data } = await worker.recognize(processed);
    await worker.terminate();
    console.log("[OCR] Done. Confidence:", data.confidence, "Text:", data.text.length, "chars");
    const parsed = parseText(data.text);
    const arChars = (data.text.match(/[\u0600-\u06FF]/g) || []).length;
    const enChars = (data.text.match(/[a-zA-Z]/g) || []).length;
    return {
      rawText: data.text,
      confidence: data.confidence,
      language: arChars > enChars ? "ar" : "en",
      ...parsed,
      processingTimeMs: Date.now() - t0,
    };
  } finally {
    ocrBusy = false;
  }
}
