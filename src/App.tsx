import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { EmployeeDashboardPage } from './pages/EmployeeDashboardPage';
import { EmployeeManagementPage } from './pages/EmployeeManagementPage';
import { TaskManagementPage } from './pages/TaskManagementPage';
import { MyDailyTasksPage } from './pages/MyDailyTasksPage';
import { DailyUpdatesPage } from './pages/DailyUpdatesPage';
import { AttendanceManagementPage } from './pages/AttendanceManagementPage';
import { EmployeeTaskHistoryPage } from './pages/EmployeeTaskHistoryPage';
import { ReportsAnalyticsPage } from './pages/ReportsAnalyticsPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';

function RootRedirect() {
  const { session, profile, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading...
      </div>
    );
  }
  if (!session) return <Navigate to="/login" replace />;
  return <Navigate to={profile?.role === 'admin' ? '/admin' : '/dashboard'} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<RootRedirect />} />

          {/* Admin-only routes */}
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route element={<AppLayout />}>
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/employees" element={<EmployeeManagementPage />} />
            </Route>
          </Route>

          {/* Authenticated routes for both Admin & Employee */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<EmployeeDashboardPage />} />
              <Route path="/my-tasks" element={<MyDailyTasksPage />} />
              <Route path="/tasks" element={<TaskManagementPage />} />
              <Route path="/daily-updates" element={<DailyUpdatesPage />} />
              <Route path="/attendance" element={<AttendanceManagementPage />} />
              <Route path="/task-history" element={<EmployeeTaskHistoryPage />} />
              <Route path="/reports" element={<ReportsAnalyticsPage />} />
              <Route path="/settings" element={<ProfileSettingsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
