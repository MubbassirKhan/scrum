import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  CheckSquare,
  Kanban,
  ClipboardList,
  Clock,
  Users,
  History,
  BarChart3,
  Settings,
  LogOut,
  Layers,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const { profile, isAdmin, signOut } = useAuth();

  const navItems = [
    ...(isAdmin
      ? [
          { to: '/admin', label: 'Lead Dashboard', icon: LayoutDashboard },
          { to: '/employees', label: 'Employee Management', icon: Users },
        ]
      : [{ to: '/dashboard', label: 'My Dashboard', icon: LayoutDashboard }]),
    { to: '/my-tasks', label: 'My Daily Tasks', icon: CheckSquare },
    { to: '/tasks', label: 'Task Board & List', icon: Kanban },
    { to: '/daily-updates', label: 'Daily Updates', icon: ClipboardList },
    { to: '/attendance', label: 'Attendance', icon: Clock },
    { to: '/task-history', label: 'Task History', icon: History },
    { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
    { to: '/settings', label: 'Profile & Settings', icon: Settings },
  ];

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-200 flex flex-col border-r border-slate-800 transition-transform duration-200 lg:translate-x-0 lg:static lg:inset-auto ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-blue-600 flex items-center justify-center text-white">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white leading-tight">
                Scrum Master
              </p>
              <p className="text-[11px] text-slate-400 leading-tight">
                Task &amp; Attendance
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden p-1 text-slate-400 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onClose}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-xs'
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

        <div className="p-3 border-t border-slate-800 shrink-0">
          <div className="px-2 py-2 mb-2 rounded-md bg-slate-800/70">
            <p className="text-xs font-semibold text-white truncate">
              {profile?.full_name || 'User'}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              {profile?.role === 'admin' ? 'Team Lead / Admin' : profile?.job_title || 'Employee'}
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
