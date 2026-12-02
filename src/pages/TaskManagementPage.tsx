import { useState, useEffect, useCallback } from 'react';
import {
  Plus,
  Search,
  LayoutGrid,
  List,
  Calendar,
  Edit2,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Profile, Task, TaskPriority, TaskStatus, Team } from '../types/database';
import { PriorityBadge, StatusBadge } from '../components/ui/Badges';
import { TaskFormModal } from '../components/tasks/TaskFormModal';
import { TaskDetailDrawer } from '../components/tasks/TaskDetailDrawer';
import { formatShortDate, isTaskOverdue } from '../utils/date';
import { useRealtimeSubscription } from '../hooks/useRealtimeSubscription';

const COLUMNS: TaskStatus[] = [
  'To Do',
  'In Progress',
  'Blocked',
  'In Review',
  'Completed',
];

const PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Critical'];

export function TaskManagementPage() {
  const { user, isAdmin } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<string>('ALL');
  const [employeeFilter, setEmployeeFilter] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    const tasksQuery = isAdmin
      ? supabase
          .from('tasks')
          .select('*, assignee:profiles!tasks_assigned_to_fkey(id, full_name, department)')
          .order('updated_at', { ascending: false })
      : supabase
          .from('tasks')
          .select('*, assignee:profiles!tasks_assigned_to_fkey(id, full_name, department)')
          .or(`assigned_to.eq.${user.id},created_by.eq.${user.id}`)
          .order('updated_at', { ascending: false });

    const [tasksRes, empRes, teamRes] = await Promise.all([
      tasksQuery,
      isAdmin
        ? supabase.from('profiles').select('*').eq('is_active', true).order('full_name')
        : Promise.resolve({ data: [] }),
      supabase.from('teams').select('*').order('name'),
    ]);

    if (tasksRes.data) {
      setTasks(tasksRes.data as unknown as Task[]);
      setSelectedTask((prev) =>
        prev
          ? (tasksRes.data.find((t) => t.id === prev.id) as unknown as Task) || null
          : null
      );
    }
    if (empRes.data) setEmployees(empRes.data as Profile[]);
    if (teamRes.data) setTeams(teamRes.data as Team[]);
    setLoading(false);
  }, [user?.id, isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeSubscription({
    channelName: 'task-board-realtime',
    table: 'tasks',
    onChange: loadData,
    enabled: Boolean(user?.id),
  });

  const handleMoveStatus = async (taskId: string, newStatus: TaskStatus) => {
    await supabase
      .from('tasks')
      .update({
        status: newStatus,
        completed_at: newStatus === 'Completed' ? new Date().toISOString() : null,
      })
      .eq('id', taskId);
    loadData();
  };

  const filteredTasks = tasks.filter((t) => {
    if (
      search.trim() &&
      !t.title.toLowerCase().includes(search.toLowerCase()) &&
      !(t.description || '').toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
    if (isAdmin && employeeFilter !== 'ALL' && t.assigned_to !== employeeFilter) {
      return false;
    }
    if (dateFilter && t.due_date !== dateFilter) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between">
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
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          {isAdmin && (
            <select
              value={employeeFilter}
              onChange={(e) => setEmployeeFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.full_name}
                </option>
              ))}
            </select>
          )}

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            title="Filter by due date"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="text-xs text-blue-600 hover:underline"
            >
              Clear date
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 justify-end">
          <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium ${
                viewMode === 'kanban'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              List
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
        <div className="p-8 text-center text-sm text-slate-500">Loading tasks...</div>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4 items-start">
          {COLUMNS.map((columnStatus) => {
            const columnTasks = filteredTasks.filter((t) => t.status === columnStatus);
            return (
              <div
                key={columnStatus}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedTaskId) {
                    handleMoveStatus(draggedTaskId, columnStatus);
                    setDraggedTaskId(null);
                  }
                }}
                className="bg-slate-100/80 border border-slate-200 rounded-lg p-3 min-h-[420px] flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between px-1 pb-1">
                  <span className="text-xs font-semibold text-slate-800">
                    {columnStatus}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-600">
                    {columnTasks.length}
                  </span>
                </div>

                {columnTasks.map((task) => {
                  const overdue = isTaskOverdue(task.due_date, task.status);
                  return (
                    <div
                      key={task.id}
                      draggable
                      onDragStart={() => setDraggedTaskId(task.id)}
                      onClick={() => setSelectedTask(task)}
                      className="bg-white border border-slate-200 rounded-md p-3 shadow-xs hover:border-blue-400 cursor-pointer space-y-2 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <PriorityBadge priority={task.priority} />
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingTask(task);
                              setModalOpen(true);
                            }}
                            className="p-1 text-slate-400 hover:text-slate-700 rounded"
                            title="Edit task"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      <p className="text-xs font-semibold text-slate-900 leading-snug">
                        {task.title}
                      </p>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                        <span className="truncate max-w-[110px]">
                          {task.assignee?.full_name || 'Unassigned'}
                        </span>
                        {task.due_date && (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              overdue ? 'text-red-600 font-semibold' : ''
                            }`}
                          >
                            {overdue ? (
                              <AlertCircle className="w-3 h-3" />
                            ) : (
                              <Calendar className="w-3 h-3" />
                            )}
                            {formatShortDate(task.due_date)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4 font-semibold">Title</th>
                  <th className="py-3 px-4 font-semibold">Assignee</th>
                  <th className="py-3 px-4 font-semibold">Priority</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Due Date</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTasks.map((task) => (
                  <tr key={task.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setSelectedTask(task)}
                        className="font-semibold text-slate-900 hover:text-blue-600 text-left"
                      >
                        {task.title}
                      </button>
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {task.assignee?.full_name || 'Unassigned'}
                    </td>
                    <td className="py-3 px-4">
                      <PriorityBadge priority={task.priority} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={task.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {formatShortDate(task.due_date)}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => setSelectedTask(task)}
                        className="text-blue-600 hover:underline font-medium"
                      >
                        Details
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTask(task);
                            setModalOpen(true);
                          }}
                          className="text-slate-600 hover:underline font-medium"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <TaskFormModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        onSaved={loadData}
        initialTask={editingTask}
        employees={employees}
        teams={teams}
      />

      <TaskDetailDrawer
        task={selectedTask}
        onClose={() => setSelectedTask(null)}
        onTaskUpdated={loadData}
      />
    </div>
  );
}
