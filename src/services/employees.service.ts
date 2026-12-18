import { supabase } from '../utils/supabase';
import { invalidateQuery, queryCache } from '../utils/queryCache';
import type { EmployeeRecord } from '../types/models';

const EMPLOYEE_COLUMNS =
  'id, name, mail, phone, designation, department, joining_date, employee_code, is_active, created_at, updated_at';

export interface CreateEmployeePayload {
  name: string;
  mail: string;
  pswd: string;
  phone?: string;
  designation?: string;
  department?: string;
  joining_date?: string;
  employee_code?: string;
}

export interface UpdateEmployeePayload {
  name?: string;
  phone?: string | null;
  designation?: string | null;
  department?: string | null;
  joining_date?: string | null;
  employee_code?: string | null;
  is_active?: boolean;
  pswd?: string;
}

export const employeesService = {
  async listAll(): Promise<EmployeeRecord[]> {
    return queryCache('employees:all', 30_000, async () => {
      const { data, error } = await supabase
        .from('employees')
        .select(EMPLOYEE_COLUMNS)
        .order('name')
        .limit(1000);
      if (error) throw new Error(error.message);
      return (data as EmployeeRecord[]) || [];
    });
  },

  async getById(id: string): Promise<EmployeeRecord | null> {
    const { data, error } = await supabase
      .from('employees')
      .select(EMPLOYEE_COLUMNS)
      .eq('id', id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as EmployeeRecord) || null;
  },

  async create(payload: CreateEmployeePayload): Promise<EmployeeRecord> {
    const { data, error } = await supabase
      .from('employees')
      .insert({
        name: payload.name.trim(),
        mail: payload.mail.trim(),
        pswd: payload.pswd, // Trigger hashes with pgcrypto bcrypt before insert
        phone: payload.phone?.trim() || null,
        designation: payload.designation?.trim() || null,
        department: payload.department?.trim() || null,
        joining_date: payload.joining_date || null,
        employee_code: payload.employee_code?.trim() || null,
        is_active: true,
      })
      .select(EMPLOYEE_COLUMNS)
      .single();

    if (error) throw new Error(error.message);
    invalidateQuery('employees:');
    return data as EmployeeRecord;
  },

  async update(id: string, payload: UpdateEmployeePayload): Promise<EmployeeRecord> {
    const cleanPayload: Record<string, unknown> = { ...payload };
    if (!payload.pswd) {
      delete cleanPayload.pswd;
    }

    const { data, error } = await supabase
      .from('employees')
      .update(cleanPayload)
      .eq('id', id)
      .select(EMPLOYEE_COLUMNS)
      .single();

    if (error) throw new Error(error.message);
    invalidateQuery('employees:');
    return data as EmployeeRecord;
  },
};
