import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { reportData, type ReportEmployee } from '../../services/reportData';
import { supabase } from '../../utils/supabase';
import { DropdownSelect } from '../../components/ui/DropdownSelect';

type Activity = {
  id: number; occurred_at: string; employee_name: string; event: string; detail: string;
};

const events = ['Login', 'Check-in', 'Check-out', 'Attendance updated', 'Task created', 'Task updated', 'Task deleted'];

export function AdminActivityPage() {
  const { session, adminProfile, signIn } = useAuth();
  const [needsVerification, setNeedsVerification] = useState(false);
  const [password, setPassword] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [employees, setEmployees] = useState<ReportEmployee[]>([]);
  const [employee, setEmployee] = useState('');
  const [event, setEvent] = useState('');
  const [cursors, setCursors] = useState<number[]>([]);
  const [rows, setRows] = useState<Activity[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const before = cursors.at(-1) ?? null;
  const token = session?.activityToken;

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    setNeedsVerification(false);
    async function load() {
      const [directory, result] = await Promise.all([
        reportData.employees(),
        supabase.rpc('read_employee_activity', { p_token: token ?? null, p_employee: employee || null, p_event: event || null, p_before: before }),
      ]);
      if (result.error?.code === 'PGRST202') {
        throw new Error('The activity log is unavailable in this database. Apply migration 003_employee_activity.sql to the connected Supabase project, then sign in again.');
      }
      if (result.error?.code === '42501' && current) {
        setNeedsVerification(true);
        return;
      }
      if (result.error) throw new Error(result.error.message);
      if (current) {
        setEmployees(directory);
        setRows(result.data || []);
      }
    }
    load().catch(err => { if (current) setError(err.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [token, employee, event, before, refresh]);

  return <section className="glass-panel p-5 space-y-4">
    <div className="report-filters">
      <label>Employee<DropdownSelect ariaLabel="Employee" value={employee} className="w-full"
        onChange={value => { setEmployee(value); setCursors([]); }}
        options={[{ value: '', label: 'All employees' }, ...employees.map(emp => ({ value: emp.id, label: emp.name }))]} /></label>
      <label>Activity<DropdownSelect ariaLabel="Activity" value={event} className="w-full"
        onChange={value => { setEvent(value); setCursors([]); }}
        options={[{ value: '', label: 'All events' }, ...events.map(name => ({ value: name, label: name }))]} /></label>
      <button onClick={() => { setCursors([]); setRefresh(n => n + 1); }}>Refresh</button>
    </div>
    {loading ? <p role="status">Loading activity…</p> : needsVerification && adminProfile ? (
      <form className="report-filters" onSubmit={async e => {
        e.preventDefault();
        setVerifying(true);
        setError('');
        try {
          const result = await signIn(adminProfile.mail, password);
          setPassword('');
          if (result.error) setError(result.error);
          else setRefresh(n => n + 1);
        } catch {
          setError('Could not verify your session. Please try again.');
        } finally {
          setVerifying(false);
        }
      }}>
        <label>Confirm your admin password to view activity
          <input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        <button disabled={verifying}>{verifying ? 'Verifying…' : 'Unlock activity log'}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    ) : error ? <p role="alert">{error}</p> :
      <><div className="overflow-x-auto"><table className="report-table">
        <thead><tr>{['Time (local)', 'Employee', 'Activity', 'Details'].map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.slice(0,50).map(row => <tr key={row.id}><td>{new Date(row.occurred_at).toLocaleString()}</td><td>{row.employee_name}</td><td>{row.event}</td><td>{row.detail}</td></tr>)}</tbody>
      </table></div>{!rows.length && <p>No activity matches these filters.</p>}
      <div className="report-filters"><button disabled={!cursors.length} onClick={() => setCursors(c => c.slice(0,-1))}>Newer</button>
        <button disabled={rows.length <= 50} onClick={() => setCursors(c => [...c,rows[49].id])}>Older</button></div></>}
  </section>;
}
