export type UserRole = 'admin' | 'employee';

export type TaskPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export type TaskStatus =
  | 'To Do'
  | 'In Progress'
  | 'Blocked'
  | 'In Review'
  | 'Completed';

export type AttendanceStatus = 'Checked In' | 'Checked Out' | 'Incomplete';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  department: string | null;
  job_title: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Team {
  id: string;
  name: string;
  description: string | null;
  lead_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface TeamMember {
  id: string;
  team_id: string;
  user_id: string;
  joined_at: string;
  profile?: Profile;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  assigned_to: string | null;
  created_by: string | null;
  team_id: string | null;
  start_date: string | null;
  due_date: string | null;
  estimated_hours: number | null;
  actual_hours: number | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  assignee?: Profile | null;
  creator?: Profile | null;
  team?: Team | null;
}

export interface TaskDailyUpdate {
  id: string;
  task_id: string;
  user_id: string;
  update_date: string;
  worked_on: string;
  pending_work: string | null;
  blockers: string | null;
  status_snapshot: TaskStatus;
  hours_spent: number | null;
  created_at: string;
  author?: Profile | null;
  task?: Pick<Task, 'id' | 'title' | 'priority' | 'status'> | null;
}

export interface TaskComment {
  id: string;
  task_id: string;
  user_id: string;
  comment: string;
  created_at: string;
  updated_at: string;
  author?: Profile | null;
}

export interface AttendanceRecord {
  id: string;
  user_id: string;
  work_date: string;
  check_in: string;
  check_out: string | null;
  total_minutes: number | null;
  status: AttendanceStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  employee?: Profile | null;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'task' | 'blocker' | 'attendance' | 'comment';
  related_task_id: string | null;
  is_read: boolean;
  created_at: string;
}
