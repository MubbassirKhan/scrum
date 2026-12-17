import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../utils/supabase';
import type { AdminRecord, EmployeeRecord, UserRole } from '../types/models';

const SESSION_STORAGE_KEY = 'scrum_master_session';

interface StoredSession {
  activityToken?: string;
  id: string;
  role: UserRole;
}

interface AuthContextValue {
  session: StoredSession | null;
  user: { id: string; email: string } | null;
  role: UserRole | null;
  adminProfile: AdminRecord | null;
  employeeProfile: EmployeeRecord | null;
  displayName: string;
  loading: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<StoredSession | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminRecord | null>(null);
  const [employeeProfile, setEmployeeProfile] = useState<EmployeeRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadStoredProfile = useCallback(async (stored: StoredSession) => {
    if (stored.role === 'admin') {
      const { data } = await supabase
        .from('admin')
        .select('id, name, mail, created_at, updated_at')
        .eq('id', stored.id)
        .maybeSingle();

      if (data) {
        setSession(stored);
        setRole('admin');
        setAdminProfile(data as AdminRecord);
        setEmployeeProfile(null);
        return;
      }
    } else {
      const { data } = await supabase
        .from('employees')
        .select(
          'id, name, mail, phone, designation, department, joining_date, employee_code, is_active, created_at, updated_at'
        )
        .eq('id', stored.id)
        .maybeSingle();

      if (data && (data as EmployeeRecord).is_active) {
        setSession(stored);
        setRole('employee');
        setEmployeeProfile(data as EmployeeRecord);
        setAdminProfile(null);
        return;
      }
    }

    localStorage.removeItem(SESSION_STORAGE_KEY);
    setSession(null);
    setRole(null);
    setAdminProfile(null);
    setEmployeeProfile(null);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) {
      setLoading(false);
      return;
    }

    try {
      const parsed = JSON.parse(raw) as StoredSession;
      loadStoredProfile(parsed).finally(() => setLoading(false));
    } catch {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      setLoading(false);
    }
  }, [loadStoredProfile]);

  const refreshProfile = useCallback(async () => {
    if (session) {
      await loadStoredProfile(session);
    }
  }, [session, loadStoredProfile]);

  const signIn = async (email: string, password: string) => {
    setAuthError(null);
    const { data, error } = await supabase.rpc('authenticate_user', {
      p_mail: email.trim(),
      p_pswd: password,
    });

    if (error) {
      return { error: error.message };
    }

    const res = data as {
      error?: string;
      role?: UserRole;
      activity_token?: string;
      profile?: AdminRecord | EmployeeRecord;
    };

    if (res?.error) {
      return { error: res.error };
    }

    if (!res?.role || !res?.profile) {
      return { error: 'Invalid email or password.' };
    }

    const nextSession: StoredSession = { id: res.profile.id, role: res.role, activityToken: res.activity_token };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
    setSession(nextSession);
    setRole(res.role);

    if (res.role === 'admin') {
      setAdminProfile(res.profile as AdminRecord);
      setEmployeeProfile(null);
    } else {
      setEmployeeProfile(res.profile as EmployeeRecord);
      setAdminProfile(null);
    }

    return { error: null };
  };

  const signOut = async () => {
    if (session?.activityToken) {
      void Promise.resolve(supabase.rpc('close_activity_session', { p_token: session.activityToken })).catch(() => {});
    }
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setSession(null);
    setRole(null);
    setAdminProfile(null);
    setEmployeeProfile(null);
  };

  const user = session
    ? {
        id: session.id,
        email: adminProfile?.mail || employeeProfile?.mail || '',
      }
    : null;

  const displayName =
    adminProfile?.name || employeeProfile?.name || 'User';

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        role,
        adminProfile,
        employeeProfile,
        displayName,
        loading,
        authError,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
