import { Router, type IRouter } from "express";
import { db, employeesTable, departmentsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { generateToken } from "../lib/jwt";
import { authenticateToken, type AuthenticatedRequest } from "../middlewares/auth";

const router: IRouter = Router();

router.post("/auth/register", async (req, res): Promise<void> => {
  const { nameEn, nameAr, email, password, employeeNumber, departmentId, phone, role, title, titleAr } = req.body;

  if (!nameEn || !nameAr || !email || !password || !employeeNumber || !departmentId) {
    res.status(400).json({ success: false, message: "Missing required fields" });
    return;
  }

  if (!email.endsWith("@jordanaviation.jo")) {
    res.status(400).json({ success: false, message: "Email must end with @jordanaviation.jo" });
    return;
  }

  if (password.length < 6) {
    res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
    return;
  }

  const [existing] = await db.select().from(employeesTable).where(eq(employeesTable.email, email));
  if (existing) {
    res.status(409).json({ success: false, message: "Email already registered" });
    return;
  }

  const [dept] = await db.select().from(departmentsTable).where(eq(departmentsTable.id, departmentId));
  if (!dept) {
    res.status(400).json({ success: false, message: "Department not found" });
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const [employee] = await db.insert(employeesTable).values({
    nameEn,
    nameAr,
    email,
    password: hashedPassword,
    employeeNumber,
    departmentId,
    phone: phone ?? null,
    role: role ?? "EMPLOYEE",
    title: title ?? null,
    titleAr: titleAr ?? null,
  }).returning();

  if (!employee) {
    res.status(500).json({ success: false, message: "Failed to create employee" });
    return;
  }

  const token = generateToken(employee.id, employee.role);

  res.status(201).json({
    success: true,
    token,
    user: {
      id: employee.id,
      nameEn: employee.nameEn,
      nameAr: employee.nameAr,
      email: employee.email,
      role: employee.role,
      employeeNumber: employee.employeeNumber,
      department: dept,
    },
  });
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ success: false, message: "Email and password required" });
    return;
  }

  const [employee] = await db
    .select()
    .from(employeesTable)
    .where(eq(employeesTable.email, email));

  if (!employee) {
    res.status(401).json({ success: false, message: "Invalid credentials" });
    return;
  }

  if (!employee.isActive) {
    res.status(401).json({ success: false, message: "Account is deactivated" });
    return;
  }

  const passwordMatch = await bcrypt.compare(password, employee.password);
  if (!passwordMatch) {
    res.status(401).json({ success: false, message: "Invalid credentials" });
    return;
  }

  const [dept] = await db.select().from(departmentsTable).where(eq(departmentsTable.id, employee.departmentId));

  const token = generateToken(employee.id, employee.role);

  res.json({
    success: true,
    token,
    user: {
      id: employee.id,
      nameEn: employee.nameEn,
      nameAr: employee.nameAr,
      email: employee.email,
      role: employee.role,
      employeeNumber: employee.employeeNumber,
      phone: employee.phone,
      title: employee.title,
      titleAr: employee.titleAr,
      avatar: employee.avatar,
      department: dept,
    },
  });
});

router.get("/auth/me", authenticateToken, async (req: AuthenticatedRequest, res): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Not authenticated" });
    return;
  }

  const [employee] = await db
    .select()
    .from(employeesTable)
    .where(eq(employeesTable.id, req.user.id));

  if (!employee) {
    res.status(404).json({ success: false, message: "User not found" });
    return;
  }

  const [dept] = await db.select().from(departmentsTable).where(eq(departmentsTable.id, employee.departmentId));

  const { password: _pw, ...safeEmployee } = employee;
  res.json({ success: true, user: { ...safeEmployee, department: dept } });
});

export default router;
