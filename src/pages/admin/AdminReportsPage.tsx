import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Clock, ListTodo, Users } from 'lucide-react';
import { employeesService } from '../../services/employees.service';
import { tasksService } from '../../services/tasks.service';
import { attendanceService } from '../../services/attendance.service';
import type { CheckinRecord, EmployeeRecord, TaskRecord } from '../../types/models';
import { MetricCard } from '../../components/ui/MetricCard';
import { calculateMinutesBetween, formatMinutesToDuration } from '../../utils/format';

const STATUS_COLORS = ['#64748b', '#2563eb', '#dc2626', '#d97706', '#059669'];

export function AdminReportsPage() {
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [checkins, setCheckins] = useState<CheckinRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [e, t, c] = await Promise.all([
        employeesService.listAll(),
        tasksService.listAll(),
        attendanceService.listAll(),
      ]);
      setEmployees(e);
      setTasks(t);
      setCheckins(c);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const completed = tasks.filter((t) => t.status === 'Completed').length;
  const completionRate =
    tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;

  const totalMinutes = checkins.reduce(
    (sum, c) => sum + calculateMinutesBetween(c.intime, c.outtime),
    0
  );

  const statusData = [
    { name: 'To Do', value: tasks.filter((t) => t.status === 'To Do').length },
    { name: 'In Progress', value: tasks.filter((t) => t.status === 'In Progress').length },
    { name: 'Blocked', value: tasks.filter((t) => t.status === 'Blocked').length },
    { name: 'In Review', value: tasks.filter((t) => t.status === 'In Review').length },
    { name: 'Completed', value: completed },
  ];

  const empProductivity = employees.map((emp) => {
    const empTasks = tasks.filter((t) => t.e_id === emp.id);
    return {
      name: emp.name.split(' ')[0],
      completed: empTasks.filter((t) => t.status === 'Completed').length,
      active: empTasks.filter((t) => t.status !== 'Completed').length,
    };
  });

  if (loading) {
    return <div className="p-8 text-center text-xs text-slate-500">Loading reports...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Employees" value={employees.length} icon={Users} accent="slate" />
        <MetricCard label="Total Tasks" value={tasks.length} icon={ListTodo} accent="blue" />
        <MetricCard
          label="Completion Rate"
          value={`${completionRate}%`}
          hint={`${completed} completed`}
          icon={CheckCircle2}
          accent="emerald"
        />
        <MetricCard
          label="Logged Attendance"
          value={formatMinutesToDuration(totalMinutes)}
          icon={Clock}
          accent="indigo"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">
            Task Status Distribution
          </h2>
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
                    <Cell key={entry.name} fill={STATUS_COLORS[idx % STATUS_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">
            Employee Productivity (Completed vs Active)
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={empProductivity}>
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
      </div>
    </div>
  );
}
