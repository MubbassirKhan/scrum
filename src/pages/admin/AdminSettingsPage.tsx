import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Plus, Trash2, Wifi } from 'lucide-react';
import { settingsService } from '../../services/settings.service';
import { attendanceService } from '../../services/attendance.service';

export function AdminSettingsPage() {
  const [companyName, setCompanyName] = useState('');
  const [workdayStart, setWorkdayStart] = useState('09:30');
  const [cidrs, setCidrs] = useState<string[]>([]);
  const [newCidr, setNewCidr] = useState('');
  const [detectedIp, setDetectedIp] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    try {
      const [settings, lan] = await Promise.all([
        settingsService.get(),
        attendanceService.getLanStatus(),
      ]);
      setCompanyName(settings.company_name);
      setWorkdayStart(settings.workday_start_time?.slice(0, 5) || '09:30');
      setCidrs(settings.authorized_cidrs || []);
      if (lan.clientIp && lan.clientIp !== 'unavailable') {
        setDetectedIp(lan.clientIp);
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleAddCidr = () => {
    const val = newCidr.trim();
    if (!val || cidrs.includes(val)) return;
    setCidrs((prev) => [...prev, val]);
    setNewCidr('');
  };

  const handleRemoveCidr = (target: string) => {
    setCidrs((prev) => prev.filter((c) => c !== target));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErr(null);

    try {
      await settingsService.update({
        company_name: companyName,
        authorized_cidrs: cidrs,
        workday_start_time: `${workdayStart}:00`,
      });
      setMsg('Application and office LAN settings saved.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-xs text-slate-500">Loading settings...</div>;
  }

  return (
    <div className="max-w-2xl space-y-6">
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

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs space-y-5"
      >
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Organization &amp; Office LAN Configuration
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Only requests originating from these authorized CIDR IP ranges can perform
            Check In or Check Out via the Edge Function.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Company Name
            </label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Workday Start Time
            </label>
            <input
              type="time"
              required
              value={workdayStart}
              onChange={(e) => setWorkdayStart(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
              <Wifi className="w-4 h-4 text-blue-600" />
              Authorized Office Network CIDRs
            </label>
            {detectedIp && (
              <button
                type="button"
                onClick={() => setNewCidr(`${detectedIp}/32`)}
                className="text-xs text-blue-600 hover:underline font-medium"
              >
                Use current IP ({detectedIp}/32)
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={newCidr}
              onChange={(e) => setNewCidr(e.target.value)}
              placeholder="e.g., 203.0.113.10/32 or 198.51.100.0/24"
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-md font-mono"
            />
            <button
              type="button"
              onClick={handleAddCidr}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add CIDR
            </button>
          </div>

          {cidrs.length === 0 ? (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-3">
              No authorized CIDRs configured yet. Employee Check-In / Check-Out will be
              blocked until at least one office CIDR or IP is added.
            </p>
          ) : (
            <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
              {cidrs.map((cidr) => (
                <div
                  key={cidr}
                  className="px-3 py-2 flex items-center justify-between text-xs"
                >
                  <span className="font-mono text-slate-800">{cidr}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveCidr(cidr)}
                    className="p-1 text-slate-400 hover:text-red-600"
                    title="Remove CIDR"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
}
