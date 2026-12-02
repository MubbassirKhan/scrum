import { useState, useEffect, useCallback } from 'react';
import { History, ChevronDown, ChevronRight, AlertTriangle } from 'lucide-react';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Profile, Task, TaskDailyUpdate } from '../types/database';
import { PriorityBadge, StatusBadge } from '../components/ui/Badges';
import { formatDayMonth, formatShortDate } from '../utils/date';

export function EmployeeTaskHistoryPage() {
  const { user, isAdmin } = useAuth();
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [updatesByTask, setUpdatesByTask] = useState<Record<string, TaskDailyUpdate[]>>({});
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.id) {
      setSelectedEmployeeId(user.id);
    }
  }, [user?.id]);

  useEffect(() => {
    if (isAdmin) {
      supabase
        .from('profiles')
        .select('*')
        .order('full_name')
        .then(({ data }) => {
          if (data) setEmployees(data as Profile[]);
        });
    }
  }, [isAdmin]);

  const loadHistory = useCallback(async () => {
    const targetId = isAdmin ? selectedEmployeeId : user?.id;
    if (!targetId) return;
    setLoading(true);

    const { data: taskData } = await supabase
      .from('tasks')
      .select('*')
      .or(`assigned_to.eq.${targetId},created_by.eq.${targetId}`)
      .order('updated_at', { ascending: false });

    const loadedTasks = (taskData as Task[]) || [];
    setTasks(loadedTasks);

    if (loadedTasks.length > 0) {
      const taskIds = loadedTasks.map((t) => t.id);
      const { data: updateData } = await supabase
        .from('task_daily_updates')
        .select('*')
        .in('task_id', taskIds)
        .order('update_date', { ascending: false })
        .order('created_at', { ascending: false });

      const grouped: Record<string, TaskDailyUpdate[]> = {};
      ((updateData as TaskDailyUpdate[]) || []).forEach((u) => {
        if (!grouped[u.task_id]) grouped[u.task_id] = [];
        grouped[u.task_id].push(u);
      });
      setUpdatesByTask(grouped);
    } else {
      setUpdatesByTask({});
    }

    setLoading(false);
  }, [isAdmin, selectedEmployeeId, user?.id]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const toggleExpand = (taskId: string) => {
    setExpandedTaskIds((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-blue-600" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Complete Task &amp; Daily Update History
            </h2>
            <p className="text-xs text-slate-500">
              Inspect every task and its immutable chronological daily progress log.
            </p>
          </div>
        </div>

        {isAdmin && (
          <select
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.full_name} ({e.department || 'Team'})
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500">
          Loading task history...
        </div>
      ) : tasks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          No tasks found for this employee.
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const taskUpdates = updatesByTask[task.id] || [];
            const expanded = Boolean(expandedTaskIds[task.id]);

            return (
              <div
                key={task.id}
                className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(task.id)}
                  className="w-full px-4 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {task.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Start: {formatShortDate(task.start_date)} · Due:{' '}
                        {formatShortDate(task.due_date)} · {taskUpdates.length} daily update(s)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <PriorityBadge priority={task.priority} />
                    <StatusBadge status={task.status} />
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-slate-200 bg-slate-50/50 p-4">
                    {taskUpdates.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No daily updates recorded for this task.
                      </p>
                    ) : (
                      <table className="w-full text-left border-collapse text-xs bg-white border border-slate-200 rounded">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <tr>
                            <th className="py-2 px-3 font-semibold w-24">Date</th>
                            <th className="py-2 px-3 font-semibold">Daily Update</th>
                            <th className="py-2 px-3 font-semibold w-28">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {taskUpdates.map((u) => (
                            <tr key={u.id}>
                              <td className="py-2.5 px-3 font-medium text-slate-700">
                                {formatDayMonth(u.update_date)}
                              </td>
                              <td className="py-2.5 px-3 space-y-1">
                                <p className="text-slate-800">{u.worked_on}</p>
                                {u.pending_work && (
                                  <p className="text-slate-500">
                                    <strong>Pending:</strong> {u.pending_work}
                                  </p>
                                )}
                                {u.blockers && (
                                  <p className="text-red-600 inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3" />
                                    <strong>Blocker:</strong> {u.blockers}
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
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
