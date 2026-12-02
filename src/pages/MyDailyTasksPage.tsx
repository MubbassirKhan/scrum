import { useState, useEffect, useCallback, type FormEvent } from 'react';
import {
  Plus,
  Search,
  Calendar,
  AlertCircle,
  MessageSquarePlus,
  Clock,
} from 'lucide-react';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Task, TaskPriority, TaskStatus } from '../types/database';
import { PriorityBadge } from '../components/ui/Badges';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskDetailDrawer } from '../components/tasks/TaskDetailDrawer';
import { formatShortDate, getTodayISODate, isTaskOverdue } from '../utils/date';
import { useRealtimeSubscription } from '../hooks/useRealtimeSubscription';

const STATUSES: TaskStatus[] = ['To Do', 'In Progress', 'Blocked', 'In Review', 'Completed'];

export function MyDailyTasksPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Ultra-fast quick add
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('Medium');
  const [quickAdding, setQuickAdding] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);

  const loadTasks = useCallback(async () => {
    if (!user?.id) return;
    const { data } = await supabase
      .from('tasks')
      .select('*, assignee:profiles!tasks_assigned_to_fkey(id, full_name, email)')
      .or(`assigned_to.eq.${user.id},created_by.eq.${user.id}`)
      .order('updated_at', { ascending: false });

    if (data) {
      setTasks(data as unknown as Task[]);
      setSelectedTask((prev) =>
        prev ? (data.find((t) => t.id === prev.id) as unknown as Task) || null : null
      );
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  useRealtimeSubscription({
    channelName: `my-tasks-${user?.id ?? 'anon'}`,
    table: 'tasks',
    onChange: loadTasks,
    enabled: Boolean(user?.id),
  });

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !user?.id) return;
    setQuickAdding(true);

    await supabase.from('tasks').insert({
      title: quickTitle.trim(),
      priority: quickPriority,
      status: 'To Do',
      assigned_to: user.id,
      created_by: user.id,
      start_date: getTodayISODate(),
    });

    setQuickTitle('');
    setQuickAdding(false);
    loadTasks();
  };

  const handleStatusChange = async (taskId: string, newStatus: TaskStatus) => {
    await supabase
      .from('tasks')
      .update({
        status: newStatus,
        completed_at: newStatus === 'Completed' ? new Date().toISOString() : null,
      })
      .eq('id', taskId);
    loadTasks();
  };

  const filteredTasks = tasks.filter((t) => {
    const matchesSearch =
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      (t.description || '').toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === 'ALL'
        ? true
        : statusFilter === 'ACTIVE'
        ? t.status !== 'Completed'
        : t.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-5">
      {/* Top Quick-Add Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Daily Task Workspace
            </h2>
            <p className="text-xs text-slate-500">
              Quickly add tasks, change status, and log daily progress updates without overwriting history.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
          >
            <Plus className="w-4 h-4" />
            Detailed Task
          </button>
        </div>

        <form onSubmit={handleQuickAdd} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Quick add a daily task (e.g., Implement API validation)..."
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <select
            value={quickPriority}
            onChange={(e) => setQuickPriority(e.target.value as TaskPriority)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="Low">Low Priority</option>
            <option value="Medium">Medium Priority</option>
            <option value="High">High Priority</option>
            <option value="Critical">Critical Priority</option>
          </select>
          <button
            type="submit"
            disabled={quickAdding || !quickTitle.trim()}
            className="px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium disabled:opacity-50"
          >
            {quickAdding ? 'Adding...' : 'Quick Add'}
          </button>
        </form>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search my tasks..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'ACTIVE', ...STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                statusFilter === st
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {st === 'ALL' ? 'All' : st === 'ACTIVE' ? 'Active' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Task List */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading tasks...</div>
        ) : filteredTasks.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No matching tasks found. Use the quick add bar above to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4 font-semibold">Task</th>
                  <th className="py-3 px-4 font-semibold">Priority</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Due Date</th>
                  <th className="py-3 px-4 font-semibold">Hours</th>
                  <th className="py-3 px-4 font-semibold text-right">Daily Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTasks.map((task) => {
                  const overdue = isTaskOverdue(task.due_date, task.status);
                  return (
                    <tr key={task.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => setSelectedTask(task)}
                          className="text-left font-medium text-slate-900 hover:text-blue-600"
                        >
                          {task.title}
                        </button>
                        {task.description && (
                          <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                            {task.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <PriorityBadge priority={task.priority} />
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={task.status}
                          onChange={(e) =>
                            handleStatusChange(task.id, e.target.value as TaskStatus)
                          }
                          className="px-2 py-1 text-xs font-medium border border-slate-300 rounded bg-white"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            overdue ? 'text-red-600 font-semibold' : 'text-slate-600'
                          }`}
                        >
                          {overdue ? (
                            <AlertCircle className="w-3.5 h-3.5" />
                          ) : (
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          )}
                          {formatShortDate(task.due_date)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-slate-400" />
                          {task.actual_hours || 0}h / {task.estimated_hours || 0}h
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedTask(task)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold border border-blue-200"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          Log Update
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <TaskFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSaved={loadTasks}
      />

      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onTaskUpdated={loadTasks}
      />
    </div>
  );
}
