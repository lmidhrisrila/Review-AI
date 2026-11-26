import React from 'react';
import {
  Plus,
  Settings,
  Home,
  Users,
  LogOut,
} from 'lucide-react';
import { ReviewProject, ActiveTab } from '../types/review';
import { AppUser } from '../types/user';
import { SystematicReviewLogo } from './SystematicReviewLogo';

interface HeaderProps {
  project?: ReviewProject;
  activeTab: ActiveTab;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenCreateModal: () => void;
  onNavigateHome: () => void;
  onOpenSettings?: () => void;
  currentUser?: AppUser;
  onOpenUserManagement?: () => void;
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  project,
  activeTab,
  onOpenCreateModal,
  onNavigateHome,
  onOpenSettings,
  currentUser,
  onOpenUserManagement,
  onLogout,
}) => {
  const isHome = activeTab === 'home';
  const isAdmin = currentUser?.role === 'Owner / Admin';

  return (
    <header className="bg-white border-b border-slate-200 px-4 md:px-6 py-2.5 flex items-center justify-between gap-3 shrink-0 shadow-2xs z-20">
      {/* Brand & Project Info */}
      <div className="flex items-center space-x-3 cursor-pointer min-w-0" onClick={onNavigateHome}>
        <SystematicReviewLogo size={34} className="shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center space-x-2">
            <span className="font-bold text-sm text-slate-900 tracking-tight whitespace-nowrap shrink-0">
              SysEvidence AI
            </span>
          </div>
          <div className="text-[11px] text-slate-500 truncate max-w-xs md:max-w-md">
            {project?.title || 'Systematic Review & Synthesis Platform'}
          </div>
        </div>
      </div>

      {/* Right Actions: Home Screen, Settings, Admin Users, New Protocol, Sign Out */}
      <div className="flex items-center space-x-2 text-xs shrink-0">
        {currentUser && (
          <div className="hidden lg:flex items-center text-[11px] text-slate-500 pr-2 border-r border-slate-200 whitespace-nowrap">
            <span className="font-semibold text-slate-800">{currentUser.name}</span>
            <span className="mx-1.5 text-slate-300">·</span>
            <span>{currentUser.role}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onNavigateHome}
          aria-label="Home Screen"
          className={`flex items-center space-x-1.5 px-3 py-1.5 font-bold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            isHome
              ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
              : 'bg-white hover:bg-slate-100 text-slate-800 border-slate-200 shadow-2xs'
          }`}
          title="Go to Home Screen (All Systematic Review Projects)"
        >
          <Home className={`w-3.5 h-3.5 ${isHome ? 'text-white' : 'text-teal-700'}`} />
          <span>Home</span>
        </button>

        {isAdmin && onOpenUserManagement && (
          <button
            type="button"
            onClick={onOpenUserManagement}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 font-bold rounded-lg border border-slate-200 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Create and manage user accounts"
          >
            <Users className="w-3.5 h-3.5 text-teal-700" />
            <span className="hidden md:inline">Manage Users</span>
          </button>
        )}

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg border border-slate-200 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Project Settings"
          >
            <Settings className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        )}

        {isAdmin && (
          <button
            type="button"
            onClick={onOpenCreateModal}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Protocol</span>
          </button>
        )}

        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-rose-50 text-slate-700 hover:text-rose-700 font-semibold rounded-lg border border-slate-200 hover:border-rose-200 shadow-2xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Sign out to Login Page"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        )}
      </div>
    </header>
  );
};
