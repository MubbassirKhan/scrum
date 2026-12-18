import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Clock, ListTodo, Users } from 'lucide-react';
import { reportData } from '../../services/reportData';
import { MetricCard } from '../../components/ui/MetricCard';
import { DropdownSelect } from '../../components/ui/DropdownSelect';
import type { TaskStatus } from '../../types/models';
import { calculateMinutesBetween, formatMinutesToDuration, formatTaskStatus } from '../../utils/format';

const STATUS_COLORS = ['#9aa4a7', '#2180bd', '#ca7165', '#e8aa2f', '#43856d'];

export function AdminReportsPage() {
  const [directory, setEmployees] = useState<Awaited<ReturnType<typeof reportData.employees>>>([]);
  const [allTasks, setTasks] = useState<Awaited<ReturnType<typeof reportData.tasks>>>([]);
  const [attendance, setCheckins] = useState<Awaited<ReturnType<typeof reportData.attendance>>>([]);
  const [employee, setEmployee] = useState('');
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [e, t, c] = await Promise.all([
        reportData.employees(),
        reportData.tasks(),
        reportData.attendance(),
      ]);
      setEmployees(e);
      setTasks(t);
      setCheckins(c);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const employees = directory.filter(e => !employee || e.id === employee);
  const names = new Map(employees.map(e => [e.id, e.name]));
  const inRange = (date: string | null) => (!from || (date !== null && date >= from)) && (!to || (date !== null && date <= to));
  const invalidRange = Boolean(from && to && from > to);
  const tasks = allTasks.filter(task => (!employee || task.e_id === employee)
    && (!priority || task.priority === priority)
    && (!status || (status === 'Pending' ? task.status !== 'Completed' : task.status === status))
    && inRange(task.due_date));
  const checkins = attendance.filter(c => (!employee || c.e_id === employee) && inRange(c.date));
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
    { name: 'Hold', value: tasks.filter((t) => t.status === 'Blocked').length },
    { name: 'In Review', value: tasks.filter((t) => t.status === 'In Review').length },
    { name: 'Completed', value: completed },
  ];

  const empProductivity = employees.map((emp) => {
    const empTasks = tasks.filter((t) => t.e_id === emp.id);
    return {
      name: emp.name,
      completed: empTasks.filter((t) => t.status === 'Completed').length,
      active: empTasks.filter((t) => t.status !== 'Completed').length,
    };
  });

  if (loading) {
    return <div className="p-8 text-center text-xs text-slate-500">Loading reports...</div>;
  }

  return (
    <div className="space-y-6">
      {error ? <div role="alert">{error} <button onClick={load}>Retry</button></div> : <>
      <section className="glass-panel p-5">
        <div className="report-filters">
          <label>Employee<DropdownSelect ariaLabel="Employee" value={employee} onChange={setEmployee} className="w-full"
            options={[{ value: '', label: 'All employees' }, ...directory.map(person => ({ value: person.id, label: person.name }))]} /></label>
          <label>Task status<DropdownSelect ariaLabel="Task status" value={status} onChange={setStatus} className="w-full"
            options={[{ value: '', label: 'All statuses' }, { value: 'Pending', label: 'Pending' }, ...(['To Do', 'In Progress', 'Blocked', 'In Review', 'Completed'] as TaskStatus[]).map(item => ({ value: item, label: formatTaskStatus(item) }))]} /></label>
          <label>Priority<DropdownSelect ariaLabel="Priority" value={priority} onChange={setPriority} className="w-full"
            options={[{ value: '', label: 'All priorities' }, ...['Low', 'Medium', 'High', 'Critical'].map(item => ({ value: item, label: item }))]} /></label>
          <label>From<input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} /></label>
          <label>Through<input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} /></label>
          <button onClick={() => { setEmployee(''); setStatus(''); setPriority(''); setFrom(''); setTo(''); }}>Reset filters</button>
        </div>
        <p className="mt-3 text-xs text-slate-600">Dates apply to task due dates and attendance workdays. Pending includes every unfinished task.</p>
      </section>
      {invalidRange ? <p role="alert">Choose an end date on or after the start date.</p> : <>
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
          accent="amber"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">
            Task Status Distribution
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={statusData} margin={{ left: 8, right: 20 }}>
                <CartesianGrid horizontal={false} stroke="#e8e1d6" />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={85} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" name="Tasks" maxBarSize={22}>
                  {statusData.map((entry, idx) => <Cell key={entry.name} fill={STATUS_COLORS[idx]} />)}
                </Bar>
              </BarChart>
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
                <CartesianGrid strokeDasharray="3 3" stroke="#e8e1d6" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="completed" name="Completed" fill="#2180bd" />
                <Bar dataKey="active" name="Active" fill="#e8aa2f" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <section className="glass-panel p-5">
        <h2 className="mb-3 font-semibold">Matching tasks ({tasks.length})</h2>
        {tasks.length ? <div className="overflow-x-auto"><table className="report-table">
          <thead><tr>{['Employee','Task','Status','Priority','Due date'].map(label => <th key={label}>{label}</th>)}</tr></thead>
          <tbody>{tasks.map(t => <tr key={t.id}><td>{names.get(t.e_id)}</td><td>{t.task_name}</td><td>{t.status}</td><td>{t.priority}</td><td>{t.due_date || 'Unscheduled'}</td></tr>)}</tbody>
        </table></div> : <p>No tasks match these filters.</p>}
      </section>
      </>}</>}
    </div>
  );
}
