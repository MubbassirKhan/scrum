import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  ListTodo,
  Loader2,
  CheckCircle2,
  Clock,
  AlertOctagon,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';
import type {
  AttendanceRecord,
  Profile,
  Task,
  TaskDailyUpdate,
} from '../types/database';
import { StatCard } from '../components/ui/StatCard';
import { PriorityBadge, StatusBadge } from '../components/ui/Badges';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskDetailDrawer } from '../components/tasks/TaskDetailDrawer';
import {
  calculateElapsedMinutes,
  formatDateTime,
  formatMinutesToHours,
  formatShortDate,
  getTodayISODate,
  isTaskOverdue,
} from '../utils/date';
import { useRealtimeSubscription } from '../hooks/useRealtimeSubscription';

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [todayUpdates, setTodayUpdates] = useState<TaskDailyUpdate[]>([]);
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const today = getTodayISODate();

  const loadAll = useCallback(async () => {
    if (!user?.id) return;
    const [empRes, tasksRes, updatesRes, attRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('*')
        .eq('is_active', true)
        .order('full_name'),
      supabase
        .from('tasks')
        .select('*, assignee:profiles!tasks_assigned_to_fkey(id, full_name, department)')
        .order('updated_at', { ascending: false }),
      supabase
        .from('task_daily_updates')
        .select(
          '*, author:profiles!task_daily_updates_user_id_fkey(id, full_name), task:tasks!task_daily_updates_task_id_fkey(id, title)'
        )
        .eq('update_date', today)
        .order('created_at', { ascending: false }),
      supabase
        .from('attendance')
        .select('*')
        .or(`work_date.eq.${today},check_out.is.null`),
    ]);

    if (empRes.data) setEmployees(empRes.data as Profile[]);
    if (tasksRes.data) {
      setTasks(tasksRes.data as unknown as Task[]);
      setSelectedTask((prev) =>
        prev
          ? (tasksRes.data.find((t) => t.id === prev.id) as unknown as Task) || null
          : null
      );
    }
    if (updatesRes.data) setTodayUpdates(updatesRes.data as unknown as TaskDailyUpdate[]);
    if (attRes.data) setTodayAttendance(attRes.data as AttendanceRecord[]);
    setLoading(false);
  }, [user?.id, today]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtimeSubscription({
    channelName: 'admin-dash-tasks',
    table: 'tasks',
    onChange: loadAll,
    enabled: Boolean(user?.id),
  });
  useRealtimeSubscription({
    channelName: 'admin-dash-updates',
    table: 'task_daily_updates',
    onChange: loadAll,
    enabled: Boolean(user?.id),
  });
  useRealtimeSubscription({
    channelName: 'admin-dash-attendance',
    table: 'attendance',
    onChange: loadAll,
    enabled: Boolean(user?.id),
  });

  const checkedInUserIds = new Set(
    todayAttendance.filter((a) => a.check_out === null).map((a) => a.user_id)
  );
  const checkedInCount = employees.filter((e) => checkedInUserIds.has(e.id)).length;
  const notCheckedInCount = Math.max(0, employees.length - checkedInCount);

  const inProgressCount = tasks.filter((t) => t.status === 'In Progress').length;
  const completedCount = tasks.filter((t) => t.status === 'Completed').length;
  const pendingCount = tasks.filter(
    (t) => t.status === 'To Do' || t.status === 'In Review'
  ).length;
  const blockedCount = tasks.filter((t) => t.status === 'Blocked').length;

  const overdueTasks = tasks.filter((t) => isTaskOverdue(t.due_date, t.status));

  // Chart data: Tasks by Status
  const statusChartData = [
    { name: 'To Do', count: tasks.filter((t) => t.status === 'To Do').length },
    { name: 'In Progress', count: inProgressCount },
    { name: 'Blocked', count: blockedCount },
    { name: 'In Review', count: tasks.filter((t) => t.status === 'In Review').length },
    { name: 'Completed', count: completedCount },
  ];

  // Employee-wise overview
  const employeeOverview = employees.map((emp) => {
    const empTasks = tasks.filter((t) => t.assigned_to === emp.id);
    const activeAtt = todayAttendance.find(
      (a) => a.user_id === emp.id && a.check_out === null
    );
    const completedMinsToday = todayAttendance
      .filter((a) => a.user_id === emp.id && a.work_date === today && a.check_out !== null)
      .reduce((sum, a) => sum + (a.total_minutes || 0), 0);
    const activeMins = activeAtt ? calculateElapsedMinutes(activeAtt.check_in, null) : 0;
    const empUpdatesToday = todayUpdates.filter((u) => u.user_id === emp.id);

    return {
      employee: emp,
      isCheckedIn: Boolean(activeAtt),
      totalMinutesToday: completedMinsToday + activeMins,
      inProgress: empTasks.filter((t) => t.status === 'In Progress').length,
      completed: empTasks.filter((t) => t.status === 'Completed').length,
      blocked: empTasks.filter((t) => t.status === 'Blocked').length,
      updatesToday: empUpdatesToday.length,
      latestUpdate: empUpdatesToday[0] || null,
    };
  });

  if (loading) {
    return (
      <div className="p-8 text-center text-sm text-slate-500">
        Loading Team Lead Dashboard...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Team Daily Operations Overview
          </h2>
          <p className="text-xs text-slate-500">
            Real-time visibility into attendance, active work, daily updates, and blockers.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Assign Task
          </button>
          <Link
            to="/daily-updates"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
          >
            All Daily Updates
          </Link>
        </div>
      </div>

      {/* 8 Required KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Employees" value={employees.length} icon={Users} tone="slate" />
        <StatCard
          title="Checked In"
          value={checkedInCount}
          subtitle="Active right now"
          icon={UserCheck}
          tone="emerald"
        />
        <StatCard
          title="Not Checked In"
          value={notCheckedInCount}
          icon={UserX}
          tone="amber"
        />
        <StatCard title="Total Tasks" value={tasks.length} icon={ListTodo} tone="blue" />
        <StatCard
          title="In Progress"
          value={inProgressCount}
          icon={Loader2}
          tone="indigo"
        />
        <StatCard
          title="Completed Tasks"
          value={completedCount}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Pending Tasks"
          value={pendingCount}
          subtitle="To Do / In Review"
          icon={Clock}
          tone="slate"
        />
        <StatCard
          title="Blocked Tasks"
          value={blockedCount}
          icon={AlertOctagon}
          tone="rose"
        />
      </div>

      {/* Employee-wise Task & Attendance Overview */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-900">
            Employee-wise Progress &amp; Attendance Today
          </h3>
          <Link to="/task-history" className="text-xs text-blue-600 hover:underline">
            View full history
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Employee</th>
                <th className="py-2.5 px-4 font-semibold">Attendance</th>
                <th className="py-2.5 px-4 font-semibold">Hours Today</th>
                <th className="py-2.5 px-4 font-semibold">In Progress</th>
                <th className="py-2.5 px-4 font-semibold">Completed</th>
                <th className="py-2.5 px-4 font-semibold">Blocked</th>
                <th className="py-2.5 px-4 font-semibold">Latest Update Today</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employeeOverview.map((row) => (
                <tr key={row.employee.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {row.employee.full_name}
                    <span className="block text-[11px] text-slate-400 font-normal">
                      {row.employee.job_title || row.employee.department}
                    </span>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                        row.isCheckedIn
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          row.isCheckedIn ? 'bg-emerald-500' : 'bg-slate-400'
                        }`}
                      />
                      {row.isCheckedIn ? 'Checked In' : 'Offline'}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-700 whitespace-nowrap">
                    {formatMinutesToHours(row.totalMinutesToday)}
                  </td>
                  <td className="py-3 px-4 text-blue-700 font-semibold">{row.inProgress}</td>
                  <td className="py-3 px-4 text-emerald-700 font-semibold">{row.completed}</td>
                  <td className="py-3 px-4 text-rose-600 font-semibold">{row.blocked}</td>
                  <td className="py-3 px-4 max-w-xs">
                    {row.latestUpdate ? (
                      <div>
                        <p className="text-slate-800 line-clamp-1">
                          {row.latestUpdate.worked_on}
                        </p>
                        {row.latestUpdate.blockers && (
                          <p className="text-red-600 text-[11px] line-clamp-1">
                            Blocker: {row.latestUpdate.blockers}
                          </p>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-400">No update today</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Productivity Chart + Today's Updates + Overdue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Task Distribution
          </h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Today&apos;s Updates ({todayUpdates.length})
            </h3>
            <Link to="/daily-updates" className="text-xs text-blue-600 hover:underline">
              See all
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {todayUpdates.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                No updates submitted today yet.
              </p>
            ) : (
              todayUpdates.slice(0, 8).map((u) => (
                <div key={u.id} className="p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      {u.author?.full_name}
                    </span>
                    <StatusBadge status={u.status_snapshot} />
                  </div>
                  <p className="text-slate-600 line-clamp-2">{u.worked_on}</p>
                  <p className="text-[10px] text-slate-400">
                    {u.task?.title} · {formatDateTime(u.created_at)}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              Overdue Tasks ({overdueTasks.length})
            </h3>
            <Link to="/tasks" className="text-xs text-blue-600 hover:underline">
              Open board
            </Link>
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {overdueTasks.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                No overdue tasks. Great job!
              </p>
            ) : (
              overdueTasks.slice(0, 8).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTask(t)}
                  className="w-full text-left p-3 hover:bg-slate-50 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {t.title}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {t.assignee?.full_name || 'Unassigned'}
                    </p>
                    <div className="mt-1">
                      <PriorityBadge priority={t.priority} />
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 shrink-0">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {formatShortDate(t.due_date)}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      <TaskFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={loadAll}
        employees={employees}
      />

      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onTaskUpdated={loadAll}
      />
    </div>
  );
}
