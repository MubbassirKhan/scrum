import { useCallback, useEffect, useState } from 'react';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { tasksService } from '../../services/tasks.service';
import type { TaskPriority, TaskRecord, TaskStatus } from '../../types/models';
import { TaskKanbanBoard } from '../../components/tasks/TaskKanbanBoard';
import { TaskModal } from '../../components/tasks/TaskModal';
import { TaskPriorityBadge, TaskStatusBadge } from '../../components/ui/Badges';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatShortDate } from '../../utils/format';
import { useRealtime } from '../../hooks/useRealtime';

export function MyTasksPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'kanban' | 'table'>('kanban');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);

  const loadTasks = useCallback(async () => {
    if (!user?.id) return;
    try {
      const data = await tasksService.listByEmployee(user.id);
      setTasks(data);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  useRealtime({
    channel: `my-tasks-${user?.id ?? 'x'}`,
    table: 'tasks',
    filter: user?.id ? `e_id=eq.${user.id}` : undefined,
    enabled: Boolean(user?.id),
    onChange: loadTasks,
  });

  const handleMoveStatus = async (taskId: string, status: TaskStatus) => {
    await tasksService.update(taskId, { status });
    await loadTasks();
  };

  const handleDelete = async (taskId: string) => {
    await tasksService.remove(taskId);
    await loadTasks();
  };

  const filtered = tasks.filter((t) => {
    if (
      search.trim() &&
      !t.task_name.toLowerCase().includes(search.toLowerCase()) &&
      !(t.description || '').toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    if (priorityFilter !== 'ALL' && t.priority !== (priorityFilter as TaskPriority)) {
      return false;
    }
    if (statusFilter !== 'ALL' && t.status !== (statusFilter as TaskStatus)) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="section-line"><h2>Personal task board</h2><span>{filtered.length} of {tasks.length} tasks</span></div>
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="ALL">All Priorities</option>
            <option value="Low">Low</option>
            <option value="Medium">Medium</option>
            <option value="High">High</option>
            <option value="Critical">Critical</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="To Do">To Do</option>
            <option value="In Progress">In Progress</option>
            <option value="Blocked">Blocked</option>
            <option value="In Review">In Review</option>
            <option value="Completed">Completed</option>
          </select>
        </div>

        <div className="flex items-center gap-2 justify-end">
          <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setView('kanban')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium ${
                view === 'kanban'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => setView('table')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium ${
                view === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              Table
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingTask(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            New Task
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">Loading tasks...</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="No tasks found"
          description="Create a new task or adjust your search and filter criteria."
          action={
            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              Create Task
            </button>
          }
        />
      ) : view === 'kanban' ? (
        <TaskKanbanBoard
          tasks={filtered}
          onMoveStatus={handleMoveStatus}
          onEditTask={(t) => {
            setEditingTask(t);
            setModalOpen(true);
          }}
          onDeleteTask={handleDelete}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4 font-semibold">Task Name</th>
                  <th className="py-3 px-4 font-semibold">Priority</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Start Date</th>
                  <th className="py-3 px-4 font-semibold">Due Date</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((task) => (
                  <tr key={task.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{task.task_name}</p>
                      {task.description && (
                        <p className="text-[11px] text-slate-500 line-clamp-1">
                          {task.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <TaskPriorityBadge priority={task.priority} />
                    </td>
                    <td className="py-3 px-4">
                      <TaskStatusBadge status={task.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {formatShortDate(task.start_date)}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {formatShortDate(task.due_date)}
                    </td>
                    <td className="py-3 px-4 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTask(task);
                          setModalOpen(true);
                        }}
                        className="text-blue-600 hover:underline font-medium"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(task.id)}
                        className="text-red-600 hover:underline font-medium"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {user?.id && (
        <TaskModal
          open={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setEditingTask(null);
          }}
          onSaved={loadTasks}
          initialTask={editingTask}
          defaultEmployeeId={user.id}
        />
      )}
    </div>
  );
}
