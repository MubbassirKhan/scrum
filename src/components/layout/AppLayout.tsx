import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

const ROUTE_TITLES: Record<string, string> = {
  '/admin': 'Team Lead Dashboard',
  '/dashboard': 'My Dashboard',
  '/employees': 'Employee Management',
  '/tasks': 'Task Management & Kanban Board',
  '/my-tasks': 'My Daily Tasks',
  '/daily-updates': 'Daily Updates Feed',
  '/attendance': 'Attendance Management',
  '/task-history': 'Employee Task History',
  '/reports': 'Reports & Analytics',
  '/settings': 'Profile & Settings',
};

export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const title = ROUTE_TITLES[location.pathname] || 'Scrum Master';

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar title={title} onMenuClick={() => setSidebarOpen(true)} />
        <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
