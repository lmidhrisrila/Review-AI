import React from 'react';
import { Layers, Plus, Calendar, ArrowRight, Trash2, Users, ShieldCheck } from 'lucide-react';
import { ReviewProject } from '../types/review';
import { AppUser } from '../types/user';
import { getProjectDedupStats } from '../utils/dedupUtils';

interface ProjectsHomePageProps {
  projects: ReviewProject[];
  currentUser: AppUser;
  isLoadingProjects?: boolean;
  onSelectProject: (project: ReviewProject) => void;
  onOpenNewProjectModal: () => void;
  onDeleteProject: (projectId: string) => void;
  onResetToSample?: () => void;
  onOpenCollaborators?: (project: ReviewProject) => void;
}

export const ProjectsHomePage: React.FC<ProjectsHomePageProps> = ({
  projects,
  currentUser,
  isLoadingProjects = false,
  onSelectProject,
  onOpenNewProjectModal,
  onDeleteProject,
  onResetToSample,
  onOpenCollaborators,
}) => {
  const [projectToDelete, setProjectToDelete] = React.useState<ReviewProject | null>(null);
  const isAdmin = currentUser.role === 'Owner / Admin';

  if (isLoadingProjects) {
    return (
      <div className="flex-1 overflow-y-auto p-8 bg-slate-50 flex items-center justify-center">
        <div className="text-xs font-semibold text-slate-500">
          Loading systematic review workspace...
        </div>
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="flex-1 overflow-y-auto p-8 bg-slate-50 flex items-center justify-center">
        <div className="max-w-md w-full bg-white p-8 rounded-3xl border border-slate-200 shadow-sm text-center space-y-5 animate-in fade-in">
          <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
            <Layers className="w-8 h-8 stroke-[1.5]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-slate-900">
              {isAdmin ? 'No Review Projects' : 'No Systematic Reviews Assigned Yet'}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {isAdmin
                ? 'Your workspace currently has no active review protocols. Initialize a new systematic review or load the demonstration protocol.'
                : 'You only have access to systematic reviews assigned to your account. Ask your Administrator to add you as a collaborator to a review project.'}
            </p>
          </div>
          {isAdmin && (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-2">
              <button
                onClick={onOpenNewProjectModal}
                className="w-full sm:w-auto px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center justify-center space-x-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Review</span>
              </button>
              {onResetToSample && (
                <button
                  onClick={onResetToSample}
                  className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
                >
                  Load Sample Protocol
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-8 bg-slate-50 titles-side-scrollbar relative">
      {/* Confirmation Modal when clicking Delete Option (Admin only) */}
      {isAdmin && projectToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-start space-x-3">
              <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5 stroke-[2]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">
                  Delete Review Project?
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Are you sure you want to permanently delete <strong className="text-slate-900 font-semibold">"{projectToDelete.title}"</strong>?
                </p>
                <p className="text-[11px] text-rose-700 font-medium">
                  This will permanently delete all {projectToDelete.studies.length} imported studies, screening decisions, full text extractions, and structured tables. This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setProjectToDelete(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = projectToDelete.id;
                  setProjectToDelete(null);
                  onDeleteProject(id);
                }}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Yes, Delete Project</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {isAdmin ? 'All Systematic Reviews & Evidence Syntheses' : 'My Assigned Systematic Reviews'}
            </h1>
            <p className="text-xs text-slate-600 mt-1 flex items-center space-x-1.5">
              {isAdmin ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>
                    Administrator view: Showing all {projects.length} systematic review(s). Add collaborators to grant users access to specific reviews.
                  </span>
                </>
              ) : (
                <>
                  <Users className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>
                    Showing only the systematic review area(s) assigned to you by an Administrator ({projects.length} assigned).
                  </span>
                </>
              )}
            </p>
          </div>
          {isAdmin && (
            <div className="flex items-center space-x-2">
              {onResetToSample && (
                <button
                  onClick={onResetToSample}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-colors cursor-pointer"
                >
                  Reload Sample Review
                </button>
              )}
              <button
                onClick={onOpenNewProjectModal}
                className="flex items-center space-x-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create New Review</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((proj) => {
            const included = proj.studies.filter((s) => s.screeningStatus === 'INCLUDED').length;
            const unscreened = proj.studies.filter((s) => s.screeningStatus === 'UNSCREENED').length;
            const dedupStats = getProjectDedupStats(proj);
            const collaborators = proj.collaborators || [];

            return (
              <div
                key={proj.id}
                className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:border-teal-400 transition-all flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
                    <span className="bg-teal-50 text-teal-800 border border-teal-200 px-2 py-0.5 rounded font-bold uppercase tracking-wider text-[10px]">
                      {(proj.reviewTypeLabel || proj.protocolType).replace(/_/g, ' ')}
                    </span>
                    <span className="flex items-center space-x-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      <span>{new Date(proj.createdAt).toLocaleDateString()}</span>
                    </span>
                  </div>

                  <h3 className="font-bold text-base text-slate-900 leading-snug">
                    {proj.title}
                  </h3>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed font-sans">
                    {proj.description}
                  </p>

                  {/* Collaborators Summary added by Admin */}
                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center space-x-2 min-w-0">
                      <div className="flex -space-x-1.5 shrink-0">
                        {collaborators.slice(0, 4).map((c) => (
                          <div
                            key={c.id}
                            title={`${c.name} (${c.role})${c.email ? ` · ${c.email}` : ''}`}
                            className="w-6 h-6 rounded-full bg-slate-800 text-white text-[10px] font-bold flex items-center justify-center border-2 border-white"
                          >
                            {c.initials}
                          </div>
                        ))}
                      </div>
                      <span className="text-slate-600 truncate">
                        {collaborators.length > 0
                          ? `Collaborators: ${collaborators.map((c) => c.name).join(', ')}`
                          : 'No collaborators assigned yet'}
                      </span>
                    </div>
                    {onOpenCollaborators && (
                      <button
                        type="button"
                        onClick={() => onOpenCollaborators(proj)}
                        className="text-[11px] font-semibold text-teal-700 hover:text-teal-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {isAdmin ? `Manage (${collaborators.length})` : `View Details (${collaborators.length})`}
                      </button>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                    <span>
                      <strong className="text-slate-900 font-mono tabular-nums">{proj.studies.length}</strong> studies
                    </span>
                    <span>•</span>
                    <span className="text-amber-700 font-semibold font-mono tabular-nums">
                      {dedupStats.totalDeduplicationCount} dedup
                    </span>
                    <span>•</span>
                    <span className="text-teal-700 font-semibold">{included} included</span>
                    <span>•</span>
                    <span className="text-slate-400">{unscreened} unscreened</span>
                  </div>

                  <div className="flex items-center space-x-2">
                    {isAdmin && (
                      <button
                        onClick={() => setProjectToDelete(proj)}
                        className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg cursor-pointer transition-colors"
                        title="Delete project"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => onSelectProject(proj)}
                      className="flex items-center space-x-1 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-bold shadow-2xs transition-colors cursor-pointer"
                    >
                      <span>Open</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
