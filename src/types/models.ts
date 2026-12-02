export type UserRole = 'admin' | 'employee';

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export type TaskStatus =
  | 'To Do'
  | 'In Progress'
  | 'Blocked'
  | 'In Review'
  | 'Completed';

export interface AdminRecord {
  id: string;
  name: string;
  mail: string;
  created_at: string;
  updated_at: string;
}

export interface EmployeeRecord {
  id: string;
  name: string;
  mail: string;
  phone: string | null;
  designation: string | null;
  department: string | null;
  joining_date: string | null;
  employee_code: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CheckinRecord {
  id: string;
  e_id: string;
  intime: string;
  outtime: string | null;
  total_time: string | null; // PostgreSQL interval string
  date: string;
  created_at: string;
  updated_at: string;
  employee?: Pick<EmployeeRecord, 'id' | 'name' | 'mail' | 'department' | 'designation' | 'employee_code'> | null;
}

export interface TaskRecord {
  id: string;
  e_id: string;
  task_name: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  start_date: string | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  employee?: Pick<EmployeeRecord, 'id' | 'name' | 'department' | 'designation'> | null;
}

export interface AppSettings {
  id: number;
  company_name: string;
  authorized_cidrs: string[];
  workday_start_time: string;
  updated_at: string;
}

export interface CheckinAuditLog {
  id: string;
  checkin_id: string;
  edited_by: string;
  previous_intime: string | null;
  previous_outtime: string | null;
  new_intime: string;
  new_outtime: string | null;
  reason: string;
  created_at: string;
  admin?: Pick<AdminRecord, 'id' | 'name' | 'mail'> | null;
}

export interface LanStatusResponse {
  authorized: boolean;
  clientIp: string;
  configuredCount: number;
  message: string;
}
