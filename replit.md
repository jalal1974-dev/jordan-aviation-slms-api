# Jordan Aviation Sick Leave Management System (SLMS)

## Overview

A complete backend API for managing sick leave requests at Jordan Aviation. Built on a pnpm workspace monorepo with TypeScript, Express 5, and Drizzle ORM (PostgreSQL).

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Auth**: JWT (jsonwebtoken) + bcryptjs
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Logging**: pino + pino-http

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

## Seeding the Database

```bash
NODE_ENV=development DATABASE_URL="$DATABASE_URL" npx tsx artifacts/api-server/src/scripts/seed.ts
```

## Test Credentials (after seeding)

All passwords are `Test1234`

| Role | Email |
|------|-------|
| EMPLOYEE | employee@jordanaviation.jo |
| EMPLOYEE | fatima@jordanaviation.jo |
| COMPANY_DOCTOR | doctor@jordanaviation.jo |
| HR_MANAGER | admin@jordanaviation.jo |
| HR_OFFICER | layla@jordanaviation.jo |

## API Routes

All routes are under `/api` prefix.

### Auth
- `POST /api/auth/register` — Register new employee
- `POST /api/auth/login` — Login (returns JWT token)
- `GET /api/auth/me` — Get current user (requires auth)

### Employees
- `GET /api/employees` — List employees (HR/Doctor only)
- `GET /api/employees/:id` — Get employee details
- `PUT /api/employees/:id` — Update employee (HR Manager only)

### Sick Leaves
- `GET /api/leaves` — List leaves (role-filtered)
- `GET /api/leaves/:id` — Get leave details
- `POST /api/leaves` — Submit new sick leave (Employee only)
- `PUT /api/leaves/:id/status` — Update status (Doctor/HR)
- `POST /api/leaves/:id/decision` — Submit decision (Doctor only)

### Facilities
- `GET /api/facilities` — List medical facilities
- `POST /api/facilities` — Create facility (HR Manager)
- `PUT /api/facilities/:id` — Update facility
- `PUT /api/facilities/:id/block` — Block/unblock facility

### External Doctors
- `GET /api/doctors` — List external doctors
- `POST /api/doctors` — Create doctor (HR Manager)
- `PUT /api/doctors/:id` — Update doctor

### Circulars
- `GET /api/circulars` — List circulars
- `POST /api/circulars` — Create circular + notify all employees
- `PUT /api/circulars/:id` — Update circular
- `DELETE /api/circulars/:id` — Soft delete circular

### Penalties/Violations
- `GET /api/penalties` — List violations (HR only)
- `POST /api/penalties` — Apply penalty to employee
- `PUT /api/penalties/:id/revoke` — Revoke a penalty

### Notifications
- `GET /api/notifications` — Get user notifications
- `GET /api/notifications/unread-count` — Get unread count
- `PUT /api/notifications/:id/read` — Mark as read
- `PUT /api/notifications/read-all` — Mark all as read

### Reports
- `GET /api/reports/overview` — Overall stats
- `GET /api/reports/by-department` — Stats per department
- `GET /api/reports/by-doctor` — Stats per external doctor
- `GET /api/reports/by-facility` — Stats per facility
- `GET /api/reports/violations` — Violation stats

## Database Schema

Located in `lib/db/src/schema/`:
- `departments` — 10 departments
- `employees` — Users with roles: EMPLOYEE, COMPANY_DOCTOR, HR_MANAGER, HR_OFFICER
- `medical_facilities` — External hospitals/clinics with trust scores
- `external_doctors` — External doctors with trust scores
- `sick_leaves` — Leave requests with status tracking
- `uploaded_documents` — Files attached to leave requests
- `doctor_decisions` — Company doctor decisions on leaves
- `examination_requests` — Scheduled medical exams
- `employee_violations` — Penalty tracking
- `circulars` — Company-wide announcements
- `blacklisted_entities` — Blocked doctors/facilities
- `notifications` — Per-user notification system

## Architecture Notes

- JWT uses `SESSION_SECRET` env variable as fallback if `JWT_SECRET` is not set
- CORS is configured to allow the React frontend domain + all `.replit.app` and `.replit.dev` domains
- Role-based access control enforced via `authenticateToken` + `authorizeRoles` middleware
- All routes follow Express 5 async patterns with `Promise<void>` return types

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.
