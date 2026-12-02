import { useState, useEffect, useCallback } from 'react';
import {
  LogIn,
  LogOut,
  Clock,
  CalendarDays,
  AlertTriangle,
  Users,
} from 'lucide-react';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { AttendanceRecord } from '../types/database';
import { AttendanceBadge } from '../components/ui/Badges';
import { StatCard } from '../components/ui/StatCard';
import {
  calculateElapsedMinutes,
  formatMinutesToHours,
  formatShortDate,
  formatTime,
  getTodayISODate,
} from '../utils/date';
import { useRealtimeSubscription } from '../hooks/useRealtimeSubscription';

export function AttendanceManagementPage() {
  const { user, isAdmin } = useAuth();
  const [myRecords, setMyRecords] = useState<AttendanceRecord[]>([]);
  const [teamRecords, setTeamRecords] = useState<AttendanceRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'my' | 'team'>('my');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(Date.now());

  const today = getTodayISODate();

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const loadAttendance = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);

    const myRes = await supabase
      .from('attendance')
      .select('*')
      .eq('user_id', user.id)
      .order('work_date', { ascending: false })
      .order('check_in', { ascending: false })
      .limit(90);

    if (myRes.data) setMyRecords(myRes.data as AttendanceRecord[]);

    if (isAdmin) {
      const teamRes = await supabase
        .from('attendance')
        .select('*, employee:profiles!attendance_user_id_fkey(id, full_name, department, email)')
        .order('work_date', { ascending: false })
        .order('check_in', { ascending: false })
        .limit(200);

      if (teamRes.data) setTeamRecords(teamRes.data as unknown as AttendanceRecord[]);
    }

    setLoading(false);
  }, [user?.id, isAdmin]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  useRealtimeSubscription({
    channelName: 'attendance-realtime',
    table: 'attendance',
    onChange: loadAttendance,
    enabled: Boolean(user?.id),
  });

  // Any open session (check_out is null)
  const openSession = myRecords.find((r) => r.check_out === null) || null;
  const isOvernightOpen = openSession ? openSession.work_date < today : false;

  const todayCompletedMinutes = myRecords
    .filter((r) => r.work_date === today && r.check_out !== null)
    .reduce((sum, r) => sum + (r.total_minutes || 0), 0);

  const activeSessionMinutes =
    openSession && !isOvernightOpen
      ? calculateElapsedMinutes(openSession.check_in, null)
      : 0;
  void nowTick;

  const todayTotalMinutes = todayCompletedMinutes + activeSessionMinutes;

  // Monthly summary
  const currentMonthPrefix = today.slice(0, 7);
  const monthRecords = myRecords.filter((r) =>
    r.work_date.startsWith(currentMonthPrefix)
  );
  const monthDays = new Set(monthRecords.map((r) => r.work_date)).size;
  const monthMinutes = monthRecords.reduce(
    (sum, r) => sum + (r.total_minutes || 0),
    0
  );

  const handleCheckIn = async () => {
    if (!user?.id || openSession) return;
    setActionLoading(true);
    setError(null);

    const { error: err } = await supabase.from('attendance').insert({
      user_id: user.id,
      work_date: today,
      check_in: new Date().toISOString(),
      status: 'Checked In',
    });

    if (err) {
      setError(err.message);
    }
    setActionLoading(false);
    loadAttendance();
  };

  const handleCheckOut = async (record: AttendanceRecord, markIncomplete = false) => {
    setActionLoading(true);
    setError(null);

    const checkOutIso = new Date().toISOString();
    const totalMinutes = calculateElapsedMinutes(record.check_in, checkOutIso);

    const { error: err } = await supabase
      .from('attendance')
      .update({
        check_out: checkOutIso,
        total_minutes: totalMinutes,
        status: markIncomplete ? 'Incomplete' : 'Checked Out',
      })
      .eq('id', record.id);

    if (err) {
      setError(err.message);
    }
    setActionLoading(false);
    loadAttendance();
  };

  const displayedRecords = activeTab === 'team' && isAdmin ? teamRecords : myRecords;

  return (
    <div className="space-y-6">
      {/* Overnight / Incomplete Checkout Warning */}
      {isOvernightOpen && openSession && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Incomplete Check-Out from {formatShortDate(openSession.work_date)}
              </p>
              <p className="mt-0.5 text-amber-800">
                You checked in at {formatTime(openSession.check_in)} and have not checked out yet.
                Close the previous session before starting today&apos;s check-in.
              </p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleCheckOut(openSession, true)}
              className="px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
            >
              Close Incomplete Session
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Top Action & Summary Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Today&apos;s Attendance ({formatShortDate(today)})
            </p>
            <div className="mt-2 flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  openSession ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              />
              <span className="text-lg font-semibold text-slate-900">
                {openSession
                  ? `Checked In since ${formatTime(openSession.check_in)}`
                  : 'Not Checked In'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Today&apos;s working duration:{' '}
              <strong className="text-slate-800">
                {formatMinutesToHours(todayTotalMinutes)}
              </strong>
            </p>
          </div>

          <div className="flex gap-2 shrink-0">
            {!openSession ? (
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleCheckIn}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-xs disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                Check In
              </button>
            ) : (
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => handleCheckOut(openSession, false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-xs disabled:opacity-60"
              >
                <LogOut className="w-4 h-4" />
                Check Out
              </button>
            )}
          </div>
        </div>

        <StatCard
          title="Days Worked (Month)"
          value={monthDays}
          subtitle={currentMonthPrefix}
          icon={CalendarDays}
          tone="blue"
        />

        <StatCard
          title="Total Hours (Month)"
          value={formatMinutesToHours(monthMinutes)}
          subtitle={
            monthDays > 0
              ? `Avg ${formatMinutesToHours(Math.round(monthMinutes / monthDays))}/day`
              : 'No completed sessions'
          }
          icon={Clock}
          tone="indigo"
        />
      </div>

      {/* Tabs for Admin */}
      {isAdmin && (
        <div className="flex gap-2 border-b border-slate-200">
          <button
            type="button"
            onClick={() => setActiveTab('my')}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'my'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            My Attendance History
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('team')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
              activeTab === 'team'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Users className="w-4 h-4" />
            Team Attendance
          </button>
        </div>
      )}

      {/* Attendance Table */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Loading attendance records...
          </div>
        ) : displayedRecords.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No attendance records yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  {activeTab === 'team' && (
                    <th className="py-3 px-4 font-semibold">Employee</th>
                  )}
                  <th className="py-3 px-4 font-semibold">Check In</th>
                  <th className="py-3 px-4 font-semibold">Check Out</th>
                  <th className="py-3 px-4 font-semibold">Working Time</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  {activeTab === 'team' && isAdmin && (
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {displayedRecords.map((rec) => {
                  const elapsed =
                    rec.check_out !== null
                      ? rec.total_minutes || 0
                      : calculateElapsedMinutes(rec.check_in, null);
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                        {formatShortDate(rec.work_date)}
                      </td>
                      {activeTab === 'team' && (
                        <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                          {rec.employee?.full_name || 'Employee'}
                          <span className="block text-[11px] text-slate-400 font-normal">
                            {rec.employee?.department || ''}
                          </span>
                        </td>
                      )}
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {formatTime(rec.check_in)}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {rec.check_out ? formatTime(rec.check_out) : 'Active'}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-800 whitespace-nowrap">
                        {formatMinutesToHours(elapsed)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <AttendanceBadge status={rec.status} />
                      </td>
                      {activeTab === 'team' && isAdmin && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {rec.check_out === null && (
                            <button
                              type="button"
                              onClick={() => handleCheckOut(rec, rec.work_date < today)}
                              className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-medium"
                            >
                              Close Session
                            </button>
                          )}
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
    </div>
  );
}
