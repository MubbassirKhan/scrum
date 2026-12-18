import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type {
  EmployeeRecord,
  TaskPriority,
  TaskRecord,
  TaskStatus,
} from '../../types/models';
import { tasksService } from '../../services/tasks.service';
import { formatTaskStatus, getTodayISODate } from '../../utils/format';
import { DropdownSelect } from '../ui/DropdownSelect';

interface TaskModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  initialTask?: TaskRecord | null;
  defaultEmployeeId: string;
  employees?: EmployeeRecord[];
  allowAssigneeSelect?: boolean;
}

const PRIORITIES: TaskPriority[] = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES: TaskStatus[] = [
  'To Do',
  'In Progress',
  'Blocked',
  'In Review',
  'Completed',
];

export function TaskModal({
  open,
  onClose,
  onSaved,
  initialTask,
  defaultEmployeeId,
  employees = [],
  allowAssigneeSelect = false,
}: TaskModalProps) {
  const [taskName, setTaskName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [status, setStatus] = useState<TaskStatus>('To Do');
  const [eId, setEId] = useState(defaultEmployeeId);
  const [startDate, setStartDate] = useState(getTodayISODate());
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTask) {
      setTaskName(initialTask.task_name);
      setDescription(initialTask.description || '');
      setPriority(initialTask.priority);
      setStatus(initialTask.status);
      setEId(initialTask.e_id);
      setStartDate(initialTask.start_date || getTodayISODate());
      setDueDate(initialTask.due_date || '');
    } else {
      setTaskName('');
      setDescription('');
      setPriority('Medium');
      setStatus('To Do');
      setEId(defaultEmployeeId);
      setStartDate(getTodayISODate());
      setDueDate('');
    }
    setError(null);
  }, [initialTask, defaultEmployeeId, open]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskName.trim()) {
      setError('Task name is required.');
      return;
    }
    if (!eId) {
      setError('Please select an employee.');
      return;
    }

    setSaving(true);
    setError(null);

    try {
      if (initialTask) {
        await tasksService.update(initialTask.id, {
          e_id: eId,
          task_name: taskName.trim(),
          description: description.trim() || null,
          priority,
          status,
          start_date: startDate || null,
          due_date: dueDate || null,
        });
      } else {
        await tasksService.create({
          e_id: eId,
          task_name: taskName.trim(),
          description: description.trim() || null,
          priority,
          status,
          start_date: startDate || null,
          due_date: dueDate || null,
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save task.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            {initialTask ? 'Edit Task' : 'Create Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Task Name *
            </label>
            <input
              type="text"
              required
              value={taskName}
              onChange={(e) => setTaskName(e.target.value)}
              placeholder="e.g., Implement OAuth callback handler"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add task details or acceptance criteria..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {allowAssigneeSelect && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assign to Employee *
              </label>
              <DropdownSelect
                ariaLabel="Assign to employee"
                value={eId}
                onChange={setEId}
                placeholder="Select employee"
                required
                className="w-full"
                options={employees.map(emp => ({
                  value: emp.id,
                  label: `${emp.name} (${emp.department || 'General'})`,
                }))}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Priority
              </label>
              <DropdownSelect
                ariaLabel="Priority"
                value={priority}
                onChange={value => setPriority(value as TaskPriority)}
                className="w-full"
                options={PRIORITIES.map(priority => ({ value: priority, label: priority }))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Status
              </label>
              <DropdownSelect
                ariaLabel="Status"
                value={status}
                onChange={value => setStatus(value as TaskStatus)}
                className="w-full"
                options={STATUSES.map(status => ({ value: status, label: formatTaskStatus(status) }))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : initialTask ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
