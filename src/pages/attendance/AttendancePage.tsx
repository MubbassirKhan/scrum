import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  Edit3,
  History,
  LogIn,
  LogOut,
  ShieldAlert,
  Wifi,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { attendanceService } from '../../services/attendance.service';
import { employeesService } from '../../services/employees.service';
import type {
  CheckinAuditLog,
  CheckinRecord,
  EmployeeRecord,
  LanStatusResponse,
} from '../../types/models';
import { MetricCard } from '../../components/ui/MetricCard';
import { useRealtime } from '../../hooks/useRealtime';
import {
  calculateMinutesBetween,
  formatAttendanceRange,
  formatCheckinDuration,
  formatMinutesToDuration,
  formatShortDate,
  formatTime12h,
  getTodayISODate,
} from '../../utils/format';

export function AttendancePage() {
  const { user, role } = useAuth();
  const isAdmin = role === 'admin';

  const [records, setRecords] = useState<CheckinRecord[]>([]);
  const [employees, setEmployees] = useState<EmployeeRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<CheckinAuditLog[]>([]);
  const [lanStatus, setLanStatus] = useState<LanStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters (Admin)
  const [tab, setTab] = useState<'records' | 'audit'>('records');
  const [employeeFilter, setEmployeeFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState(getTodayISODate().slice(0, 7));
  const [forgotOnly, setForgotOnly] = useState(false);

  // Correction modal (Admin)
  const [editingRecord, setEditingRecord] = useState<CheckinRecord | null>(null);
  const [corrIntime, setCorrIntime] = useState('');
  const [corrOuttime, setCorrOuttime] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [corrSaving, setCorrSaving] = useState(false);

  const today = getTodayISODate();

  const loadData = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [checkinList, lan, empList, logs] = await Promise.all([
        isAdmin ? attendanceService.listAll() : attendanceService.listByEmployee(user.id),
        isAdmin ? Promise.resolve(null) : attendanceService.getLanStatus(),
        isAdmin ? employeesService.listAll() : Promise.resolve([]),
        isAdmin ? attendanceService.listAuditLogs() : Promise.resolve([]),
      ]);
      setRecords(checkinList);
      setLanStatus(lan);
      setEmployees(empList);
      setAuditLogs(logs);
    } finally {
      setLoading(false);
    }
  }, [user?.id, isAdmin]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useRealtime({
    channel: `attendance-page-${user?.id ?? 'x'}`,
    table: 'checkins',
    enabled: Boolean(user?.id),
    onChange: loadData,
  });

  const activeSession = !isAdmin
    ? records.find((r) => r.e_id === user?.id && r.outtime === null) || null
    : null;

  const isLanAuthorized = Boolean(lanStatus?.authorized);

  const handleCheckIn = async () => {
    if (!user?.id) return;
    setBusy(true);
    setError(null);
    try {
      await attendanceService.checkIn(user.id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    if (!user?.id) return;
    setBusy(true);
    setError(null);
    try {
      await attendanceService.checkOut(user.id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Check-out failed.');
    } finally {
      setBusy(false);
    }
  };

  const openCorrection = (rec: CheckinRecord) => {
    setEditingRecord(rec);
    // Format ISO to datetime-local input value (YYYY-MM-DDTHH:mm)
    const toLocalInput = (iso: string | null) => {
      if (!iso) return '';
      const d = new Date(iso);
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
        d.getHours()
      )}:${pad(d.getMinutes())}`;
    };
    setCorrIntime(toLocalInput(rec.intime));
    setCorrOuttime(toLocalInput(rec.outtime));
    setCorrReason('');
  };

  const handleSaveCorrection = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !user?.id || !corrReason.trim() || !corrIntime) return;
    setCorrSaving(true);
    setError(null);

    try {
      await attendanceService.correctCheckin({
        checkin: editingRecord,
        adminId: user.id,
        newIntime: new Date(corrIntime).toISOString(),
        newOuttime: corrOuttime ? new Date(corrOuttime).toISOString() : null,
        reason: corrReason.trim(),
      });
      setEditingRecord(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save correction.');
    } finally {
      setCorrSaving(false);
    }
  };

  const filteredRecords = records.filter((r) => {
    if (isAdmin && employeeFilter !== 'ALL' && r.e_id !== employeeFilter) return false;
    if (dateFilter && r.date !== dateFilter) return false;
    if (!dateFilter && monthFilter && !r.date.startsWith(monthFilter)) return false;
    if (forgotOnly && !(r.outtime === null && r.date < today)) return false;
    return true;
  });

  const totalFilteredMinutes = filteredRecords.reduce(
    (sum, r) => sum + calculateMinutesBetween(r.intime, r.outtime),
    0
  );
  const forgotCheckoutCount = records.filter(
    (r) => r.outtime === null && r.date < today
  ).length;

  return (
    <div className="space-y-6">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Employee Check-In / Check-Out Panel */}
      {!isAdmin && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Today&apos;s Attendance ({formatShortDate(today)})
                </h2>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                    isLanAuthorized
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {isLanAuthorized ? (
                    <Wifi className="w-3 h-3" />
                  ) : (
                    <ShieldAlert className="w-3 h-3" />
                  )}
                  {isLanAuthorized ? 'Office LAN Connected' : 'Unauthorized Network'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {activeSession
                  ? `Checked in at ${formatTime12h(activeSession.intime)} · Duration: ${formatCheckinDuration(
                      activeSession.intime,
                      null
                    )}`
                  : 'You are not currently checked in.'}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={busy || !isLanAuthorized || Boolean(activeSession)}
                onClick={handleCheckIn}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <LogIn className="w-4 h-4" />
                Check In
              </button>
              <button
                type="button"
                disabled={busy || !isLanAuthorized || !activeSession}
                onClick={handleCheckOut}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <LogOut className="w-4 h-4" />
                Check Out
              </button>
            </div>
          </div>

          {!isLanAuthorized && (
            <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                Attendance is only available through the authorized office network. Please
                connect to the office LAN.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard
          label="Filtered Sessions"
          value={filteredRecords.length}
          icon={CalendarDays}
          accent="blue"
        />
        <MetricCard
          label="Total Working Hours"
          value={formatMinutesToDuration(totalFilteredMinutes)}
          icon={Clock}
          accent="emerald"
        />
        <MetricCard
          label="Missed Checkouts"
          value={forgotCheckoutCount}
          hint="Previous days without checkout"
          icon={AlertTriangle}
          accent={forgotCheckoutCount > 0 ? 'amber' : 'slate'}
        />
      </div>

      {/* Filters & Admin Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <select
              value={employeeFilter}
              onChange={(e) => setEmployeeFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          )}

          <input
            type="month"
            value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              setDateFilter('');
            }}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            title="Monthly Attendance"
          />

          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            title="Exact Date"
          />

          {dateFilter && (
            <button
              type="button"
              onClick={() => setDateFilter('')}
              className="text-xs text-blue-600 hover:underline"
            >
              Clear date
            </button>
          )}

          {isAdmin && (
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer px-2.5 py-1.5 border border-slate-300 rounded-md bg-slate-50">
              <input
                type="checkbox"
                checked={forgotOnly}
                onChange={(e) => setForgotOnly(e.target.checked)}
                className="rounded border-slate-300"
              />
              Forgot Check-out Only
            </label>
          )}
        </div>

        {isAdmin && (
          <div className="inline-flex rounded-md border border-slate-300 bg-slate-50 p-0.5 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setTab('records')}
              className={`px-3 py-1 rounded text-xs font-medium ${
                tab === 'records' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Attendance Records
            </button>
            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded text-xs font-medium ${
                tab === 'audit' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Audit Log ({auditLogs.length})
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      {tab === 'records' ? (
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Loading attendance records...
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No attendance records match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Date</th>
                    {isAdmin && <th className="py-3 px-4 font-semibold">Employee</th>}
                    <th className="py-3 px-4 font-semibold">Session &amp; Duration</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    {isAdmin && (
                      <th className="py-3 px-4 font-semibold text-right">Correction</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredRecords.map((rec) => {
                    const missed = rec.outtime === null && rec.date < today;
                    return (
                      <tr key={rec.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                          {formatShortDate(rec.date)}
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-4 whitespace-nowrap">
                            <p className="font-semibold text-slate-900">
                              {rec.employee?.name || 'Employee'}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {rec.employee?.department || ''}
                            </p>
                          </td>
                        )}
                        <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap tabular-nums">
                          {formatAttendanceRange(rec.intime, rec.outtime, rec.total_time)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {rec.outtime ? (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                              Completed
                            </span>
                          ) : missed ? (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                              Missed Checkout
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Active
                            </span>
                          )}
                        </td>
                        {isAdmin && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openCorrection(rec)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-medium"
                            >
                              <Edit3 className="w-3 h-3" />
                              Correct
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No attendance corrections have been recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                    <th className="py-3 px-4 font-semibold">Edited By</th>
                    <th className="py-3 px-4 font-semibold">Previous</th>
                    <th className="py-3 px-4 font-semibold">Corrected To</th>
                    <th className="py-3 px-4 font-semibold">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {formatShortDate(log.created_at)} {formatTime12h(log.created_at)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                        {log.admin?.name || 'Admin'}
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {formatTime12h(log.previous_intime)} –{' '}
                        {log.previous_outtime ? formatTime12h(log.previous_outtime) : 'None'}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {formatTime12h(log.new_intime)} –{' '}
                        {log.new_outtime ? formatTime12h(log.new_outtime) : 'None'}
                      </td>
                      <td className="py-3 px-4 text-slate-700">{log.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Admin Correction Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Audited Attendance Correction
              </h3>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCorrection} className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Employee: <strong>{editingRecord.employee?.name}</strong> (
                {formatShortDate(editingRecord.date)})
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Check-in Time *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={corrIntime}
                  onChange={(e) => setCorrIntime(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Check-out Time
                </label>
                <input
                  type="datetime-local"
                  value={corrOuttime}
                  onChange={(e) => setCorrOuttime(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Audit Reason *
                </label>
                <textarea
                  rows={2}
                  required
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="e.g., Employee forgot to check out before leaving"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={corrSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md disabled:opacity-60"
                >
                  {corrSaving ? 'Saving...' : 'Save & Log Audit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
