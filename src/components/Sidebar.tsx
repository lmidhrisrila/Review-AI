import React from 'react';
import {
  LayoutDashboard,
  UploadCloud,
  CopyCheck,
  CheckSquare,
  FileText,
  TableProperties,
  BarChart2,
  GitFork,
  Settings,
  Home,
} from 'lucide-react';
import { ActiveTab, ReviewProject } from '../types/review';
import { UserRole } from '../types/user';
import { getProjectDedupStats } from '../utils/dedupUtils';

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  project?: ReviewProject;
  onOpenImportModal: () => void;
  onOpenPropertiesModal: () => void;
  userRole?: UserRole;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  project,
  onOpenImportModal,
  onOpenPropertiesModal,
  userRole,
}) => {
  const dedupStats = getProjectDedupStats(project);
  const uniqueStudies = dedupStats.uniqueStudies;
  const total = dedupStats.uniqueCount;
  const duplicates = dedupStats.totalDeduplicationCount;
  const imported = dedupStats.preDedupTotal;
  const fullText = uniqueStudies.filter(
    (s) => s.screeningStatus === 'INCLUDED'
  ).length;
  const tables = uniqueStudies.filter(
    (s) =>
      s.screeningStatus === 'INCLUDED' &&
      (s.fullTextStatus === 'READY_FOR_EXTRACTION' || s.fullTextStatus === 'EXTRACTED')
  ).length || fullText;

  const navItems: { tab: ActiveTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { tab: 'overview', label: 'Overview & Protocol', icon: <LayoutDashboard className="w-4 h-4" />, badge: total },
    { tab: 'upload', label: '1. Import & Search', icon: <UploadCloud className="w-4 h-4" />, badge: imported },
    { tab: 'dedup', label: '2. Deduplication', icon: <CopyCheck className="w-4 h-4" />, badge: duplicates },
    { tab: 'screening', label: '3. Title & Abstract', icon: <CheckSquare className="w-4 h-4" />, badge: total },
    { tab: 'fulltext', label: '4. Full Text & PDF', icon: <FileText className="w-4 h-4" />, badge: fullText },
    { tab: 'extraction', label: '5. Structured Tables', icon: <TableProperties className="w-4 h-4" />, badge: tables },
    { tab: 'visualization', label: '6. Meta-Analysis & Trends', icon: <BarChart2 className="w-4 h-4" /> },
    { tab: 'prisma', label: '7. PRISMA 2020 Flow', icon: <GitFork className="w-4 h-4" /> },
  ];

  return (
    <aside className="w-64 border-r border-slate-200 bg-white flex flex-col h-full shrink-0 select-none">
      <div className="p-4 border-b border-slate-100 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-teal-50 text-xs font-bold text-slate-800 hover:text-teal-800 border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Return to Home Screen (All Reviews)"
        >
          <Home className="w-3.5 h-3.5 text-teal-700" />
          <span>Home Screen</span>
        </button>
        <button
          onClick={onOpenPropertiesModal}
          className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
          title="Project Protocol & Inclusion Settings"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = activeTab === item.tab;
          return (
            <button
              key={item.tab}
              onClick={() => setActiveTab(item.tab)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center space-x-2.5 truncate">
                <span className={isActive ? 'text-white' : 'text-teal-700'}>{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </div>
              {item.badge !== undefined && (
                <span
                  className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {userRole !== 'Viewer' && (
        <div className="p-3 border-t border-slate-100">
          <button
            onClick={onOpenImportModal}
            className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5 text-teal-400" />
            <span>Upload Study Citations</span>
          </button>
        </div>
      )}
    </aside>
  );
};
