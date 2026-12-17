import { supabase } from '../utils/supabase';

export type ReportEmployee = { id: string; name: string };
type ReportTask = { id: string; e_id: string; task_name: string; priority: string; status: string; due_date: string | null };
type ReportCheckin = { id: string; e_id: string; date: string; intime: string; outtime: string | null };

async function readPages<T>(table: string, columns: string): Promise<T[]> {
  const rows: T[] = [];
  let after = '';
  while (true) {
    const query = supabase.from(table).select(columns).order('id').limit(500);
    if (after) query.gt('id', after);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    if (!data?.length) return rows;
    const page = data as unknown as (T & { id: string })[];
    rows.push(...page);
    after = page[page.length - 1].id;
  }
}

export const reportData = {
  employees: () => readPages<ReportEmployee>('employees', 'id,name').then(rows => rows.sort((a,b) => a.name.localeCompare(b.name))),
  tasks: () => readPages<ReportTask>('tasks', 'id,e_id,task_name,priority,status,due_date'),
  attendance: () => readPages<ReportCheckin>('checkins', 'id,e_id,date,intime,outtime'),
};
