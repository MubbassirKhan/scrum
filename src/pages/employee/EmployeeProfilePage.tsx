import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { employeesService } from '../../services/employees.service';
import { formatShortDate } from '../../utils/format';

export function EmployeeProfilePage() {
  const { employeeProfile, refreshProfile } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    if (employeeProfile) {
      setName(employeeProfile.name);
      setPhone(employeeProfile.phone || '');
    }
  }, [employeeProfile]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!employeeProfile) return;
    setSaving(true);
    setMsg(null);
    setErr(null);

    try {
      await employeesService.update(employeeProfile.id, {
        name: name.trim(),
        phone: phone.trim() || null,
      });
      await refreshProfile();
      setMsg('Profile updated.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!employeeProfile || newPassword.length < 6) return;
    setPwSaving(true);
    setMsg(null);
    setErr(null);

    try {
      await employeesService.update(employeeProfile.id, { pswd: newPassword });
      setNewPassword('');
      setMsg('Password updated.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to update password.');
    } finally {
      setPwSaving(false);
    }
  };

  if (!employeeProfile) {
    return <div className="p-8 text-xs text-slate-500">Profile not available.</div>;
  }

  return (
    <div className="profile-layout">
      {err && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {err}
        </div>
      )}
      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {msg}
        </div>
      )}

      <div className="identity-strip"><span>{employeeProfile.name.slice(0, 1)}</span><div><h2>{employeeProfile.name}</h2><p>{[employeeProfile.designation, employeeProfile.department].filter(Boolean).join(' · ') || employeeProfile.mail}</p></div></div>
      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">Employee Details</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-medium text-slate-600 mb-1">Employee Code</label>
            <input
              type="text"
              disabled
              value={employeeProfile.employee_code || '—'}
              className="w-full px-3 py-2 border border-slate-200 rounded-md bg-slate-50 text-slate-500"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Email</label>
            <input
              type="email"
              disabled
              value={employeeProfile.mail}
              className="w-full px-3 py-2 border border-slate-200 rounded-md bg-slate-50 text-slate-500"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Designation</label>
            <input
              type="text"
              disabled
              value={employeeProfile.designation || '—'}
              className="w-full px-3 py-2 border border-slate-200 rounded-md bg-slate-50 text-slate-500"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Department</label>
            <input
              type="text"
              disabled
              value={employeeProfile.department || '—'}
              className="w-full px-3 py-2 border border-slate-200 rounded-md bg-slate-50 text-slate-500"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-600 mb-1">Joining Date</label>
            <input
              type="text"
              disabled
              value={formatShortDate(employeeProfile.joining_date)}
              className="w-full px-3 py-2 border border-slate-200 rounded-md bg-slate-50 text-slate-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>

      <form
        onSubmit={handlePasswordChange}
        className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">Change Password</h2>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            New Password (min 6 characters)
          </label>
          <input
            type="password"
            minLength={6}
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>
        <button
          type="submit"
          disabled={pwSaving}
          className="px-4 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-60"
        >
          {pwSaving ? 'Updating...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
}
