import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  CheckSquare,
  Kanban,
  Clock,
  BarChart3,
  Settings,
  UserCircle,
  LogOut,
  Layers,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const PAGE_TITLES: Record<string, string> = {
  '/admin': 'Organization Dashboard',
  '/admin/employees': 'Employee Management',
  '/admin/tasks': 'All Organization Tasks',
  '/admin/reports': 'Productivity & Attendance Reports',
  '/admin/settings': 'Application & LAN Settings',
  '/dashboard': 'Employee Dashboard',
  '/my-tasks': 'My Tasks',
  '/attendance': 'Attendance Management',
  '/profile': 'My Profile',
};

export function AppLayout() {
  const { role, displayName, adminProfile, employeeProfile, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const adminNav = [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/admin/employees', label: 'Employees', icon: Users },
    { to: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
    { to: '/admin/tasks', label: 'All Tasks', icon: Kanban },
    { to: '/attendance', label: 'Attendance', icon: Clock },
    { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ];

  const employeeNav = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
    { to: '/attendance', label: 'Attendance', icon: Clock },
    { to: '/profile', label: 'Profile', icon: UserCircle },
  ];

  const navItems = role === 'admin' ? adminNav : employeeNav;
  const pageTitle = PAGE_TITLES[location.pathname] || 'Scrum Master';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 bg-slate-900 text-slate-300 flex flex-col border-r border-slate-800 transition-transform duration-150 lg:translate-x-0 lg:static ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md bg-blue-600 flex items-center justify-center text-white">
              <Layers className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-white">Scrum Master</p>
              <p className="text-[10px] text-slate-400 uppercase tracking-wider">
                {role === 'admin' ? 'Admin Console' : 'Workspace'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 shrink-0 space-y-2">
          <div className="px-2.5 py-2 rounded-md bg-slate-800/70">
            <p className="text-xs font-semibold text-white truncate">{displayName}</p>
            <p className="text-[11px] text-slate-400 truncate">
              {role === 'admin'
                ? adminProfile?.mail
                : employeeProfile?.designation || employeeProfile?.department || 'Employee'}
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm lg:text-base font-semibold text-slate-900 truncate">
              {pageTitle}
            </h1>
          </div>

          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
            {role === 'admin' ? 'Administrator' : 'Employee'}
          </span>
        </header>

        <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
