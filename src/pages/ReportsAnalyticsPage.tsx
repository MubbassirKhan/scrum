import { useState, useEffect, useCallback } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { AttendanceRecord, Profile, Task, TaskDailyUpdate } from '../types/database';
import { StatCard } from '../components/ui/StatCard';
import { CheckCircle2, Clock, ClipboardList, ListTodo } from 'lucide-react';
import { formatMinutesToHours } from '../utils/date';

const PIE_COLORS = ['#64748b', '#2563eb', '#dc2626', '#d97706', '#059669'];

export function ReportsAnalyticsPage() {
  const { user, isAdmin } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [updates, setUpdates] = useState<TaskDailyUpdate[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);

    const [tRes, uRes, aRes, eRes] = await Promise.all([
      isAdmin
        ? supabase.from('tasks').select('*')
        : supabase
            .from('tasks')
            .select('*')
            .or(`assigned_to.eq.${user.id},created_by.eq.${user.id}`),
      isAdmin
        ? supabase
            .from('task_daily_updates')
            .select('*')
            .order('update_date', { ascending: false })
            .limit(300)
        : supabase
            .from('task_daily_updates')
            .select('*')
            .eq('user_id', user.id)
            .order('update_date', { ascending: false })
            .limit(300),
      isAdmin
        ? supabase.from('attendance').select('*').limit(500)
        : supabase.from('attendance').select('*').eq('user_id', user.id).limit(200),
      isAdmin
        ? supabase.from('profiles').select('*').eq('is_active', true)
        : Promise.resolve({ data: [] }),
    ]);

    if (tRes.data) setTasks(tRes.data as Task[]);
    if (uRes.data) setUpdates(uRes.data as TaskDailyUpdate[]);
    if (aRes.data) setAttendance(aRes.data as AttendanceRecord[]);
    if (eRes.data) setEmployees(eRes.data as Profile[]);
    setLoading(false);
  }, [user?.id, isAdmin]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const statusData = [
    { name: 'To Do', value: tasks.filter((t) => t.status === 'To Do').length },
    { name: 'In Progress', value: tasks.filter((t) => t.status === 'In Progress').length },
    { name: 'Blocked', value: tasks.filter((t) => t.status === 'Blocked').length },
    { name: 'In Review', value: tasks.filter((t) => t.status === 'In Review').length },
    { name: 'Completed', value: tasks.filter((t) => t.status === 'Completed').length },
  ];

  // Daily updates trend (last 7 distinct dates)
  const updatesByDateMap: Record<string, number> = {};
  updates.forEach((u) => {
    updatesByDateMap[u.update_date] = (updatesByDateMap[u.update_date] || 0) + 1;
  });
  const updatesTrendData = Object.entries(updatesByDateMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-10)
    .map(([date, count]) => ({ date: date.slice(5), count }));

  // Employee productivity (Admin)
  const employeeProdData = employees.map((emp) => {
    const empTasks = tasks.filter((t) => t.assigned_to === emp.id);
    return {
      name: emp.full_name.split(' ')[0],
      completed: empTasks.filter((t) => t.status === 'Completed').length,
      active: empTasks.filter((t) => t.status !== 'Completed').length,
    };
  });

  const totalWorkedMinutes = attendance.reduce(
    (sum, a) => sum + (a.total_minutes || 0),
    0
  );
  const completedCount = tasks.filter((t) => t.status === 'Completed').length;
  const completionRate =
    tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Total Tasks" value={tasks.length} icon={ListTodo} tone="blue" />
        <StatCard
          title="Completion Rate"
          value={`${completionRate}%`}
          subtitle={`${completedCount} completed`}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Daily Updates Logged"
          value={updates.length}
          icon={ClipboardList}
          tone="indigo"
        />
        <StatCard
          title="Total Logged Attendance"
          value={formatMinutesToHours(totalWorkedMinutes)}
          icon={Clock}
          tone="slate"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            Task Status Breakdown
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label
                >
                  {statusData.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            Daily Progress Updates Over Time
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={updatesTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Updates" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {isAdmin && employeeProdData.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">
            Employee Task Completion vs Active Workload
          </h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={employeeProdData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="completed" name="Completed" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="active" name="Active" fill="#2563eb" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
