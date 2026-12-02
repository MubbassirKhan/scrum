import { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, Calendar, Search, Filter } from 'lucide-react';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Profile, TaskDailyUpdate } from '../types/database';
import { StatusBadge } from '../components/ui/Badges';
import { formatDateTime, formatDayMonth, getTodayISODate } from '../utils/date';
import { useRealtimeSubscription } from '../hooks/useRealtimeSubscription';

export function DailyUpdatesPage() {
  const { user, isAdmin } = useAuth();
  const [updates, setUpdates] = useState<TaskDailyUpdate[]>([]);
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateFilter, setDateFilter] = useState<string>(getTodayISODate());
  const [employeeFilter, setEmployeeFilter] = useState<string>('ALL');
  const [blockersOnly, setBlockersOnly] = useState(false);
  const [search, setSearch] = useState('');

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);

    let query = supabase
      .from('task_daily_updates')
      .select(
        '*, author:profiles!task_daily_updates_user_id_fkey(id, full_name, department, role), task:tasks!task_daily_updates_task_id_fkey(id, title, priority, status)'
      )
      .order('update_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200);

    if (!isAdmin) {
      query = query.eq('user_id', user.id);
    }

    const [updatesRes, empRes] = await Promise.all([
      query,
      isAdmin
        ? supabase.from('profiles').select('*').order('full_name')
        : Promise.resolve({ data: [] }),
    ]);

    if (updatesRes.data) {
      setUpdates(updatesRes.data as unknown as TaskDailyUpdate[]);
    }
    if (empRes.data) {
      setEmployees(empRes.data as Profile[]);
    }
    setLoading(false);
  }, [user?.id, isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtimeSubscription({
    channelName: 'daily-updates-feed',
    table: 'task_daily_updates',
    onChange: loadData,
    enabled: Boolean(user?.id),
  });

  const filtered = updates.filter((u) => {
    if (dateFilter && u.update_date !== dateFilter) return false;
    if (isAdmin && employeeFilter !== 'ALL' && u.user_id !== employeeFilter) return false;
    if (blockersOnly && !u.blockers) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const match =
        u.worked_on.toLowerCase().includes(q) ||
        (u.pending_work || '').toLowerCase().includes(q) ||
        (u.blockers || '').toLowerCase().includes(q) ||
        (u.task?.title || '').toLowerCase().includes(q) ||
        (u.author?.full_name || '').toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search updates, tasks, blockers..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-xs text-blue-600 hover:underline px-1"
              >
                All Dates
              </button>
            )}
          </div>

          {isAdmin && (
            <div className="flex items-center gap-1.5">
              <Filter className="w-4 h-4 text-slate-400" />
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
            </div>
          )}

          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer px-2.5 py-1.5 border border-slate-300 rounded-md bg-slate-50">
            <input
              type="checkbox"
              checked={blockersOnly}
              onChange={(e) => setBlockersOnly(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Blockers Only
          </label>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading daily updates...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No daily updates found for the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  {isAdmin && <th className="py-3 px-4 font-semibold">Employee</th>}
                  <th className="py-3 px-4 font-semibold">Task</th>
                  <th className="py-3 px-4 font-semibold">Daily Update</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Hours</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((u) => (
                  <tr key={u.id} className="align-top hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {formatDayMonth(u.update_date)}
                      <span className="block text-[10px] text-slate-400">
                        {formatDateTime(u.created_at)}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-xs font-medium text-slate-900 whitespace-nowrap">
                        {u.author?.full_name || 'Unknown'}
                        <span className="block text-[11px] text-slate-400 font-normal">
                          {u.author?.department || ''}
                        </span>
                      </td>
                    )}
                    <td className="py-3 px-4 text-xs font-semibold text-slate-800 max-w-xs">
                      {u.task?.title || 'Task'}
                    </td>
                    <td className="py-3 px-4 text-xs space-y-1 max-w-md">
                      <p className="text-slate-800">{u.worked_on}</p>
                      {u.pending_work && (
                        <p className="text-slate-500">
                          <strong>Pending:</strong> {u.pending_work}
                        </p>
                      )}
                      {u.blockers && (
                        <p className="text-red-600 inline-flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            <strong>Blocker:</strong> {u.blockers}
                          </span>
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge status={u.status_snapshot} />
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 text-right whitespace-nowrap">
                      {u.hours_spent ? `${u.hours_spent}h` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
