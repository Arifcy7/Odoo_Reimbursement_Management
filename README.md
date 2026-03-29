# Reimburze

Reimburze is a full-stack reimbursement management platform with role-based workflows for Admins, Managers, and Employees.

It supports expense submission, OCR-assisted receipt processing, rule-driven multi-step approvals, audit trails, admin overrides, draft expense lifecycle, and email-based password onboarding/reset.

## Tech Stack

- Frontend: React, React Router, Vite, Axios
- Backend: Node.js, Express, Prisma ORM
- Database: PostgreSQL (Neon)
- File Storage: Cloudinary
- Email Service: Maileroo (transactional emails are integrated)
- Auth: JWT

## Repository Structure

- backend: Express API, Prisma schema, approval engine, auth and business logic
- frontend: React UI, routing, dashboards, forms, and role-specific pages

## Core Roles and Access

- Admin
- Manage users and managers
- Configure approval rules
- View all expenses
- Apply approval/rejection overrides
- Resend user passwords

- Manager
- View pending actionable approvals
- Approve/reject only current-step items
- Track approval context and progress

- Employee
- Submit expenses
- Save drafts and submit later
- Upload receipts with OCR preview/edit
- Track request status and timeline

## End-to-End Workflow

1. Signup and Login
- New admin signup creates company context and base currency from country
- Login redirects by role

2. User Management
- Admin creates users with role assignment
- Manager assignment supports manager hierarchy
- Admin can resend temporary password for any non-admin user

3. Expense Creation
- Employee submits expense directly to approval flow
- Or saves expense as draft and submits later
- Currency conversion runs to company base currency

4. Receipt and OCR
- Receipt upload supports OCR preview
- User can edit OCR fields before final save
- Receipt metadata is persisted and linked with expense

5. Approval Engine
- Rule matched by company, category, and amount thresholds
- Supports strategies: SEQUENTIAL, PERCENTAGE, SPECIFIC_APPROVER, HYBRID
- Enforces active-step action controls
- Handles percentage thresholds and specific-approver finalization

6. Status and Visibility
- States: DRAFT, PENDING, APPROVED, REJECTED
- Admin override sets override metadata and badge context
- Approval queues only show actionable current-step items

7. Audit and Traceability
- Audit logs capture key events like rule applied, chain created, status changes, receipt uploaded, and override applied
- Expense detail endpoint returns timeline, progress, pending approvers, rule debug, and audit trail

8. Password Email Flows
- Forgot password generates a temporary password and sends via email
- Admin create-user can send temporary password email
- Admin user list includes Resend Password action

## Main Features Implemented

- Professional role-based UI (landing, auth, dashboard)
- Centered and consistent login/signup experience
- Country dropdown on signup (dynamic fetch)
- Robust sidebar UX across roles
- Full approval context in detail screens
- Rule debug metadata in submit/detail pages
- Draft expense save/update/submit flow
- Email onboarding/reset integration

## Local Setup

## 1) Backend setup

- Go to backend folder
- Install dependencies
- Create .env from .env.example
- Run Prisma client generation
- Push schema to database
- Start backend server

Commands:

```bash
cd backend
npm install
npm run prisma:generate
npm run prisma:push
npm run dev
```

## 2) Frontend setup

- Go to frontend folder
- Install dependencies
- Start frontend dev server

Commands:

```bash
cd frontend
npm install
npm run dev
```

## Environment Variables (Backend)

Copy backend/.env.example to backend/.env and set values:

- DATABASE_URL
- PORT
- JWT_SECRET
- CLOUDINARY_CLOUD_NAME
- CLOUDINARY_API_KEY
- CLOUDINARY_API_SECRET
- CLOUDINARY_FOLDER
- EXCHANGE_RATE_API_KEY
- COUNTRY_CURRENCY_API_URL
- MAILEROO_API_KEY
- MAILEROO_FROM_EMAIL
- MAILEROO_FROM_NAME
- MAILEROO_API_URL

## Useful Scripts

Backend:

- npm run dev
- npm run start
- npm run prisma:generate
- npm run prisma:migrate
- npm run prisma:push

Frontend:

- npm run dev
- npm run build
- npm run preview

## API Highlights

Auth:

- POST /api/auth/signup
- POST /api/auth/login
- GET /api/auth/verify
- POST /api/auth/forgot-password

Users:

- GET /api/users
- POST /api/users
- PATCH /api/users/:id/manager
- POST /api/users/:id/resend-password

Expenses:

- POST /api/expenses
- POST /api/expenses/draft
- PATCH /api/expenses/:id/draft
- POST /api/expenses/:id/submit
- GET /api/expenses/my
- GET /api/expenses/:id
- POST /api/expenses/:id/receipt
- POST /api/expenses/:id/override

Approvals and Rules:

- GET /api/approvals/pending
- POST /api/approvals/:expenseId/action
- GET /api/rules
- POST /api/rules
- POST /api/rules/:id/approvers
- POST /api/rules/:id/conditional

System:

- GET /api/health

## Notes

- The repository keeps backend and frontend separated for clean deployment.
- Approval logic is centralized in a dedicated approval engine service.
- Rule and audit information are exposed in UI-friendly response structures.
