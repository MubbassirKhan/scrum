import { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  Clock,
  ListTodo,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  Calendar,
  AlertCircle,
  MessageSquarePlus,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { AttendanceRecord, Task, TaskDailyUpdate } from '../types/database';
import { StatCard } from '../components/ui/StatCard';
import { PriorityBadge, StatusBadge } from '../components/ui/Badges';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskDetailDrawer } from '../components/tasks/TaskDetailDrawer';
import {
  calculateElapsedMinutes,
  formatMinutesToHours,
  formatShortDate,
  formatTime,
  getTodayISODate,
  isTaskOverdue,
} from '../utils/date';
import { useRealtimeSubscription } from '../hooks/useRealtimeSubscription';

export function EmployeeDashboardPage() {
  const { user, profile } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [todayUpdates, setTodayUpdates] = useState<TaskDailyUpdate[]>([]);
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord[]>([]);
  const [openSession, setOpenSession] = useState<AttendanceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [attLoading, setAttLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const today = getTodayISODate();

  const loadDashboard = useCallback(async () => {
    if (!user?.id) return;
    const [tasksRes, updatesRes, attRes, openRes] = await Promise.all([
      supabase
        .from('tasks')
        .select('*')
        .or(`assigned_to.eq.${user.id},created_by.eq.${user.id}`)
        .order('due_date', { ascending: true, nullsFirst: false }),
      supabase
        .from('task_daily_updates')
        .select('*, task:tasks!task_daily_updates_task_id_fkey(id, title)')
        .eq('user_id', user.id)
        .eq('update_date', today)
        .order('created_at', { ascending: false }),
      supabase
        .from('attendance')
        .select('*')
        .eq('user_id', user.id)
        .eq('work_date', today),
      supabase
        .from('attendance')
        .select('*')
        .eq('user_id', user.id)
        .is('check_out', null)
        .limit(1)
        .maybeSingle(),
    ]);

    if (tasksRes.data) {
      setTasks(tasksRes.data as Task[]);
      setSelectedTask((prev) =>
        prev ? (tasksRes.data.find((t) => t.id === prev.id) as Task) || null : null
      );
    }
    if (updatesRes.data) setTodayUpdates(updatesRes.data as unknown as TaskDailyUpdate[]);
    if (attRes.data) setTodayAttendance(attRes.data as AttendanceRecord[]);
    setOpenSession((openRes.data as AttendanceRecord) || null);
    setLoading(false);
  }, [user?.id, today]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useRealtimeSubscription({
    channelName: `emp-dash-tasks-${user?.id ?? 'anon'}`,
    table: 'tasks',
    onChange: loadDashboard,
    enabled: Boolean(user?.id),
  });

  useRealtimeSubscription({
    channelName: `emp-dash-updates-${user?.id ?? 'anon'}`,
    table: 'task_daily_updates',
    onChange: loadDashboard,
    enabled: Boolean(user?.id),
  });

  useRealtimeSubscription({
    channelName: `emp-dash-att-${user?.id ?? 'anon'}`,
    table: 'attendance',
    onChange: loadDashboard,
    enabled: Boolean(user?.id),
  });

  const handleCheckIn = async () => {
    if (!user?.id || openSession) return;
    setAttLoading(true);
    await supabase.from('attendance').insert({
      user_id: user.id,
      work_date: today,
      check_in: new Date().toISOString(),
      status: 'Checked In',
    });
    setAttLoading(false);
    loadDashboard();
  };

  const handleCheckOut = async () => {
    if (!openSession) return;
    setAttLoading(true);
    const checkOutIso = new Date().toISOString();
    await supabase
      .from('attendance')
      .update({
        check_out: checkOutIso,
        total_minutes: calculateElapsedMinutes(openSession.check_in, checkOutIso),
        status: openSession.work_date < today ? 'Incomplete' : 'Checked Out',
      })
      .eq('id', openSession.id);
    setAttLoading(false);
    loadDashboard();
  };

  const completedCount = tasks.filter((t) => t.status === 'Completed').length;
  const inProgressCount = tasks.filter((t) => t.status === 'In Progress').length;
  const pendingCount = tasks.filter(
    (t) => t.status === 'To Do' || t.status === 'Blocked' || t.status === 'In Review'
  ).length;

  const todayMinutes =
    todayAttendance
      .filter((r) => r.check_out !== null)
      .reduce((acc, r) => acc + (r.total_minutes || 0), 0) +
    (openSession && openSession.work_date === today
      ? calculateElapsedMinutes(openSession.check_in, null)
      : 0);

  const upcomingDeadlines = tasks
    .filter((t) => t.status !== 'Completed' && t.due_date)
    .slice(0, 5);

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading dashboard...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Welcome + Prominent Quick Actions */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Welcome back, {profile?.full_name || 'Employee'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {openSession
              ? `Checked in at ${formatTime(openSession.check_in)} · Working time today: ${formatMinutesToHours(todayMinutes)}`
              : `You are currently checked out · Working time today: ${formatMinutesToHours(todayMinutes)}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!openSession ? (
            <button
              type="button"
              disabled={attLoading}
              onClick={handleCheckIn}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <LogIn className="w-4 h-4" />
              Check In
            </button>
          ) : (
            <button
              type="button"
              disabled={attLoading}
              onClick={handleCheckOut}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              <LogOut className="w-4 h-4" />
              Check Out
            </button>
          )}

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Add Task
          </button>

          <Link
            to="/my-tasks"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
          >
            <MessageSquarePlus className="w-4 h-4" />
            Log Daily Update
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Working Hours Today"
          value={formatMinutesToHours(todayMinutes)}
          subtitle={openSession ? 'Checked In' : 'Checked Out'}
          icon={Clock}
          tone={openSession ? 'emerald' : 'slate'}
        />
        <StatCard
          title="My Tasks"
          value={tasks.length}
          icon={ListTodo}
          tone="blue"
        />
        <StatCard
          title="In Progress"
          value={inProgressCount}
          icon={Loader2}
          tone="indigo"
        />
        <StatCard
          title="Pending"
          value={pendingCount}
          subtitle="To Do / Blocked / Review"
          icon={AlertCircle}
          tone="amber"
        />
        <StatCard
          title="Completed"
          value={completedCount}
          icon={CheckCircle2}
          tone="emerald"
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Daily Updates */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <h3 className="text-sm font-semibold text-slate-900">
              Today&apos;s Daily Updates ({todayUpdates.length})
            </h3>
            <Link to="/daily-updates" className="text-xs text-blue-600 hover:underline">
              View all
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {todayUpdates.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                No updates logged today yet. Click a task to log your progress.
              </p>
            ) : (
              todayUpdates.map((u) => (
                <div key={u.id} className="p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      {u.task?.title || 'Task'}
                    </span>
                    <StatusBadge status={u.status_snapshot} />
                  </div>
                  <p className="text-slate-600">{u.worked_on}</p>
                  {u.blockers && (
                    <p className="text-red-600 font-medium">Blocker: {u.blockers}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Upcoming Deadlines */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <h3 className="text-sm font-semibold text-slate-900">
              Upcoming Deadlines
            </h3>
            <Link to="/my-tasks" className="text-xs text-blue-600 hover:underline">
              Manage tasks
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {upcomingDeadlines.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                No upcoming deadlines.
              </p>
            ) : (
              upcomingDeadlines.map((t) => {
                const overdue = isTaskOverdue(t.due_date, t.status);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedTask(t)}
                    className="w-full text-left p-4 hover:bg-slate-50 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {t.title}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <PriorityBadge priority={t.priority} />
                        <StatusBadge status={t.status} />
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs shrink-0 ${
                        overdue ? 'text-red-600 font-semibold' : 'text-slate-500'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      {formatShortDate(t.due_date)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      <TaskFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={loadDashboard}
      />

      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onTaskUpdated={loadDashboard}
      />
    </div>
  );
}
