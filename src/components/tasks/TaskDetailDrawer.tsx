import { useState, useEffect, useCallback, type FormEvent } from 'react';
import {
  X,
  Calendar,
  Clock,
  AlertTriangle,
  MessageSquare,
  PlusCircle,
  Send,
  History,
} from 'lucide-react';
import { supabase } from '../../utils/supabase';
import { useAuth } from '../../contexts/AuthContext';
import type {
  Task,
  TaskComment,
  TaskDailyUpdate,
  TaskStatus,
} from '../../types/database';
import { PriorityBadge, StatusBadge } from '../ui/Badges';
import { formatDayMonth, formatDateTime, formatShortDate, getTodayISODate } from '../../utils/date';
import { useRealtimeSubscription } from '../../hooks/useRealtimeSubscription';

interface TaskDetailDrawerProps {
  task: Task | null;
  onClose: () => void;
  onTaskUpdated: () => void;
}

const STATUSES: TaskStatus[] = [
  'To Do',
  'In Progress',
  'Blocked',
  'In Review',
  'Completed',
];

export function TaskDetailDrawer({
  task,
  onClose,
  onTaskUpdated,
}: TaskDetailDrawerProps) {
  const { user } = useAuth();
  const [updates, setUpdates] = useState<TaskDailyUpdate[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Daily update form state
  const [updateDate, setUpdateDate] = useState(getTodayISODate());
  const [workedOn, setWorkedOn] = useState('');
  const [pendingWork, setPendingWork] = useState('');
  const [blockers, setBlockers] = useState('');
  const [statusSnapshot, setStatusSnapshot] = useState<TaskStatus>('In Progress');
  const [hoursSpent, setHoursSpent] = useState('');
  const [submittingUpdate, setSubmittingUpdate] = useState(false);

  // Comment form state
  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDetails = useCallback(async () => {
    if (!task?.id) return;
    setLoadingHistory(true);
    const [updatesRes, commentsRes] = await Promise.all([
      supabase
        .from('task_daily_updates')
        .select('*, author:profiles!task_daily_updates_user_id_fkey(id, full_name, role)')
        .eq('task_id', task.id)
        .order('update_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('task_comments')
        .select('*, author:profiles!task_comments_user_id_fkey(id, full_name, role)')
        .eq('task_id', task.id)
        .order('created_at', { ascending: true }),
    ]);

    if (updatesRes.data) setUpdates(updatesRes.data as unknown as TaskDailyUpdate[]);
    if (commentsRes.data) setComments(commentsRes.data as unknown as TaskComment[]);
    setLoadingHistory(false);
  }, [task?.id]);

  useEffect(() => {
    if (task) {
      setStatusSnapshot(task.status);
      setUpdateDate(getTodayISODate());
      loadDetails();
    }
  }, [task, loadDetails]);

  useRealtimeSubscription({
    channelName: `task-updates-${task?.id ?? 'none'}`,
    table: 'task_daily_updates',
    filter: task?.id ? `task_id=eq.${task.id}` : undefined,
    onChange: loadDetails,
    enabled: Boolean(task?.id),
  });

  useRealtimeSubscription({
    channelName: `task-comments-${task?.id ?? 'none'}`,
    table: 'task_comments',
    filter: task?.id ? `task_id=eq.${task.id}` : undefined,
    onChange: loadDetails,
    enabled: Boolean(task?.id),
  });

  if (!task) return null;

  const handleQuickStatusChange = async (newStatus: TaskStatus) => {
    const { error: err } = await supabase
      .from('tasks')
      .update({
        status: newStatus,
        completed_at: newStatus === 'Completed' ? new Date().toISOString() : null,
      })
      .eq('id', task.id);

    if (!err) {
      setStatusSnapshot(newStatus);
      onTaskUpdated();
    }
  };

  const handleAddDailyUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!workedOn.trim() || !user?.id) return;

    setSubmittingUpdate(true);
    setError(null);

    const hoursNum = hoursSpent ? Number(hoursSpent) : 0;

    // 1. Insert immutable historical record into task_daily_updates
    const { error: updateErr } = await supabase.from('task_daily_updates').insert({
      task_id: task.id,
      user_id: user.id,
      update_date: updateDate,
      worked_on: workedOn.trim(),
      pending_work: pendingWork.trim() || null,
      blockers: blockers.trim() || null,
      status_snapshot: statusSnapshot,
      hours_spent: hoursNum,
    });

    if (updateErr) {
      setError(updateErr.message);
      setSubmittingUpdate(false);
      return;
    }

    // 2. Sync task status and cumulative actual_hours
    const nextActualHours = Number(task.actual_hours || 0) + hoursNum;
    await supabase
      .from('tasks')
      .update({
        status: statusSnapshot,
        actual_hours: nextActualHours,
        completed_at:
          statusSnapshot === 'Completed' ? new Date().toISOString() : task.completed_at,
      })
      .eq('id', task.id);

    // 3. Notify admins if blocker reported
    if (blockers.trim()) {
      const { data: admins } = await supabase
        .from('profiles')
        .select('id')
        .eq('role', 'admin')
        .eq('is_active', true);

      if (admins && admins.length > 0) {
        await supabase.from('notifications').insert(
          admins.map((a) => ({
            user_id: a.id,
            title: `Blocker Reported: ${task.title}`,
            message: blockers.trim(),
            type: 'blocker',
            related_task_id: task.id,
          }))
        );
      }
    }

    setWorkedOn('');
    setPendingWork('');
    setBlockers('');
    setHoursSpent('');
    setSubmittingUpdate(false);
    await loadDetails();
    onTaskUpdated();
  };

  const handleAddComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !user?.id) return;

    setSubmittingComment(true);
    const { error: err } = await supabase.from('task_comments').insert({
      task_id: task.id,
      user_id: user.id,
      comment: commentText.trim(),
    });

    if (!err) {
      if (task.assigned_to && task.assigned_to !== user.id) {
        await supabase.from('notifications').insert({
          user_id: task.assigned_to,
          title: `New Comment on ${task.title}`,
          message: commentText.trim().slice(0, 120),
          type: 'comment',
          related_task_id: task.id,
        });
      }
      setCommentText('');
      await loadDetails();
    }
    setSubmittingComment(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <PriorityBadge priority={task.priority} />
              <StatusBadge status={task.status} />
              {task.assignee && (
                <span className="text-xs text-slate-500">
                  Assigned to <strong className="text-slate-700">{task.assignee.full_name}</strong>
                </span>
              )}
            </div>
            <h2 className="mt-2 text-lg font-semibold text-slate-900">{task.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Meta & Quick Status */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
            {task.description && (
              <p className="text-sm text-slate-700 whitespace-pre-wrap">{task.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Start: {formatShortDate(task.start_date)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                Due: {formatShortDate(task.due_date)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Est: {task.estimated_hours || 0}h · Actual: {task.actual_hours || 0}h
              </span>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center gap-3">
              <span className="text-xs font-medium text-slate-700">Quick Status:</span>
              <select
                value={task.status}
                onChange={(e) => handleQuickStatusChange(e.target.value as TaskStatus)}
                className="px-2.5 py-1 text-xs font-medium border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Log Daily Update Form */}
          <form
            onSubmit={handleAddDailyUpdate}
            className="border border-blue-200 bg-blue-50/40 rounded-lg p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <PlusCircle className="w-4 h-4 text-blue-600" />
              Log Daily Progress Update
            </div>

            {error && (
              <div className="p-2 rounded bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Update Date
                </label>
                <input
                  type="date"
                  required
                  value={updateDate}
                  onChange={(e) => setUpdateDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  New Status
                </label>
                <select
                  value={statusSnapshot}
                  onChange={(e) => setStatusSnapshot(e.target.value as TaskStatus)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Hours Spent Today
                </label>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  value={hoursSpent}
                  onChange={(e) => setHoursSpent(e.target.value)}
                  placeholder="e.g. 3.5"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                What did you work on today? *
              </label>
              <textarea
                rows={2}
                required
                value={workedOn}
                onChange={(e) => setWorkedOn(e.target.value)}
                placeholder="e.g., Completed authentication logic and unit tests"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Pending Work
                </label>
                <input
                  type="text"
                  value={pendingWork}
                  onChange={(e) => setPendingWork(e.target.value)}
                  placeholder="Next steps remaining..."
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Blockers / Challenges
                </label>
                <input
                  type="text"
                  value={blockers}
                  onChange={(e) => setBlockers(e.target.value)}
                  placeholder="Any blocker or dependency?"
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submittingUpdate}
                className="px-4 py-1.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {submittingUpdate ? 'Saving Update...' : 'Save Daily Update'}
              </button>
            </div>
          </form>

          {/* Daily Update History Table */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <History className="w-4 h-4 text-slate-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Daily Update History ({updates.length})
              </h3>
            </div>

            {loadingHistory ? (
              <p className="text-xs text-slate-500">Loading history...</p>
            ) : updates.length === 0 ? (
              <div className="p-4 border border-dashed border-slate-300 rounded-lg text-xs text-slate-500 text-center">
                No daily updates logged yet for this task.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-semibold w-20">Date</th>
                      <th className="py-2 px-3 font-semibold">Daily Update</th>
                      <th className="py-2 px-3 font-semibold w-28">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {updates.map((u) => (
                      <tr key={u.id} className="align-top">
                        <td className="py-2.5 px-3 font-medium text-slate-700 whitespace-nowrap">
                          {formatDayMonth(u.update_date)}
                          {u.hours_spent ? (
                            <span className="block text-[10px] text-slate-400">
                              {u.hours_spent}h
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-3 space-y-1">
                          <p className="text-slate-800 font-medium">{u.worked_on}</p>
                          {u.pending_work && (
                            <p className="text-slate-500">
                              <span className="font-semibold">Pending:</span> {u.pending_work}
                            </p>
                          )}
                          {u.blockers && (
                            <p className="text-red-600 inline-flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>
                                <strong>Blocker:</strong> {u.blockers}
                              </span>
                            </p>
                          )}
                          {u.author && (
                            <p className="text-[10px] text-slate-400">
                              By {u.author.full_name} · {formatDateTime(u.created_at)}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusBadge status={u.status_snapshot} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Comments & Discussion */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare className="w-4 h-4 text-slate-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Comments &amp; Feedback ({comments.length})
              </h3>
            </div>

            <div className="space-y-2.5 mb-3">
              {comments.length === 0 ? (
                <p className="text-xs text-slate-500">No comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-800">
                        {c.author?.full_name || 'User'}{' '}
                        {c.author?.role === 'admin' && (
                          <span className="ml-1 px-1.5 py-0.5 text-[10px] rounded bg-blue-100 text-blue-700">
                            Lead
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(c.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700 whitespace-pre-wrap">{c.comment}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAddComment} className="flex gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment or feedback..."
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={submittingComment || !commentText.trim()}
                className="px-3 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
