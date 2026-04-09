import { db, departmentsTable, employeesTable, medicalFacilitiesTable, externalDoctorsTable, sickLeavesTable, doctorDecisionsTable, examinationRequestsTable, employeeViolationsTable, circularsTable, notificationsTable } from "@workspace/db";
import bcrypt from "bcryptjs";
import { logger } from "../lib/logger";

async function seed() {
  logger.info("Starting seed...");

  await db.delete(notificationsTable);
  await db.delete(employeeViolationsTable);
  await db.delete(examinationRequestsTable);
  await db.delete(doctorDecisionsTable);
  await db.delete(sickLeavesTable);
  await db.delete(circularsTable);
  await db.delete(externalDoctorsTable);
  await db.delete(medicalFacilitiesTable);
  await db.delete(employeesTable);
  await db.delete(departmentsTable);

  logger.info("Cleared existing data");

  const departments = await db.insert(departmentsTable).values([
    { nameEn: "Flight Operations", nameAr: "عمليات الطيران", code: "FO" },
    { nameEn: "Cabin Crew", nameAr: "طاقم الضيافة", code: "CC" },
    { nameEn: "Engineering & Maintenance", nameAr: "الهندسة والصيانة", code: "EM" },
    { nameEn: "Ground Operations", nameAr: "العمليات الأرضية", code: "GO" },
    { nameEn: "Customer Service", nameAr: "خدمة العملاء", code: "CS" },
    { nameEn: "Finance", nameAr: "المالية", code: "FN" },
    { nameEn: "Human Resources", nameAr: "الموارد البشرية", code: "HR" },
    { nameEn: "IT Department", nameAr: "تكنولوجيا المعلومات", code: "IT" },
    { nameEn: "Safety & Quality", nameAr: "السلامة والجودة", code: "SQ" },
    { nameEn: "Commercial", nameAr: "التجاري", code: "CM" },
  ]).returning();

  logger.info("Created departments");

  const deptMap: Record<string, string> = {};
  departments.forEach((d) => { deptMap[d.code] = d.id; });

  const hashedPassword = await bcrypt.hash("Test1234", 10);

  const employees = await db.insert(employeesTable).values([
    { nameEn: "Ahmed Al-Ahmad", nameAr: "أحمد الأحمد", email: "employee@jordanaviation.jo", password: hashedPassword, employeeNumber: "JA-1001", role: "EMPLOYEE", departmentId: deptMap["FO"]!, title: "Pilot", titleAr: "طيار" },
    { nameEn: "Fatima Al-Hassan", nameAr: "فاطمة الحسن", email: "fatima@jordanaviation.jo", password: hashedPassword, employeeNumber: "JA-1002", role: "EMPLOYEE", departmentId: deptMap["CC"]!, title: "Cabin Crew Member", titleAr: "مضيفة طيران" },
    { nameEn: "Omar Al-Rashid", nameAr: "عمر الراشد", email: "omar@jordanaviation.jo", password: hashedPassword, employeeNumber: "JA-1003", role: "EMPLOYEE", departmentId: deptMap["EM"]!, title: "Aircraft Engineer", titleAr: "مهندس طيران" },
    { nameEn: "Sara Al-Momani", nameAr: "سارة المعاني", email: "sara@jordanaviation.jo", password: hashedPassword, employeeNumber: "JA-1004", role: "EMPLOYEE", departmentId: deptMap["CS"]!, title: "Customer Service Agent", titleAr: "موظفة خدمة عملاء" },
    { nameEn: "Mohammad Al-Khatib", nameAr: "محمد الخطيب", email: "mohammad@jordanaviation.jo", password: hashedPassword, employeeNumber: "JA-1005", role: "EMPLOYEE", departmentId: deptMap["GO"]!, title: "Ground Operations Officer", titleAr: "موظف عمليات أرضية" },
    { nameEn: "Dr. Jalal Al-Khashman", nameAr: "د. جلال الخشمان", email: "doctor@jordanaviation.jo", password: hashedPassword, employeeNumber: "JA-2001", role: "COMPANY_DOCTOR", departmentId: deptMap["HR"]!, title: "Company Doctor", titleAr: "طبيب الشركة" },
    { nameEn: "Rania Qasim", nameAr: "رانيا قاسم", email: "admin@jordanaviation.jo", password: hashedPassword, employeeNumber: "JA-3001", role: "HR_MANAGER", departmentId: deptMap["HR"]!, title: "HR Manager", titleAr: "مدير الموارد البشرية" },
    { nameEn: "Layla Al-Nabulsi", nameAr: "ليلى النابلسي", email: "layla@jordanaviation.jo", password: hashedPassword, employeeNumber: "JA-3002", role: "HR_OFFICER", departmentId: deptMap["HR"]!, title: "HR Officer", titleAr: "موظفة موارد بشرية" },
  ]).returning();

  logger.info("Created employees");

  const empMap: Record<string, string> = {};
  employees.forEach((e) => { empMap[e.employeeNumber] = e.id; });

  const facilities = await db.insert(medicalFacilitiesTable).values([
    { nameEn: "Al-Khalidi Hospital", nameAr: "مستشفى الخالدي", type: "PRIVATE_HOSPITAL", trustScore: 0.88, city: "Amman" },
    { nameEn: "Jordan Hospital", nameAr: "مستشفى الأردن", type: "PRIVATE_HOSPITAL", trustScore: 0.90, city: "Amman" },
    { nameEn: "King Hussein Medical Center", nameAr: "المركز الطبي الملكي", type: "MILITARY_HOSPITAL", trustScore: 0.95, city: "Amman" },
    { nameEn: "Islamic Hospital", nameAr: "المستشفى الإسلامي", type: "PRIVATE_HOSPITAL", trustScore: 0.82, city: "Amman" },
    { nameEn: "Quick Care 24h Center", nameAr: "مركز الرعاية السريعة 24 ساعة", type: "PRIVATE_24H_CENTER", trustScore: 0.35, isBlocked: true, blockReason: "Repeated fraudulent certificates", city: "Amman" },
    { nameEn: "Night Care Center", nameAr: "مركز الرعاية الليلية", type: "PRIVATE_24H_CENTER", trustScore: 0.25, isBlocked: true, blockReason: "Multiple tampered documents detected", city: "Amman" },
    { nameEn: "Al-Bashir Government Hospital", nameAr: "مستشفى البشير الحكومي", type: "GOVERNMENT_HOSPITAL", trustScore: 0.85, city: "Amman" },
    { nameEn: "University of Jordan Hospital", nameAr: "مستشفى الجامعة الأردنية", type: "UNIVERSITY_HOSPITAL", trustScore: 0.91, city: "Amman" },
  ]).returning();

  logger.info("Created facilities");

  const facilMap: Record<string, string> = {};
  facilities.forEach((f) => { facilMap[f.nameEn] = f.id; });

  const doctors = await db.insert(externalDoctorsTable).values([
    { nameEn: "Dr. Khaled Mansour", nameAr: "د. خالد منصور", rank: "GP", trustScore: 0.85, facilityId: facilMap["Al-Khalidi Hospital"] },
    { nameEn: "Dr. Nadia Jabari", nameAr: "د. نادية جبري", rank: "SPECIALIST", trustScore: 0.92, facilityId: facilMap["Jordan Hospital"] },
    { nameEn: "Dr. Tariq Haddad", nameAr: "د. طارق حداد", rank: "CONSULTANT", trustScore: 0.95, facilityId: facilMap["King Hussein Medical Center"] },
    { nameEn: "Dr. Lina Sawafta", nameAr: "د. لينا صوافطة", rank: "GP", trustScore: 0.45, facilityId: facilMap["Quick Care 24h Center"] },
    { nameEn: "Dr. Fadi Obeidat", nameAr: "د. فادي عبيدات", rank: "RESIDENT", trustScore: 0.30, facilityId: facilMap["Night Care Center"] },
    { nameEn: "Dr. Reem Ababneh", nameAr: "د. ريم أبابنه", rank: "SPECIALIST", trustScore: 0.78, facilityId: facilMap["Islamic Hospital"] },
  ]).returning();

  logger.info("Created doctors");

  const docMap: Record<string, string> = {};
  doctors.forEach((d) => { docMap[d.nameEn] = d.id; });

  const ahmed = empMap["JA-1001"]!;
  const fatima = empMap["JA-1002"]!;
  const omar = empMap["JA-1003"]!;
  const sara = empMap["JA-1004"]!;
  const mohammad = empMap["JA-1005"]!;
  const doctorJalal = empMap["JA-2001"]!;

  const now = new Date();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000);

  const leaves = await db.insert(sickLeavesTable).values([
    {
      referenceNumber: "SL-2024-0001",
      employeeId: ahmed,
      doctorId: docMap["Dr. Khaled Mansour"],
      facilityId: facilMap["Al-Khalidi Hospital"],
      fromDate: daysAgo(30),
      toDate: daysAgo(28),
      totalDays: 3,
      approvedDays: 3,
      rejectedDays: 0,
      status: "APPROVED",
      symptoms: "Fever, runny nose, fatigue",
      diagnosis: "Influenza",
      decidedAt: daysAgo(25),
    },
    {
      referenceNumber: "SL-2024-0002",
      employeeId: ahmed,
      doctorId: docMap["Dr. Lina Sawafta"],
      facilityId: facilMap["Quick Care 24h Center"],
      fromDate: daysAgo(20),
      toDate: daysAgo(19),
      totalDays: 2,
      approvedDays: 0,
      rejectedDays: 2,
      status: "REJECTED",
      symptoms: "Back pain",
      diagnosis: "Lumbar sprain",
      decidedAt: daysAgo(18),
    },
    {
      referenceNumber: "SL-2024-0003",
      employeeId: ahmed,
      fromDate: now,
      toDate: now,
      totalDays: 1,
      status: "SUBMITTED",
      symptoms: "Headache and dizziness",
    },
    {
      referenceNumber: "SL-2024-0004",
      employeeId: fatima,
      doctorId: docMap["Dr. Nadia Jabari"],
      facilityId: facilMap["Jordan Hospital"],
      fromDate: daysAgo(10),
      toDate: daysAgo(7),
      totalDays: 4,
      status: "UNDER_REVIEW",
      symptoms: "Cough, shortness of breath",
      diagnosis: "Respiratory infection",
      reviewedAt: daysAgo(8),
    },
    {
      referenceNumber: "SL-2024-0005",
      employeeId: fatima,
      doctorId: docMap["Dr. Tariq Haddad"],
      facilityId: facilMap["King Hussein Medical Center"],
      fromDate: daysAgo(60),
      toDate: daysAgo(59),
      totalDays: 2,
      approvedDays: 2,
      rejectedDays: 0,
      status: "APPROVED",
      symptoms: "Post-surgery recovery",
      diagnosis: "Surgery follow-up",
      isHospitalized: true,
      decidedAt: daysAgo(55),
    },
    {
      referenceNumber: "SL-2024-0006",
      employeeId: omar,
      doctorId: docMap["Dr. Reem Ababneh"],
      facilityId: facilMap["Islamic Hospital"],
      fromDate: daysAgo(15),
      toDate: daysAgo(11),
      totalDays: 5,
      approvedDays: 3,
      rejectedDays: 2,
      status: "PARTIALLY_APPROVED",
      symptoms: "Knee pain, difficulty walking",
      diagnosis: "Knee injury",
      decidedAt: daysAgo(12),
    },
    {
      referenceNumber: "SL-2024-0007",
      employeeId: omar,
      doctorId: docMap["Dr. Khaled Mansour"],
      facilityId: facilMap["Al-Khalidi Hospital"],
      fromDate: daysAgo(5),
      toDate: daysAgo(3),
      totalDays: 3,
      status: "DOCS_REQUESTED",
      symptoms: "Stomach pain, vomiting",
      reviewedAt: daysAgo(4),
    },
    {
      referenceNumber: "SL-2024-0008",
      employeeId: sara,
      doctorId: docMap["Dr. Fadi Obeidat"],
      facilityId: facilMap["Night Care Center"],
      fromDate: daysAgo(3),
      toDate: daysAgo(0.8),
      totalDays: 7,
      status: "EXAMINATION_REQUESTED",
      symptoms: "Chronic back pain",
      isChronicDisease: true,
      reviewedAt: daysAgo(2),
    },
    {
      referenceNumber: "SL-2024-0009",
      employeeId: sara,
      doctorId: docMap["Dr. Nadia Jabari"],
      facilityId: facilMap["Jordan Hospital"],
      fromDate: daysAgo(2),
      toDate: daysAgo(1),
      totalDays: 2,
      status: "PROCESSING",
      symptoms: "Severe migraine",
      reviewedAt: daysAgo(1),
    },
    {
      referenceNumber: "SL-2024-0010",
      employeeId: mohammad,
      doctorId: docMap["Dr. Tariq Haddad"],
      facilityId: facilMap["King Hussein Medical Center"],
      fromDate: daysAgo(45),
      toDate: daysAgo(45),
      totalDays: 1,
      approvedDays: 1,
      rejectedDays: 0,
      status: "APPROVED",
      symptoms: "Dental pain",
      diagnosis: "Dental procedure",
      decidedAt: daysAgo(40),
    },
  ]).returning();

  logger.info("Created sick leaves");

  const leaveMap: Record<string, string> = {};
  leaves.forEach((l) => { leaveMap[l.referenceNumber] = l.id; });

  await db.insert(doctorDecisionsTable).values([
    {
      leaveId: leaveMap["SL-2024-0001"]!,
      decision: "APPROVE_ALL",
      medicalAssessment: "Patient presented with clear flu symptoms. Certificate from trusted facility.",
      isMedicallyJustified: "YES",
      decidedBy: doctorJalal,
      decidedAt: daysAgo(25),
    },
    {
      leaveId: leaveMap["SL-2024-0002"]!,
      decision: "REJECT",
      medicalAssessment: "Certificate from blocked facility. Document appears tampered.",
      isMedicallyJustified: "NO",
      rejectionReasons: ["Blocked facility", "Tampered document", "Insufficient medical evidence"],
      decidedBy: doctorJalal,
      decidedAt: daysAgo(18),
    },
    {
      leaveId: leaveMap["SL-2024-0005"]!,
      decision: "APPROVE_ALL",
      medicalAssessment: "Post-surgical recovery leave is medically justified. King Hussein Medical documentation is reliable.",
      isMedicallyJustified: "YES",
      decidedBy: doctorJalal,
      decidedAt: daysAgo(55),
    },
    {
      leaveId: leaveMap["SL-2024-0006"]!,
      decision: "APPROVE_PARTIAL",
      medicalAssessment: "Knee injury confirmed but 5 days seems excessive. Approving 3 days.",
      isMedicallyJustified: "PARTIAL",
      approvedFromDate: daysAgo(15),
      approvedToDate: daysAgo(13),
      decidedBy: doctorJalal,
      decidedAt: daysAgo(12),
    },
  ]);

  await db.insert(examinationRequestsTable).values({
    leaveId: leaveMap["SL-2024-0008"]!,
    examDate: new Date(now.getTime() + 2 * 86400000),
    examTime: "10:00 AM",
    location: "Jordan Aviation Medical Center, Airport Road",
    locationAr: "المركز الطبي للطيران الأردني، طريق المطار",
    purpose: "Verify chronic back pain claim from Night Care Center",
    mustBringItems: ["National ID", "Previous X-ray reports", "Prescription history"],
    noteToEmployee: "Please arrive 15 minutes early",
  });

  await db.insert(employeeViolationsTable).values({
    employeeId: ahmed,
    leaveId: leaveMap["SL-2024-0002"]!,
    violationType: "FIRST_VIOLATION",
    violationNumber: 1,
    penaltyDescriptionEn: "Written warning issued for submitting sick leave certificate from a blocked medical facility",
    penaltyDescriptionAr: "إنذار كتابي لتقديم شهادة مرضية من منشأة طبية محظورة",
    salaryDeductionDays: 0,
    unpaidDays: 0,
    appliedBy: empMap["JA-3001"],
  });

  await db.insert(circularsTable).values([
    {
      titleEn: "Updated Sick Leave Policy 2024",
      titleAr: "سياسة الإجازة المرضية المحدّثة 2024",
      contentEn: "Dear employees, please be informed that the sick leave policy has been updated. All sick leave requests must be submitted within 48 hours of the first day of absence.",
      contentAr: "عزيزي الموظفين، يرجى العلم بأنه تم تحديث سياسة الإجازة المرضية. يجب تقديم جميع طلبات الإجازة المرضية في غضون 48 ساعة من اليوم الأول للغياب.",
      type: "policy",
      createdBy: empMap["JA-3001"],
    },
    {
      titleEn: "Blacklisted Medical Facilities Notice",
      titleAr: "إشعار المنشآت الطبية المدرجة في القائمة السوداء",
      contentEn: "The following medical facilities have been blacklisted due to fraudulent documentation: Quick Care 24h Center, Night Care Center. Certificates from these facilities will not be accepted.",
      contentAr: "تم إدراج المنشآت الطبية التالية في القائمة السوداء بسبب الوثائق الاحتيالية: مركز الرعاية السريعة 24 ساعة، مركز الرعاية الليلية. لن يتم قبول الشهادات من هذه المنشآت.",
      type: "blacklist",
      createdBy: empMap["JA-3001"],
    },
    {
      titleEn: "Reminder: Medical Examination Requirements",
      titleAr: "تذكير: متطلبات الفحص الطبي",
      contentEn: "Please ensure you bring valid documentation when attending medical examinations scheduled by the company doctor.",
      contentAr: "يرجى التأكد من إحضار الوثائق الصالحة عند حضور الفحوصات الطبية المقررة من قبل طبيب الشركة.",
      type: "reminder",
      createdBy: empMap["JA-2001"],
    },
  ]);

  logger.info("Created circulars");

  const notificationsData = [
    { employeeId: ahmed, titleEn: "Leave Approved", titleAr: "تمت الموافقة على الإجازة", messageEn: "Your sick leave SL-2024-0001 has been approved for 3 days", messageAr: "تمت الموافقة على إجازتك المرضية SL-2024-0001 لمدة 3 أيام", type: "RESULT_SENT" as const, relatedLeaveId: leaveMap["SL-2024-0001"] },
    { employeeId: ahmed, titleEn: "Leave Rejected", titleAr: "رُفضت الإجازة", messageEn: "Your sick leave SL-2024-0002 has been rejected", messageAr: "تم رفض إجازتك المرضية SL-2024-0002", type: "RESULT_SENT" as const, relatedLeaveId: leaveMap["SL-2024-0002"] },
    { employeeId: ahmed, titleEn: "Penalty Applied", titleAr: "تم تطبيق عقوبة", messageEn: "A written warning has been issued due to submitting certificate from blocked facility", messageAr: "تم إصدار إنذار كتابي بسبب تقديم شهادة من منشأة محظورة", type: "PENALTY_APPLIED" as const, relatedLeaveId: leaveMap["SL-2024-0002"] },
    { employeeId: fatima, titleEn: "Leave Under Review", titleAr: "الإجازة تحت المراجعة", messageEn: "Your sick leave SL-2024-0004 is under review", messageAr: "إجازتك المرضية SL-2024-0004 تحت المراجعة", type: "LEAVE_REVIEWED" as const, relatedLeaveId: leaveMap["SL-2024-0004"] },
    { employeeId: fatima, titleEn: "Leave Approved", titleAr: "تمت الموافقة على الإجازة", messageEn: "Your sick leave SL-2024-0005 has been approved", messageAr: "تمت الموافقة على إجازتك المرضية SL-2024-0005", type: "RESULT_SENT" as const, relatedLeaveId: leaveMap["SL-2024-0005"] },
    { employeeId: omar, titleEn: "Leave Partially Approved", titleAr: "تمت الموافقة الجزئية على الإجازة", messageEn: "Your sick leave SL-2024-0006 has been partially approved for 3 days", messageAr: "تمت الموافقة الجزئية على إجازتك المرضية SL-2024-0006 لمدة 3 أيام", type: "RESULT_SENT" as const, relatedLeaveId: leaveMap["SL-2024-0006"] },
    { employeeId: omar, titleEn: "Documents Requested", titleAr: "المستندات مطلوبة", messageEn: "Additional documents are required for your sick leave SL-2024-0007", messageAr: "مطلوب تقديم مستندات إضافية لإجازتك المرضية SL-2024-0007", type: "DOCS_REQUESTED" as const, relatedLeaveId: leaveMap["SL-2024-0007"] },
    { employeeId: sara, titleEn: "Medical Examination Scheduled", titleAr: "تم جدولة الفحص الطبي", messageEn: "A medical examination has been scheduled for your sick leave SL-2024-0008", messageAr: "تم جدولة فحص طبي لإجازتك المرضية SL-2024-0008", type: "EXAM_REQUESTED" as const, relatedLeaveId: leaveMap["SL-2024-0008"] },
    { employeeId: doctorJalal, titleEn: "New Leave for Review", titleAr: "إجازة جديدة للمراجعة", messageEn: "Employee Ahmed Al-Ahmad submitted a new sick leave request", messageAr: "قدّم الموظف أحمد الأحمد طلب إجازة مرضية جديداً", type: "LEAVE_SUBMITTED" as const, relatedLeaveId: leaveMap["SL-2024-0003"] },
  ];

  await db.insert(notificationsTable).values(notificationsData);

  logger.info("Seed completed successfully!");
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error(err, "Seed failed");
    process.exit(1);
  });
