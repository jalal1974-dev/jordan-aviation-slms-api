import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../lib/jwt";
import { db, employeesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string;
    nameEn: string;
    nameAr: string;
    employeeNumber: string;
    departmentId: string;
  };
}

export async function authenticateToken(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    res.status(401).json({ success: false, message: "Access token required" });
    return;
  }

  try {
    const payload = verifyToken(token);
    const [employee] = await db
      .select()
      .from(employeesTable)
      .where(eq(employeesTable.id, payload.userId));

    if (!employee || !employee.isActive) {
      res.status(401).json({ success: false, message: "User not found or inactive" });
      return;
    }

    req.user = {
      id: employee.id,
      email: employee.email,
      role: employee.role,
      nameEn: employee.nameEn,
      nameAr: employee.nameAr,
      employeeNumber: employee.employeeNumber,
      departmentId: employee.departmentId,
    };
    next();
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired token" });
  }
}

export function authorizeRoles(...roles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ success: false, message: "Insufficient permissions" });
      return;
    }
    next();
  };
}
