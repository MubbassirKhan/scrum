import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, Lock } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { isSupabaseConfigured } from '../../utils/supabase';

export function LoginPage() {
  const { session, role, authError, signIn } = useAuth();
  const [mail, setMail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session && role) {
    return <Navigate to={role === 'admin' ? '/admin' : '/dashboard'} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    if (!isSupabaseConfigured) {
      setError('Supabase publishable key is missing in .env.');
      setSubmitting(false);
      return;
    }

    const { error: err } = await signIn(mail.trim(), password);
    if (err) setError(err);
    setSubmitting(false);
  };

  const displayError = error || authError;

  return (
    <div className="login-stage">
      <div className="login-shell">
        <div className="login-brand">
          <div className="brand-art"><img src="/ske-logo.png" alt="SKE" /></div>
          <div className="brand-caption">
            <h1>
              Scrum Master
            </h1>
            <p>Enterprise Task &amp; Attendance</p>
          </div>
        </div>

        <div className="login-form">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Sign in to workspace</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Enter your assigned Admin or Employee credentials.
          </p>

          {displayError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email Address
              </label>
              <input
                id="login-email" autoComplete="username" type="email"
                required
                value={mail}
                onChange={(e) => setMail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                id="login-password" autoComplete="current-password" type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
            <Lock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span>Accounts are provisioned by your system administrator.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
