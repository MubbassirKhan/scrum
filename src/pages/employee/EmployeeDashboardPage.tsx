import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Clock,
  ListTodo,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  ShieldAlert,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { attendanceService } from '../../services/attendance.service';
import { tasksService } from '../../services/tasks.service';
import type {
  CheckinRecord,
  LanStatusResponse,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../../types/models';
import { MetricCard } from '../../components/ui/MetricCard';
import { TaskKanbanBoard } from '../../components/tasks/TaskKanbanBoard';
import { TaskModal } from '../../components/tasks/TaskModal';
import { useRealtime } from '../../hooks/useRealtime';
import {
  calculateMinutesBetween,
  formatCheckinDuration,
  formatMinutesToDuration,
  formatShortDate,
  formatTime12h,
  getTodayISODate,
} from '../../utils/format';

export function EmployeeDashboardPage() {
  const { user, displayName } = useAuth();
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [lanStatus, setLanStatus] = useState<LanStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [attBusy, setAttBusy] = useState(false);
  const [attError, setAttError] = useState<string | null>(null);

  // Quick Task Creation
  const [taskName, setTaskName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [startDate, setStartDate] = useState(getTodayISODate());
  const [dueDate, setDueDate] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);

  const today = getTodayISODate();

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [taskList, checkinList, lan] = await Promise.all([
        tasksService.listByEmployee(user.id),
        attendanceService.listByEmployee(user.id),
        attendanceService.getLanStatus(),
      ]);
      setTasks(taskList);
      setCheckins(checkinList);
      setLanStatus(lan);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtime({
    channel: `emp-tasks-${user?.id ?? 'x'}`,
    table: 'tasks',
    filter: user?.id ? `e_id=eq.${user.id}` : undefined,
    enabled: Boolean(user?.id),
    onChange: loadData,
  });

  useRealtime({
    channel: `emp-checkins-${user?.id ?? 'x'}`,
    table: 'checkins',
    filter: user?.id ? `e_id=eq.${user.id}` : undefined,
    enabled: Boolean(user?.id),
    onChange: loadData,
  });

  const activeSession = checkins.find((c) => c.outtime === null) || null;
  const todayRecords = checkins.filter((c) => c.date === today);
  const latestToday = todayRecords[0] || null;

  const todayMinutes = todayRecords.reduce((sum, rec) => {
    return sum + calculateMinutesBetween(rec.intime, rec.outtime);
  }, 0);

  const handleCheckIn = async () => {
    if (!user?.id) return;
    setAttBusy(true);
    setAttError(null);
    try {
      await attendanceService.checkIn(user.id);
      await loadData();
    } catch (err) {
      setAttError(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setAttBusy(false);
    }
  };

  const handleCheckOut = async () => {
    if (!user?.id) return;
    setAttBusy(true);
    setAttError(null);
    try {
      await attendanceService.checkOut(user.id);
      await loadData();
    } catch (err) {
      setAttError(err instanceof Error ? err.message : 'Check-out failed.');
    } finally {
      setAttBusy(false);
    }
  };

  const handleQuickCreateTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!user?.id || !taskName.trim()) return;
    setCreatingTask(true);
    try {
      await tasksService.create({
        e_id: user.id,
        task_name: taskName.trim(),
        description: description.trim() || null,
        priority,
        status: 'To Do',
        start_date: startDate || null,
        due_date: dueDate || null,
      });
      setTaskName('');
      setDescription('');
      setPriority('Medium');
      setStartDate(getTodayISODate());
      setDueDate('');
      await loadData();
    } finally {
      setCreatingTask(false);
    }
  };

  const handleMoveStatus = async (taskId: string, status: TaskStatus) => {
    await tasksService.update(taskId, { status });
    await loadData();
  };

  const handleDeleteTask = async (taskId: string) => {
    await tasksService.remove(taskId);
    await loadData();
  };

  const totalTasks = tasks.length;
  const todoCount = tasks.filter((t) => t.status === 'To Do').length;
  const inProgressCount = tasks.filter((t) => t.status === 'In Progress').length;
  const blockedCount = tasks.filter((t) => t.status === 'Blocked').length;
  const completedCount = tasks.filter((t) => t.status === 'Completed').length;

  const isLanAuthorized = Boolean(lanStatus?.authorized);

  if (loading) {
    return <div className="p-8 text-center text-xs text-slate-500">Loading dashboard...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Attendance Section */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-base font-semibold text-slate-900">
                Welcome, {displayName}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                  activeSession
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    activeSession ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                {activeSession ? 'Checked In' : 'Not Checked In'}
              </span>

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                  isLanAuthorized
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {isLanAuthorized ? (
                  <Wifi className="w-3 h-3" />
                ) : (
                  <ShieldAlert className="w-3 h-3" />
                )}
                {isLanAuthorized ? 'Office LAN Authorized' : 'Outside Office LAN'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 pt-1">
              <span>
                Date: <strong className="text-slate-900">{formatShortDate(today)}</strong>
              </span>
              <span>
                Check-in:{' '}
                <strong className="text-slate-900">
                  {latestToday ? formatTime12h(latestToday.intime) : '—'}
                </strong>
              </span>
              <span>
                Check-out:{' '}
                <strong className="text-slate-900">
                  {latestToday?.outtime ? formatTime12h(latestToday.outtime) : '—'}
                </strong>
              </span>
              <span>
                Total Working Hours:{' '}
                <strong className="text-slate-900">
                  {latestToday
                    ? formatCheckinDuration(
                        latestToday.intime,
                        latestToday.outtime,
                        latestToday.total_time
                      )
                    : formatMinutesToDuration(todayMinutes)}
                </strong>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={attBusy || !isLanAuthorized || Boolean(activeSession)}
              onClick={handleCheckIn}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <LogIn className="w-4 h-4" />
              Check In
            </button>
            <button
              type="button"
              disabled={attBusy || !isLanAuthorized || !activeSession}
              onClick={handleCheckOut}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <LogOut className="w-4 h-4" />
              Check Out
            </button>
          </div>
        </div>

        {!isLanAuthorized && (
          <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Attendance is only available through the authorized office network. Please
              connect to the office LAN.
            </span>
          </div>
        )}

        {attError && (
          <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
            {attError}
          </div>
        )}
      </div>

      {/* Task Overview Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <MetricCard label="Total Tasks" value={totalTasks} icon={ListTodo} accent="blue" />
        <MetricCard label="To Do" value={todoCount} icon={Clock} accent="slate" />
        <MetricCard
          label="In Progress"
          value={inProgressCount}
          icon={Loader2}
          accent="indigo"
        />
        <MetricCard
          label="Blocked"
          value={blockedCount}
          icon={AlertOctagon}
          accent="rose"
        />
        <MetricCard
          label="Completed"
          value={completedCount}
          icon={CheckCircle2}
          accent="emerald"
        />
      </div>

      {/* Quick Task Creation */}
      <form
        onSubmit={handleQuickCreateTask}
        className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            Quick Task Creation
          </h3>
          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setModalOpen(true);
            }}
            className="text-xs font-medium text-blue-600 hover:underline"
          >
            Open full form
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
          <input
            type="text"
            required
            value={taskName}
            onChange={(e) => setTaskName(e.target.value)}
            placeholder="Task Name *"
            className="md:col-span-2 px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
            className="md:col-span-1 px-3 py-2 text-xs border border-slate-300 rounded-md"
          />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Critical">Critical</option>
          </select>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            title="Start Date"
            className="px-2.5 py-2 text-xs border border-slate-300 rounded-md"
          />
          <div className="flex gap-2">
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              title="Due Date"
              className="flex-1 min-w-0 px-2.5 py-2 text-xs border border-slate-300 rounded-md"
            />
            <button
              type="submit"
              disabled={creatingTask || !taskName.trim()}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Add
            </button>
          </div>
        </div>
      </form>

      {/* My Task Board (Kanban) */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">My Task Board</h3>
        <TaskKanbanBoard
          tasks={tasks}
          onMoveStatus={handleMoveStatus}
          onEditTask={(task) => {
            setEditingTask(task);
            setModalOpen(true);
          }}
          onDeleteTask={handleDeleteTask}
        />
      </div>

      {user?.id && (
        <TaskModal
          open={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setEditingTask(null);
          }}
          onSaved={loadData}
          initialTask={editingTask}
          defaultEmployeeId={user.id}
        />
      )}
    </div>
  );
}
