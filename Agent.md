# Agent.md — Employee Scrum & Task Management System

This document describes the architecture, database schema, security model, and conventions of the **Scrum Master** project so any AI agent or developer can work on it safely without breaking core invariants.

---

## 1. Tech Stack

- **Frontend:** React 19 + Vite + TypeScript
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`)
- **Database & Edge Runtime:** Supabase (PostgreSQL + Realtime + Edge Functions)
- **Icons & Charts:** `lucide-react`, `recharts`
- **Routing:** `react-router-dom`

### Environment Variables (`.env`)
- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Supabase anon/publishable key (never put `service_role` keys in frontend code)

---

## 2. Database Architecture (`supabase/migrations/001_core_schema.sql`)

### Core Four Tables
Do **not** invent alternative user, attendance, or task tables or duplicate employee data across tables.

1. **`public.admin`**
   - `id` (`uuid`, PK, `default gen_random_uuid()`)
   - `name` (`text`, not null)
   - `mail` (`text`, unique, not null)
   - `pswd` (`text`, not null — automatically bcrypt-hashed by `trg_admin_hash_pswd`)
   - `created_at`, `updated_at`

2. **`public.employees`**
   - `id` (`uuid`, PK, `default gen_random_uuid()`)
   - `name` (`text`, not null)
   - `mail` (`text`, unique, not null)
   - `pswd` (`text`, not null — automatically bcrypt-hashed by `trg_employees_hash_pswd`)
   - `phone`, `designation`, `department`, `joining_date`, `employee_code` (unique)
   - `is_active` (`boolean`, default `true`)
   - `created_at`, `updated_at`

3. **`public.checkins`**
   - `id` (`uuid`, PK, `default gen_random_uuid()`)
   - `e_id` (`uuid`, FK → `public.employees(id)` on delete cascade)
   - `intime` (`timestamptz`, not null)
   - `outtime` (`timestamptz`, nullable; constraint `outtime >= intime`)
   - `total_time` (`interval GENERATED ALWAYS AS (...) STORED` — **never** manually write or edit this column)
   - `date` (`date`, default `current_date`)
   - `created_at`, `updated_at`
   - Partial unique index `idx_checkins_active_session` on `(e_id) where outtime is null` prevents duplicate active check-in sessions.

4. **`public.tasks`**
   - `id` (`uuid`, PK, `default gen_random_uuid()`)
   - `e_id` (`uuid`, FK → `public.employees(id)` on delete cascade)
   - `task_name` (`text`, not null)
   - `description` (`text`)
   - `priority` (`'Low' | 'Medium' | 'High' | 'Critical'`)
   - `status` (`'To Do' | 'In Progress' | 'Blocked' | 'In Review' | 'Completed'`)
   - `start_date`, `due_date` (`date`)
   - `created_at`, `updated_at`

### Support Tables (Strictly Scoped)
- **`public.app_settings`** (`id = 1` single-row): Stores `company_name`, `workday_start_time`, and `authorized_cidrs text[]` for office LAN validation.
- **`public.checkin_audit_logs`**: Stores immutable audit records (`checkin_id`, `edited_by`, `previous_intime`, `previous_outtime`, `new_intime`, `new_outtime`, `reason`, `created_at`) whenever an Admin corrects an attendance record.

### PostgreSQL / `pgcrypto` Gotcha
- Supabase installs `pgcrypto` (`crypt`, `gen_salt`) in the `extensions` schema.
- Any PL/pgSQL function using `crypt` or `gen_salt` **must** specify `set search_path = public, extensions`.
- `revoke select (pswd) on public.admin, public.employees from anon, authenticated;` is enforced so password hashes are never returned to client queries. Always select explicit columns (never `select('*')`) on `admin` and `employees`.

---

## 3. Authentication & Roles

- **Two Roles Only:** `admin` and `employee`.
- **No public self-registration:** `/login` (`src/pages/auth/LoginPage.tsx`) only allows signing in. Admins provision employee accounts from `/admin/employees`.
- **Table-Based Auth RPC:** `src/contexts/AuthContext.tsx` calls `supabase.rpc('authenticate_user', { p_mail, p_pswd })`, which verifies the bcrypt hash in PostgreSQL (`SECURITY DEFINER`) against `public.admin` first, then `public.employees` (rejecting inactive employees).
- Session metadata (`{ id, role }`) is stored in `localStorage` under `scrum_master_session` and re-hydrated on page load.

---

## 4. LAN-Restricted Attendance Architecture

- **Rule:** Task management works from any network. **Only** attendance Check-In and Check-Out are restricted to the Admin-configured office LAN (`app_settings.authorized_cidrs`).
- **Enforcement:**
  - `public.checkins` has **no** client-side `INSERT` RLS policy. Employees cannot insert/update `checkins` directly from the browser or REST API.
  - All employee check-in/check-out actions call the Supabase Edge Function [`supabase/functions/attendance-action/index.ts`](supabase/functions/attendance-action/index.ts).
  - The Edge Function reads the trusted gateway IP (`cf-connecting-ip`, `x-real-ip`, or first hop of `x-forwarded-for`), checks it against `app_settings.authorized_cidrs`, verifies the employee is active, and performs the `checkins` write using `SUPABASE_SERVICE_ROLE_KEY`.
  - Never trust client-supplied IP addresses in JSON bodies or custom headers.

---

## 5. Frontend Folder Structure

```text
src/
├── components/
│   ├── ProtectedRoute.tsx        # Role-based route guard
│   ├── tasks/
│   │   ├── TaskKanbanBoard.tsx   # 5-column drag-and-drop Kanban board
│   │   └── TaskModal.tsx         # Create/Edit task modal
│   └── ui/
│       ├── Badges.tsx            # TaskStatusBadge, TaskPriorityBadge
│       ├── EmptyState.tsx        # Standard empty state card
│       └── MetricCard.tsx        # KPI summary card
├── contexts/
│   └── AuthContext.tsx           # Session, role, signIn, signOut
├── hooks/
│   └── useRealtime.ts            # Supabase Realtime table subscription hook
├── layouts/
│   └── AppLayout.tsx             # Dark sidebar + topbar shell (Admin & Employee nav)
├── pages/
│   ├── auth/LoginPage.tsx
│   ├── admin/
│   │   ├── AdminDashboardPage.tsx
│   │   ├── AdminEmployeesPage.tsx
│   │   ├── AdminAllTasksPage.tsx
│   │   ├── AdminReportsPage.tsx
│   │   └── AdminSettingsPage.tsx
│   ├── employee/
│   │   ├── EmployeeDashboardPage.tsx
│   │   └── EmployeeProfilePage.tsx
│   ├── tasks/MyTasksPage.tsx
│   └── attendance/AttendancePage.tsx
├── services/
│   ├── attendance.service.ts     # Edge Function calls + audited corrections
│   ├── employees.service.ts      # Employee CRUD (explicit columns, no pswd select)
│   ├── settings.service.ts       # app_settings CRUD
│   └── tasks.service.ts          # Task CRUD
├── types/models.ts               # TypeScript interfaces for all tables
└── utils/
    ├── format.ts                 # Date, 12h time, interval duration formatting
    └── supabase.ts               # Centralized Supabase client
```

---

## 6. Verification Commands

Run both checks after any code changes:

```bash
npm run build   # Runs tsc -b && vite build
npm run lint    # Runs oxlint
```
