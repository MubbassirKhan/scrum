-- Cover the sort/filter patterns used by the dashboard and employee task views.
create index if not exists idx_tasks_updated_at_desc
  on public.tasks(updated_at desc);

create index if not exists idx_tasks_employee_updated_at
  on public.tasks(e_id, updated_at desc);

create index if not exists idx_checkins_employee_intime
  on public.checkins(e_id, intime desc);

create index if not exists idx_checkin_audit_created_at
  on public.checkin_audit_logs(created_at desc);
