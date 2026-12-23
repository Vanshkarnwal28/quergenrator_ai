import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  Cpu,
  Database,
  FileUp,
  GitBranch,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plug,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from './StatusBadge';
import { BrandMark } from './HeroGraphCanvas';

const NAV_SECTIONS = [
  {
    label: 'GRAPHQUERY AI',
    items: [
      { to: '/app/overview', label: 'Overview', icon: LayoutDashboard },
      { to: '/app/playground', label: 'AI Playground', icon: Sparkles },
    ],
  },
  {
    label: 'DATABASE',
    items: [
      { to: '/app/databases', label: 'My Databases', icon: Database },
      { to: '/app/databases/connect', label: 'Connect Database', icon: Plug },
      { to: '/app/databases/upload', label: 'Upload Database', icon: FileUp },
      { to: '/app/schema', label: 'Schema Explorer', icon: GitBranch },
    ],
  },
  {
    label: 'AI & MODELS',
    items: [
      { to: '/app/models', label: 'Model Information', icon: Cpu },
      { to: '/app/performance', label: 'Model Performance', icon: BarChart3 },
      { to: '/app/tool-calling', label: 'Tool Calling', icon: Wrench },
    ],
  },
  {
    label: 'ACTIVITY',
    items: [
      { to: '/app/history', label: 'Query History', icon: History },
      { to: '/app/audit-logs', label: 'Audit Logs', icon: ShieldCheck },
    ],
  },
  {
    label: 'RESEARCH',
    items: [{ to: '/app/research', label: 'Research Paper', icon: BookOpen }],
  },
  {
    label: 'ACCOUNT',
    items: [
      { to: '/app/team', label: 'Team Management', icon: Users },
      { to: '/app/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export function Layout({ children, title, subtitle }) {
  const { user, logout, activeDb, modelStatus } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const adapterLoaded = modelStatus?.flan_t5?.adapter_loaded;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between px-4 py-4 border-b border-slate-200">
        <NavLink to="/">
          <BrandMark size={24} showSub />
        </NavLink>
        <button className="lg:hidden text-slate-500" onClick={() => setMobileOpen(false)}>
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {NAV_SECTIONS.map((sec) => (
          <div key={sec.label}>
            <div className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
              {sec.label}
            </div>
            <div className="space-y-0.5">
              {sec.items.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/app/databases'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition border-l-2 ${
                      isActive
                        ? 'bg-[#eaf4f8] text-[#14557c] border-[#1d6996] font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 border-transparent'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
        <div className="px-1 pt-2 border-t border-slate-200">
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-rose-600 hover:bg-rose-50 transition"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      </nav>

      <div className="border-t border-slate-200 p-3.5">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-xs font-semibold text-slate-900 truncate">{user?.company?.name || 'Workspace'}</div>
          <div className="mt-0.5 text-[11px] text-slate-500 truncate">{user?.full_name}</div>
          <div className="mt-2">
            <StatusBadge variant="indigo">{user?.role}</StatusBadge>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f6f8fb] text-slate-900">
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 bg-white sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white border-r border-slate-200 h-full shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-slate-900/30 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/90 backdrop-blur-md px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMobileOpen(true)} className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100">
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 truncate">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500 truncate">{subtitle}</p>}
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2.5">
            {activeDb ? (
              <StatusBadge variant={activeDb.connection_type === 'sandbox' ? 'cyan' : 'green'} dot>
                {activeDb.name} {activeDb.connection_type === 'sandbox' ? '(Sandbox)' : `(${activeDb.connection_type})`}
              </StatusBadge>
            ) : (
              <StatusBadge variant="slate" dot>No DB selected</StatusBadge>
            )}
            <StatusBadge variant={adapterLoaded ? 'green' : 'amber'} dot>
              {adapterLoaded ? 'FLAN-T5 LoRA Live' : 'Adapter Not Loaded'}
            </StatusBadge>
            <NavLink to="/app/playground" className="btn-secondary py-1.5 px-3 text-xs">
              <Activity className="h-3.5 w-3.5 text-[#1d6996]" />
              Playground
            </NavLink>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-6 max-w-[1600px] w-full mx-auto animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
}
