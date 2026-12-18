import { useState } from 'react';
import { Calendar, Edit2, Trash2, AlertCircle, LoaderCircle, Inbox, CirclePlay, ShieldAlert, ScanEye, CircleCheck } from 'lucide-react';
import type { TaskRecord, TaskStatus } from '../../types/models';
import { TaskPriorityBadge } from '../ui/Badges';
import { formatShortDate, formatTaskStatus, isTaskOverdue } from '../../utils/format';

const COLUMNS: TaskStatus[] = [
  'To Do',
  'In Progress',
  'Blocked',
  'In Review',
  'Completed',
];

interface TaskKanbanBoardProps {
  tasks: TaskRecord[];
  onMoveStatus: (taskId: string, newStatus: TaskStatus) => Promise<void>;
  onEditTask: (task: TaskRecord) => void;
  onDeleteTask: (taskId: string) => Promise<void>;
  showAssignee?: boolean;
}

const STATUS_ICONS = {
  'To Do': Inbox,
  'In Progress': CirclePlay,
  Blocked: ShieldAlert,
  'In Review': ScanEye,
  Completed: CircleCheck,
};

export function TaskKanbanBoard({
  tasks,
  onMoveStatus,
  onEditTask,
  onDeleteTask,
  showAssignee = false,
}: TaskKanbanBoardProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [savingTask, setSavingTask] = useState<{
    id: string;
    name: string;
    status: TaskStatus;
  } | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  const handleDrop = async (newStatus: TaskStatus) => {
    if (!draggedId || savingTask) return;

    const task = tasks.find((item) => item.id === draggedId);
    setDraggedId(null);
    if (!task || task.status === newStatus) return;

    setSavingTask({ id: task.id, name: task.task_name, status: newStatus });
    setMoveError(null);
    try {
      await onMoveStatus(task.id, newStatus);
    } catch (error) {
      setMoveError(error instanceof Error ? error.message : 'Could not update task status.');
    } finally {
      setSavingTask(null);
    }
  };

  return (
    <div className="space-y-3">
      {savingTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/25 p-4 backdrop-blur-[1px]">
          <div
            className="flex w-full max-w-sm items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="task-update-title"
            aria-describedby="task-update-description"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50">
              <LoaderCircle className="h-5 w-5 animate-spin text-blue-600" />
            </div>
            <div className="min-w-0">
              <h2 id="task-update-title" className="text-sm font-semibold text-slate-900">
                Updating task
              </h2>
              <p id="task-update-description" className="mt-1 truncate text-xs text-slate-600">
                <span className="font-medium text-slate-800">{savingTask.name}</span>
                {' '}to {formatTaskStatus(savingTask.status)}
              </p>
            </div>
          </div>
        </div>
      )}
      {moveError && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {moveError}
        </div>
      )}
      <div className="task-board-grid grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3.5 items-start">
        {COLUMNS.map((colStatus) => {
          const colTasks = tasks.filter((t) => t.status === colStatus);
          const StatusIcon = STATUS_ICONS[colStatus];
          return (
            <div
              key={colStatus}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void handleDrop(colStatus);
              }}
              data-status={colStatus}
              className="board-lane flex flex-col gap-2"
            >
              <div className="lane-header flex items-center justify-between px-1.5 py-1">
                <span className="lane-title text-xs font-semibold text-slate-800">{formatTaskStatus(colStatus)}</span>
                <span className="lane-count px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 tabular-nums">
                  {colTasks.length}
                </span>
              </div>

              {colTasks.length === 0 && (
                <div className="empty-lane">
                  <StatusIcon size={22} aria-hidden="true" />
                  <span>No tasks</span>
                </div>
              )}
              {colTasks.map((task) => {
                const overdue = isTaskOverdue(task.due_date, task.status);
                return (
                  <div
                    key={task.id}
                    draggable={!savingTask}
                    onDragStart={() => setDraggedId(task.id)}
                    onDragEnd={() => setDraggedId(null)}
                    aria-busy={savingTask?.id === task.id}
                    className={`task-card bg-white border border-slate-200 rounded-md p-3 shadow-xs hover:border-blue-400 transition-colors space-y-2 cursor-grab active:cursor-grabbing ${
                      draggedId === task.id ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <TaskPriorityBadge priority={task.priority} />
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditTask(task)}
                          className="p-1 text-slate-400 hover:text-slate-700 rounded"
                          title="Edit task"
                        >
                          <Edit2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTask(task.id)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                          title="Delete task"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs font-semibold text-slate-900 leading-snug">
                      {task.task_name}
                    </p>

                    {task.description && (
                      <p className="text-[11px] text-slate-500 line-clamp-2">
                        {task.description}
                      </p>
                    )}

                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      {showAssignee ? (
                        <span className="truncate font-medium text-slate-600">
                          {task.employee?.name || 'Employee'}
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          {formatShortDate(task.start_date)}
                        </span>
                      )}

                      {task.due_date && (
                        <span
                          className={`inline-flex items-center gap-1 shrink-0 ${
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
    </div>
  );
}
