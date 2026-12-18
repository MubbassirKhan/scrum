import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarDays,
  History,
  MessagesSquare,
  ChevronRight,
  Users,
  CheckSquare,
  Kanban,
  Clock,
  BarChart3,
  Settings,
  UserCircle,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const PAGE_TITLES: Record<string, string> = {
  '/admin': 'Organization overview',
  '/admin/employees': 'Employee directory',
  '/admin/tasks': 'Team tasks',
  '/admin/reports': 'Productivity reports',
  '/admin/activity': 'Employee activity',
  '/admin/settings': 'Application Settings',
  '/dashboard': 'Employee Dashboard',
  '/my-tasks': 'My Tasks',
  '/attendance': 'Attendance Management',
  '/profile': 'My Profile',
  '/chat': 'Chat',
};

export function AppLayout() {
  const { role, displayName, adminProfile, employeeProfile, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  const adminNav = [
    { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/chat', label: 'Chat', icon: MessagesSquare },
    { to: '/admin/employees', label: 'Employees', icon: Users },
    { to: '/admin/tasks', label: 'Tasks', icon: Kanban },
    { to: '/attendance', label: 'Attendance', icon: Clock },
    { to: '/admin/activity', label: 'Activity log', icon: History },
    { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ];

  const employeeNav = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/chat', label: 'Chat', icon: MessagesSquare },
    { to: '/my-tasks', label: 'My Tasks', icon: CheckSquare },
    { to: '/attendance', label: 'Attendance', icon: Clock },
    { to: '/profile', label: 'Profile', icon: UserCircle },
  ];

  const navItems = role === 'admin' ? adminNav : employeeNav;
  const pageTitle = PAGE_TITLES[location.pathname] || 'Scrum Master';

  return (
    <div className="workspace flex h-dvh overflow-hidden text-slate-900">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/45 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 max-w-[85vw] flex-col border-r border-slate-800/80 bg-slate-950 text-slate-300 shadow-2xl transition-transform duration-200 lg:sticky lg:top-0 lg:h-dvh lg:max-w-none lg:translate-x-0 lg:shadow-none ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-3">
            <img src="/ske-logo.png" alt="SKE" className="h-11 w-auto shrink-0" />
            <div className="leading-tight">
              <p className="text-sm font-semibold text-white">Scrum Master</p>
              <p className="mt-1 text-[10px] font-medium uppercase text-slate-500">
                {role === 'admin' ? 'Admin Console' : 'Workspace'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
          <p className="mb-3 px-3 text-[10px] font-semibold uppercase text-slate-500">
            Workspace
          </p>
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `relative flex items-center gap-3 rounded-lg border px-3 py-2.5 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'border-blue-400/20 bg-blue-500/15 text-white before:absolute before:bottom-2 before:left-0 before:top-2 before:w-0.5 before:rounded-full before:bg-blue-400'
                      : 'border-transparent text-slate-400 hover:bg-white/[0.06] hover:text-slate-100'
                  }`
                }
              >
                <Icon className="h-[17px] w-[17px] shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="shrink-0 space-y-3 border-t border-white/10 p-4">
          <div className="flex min-w-0 items-center gap-3 rounded-lg border border-white/[0.06] bg-white/[0.04] px-3 py-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-xs font-semibold text-slate-200">
              {displayName?.slice(0, 1).toUpperCase() || 'U'}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{displayName}</p>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
              {role === 'admin'
                ? adminProfile?.mail
                : employeeProfile?.designation || employeeProfile?.department || 'Employee'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium text-slate-400 transition-colors hover:bg-rose-400/10 hover:text-rose-200"
          >
            <LogOut className="h-4 w-4" />
            Logout
          </button>
          <a
            href="https://www.saikrishnaenterprises.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="block border-t border-slate-200/70 pt-3 text-center text-[10px] text-slate-500 transition-colors hover:text-blue-700"
          >
            Designed &amp; developed by <span className="font-semibold text-blue-700">Sai Krishna Enterprises</span>
          </a>
        </div>
      </aside>

      <div className="flex h-dvh min-w-0 flex-1 flex-col">
        <header className="z-10 flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 shadow-sm shadow-slate-900/[0.02] backdrop-blur lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="breadcrumb"><LayoutDashboard size={15} /><span>Workspace</span><ChevronRight size={14} /><strong>
              {pageTitle}
            </strong></div>
          </div>

          <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {role === 'admin' ? 'Administrator' : 'Employee'}
          </span>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-5 lg:px-8 lg:py-7">
          <div className="page-content mx-auto max-w-[1480px]">
            <div className="page-heading">
              <h1>{pageTitle}</h1>
              <span><CalendarDays size={15} />{new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(new Date())}</span>
            </div>
            <Outlet />
          </div>
          <footer className="mx-auto mt-8 w-full max-w-[1480px] border-t border-slate-200/80 py-4 text-center text-xs text-slate-500">
            Designed &amp; developed by{' '}
            <a
              href="https://www.saikrishnaenterprises.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-blue-700 transition-colors hover:text-blue-900"
            >
              Sai Krishna Enterprises
            </a>
          </footer>
        </main>
      </div>
    </div>
  );
}
