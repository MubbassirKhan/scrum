import { useCallback, useEffect, useState } from 'react';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { tasksService } from '../../services/tasks.service';
import { employeesService } from '../../services/employees.service';
import type { EmployeeRecord, TaskRecord, TaskStatus } from '../../types/models';
import { TaskKanbanBoard } from '../../components/tasks/TaskKanbanBoard';
import { TaskModal } from '../../components/tasks/TaskModal';
import { TaskPriorityBadge, TaskStatusBadge } from '../../components/ui/Badges';
import { EmptyState } from '../../components/ui/EmptyState';
import { formatShortDate } from '../../utils/format';
import { useRealtime } from '../../hooks/useRealtime';

export function AdminAllTasksPage() {
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'kanban' | 'table'>('kanban');

  const [search, setSearch] = useState('');
  const [empFilter, setEmpFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dueDateFilter, setDueDateFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskRecord | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [taskList, empList] = await Promise.all([
        tasksService.listAll(),
        employeesService.listAll(),
      ]);
      setTasks(taskList);
      setEmployees(empList);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtime({ channel: 'adm-all-tasks', table: 'tasks', onChange: loadData });

  const handleMoveStatus = async (taskId: string, status: TaskStatus) => {
    await tasksService.update(taskId, { status });
    await loadData();
  };

  const handleDelete = async (taskId: string) => {
    await tasksService.remove(taskId);
    await loadData();
  };

  const departments = Array.from(
    new Set(employees.map((e) => e.department).filter(Boolean) as string[])
  );

  const filtered = tasks.filter((t) => {
    if (
      search.trim() &&
      !t.task_name.toLowerCase().includes(search.toLowerCase()) &&
      !(t.description || '').toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    if (empFilter !== 'ALL' && t.e_id !== empFilter) return false;
    if (deptFilter !== 'ALL' && t.employee?.department !== deptFilter) return false;
    if (priorityFilter !== 'ALL' && t.priority !== priorityFilter) return false;
    if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
    if (dueDateFilter && t.due_date !== dueDateFilter) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="section-line"><h2>Task workspace</h2><span>{filtered.length} of {tasks.length} tasks</span></div>
      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col xl:flex-row gap-3 items-stretch xl:items-center justify-between">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[180px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks..."
              className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
            />
          </div>

          <select
            value={empFilter}
            onChange={(e) => setEmpFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="ALL">All Employees</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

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

          <input
            type="date"
            value={dueDateFilter}
            onChange={(e) => setDueDateFilter(e.target.value)}
            title="Filter by Due Date"
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
          />
          {dueDateFilter && (
            <button
              type="button"
              onClick={() => setDueDateFilter('')}
              className="text-xs text-blue-600 hover:underline"
            >
              Clear
            </button>
          )}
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
            Assign Task
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-slate-500">Loading tasks...</div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={LayoutGrid}
          title="No tasks match filters"
          description="Assign a task to an employee or clear your active filters."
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
          showAssignee
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4 font-semibold">Task</th>
                  <th className="py-3 px-4 font-semibold">Employee</th>
                  <th className="py-3 px-4 font-semibold">Department</th>
                  <th className="py-3 px-4 font-semibold">Priority</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Due Date</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {t.task_name}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {t.employee?.name || '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {t.employee?.department || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <TaskPriorityBadge priority={t.priority} />
                    </td>
                    <td className="py-3 px-4">
                      <TaskStatusBadge status={t.status} />
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      {formatShortDate(t.due_date)}
                    </td>
                    <td className="py-3 px-4 text-right space-x-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTask(t);
                          setModalOpen(true);
                        }}
                        className="text-blue-600 hover:underline font-medium"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(t.id)}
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

      <TaskModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTask(null);
        }}
        onSaved={loadData}
        initialTask={editingTask}
        defaultEmployeeId={employees[0]?.id || ''}
        employees={employees}
        allowAssigneeSelect
      />
    </div>
  );
}
