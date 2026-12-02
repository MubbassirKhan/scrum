import { useState, useEffect, type FormEvent } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../utils/supabase';
import { useAuth } from '../contexts/AuthContext';

export function ProfileSettingsPage() {
  const { profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMessage, setPwMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name);
      setDepartment(profile.department || '');
      setJobTitle(profile.job_title || '');
    }
  }, [profile]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile?.id) return;
    setSaving(true);
    setMessage(null);
    setError(null);

    const { error: err } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        department: department.trim() || null,
        job_title: jobTitle.trim() || null,
      })
      .eq('id', profile.id);

    if (err) {
      setError(err.message);
    } else {
      await refreshProfile();
      setMessage('Profile updated successfully.');
    }
    setSaving(false);
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) return;
    setPwSaving(true);
    setPwMessage(null);
    setError(null);

    const { error: err } = await supabase.auth.updateUser({ password: newPassword });
    if (err) {
      setError(err.message);
    } else {
      setPwMessage('Password updated successfully.');
      setNewPassword('');
    }
    setPwSaving(false);
  };

  return (
    <div className="max-w-2xl space-y-6">
      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      <form
        onSubmit={handleSaveProfile}
        className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900">Profile Information</h2>

        {message && (
          <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {message}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Email
            </label>
            <input
              type="email"
              disabled
              value={profile?.email || ''}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-slate-50 text-slate-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Role
            </label>
            <input
              type="text"
              disabled
              value={profile?.role === 'admin' ? 'Team Lead / Admin' : 'Employee'}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-md bg-slate-50 text-slate-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Full Name
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Department
            </label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Job Title
            </label>
            <input
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs space-y-4"
      >
        <h2 className="text-base font-semibold text-slate-900">Security &amp; Password</h2>

        {pwMessage && (
          <div className="p-2.5 rounded bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {pwMessage}
          </div>
        )}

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
            placeholder="••••••••"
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
