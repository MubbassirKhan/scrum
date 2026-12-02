import { supabase } from '../utils/supabase';
import type { TaskPriority, TaskRecord, TaskStatus } from '../types/models';

export interface CreateTaskPayload {
  e_id: string;
  task_name: string;
  description?: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  start_date?: string | null;
  due_date?: string | null;
}

export interface UpdateTaskPayload {
  e_id?: string;
  task_name?: string;
  description?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  start_date?: string | null;
  due_date?: string | null;
}

const TASK_SELECT =
  '*, employee:employees!tasks_e_id_fkey(id, name, department, designation)';

export const tasksService = {
  async listAll(): Promise<TaskRecord[]> {
    const { data, error } = await supabase
      .from('tasks')
      .select(TASK_SELECT)
      .order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data as unknown as TaskRecord[]) || [];
  },

  async listByEmployee(employeeId: string): Promise<TaskRecord[]> {
    const { data, error } = await supabase
      .from('tasks')
      .select(TASK_SELECT)
      .eq('e_id', employeeId)
      .order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data as unknown as TaskRecord[]) || [];
  },

  async create(payload: CreateTaskPayload): Promise<TaskRecord> {
    const { data, error } = await supabase
      .from('tasks')
      .insert({
        e_id: payload.e_id,
        task_name: payload.task_name.trim(),
        description: payload.description?.trim() || null,
        priority: payload.priority,
        status: payload.status,
        start_date: payload.start_date || null,
        due_date: payload.due_date || null,
      })
      .select(TASK_SELECT)
      .single();
    if (error) throw new Error(error.message);
    return data as unknown as TaskRecord;
  },

  async update(id: string, payload: UpdateTaskPayload): Promise<TaskRecord> {
    const { data, error } = await supabase
      .from('tasks')
      .update(payload)
      .eq('id', id)
      .select(TASK_SELECT)
      .single();
    if (error) throw new Error(error.message);
    return data as unknown as TaskRecord;
  },

  async remove(id: string): Promise<void> {
    const { error } = await supabase.from('tasks').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },
};
