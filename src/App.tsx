import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './layouts/AppLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminEmployeesPage } from './pages/admin/AdminEmployeesPage';
import { AdminAllTasksPage } from './pages/admin/AdminAllTasksPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminActivityPage } from './pages/admin/AdminActivityPage';
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage';
import { EmployeeDashboardPage } from './pages/employee/EmployeeDashboardPage';
import { EmployeeProfilePage } from './pages/employee/EmployeeProfilePage';
import { MyTasksPage } from './pages/tasks/MyTasksPage';
import { AttendancePage } from './pages/attendance/AttendancePage';
import { ChatPage } from './pages/chat/ChatPage';

function RootRedirect() {
  const { session, role, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-xs text-slate-500">
        Loading workspace...
      </div>
    );
  }
  if (!session || !role) return <Navigate to="/login" replace />;
  return <Navigate to={role === 'admin' ? '/admin' : '/dashboard'} replace />;
}

function MyTasksRoute() {
  const { role } = useAuth();
  return role === 'admin' ? <Navigate to="/admin/tasks" replace /> : <MyTasksPage />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<RootRedirect />} />

          {/* Admin Routes */}
          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route element={<AppLayout />}>
              <Route path="/admin" element={<AdminDashboardPage />} />
              <Route path="/admin/employees" element={<AdminEmployeesPage />} />
              <Route path="/admin/tasks" element={<AdminAllTasksPage />} />
              <Route path="/admin/reports" element={<AdminReportsPage />} />
              <Route path="/admin/activity" element={<AdminActivityPage />} />
              <Route path="/admin/settings" element={<AdminSettingsPage />} />
            </Route>
          </Route>

          {/* Employee Routes */}
          <Route element={<ProtectedRoute allowedRoles={['employee']} />}>
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<EmployeeDashboardPage />} />
              <Route path="/profile" element={<EmployeeProfilePage />} />
            </Route>
          </Route>

          {/* Shared Routes (Admin + Employee) */}
          <Route element={<ProtectedRoute allowedRoles={['admin', 'employee']} />}>
            <Route element={<AppLayout />}>
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/my-tasks" element={<MyTasksRoute />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
