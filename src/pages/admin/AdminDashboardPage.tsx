import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowUpRight, CalendarDays, Clock, Kanban, ShieldAlert, UserCheck, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { employeesService } from '../../services/employees.service';
import { tasksService } from '../../services/tasks.service';
import { attendanceService } from '../../services/attendance.service';
import type { CheckinRecord, EmployeeRecord, TaskRecord, TaskStatus } from '../../types/models';

import { TaskPriorityBadge, TaskStatusBadge } from '../../components/ui/Badges';
import { MetricCard } from '../../components/ui/MetricCard';
import { useRealtime } from '../../hooks/useRealtime';
import {
  calculateMinutesBetween,
  formatCheckinDuration,
  formatMinutesToDuration,
  formatShortDate,
  formatTime12h,
  getTodayISODate,
  isTaskOverdue,
} from '../../utils/format';

export function AdminDashboardPage() {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEmp, setSelectedEmp] = useState<EmployeeRecord | null>(null);

  const today = getTodayISODate();

  const loadData = useCallback(async () => {
    try {
      const [empList, taskList, checkinList] = await Promise.all([
        employeesService.listAll(),
        tasksService.listAll(),
        attendanceService.listAll(),
      ]);
      setEmployees(empList);
      setTasks(taskList);
      setCheckins(checkinList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtime({ channel: 'adm-dash-emp', table: 'employees', onChange: loadData });
  useRealtime({ channel: 'adm-dash-tasks', table: 'tasks', onChange: loadData });
  useRealtime({ channel: 'adm-dash-chk', table: 'checkins', onChange: loadData });

  const activeEmployees = employees.filter((e) => e.is_active);
  const todayCheckins = checkins.filter((c) => c.date === today);
  const checkedInIds = new Set(
    checkins.filter((c) => c.outtime === null).map((c) => c.e_id)
  );
  const currentlyCheckedIn = activeEmployees.filter((e) => checkedInIds.has(e.id)).length;
  const notCheckedIn = Math.max(0, activeEmployees.length - currentlyCheckedIn);

  const attendancePercent = activeEmployees.length ? Math.round(currentlyCheckedIn / activeEmployees.length * 100) : 0;
  const pipelineConfig: { label: string; status: TaskStatus; color: string }[] = [
    { label: 'To Do', status: 'To Do', color: '#8296aa' }, { label: 'In Progress', status: 'In Progress', color: '#288adb' },
    { label: 'Hold', status: 'Blocked', color: '#d97567' }, { label: 'In Review', status: 'In Review', color: '#fdbe46' },
    { label: 'Completed', status: 'Completed', color: '#164874' },
  ];
  const pipeline = pipelineConfig.map((item) => ({ ...item, count: tasks.filter((task) => task.status === item.status).length }));
  const overdueTasks = tasks.filter((t) => isTaskOverdue(t.due_date, t.status)).length;
  const nextWeekDate = new Date(`${today}T12:00:00`);
  nextWeekDate.setDate(nextWeekDate.getDate() + 7);
  const nextWeek = `${nextWeekDate.getFullYear()}-${String(nextWeekDate.getMonth() + 1).padStart(2, '0')}-${String(nextWeekDate.getDate()).padStart(2, '0')}`;
  const openTasks = tasks.filter((task) => task.status !== 'Completed');
  const dueTodayTasks = openTasks.filter((task) => task.due_date === today);
  const dueNextWeekTasks = openTasks
    .filter((task) => task.due_date && task.due_date > today && task.due_date <= nextWeek)
    .sort((left, right) => (left.due_date || '').localeCompare(right.due_date || ''));
  const blockedTasks = tasks.filter((task) => task.status === 'Blocked').length;
  const deadlineTasks = [...dueTodayTasks, ...dueNextWeekTasks].slice(0, 5);

  const selectedEmpTasks = selectedEmp
    ? tasks.filter((t) => t.e_id === selectedEmp.id)
    : [];
  const selectedEmpCheckins = selectedEmp
    ? checkins.filter((c) => c.e_id === selectedEmp.id).slice(0, 10)
    : [];

  if (loading) {
    return (
      <div className="p-8 text-center text-xs text-slate-500">
        Loading organization dashboard...
      </div>
    );
  }

  return (
    <div className="admin-dashboard space-y-6">
      <div className="overview-grid">
        <section className="attendance-summary">
          <div className="summary-title"><UserCheck size={20} /><h2>Team attendance</h2></div>
          <div className="attendance-body">
            <div className="attendance-meter" aria-label="Active employees checked in">
              <strong>{attendancePercent}%</strong>
              <div className="attendance-track" aria-hidden="true"><span style={{ width: `${attendancePercent}%` }} /></div>
            </div>
            <div className="attendance-counts">
              <p><i />Checked in <b>{currentlyCheckedIn}</b></p>
              <p><i />Not checked in <b>{notCheckedIn}</b></p>
              <small>{activeEmployees.length} active of {employees.length} employees</small>
            </div>
          </div>
        </section>
        <section className="work-summary">
          <div className="summary-title"><Kanban size={20} /><h2>Task pipeline</h2><Link to="/admin/tasks" aria-label="Open team tasks"><ArrowUpRight size={19} /></Link></div>
          <div className="pipeline-number">{tasks.length}<small>Total tasks</small></div>
          <div className="pipeline-bar" aria-hidden="true">{pipeline.map((item) => item.count > 0 && <span key={item.label} style={{flex: item.count, background: item.color}} />)}</div>
          <div className="pipeline-key">{pipeline.map((item) => <span key={item.label}><i style={{background: item.color}} />{item.label} <b>{item.count}</b></span>)}</div>
          <p className="overdue"><Clock size={14} />{overdueTasks} overdue {overdueTasks === 1 ? 'task' : 'tasks'}</p>
        </section>
      </div>

      <section className="daily-work-section space-y-4" aria-labelledby="daily-work-title">
        <div className="daily-work-heading">
          <div>
            <h2 id="daily-work-title">Daily work</h2>
            <p>Tasks that need attention today and over the next week.</p>
          </div>
          <Link to="/admin/tasks" className="daily-work-link">View all tasks <ArrowUpRight size={15} /></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <MetricCard label="Open due today" value={dueTodayTasks.length} icon={CalendarDays} accent="amber" />
          <MetricCard label="Due in next 7 days" value={dueNextWeekTasks.length} icon={Clock} accent="blue" />
          <MetricCard label="Overdue" value={overdueTasks} icon={AlertTriangle} accent="rose" />
          <MetricCard label="Hold" value={blockedTasks} icon={ShieldAlert} accent="rose" />
        </div>
        <div className="daily-deadline-list">
          <div className="daily-deadline-heading">
            <h3>Upcoming deadlines</h3>
            <span>{deadlineTasks.length} shown</span>
          </div>
          {deadlineTasks.length ? deadlineTasks.map((task) => (
            <div className="daily-deadline-row" key={task.id}>
              <span className="daily-deadline-date">{task.due_date === today ? 'Today' : formatShortDate(task.due_date)}</span>
              <div className="daily-deadline-task">
                <strong>{task.task_name}</strong>
                <span>{task.employee?.name || 'Unassigned'}</span>
              </div>
              <TaskPriorityBadge priority={task.priority} />
              <TaskStatusBadge status={task.status} />
            </div>
          )) : <p className="daily-deadline-empty">No open deadlines in the next seven days.</p>}
        </div>
      </section>

      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        <div className="employee-overview-header">
          <h2>Employee Overview</h2>
          <span>{employees.length} employees</span>
        </div>

        <div className="overflow-x-auto">
          <table className="employee-overview-table w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Employee Name</th>
                <th className="py-2.5 px-4 font-semibold">Designation</th>
                <th className="py-2.5 px-4 font-semibold">Department</th>
                <th className="py-2.5 px-4 font-semibold">Today&apos;s Attendance</th>
                <th className="py-2.5 px-4 font-semibold">Check-in</th>
                <th className="py-2.5 px-4 font-semibold">Check-out</th>
                <th className="py-2.5 px-4 font-semibold">Working Hours</th>
                <th className="py-2.5 px-4 font-semibold">Active Tasks</th>
                <th className="py-2.5 px-4 font-semibold">Completed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((emp) => {
                const empToday = todayCheckins.filter((c) => c.e_id === emp.id);
                const latest = empToday[0] || null;
                const isCheckedIn = checkedInIds.has(emp.id);
                const totalMins = empToday.reduce(
                  (sum, c) => sum + calculateMinutesBetween(c.intime, c.outtime),
                  0
                );
                const empTasks = tasks.filter((t) => t.e_id === emp.id);
                const activeTaskCount = empTasks.filter(
                  (t) => t.status !== 'Completed'
                ).length;
                const completedTaskCount = empTasks.filter(
                  (t) => t.status === 'Completed'
                ).length;

                return (
                  <tr key={emp.id} className="hover:bg-blue-50/40 transition-colors">
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      <button className="person-name" onClick={() => setSelectedEmp(emp)}><span aria-hidden="true">{emp.name.slice(0, 1)}</span>{emp.name}</button>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {emp.designation || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {emp.department || '—'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {isCheckedIn ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Checked In
                        </span>
                      ) : latest ? (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                          Checked Out
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          Not Checked In
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {latest ? formatTime12h(latest.intime) : '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {latest?.outtime ? formatTime12h(latest.outtime) : '—'}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap tabular-nums">
                      {formatMinutesToDuration(totalMins)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-blue-700 tabular-nums">
                      {activeTaskCount}
                    </td>
                    <td className="py-3 px-4 font-semibold text-emerald-700 tabular-nums">
                      {completedTaskCount}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Employee Detail Drawer */}
      {selectedEmp && (
        <div className="employee-drawer-backdrop fixed inset-0 z-50 flex justify-end" onClick={() => setSelectedEmp(null)}>
          <div className="employee-drawer w-full max-w-xl bg-white h-full border-l border-slate-200 flex flex-col" role="dialog" aria-modal="true" aria-labelledby="employee-drawer-title" onClick={(event) => event.stopPropagation()}>
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-start justify-between">
              <div>
                <h3 id="employee-drawer-title" className="text-base font-semibold text-slate-900">
                  {selectedEmp.name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {selectedEmp.designation || 'Employee'} ·{' '}
                  {selectedEmp.department || 'General'} · {selectedEmp.mail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmp(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="Close employee details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                  Tasks ({selectedEmpTasks.length})
                </h4>
                {selectedEmpTasks.length === 0 ? (
                  <p className="text-xs text-slate-500">No tasks assigned.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedEmpTasks.map((t) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-lg border border-slate-200 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {t.task_name}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Due: {formatShortDate(t.due_date)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <TaskPriorityBadge priority={t.priority} />
                          <TaskStatusBadge status={t.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                  Recent Attendance
                </h4>
                {selectedEmpCheckins.length === 0 ? (
                  <p className="text-xs text-slate-500">No attendance records.</p>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                    {selectedEmpCheckins.map((c) => (
                      <div key={c.id} className="p-3 flex items-center justify-between">
                        <span className="font-medium text-slate-800">
                          {formatShortDate(c.date)}
                        </span>
                        <span className="text-slate-600 tabular-nums">
                          {formatTime12h(c.intime)} –{' '}
                          {c.outtime ? formatTime12h(c.outtime) : 'Active'} (
                          {formatCheckinDuration(c.intime, c.outtime, c.total_time)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
