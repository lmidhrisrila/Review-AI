import React, { useEffect, useState } from 'react';
import {
  X,
  Info,
  Check,
  EyeOff,
  Eye,
  Users,
  UserCheck,
  ListTodo,
  Trash2,
  Plus,
  Minus,
  AlertCircle,
  Lock,
  MessageSquareX,
  UserPlus,
} from 'lucide-react';
import { ReviewProject, Collaborator, ProjectProperties } from '../types/review';
import { AppUser } from '../types/user';
import {
  REVIEW_ARTICLE_TYPES,
  QUESTION_FRAMEWORKS,
  getReviewTypeDef,
  getFrameworkDef,
} from '../data/reviewTaxonomy';

export type ProjectModalTab = 'details' | 'screening' | 'blinding' | 'collaborators' | 'assignment' | 'phases';

interface ProjectPropertiesModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ReviewProject;
  onUpdateProject: (updated: ReviewProject) => void;
  onDeleteProject?: (projectId: string) => void;
  currentUser: AppUser;
  authToken: string;
  initialTab?: ProjectModalTab;
  onOpenUserManagement?: () => void;
}

type ModalTab = ProjectModalTab;

export const ProjectPropertiesModal: React.FC<ProjectPropertiesModalProps> = ({
  isOpen,
  onClose,
  project,
  onUpdateProject,
  onDeleteProject,
  currentUser,
  authToken,
  initialTab = 'details',
  onOpenUserManagement,
}) => {
  const isAdmin = currentUser.role === 'Owner / Admin';

  const [activeTab, setActiveTab] = useState<ModalTab>(initialTab);
  const [title, setTitle] = useState(project.title);
  const [description, setDescription] = useState(project.background || '');
  const [reviewType, setReviewType] = useState<string>(project.reviewType || 'scoping');
  const [framework, setFramework] = useState<string>(project.framework || 'PCC');
  const [properties, setProperties] = useState<ProjectProperties>({
    reviewersRequiredAbstract: project.properties?.reviewersRequiredAbstract ?? 1,
    reviewersRequiredFulltext: project.properties?.reviewersRequiredFulltext ?? 1,
    exclusionCriteriaEnabledAbstract: project.properties?.exclusionCriteriaEnabledAbstract ?? true,
    exclusionCriteriaEnabledFulltext: project.properties?.exclusionCriteriaEnabledFulltext ?? true,
    conflictOnCriteria: project.properties?.conflictOnCriteria ?? false,
    lockCriteria: project.properties?.lockCriteria ?? false,
    onlyAssignees: project.properties?.onlyAssignees ?? false,
    blindingResolvers: project.properties?.blindingResolvers ?? false,
    blindingReviewers: project.properties?.blindingReviewers ?? false,
    blindingExtractors: project.properties?.blindingExtractors ?? false,
    combineFullTextPhases: project.properties?.combineFullTextPhases ?? true,
    phaseAbstractScreening: project.properties?.phaseAbstractScreening ?? true,
    phaseFullTextScreening: project.properties?.phaseFullTextScreening ?? true,
    phaseDataExtraction: project.properties?.phaseDataExtraction ?? true,
    phaseRiskOfBias: project.properties?.phaseRiskOfBias ?? false,
  });

  const [collaborators, setCollaborators] = useState<Collaborator[]>(project.collaborators || []);
  const [registeredUsers, setRegisteredUsers] = useState<AppUser[]>([]);
  const [selectedRegisteredUserId, setSelectedRegisteredUserId] = useState<string>('');

  // New collaborator manual input state
  const [newCollabName, setNewCollabName] = useState('');
  const [newCollabUsername, setNewCollabUsername] = useState('');
  const [newCollabEmail, setNewCollabEmail] = useState('');
  const [newCollabRole, setNewCollabRole] = useState<'Lead Researcher' | 'Reviewer' | 'Extractor' | 'Viewer'>('Reviewer');
  const [isSavedToast, setIsSavedToast] = useState(false);
  const [collabToast, setCollabToast] = useState<string | null>(null);
  const [assignmentToast, setAssignmentToast] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setTitle(project.title);
    setDescription(project.background || '');
    setReviewType(project.reviewType || 'scoping');
    setFramework(project.framework || 'PCC');
    setProperties({
      reviewersRequiredAbstract: project.properties?.reviewersRequiredAbstract ?? 1,
      reviewersRequiredFulltext: project.properties?.reviewersRequiredFulltext ?? 1,
      exclusionCriteriaEnabledAbstract: project.properties?.exclusionCriteriaEnabledAbstract ?? true,
      exclusionCriteriaEnabledFulltext: project.properties?.exclusionCriteriaEnabledFulltext ?? true,
      conflictOnCriteria: project.properties?.conflictOnCriteria ?? false,
      lockCriteria: project.properties?.lockCriteria ?? false,
      onlyAssignees: project.properties?.onlyAssignees ?? false,
      blindingResolvers: project.properties?.blindingResolvers ?? false,
      blindingReviewers: project.properties?.blindingReviewers ?? false,
      blindingExtractors: project.properties?.blindingExtractors ?? false,
      combineFullTextPhases: project.properties?.combineFullTextPhases ?? true,
      phaseAbstractScreening: project.properties?.phaseAbstractScreening ?? true,
      phaseFullTextScreening: project.properties?.phaseFullTextScreening ?? true,
      phaseDataExtraction: project.properties?.phaseDataExtraction ?? true,
      phaseRiskOfBias: project.properties?.phaseRiskOfBias ?? false,
    });
    setCollaborators(project.collaborators || []);
    setShowDeleteConfirm(false);
    setIsConfirmingDelete(false);
    setAssignmentToast(null);
  }, [isOpen, project, initialTab]);

  useEffect(() => {
    if (!isOpen || !isAdmin || !authToken) return;
    let active = true;
    const loadRegisteredUsers = async () => {
      try {
        const res = await fetch('/api/users', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok && active) {
          const data = await res.json();
          if (Array.isArray(data.users)) {
            setRegisteredUsers(data.users);
          }
        }
      } catch {
        // Ignore network errors while populating picker
      }
    };
    loadRegisteredUsers();
    return () => {
      active = false;
    };
  }, [isOpen, isAdmin, authToken]);

  if (!isOpen) return null;

  const handleSaveChanges = () => {
    if (!isAdmin) {
      onClose();
      return;
    }
    const typeDef = getReviewTypeDef(reviewType);
    const fwDef = getFrameworkDef(framework);
    onUpdateProject({
      ...project,
      title,
      background: description,
      reviewType,
      reviewTypeLabel: typeDef?.label || reviewType,
      framework,
      frameworkLabel: fwDef?.label || framework,
      properties,
      collaborators,
      lastUpdated: new Date().toISOString(),
    });
    setIsSavedToast(true);
    setTimeout(() => {
      setIsSavedToast(false);
      onClose();
    }, 600);
  };

  const persistCollaborators = (nextCollaborators: Collaborator[], toastText: string) => {
    setCollaborators(nextCollaborators);
    onUpdateProject({
      ...project,
      title,
      background: description,
      properties,
      collaborators: nextCollaborators,
      lastUpdated: new Date().toISOString(),
    });
    setCollabToast(toastText);
    setTimeout(() => setCollabToast(null), 3000);
  };

  const handleAssignRegisteredUser = () => {
    if (!isAdmin || !selectedRegisteredUserId) return;
    const regUser = registeredUsers.find((u) => u.id === selectedRegisteredUserId);
    if (!regUser) return;

    const alreadyAdded = collaborators.some(
      (c) =>
        c.userId === regUser.id ||
        (c.username && c.username.toLowerCase() === regUser.username.toLowerCase())
    );
    if (alreadyAdded) {
      setCollabToast(`${regUser.name} is already a collaborator on this review.`);
      setTimeout(() => setCollabToast(null), 2500);
      return;
    }

    const mappedRole: Collaborator['role'] =
      regUser.role === 'Owner / Admin'
        ? 'Owner'
        : regUser.role === 'Lead Researcher' ||
          regUser.role === 'Reviewer' ||
          regUser.role === 'Extractor' ||
          regUser.role === 'Viewer'
        ? regUser.role
        : 'Reviewer';

    const initials =
      regUser.name
        .split(/\s+/)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || 'CR';

    const newCollab: Collaborator = {
      id: `collab-${regUser.id}-${Date.now()}`,
      userId: regUser.id,
      username: regUser.username,
      name: regUser.name,
      email: regUser.email || '',
      initials,
      role: mappedRole,
      addedBy: currentUser.name,
      addedAt: new Date().toISOString(),
    };

    persistCollaborators(
      [...collaborators, newCollab],
      `Assigned ${regUser.name} (@${regUser.username}) to this review`
    );
    setSelectedRegisteredUserId('');
  };

  const handleAddCollaborator = () => {
    if (!isAdmin) return;
    if (!newCollabName.trim() && !newCollabUsername.trim()) {
      setCollabToast('Please enter a collaborator name or username');
      setTimeout(() => setCollabToast(null), 2500);
      return;
    }

    const cleanUsername = newCollabUsername.trim().toLowerCase();
    const cleanEmail = newCollabEmail.trim();
    const matchedRegUser = registeredUsers.find(
      (u) =>
        (cleanUsername && u.username.toLowerCase() === cleanUsername) ||
        (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail.toLowerCase())
    );

    const cleanName = newCollabName.trim() || matchedRegUser?.name || cleanUsername;
    const finalEmail =
      cleanEmail ||
      matchedRegUser?.email ||
      `${(cleanUsername || cleanName).toLowerCase().replace(/[^a-z0-9]/g, '.')}@research.org`;
    const initials =
      cleanName
        .split(/\s+/)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || 'CR';

    const newCollab: Collaborator = {
      id: `collab-${Date.now()}`,
      userId: matchedRegUser?.id,
      username: matchedRegUser?.username || (cleanUsername || undefined),
      name: cleanName,
      email: finalEmail,
      initials,
      role: newCollabRole,
      addedBy: currentUser.name,
      addedAt: new Date().toISOString(),
    };

    const updated = [...collaborators, newCollab];
    persistCollaborators(updated, `Added ${cleanName} as ${newCollabRole}`);
    setNewCollabName('');
    setNewCollabUsername('');
    setNewCollabEmail('');
  };

  const handleRemoveCollaborator = (id: string) => {
    if (!isAdmin) return;
    const updated = collaborators.filter((c) => c.id !== id);
    persistCollaborators(updated, 'Collaborator removed');
  };

  const handleExecuteDelete = () => {
    setIsConfirmingDelete(false);
    setShowDeleteConfirm(false);
    onClose();
    if (onDeleteProject) {
      onDeleteProject(project.id);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-2xs p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/90 w-full max-w-4xl min-h-[580px] max-h-[90vh] flex flex-col overflow-hidden relative animate-in fade-in zoom-in-95 duration-150">
        
        {/* In-app Delete Confirmation Dialog (no window.confirm needed) */}
        {showDeleteConfirm && (
          <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-6 animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4">
              <div className="flex items-start space-x-3">
                <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-6 h-6 stroke-[2]" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Delete Review Project?</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Are you sure you want to permanently delete <strong className="text-slate-800 font-semibold">"{project.title}"</strong>? 
                    All imported studies, screening decisions, and structured extraction tables will be permanently deleted. This action cannot be undone.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteDelete}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors flex items-center space-x-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Yes, Delete Project</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Top-Right Close Button matching user screenshot */}
        <button
          onClick={onClose}
          className="absolute top-5 right-6 text-slate-400 hover:text-slate-800 transition-colors z-20 p-1.5 cursor-pointer rounded-lg hover:bg-slate-100"
          title="Close modal"
        >
          <X className="w-5 h-5 stroke-[2]" />
        </button>

        {/* Modal Layout: Sidebar on Left, Content on Right */}
        <div className="flex flex-1 overflow-hidden">
          
          {/* Left Navigation Sidebar */}
          <div className="w-56 bg-slate-50/70 border-r border-slate-100 p-6 flex flex-col justify-between shrink-0">
            <div className="space-y-1.5">
              {[
                { id: 'details', label: 'Details', icon: Info },
                { id: 'screening', label: 'Screening', icon: Check },
                { id: 'blinding', label: 'Blinding', icon: EyeOff },
                { id: 'collaborators', label: 'Collaborators', icon: Users },
                { id: 'assignment', label: 'Assignment', icon: UserCheck },
                { id: 'phases', label: 'Phases', icon: ListTodo },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as ModalTab)}
                    className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-slate-200/80 text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 stroke-[2]" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Bottom Delete Project Link (Admin only) */}
            {isAdmin ? (
              <div>
                {!isConfirmingDelete ? (
                  <button
                    type="button"
                    onClick={() => setIsConfirmingDelete(true)}
                    className="flex items-center space-x-2 text-rose-500 hover:text-rose-600 text-xs font-semibold py-2 transition-colors cursor-pointer group"
                  >
                    <Trash2 className="w-4 h-4 group-hover:scale-110 transition-transform text-rose-500" />
                    <span>Delete project</span>
                  </button>
                ) : (
                  <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 space-y-2 animate-in fade-in">
                    <div className="text-[11px] font-bold text-rose-800 leading-tight">
                      Delete project permanently?
                    </div>
                    <div className="flex items-center space-x-1.5">
                      <button
                        type="button"
                        onClick={handleExecuteDelete}
                        className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold shadow-xs cursor-pointer flex items-center space-x-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Yes, Delete</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsConfirmingDelete(false)}
                        className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-600 rounded-lg text-[10px] font-semibold border border-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-[11px] text-slate-500 flex items-center space-x-1.5 py-2">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>View-only project settings</span>
              </div>
            )}
          </div>

          {/* Right Main Content Pane */}
          <div className="flex-1 flex flex-col justify-between p-8 overflow-y-auto">
            
            {/* Tab: Details */}
            {activeTab === 'details' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Project details</h2>
                  <p className="text-xs text-slate-400 mt-1">Configure basic project information</p>
                </div>

                <div className="space-y-4 pt-2">
                  <div className="bg-slate-50/80 border border-slate-200/60 rounded-xl p-4">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                      Project title
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-slate-300"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/80 border border-slate-200/60 rounded-xl p-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        Review Article Type (24 Types)
                      </label>
                      <select
                        value={reviewType}
                        onChange={(e) => {
                          setReviewType(e.target.value);
                          const def = getReviewTypeDef(e.target.value);
                          if (def) setFramework(def.recommendedFramework);
                        }}
                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-slate-300"
                      >
                        {[
                          'Intervention & Quantitative',
                          'Scoping & Mapping',
                          'Qualitative & Synthesis',
                          'Etiology & Prognosis',
                          'Specialized & Methodological',
                        ].map((cat) => (
                          <optgroup key={cat} label={`── ${cat} ──`}>
                            {Object.values(REVIEW_ARTICLE_TYPES)
                              .filter((t) => t.category === cat)
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.label}
                                </option>
                              ))}
                          </optgroup>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                        Question Model Framework (17 Frameworks)
                      </label>
                      <select
                        value={framework}
                        onChange={(e) => setFramework(e.target.value)}
                        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 font-medium focus:outline-hidden focus:ring-2 focus:ring-slate-300"
                      >
                        {Object.values(QUESTION_FRAMEWORKS).map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label} — {f.fullForm}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="bg-slate-50/80 border border-slate-200/60 rounded-xl p-4">
                    <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                      Project description
                    </label>
                    <textarea
                      rows={4}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Enter project summary, scope, or review background..."
                      className="w-full bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-slate-300 resize-none"
                    />
                  </div>

                  {/* Danger Zone: Delete project (Admin only) */}
                  {isAdmin && (
                    <div className="border border-rose-200 rounded-xl p-4 bg-rose-50/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <h4 className="text-xs font-bold text-rose-900 flex items-center space-x-1.5">
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                          <span>Delete review project</span>
                        </h4>
                        <p className="text-[11px] text-rose-700 leading-relaxed">
                          Permanently delete this project, along with all uploaded metadata, AI screening decisions, and extracted data.
                        </p>
                      </div>
                      {!isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => setIsConfirmingDelete(true)}
                          className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors shrink-0 cursor-pointer flex items-center space-x-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete project</span>
                        </button>
                      ) : (
                        <div className="flex items-center space-x-2 bg-white px-3 py-1.5 rounded-lg border border-rose-300 shadow-xs shrink-0">
                          <span className="text-xs font-bold text-rose-800">Confirm deletion?</span>
                          <button
                            type="button"
                            onClick={handleExecuteDelete}
                            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded cursor-pointer"
                          >
                            Yes, Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsConfirmingDelete(false)}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tab: Screening matching image_bd60d245.png */}
            {activeTab === 'screening' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Screening</h2>
                  <p className="text-xs text-slate-400 mt-1">Configure how screening should be done in the project</p>
                </div>

                {/* Table Layout */}
                <div className="pt-2">
                  {/* Headers */}
                  <div className="grid grid-cols-12 pb-3 border-b border-slate-100 text-xs font-semibold text-slate-700">
                    <div className="col-span-8"></div>
                    <div className="col-span-2 text-center font-bold text-slate-800">Abstract</div>
                    <div className="col-span-2 text-center font-bold text-slate-800">Full-text</div>
                  </div>

                  {/* Row 1: Reviewers required */}
                  <div className="grid grid-cols-12 py-4 border-b border-slate-100 items-center">
                    <div className="col-span-8 space-y-0.5">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                        <Users className="w-4 h-4 text-slate-600" />
                        <span>Reviewers required</span>
                      </div>
                      <p className="text-[11px] text-slate-400">How many reviewers are needed to screen a study?</p>
                    </div>
                    {/* Abstract Counter */}
                    <div className="col-span-2 flex items-center justify-center space-x-2">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            reviewersRequiredAbstract: Math.max(1, p.reviewersRequiredAbstract - 1),
                          }))
                        }
                        className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold text-slate-800 w-4 text-center">
                        {properties.reviewersRequiredAbstract}
                      </span>
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            reviewersRequiredAbstract: p.reviewersRequiredAbstract + 1,
                          }))
                        }
                        className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    {/* Full-text Counter */}
                    <div className="col-span-2 flex items-center justify-center space-x-2">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            reviewersRequiredFulltext: Math.max(1, p.reviewersRequiredFulltext - 1),
                          }))
                        }
                        className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="text-xs font-bold text-slate-800 w-4 text-center">
                        {properties.reviewersRequiredFulltext}
                      </span>
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            reviewersRequiredFulltext: p.reviewersRequiredFulltext + 1,
                          }))
                        }
                        className="w-6 h-6 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center text-xs font-bold"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* Row 2: Exclusion criteria */}
                  <div className="grid grid-cols-12 py-4 border-b border-slate-100 items-center">
                    <div className="col-span-8 space-y-0.5">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                        <MessageSquareX className="w-4 h-4 text-slate-600" />
                        <span>Exclusion criteria</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Should reviewers provide an exclusion criterion when excluding a study?
                      </p>
                    </div>
                    <div className="col-span-2 flex flex-col items-center">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            exclusionCriteriaEnabledAbstract: !p.exclusionCriteriaEnabledAbstract,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.exclusionCriteriaEnabledAbstract ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.exclusionCriteriaEnabledAbstract ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium mt-1">
                        {properties.exclusionCriteriaEnabledAbstract ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <div className="col-span-2 flex flex-col items-center">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            exclusionCriteriaEnabledFulltext: !p.exclusionCriteriaEnabledFulltext,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.exclusionCriteriaEnabledFulltext ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.exclusionCriteriaEnabledFulltext ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium mt-1">
                        {properties.exclusionCriteriaEnabledFulltext ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </div>

                  {/* Row 3: Conflict on criteria */}
                  <div className="grid grid-cols-12 py-4 border-b border-slate-100 items-center">
                    <div className="col-span-8 space-y-0.5">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                        <AlertCircle className="w-4 h-4 text-slate-600" />
                        <span>Conflict on criteria</span>
                      </div>
                      <p className="text-[11px] text-slate-400">Should differences in criteria count as a conflict?</p>
                    </div>
                    <div className="col-span-2 flex flex-col items-center">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            conflictOnCriteria: !p.conflictOnCriteria,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.conflictOnCriteria ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.conflictOnCriteria ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium mt-1">
                        {properties.conflictOnCriteria ? 'Conflict' : 'No conflict'}
                      </span>
                    </div>
                    <div className="col-span-2 flex flex-col items-center">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            conflictOnCriteria: !p.conflictOnCriteria,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.conflictOnCriteria ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.conflictOnCriteria ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium mt-1">
                        {properties.conflictOnCriteria ? 'Conflict' : 'No conflict'}
                      </span>
                    </div>
                  </div>

                  {/* Row 4: Lock criteria */}
                  <div className="grid grid-cols-12 py-4 border-b border-slate-100 items-center">
                    <div className="col-span-8 space-y-0.5">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                        <Lock className="w-4 h-4 text-slate-600" />
                        <span>Lock criteria</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Should reviewers only use pre-specified exclusion criteria or are they allowed to add new?
                      </p>
                    </div>
                    <div className="col-span-2 flex flex-col items-center">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            lockCriteria: !p.lockCriteria,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.lockCriteria ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.lockCriteria ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium mt-1">
                        {properties.lockCriteria ? 'Locked' : 'Allow new'}
                      </span>
                    </div>
                    <div className="col-span-2 flex flex-col items-center">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            lockCriteria: !p.lockCriteria,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.lockCriteria ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.lockCriteria ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium mt-1">
                        {properties.lockCriteria ? 'Locked' : 'Allow new'}
                      </span>
                    </div>
                  </div>

                  {/* Row 5: Only assignees */}
                  <div className="grid grid-cols-12 py-4 items-center">
                    <div className="col-span-8 space-y-0.5">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                        <UserCheck className="w-4 h-4 text-slate-600" />
                        <span>Only assignees</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Can a study only be screened by the assigned reviewer or can everyone screen?
                      </p>
                    </div>
                    <div className="col-span-2 flex flex-col items-center">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            onlyAssignees: !p.onlyAssignees,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.onlyAssignees ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.onlyAssignees ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium mt-1">
                        {properties.onlyAssignees ? 'Assignees' : 'Everyone'}
                      </span>
                    </div>
                    <div className="col-span-2 flex flex-col items-center">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            onlyAssignees: !p.onlyAssignees,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.onlyAssignees ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.onlyAssignees ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[10px] text-slate-500 font-medium mt-1">
                        {properties.onlyAssignees ? 'Assignees' : 'Everyone'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab: Blinding matching image_27f050a5.png */}
            {activeTab === 'blinding' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Blinding</h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Here you can toggle the blinding in the project on/off and configure what should be blinded for each role.
                  </p>
                </div>

                {/* Segmented Visible / Blinded Button */}
                <div className="inline-flex bg-slate-100 p-1 rounded-xl">
                  <button
                    onClick={() =>
                      setProperties((p) => ({
                        ...p,
                        blindingResolvers: false,
                        blindingReviewers: false,
                        blindingExtractors: false,
                      }))
                    }
                    className={`flex items-center space-x-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      !properties.blindingReviewers
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Visible</span>
                  </button>
                  <button
                    onClick={() =>
                      setProperties((p) => ({
                        ...p,
                        blindingResolvers: true,
                        blindingReviewers: true,
                        blindingExtractors: true,
                      }))
                    }
                    className={`flex items-center space-x-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      properties.blindingReviewers
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Blinded</span>
                  </button>
                </div>

                {/* Blinding Rows */}
                <div className="space-y-6 pt-2">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div className="space-y-1 max-w-lg">
                      <h4 className="text-xs font-bold text-slate-900">Decisions for resolvers</h4>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Decisions are blinded for the resolver, so when they are resolving a conflict they cannot see what the reviewers have screened.
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() =>
                          setProperties((p) => ({ ...p, blindingResolvers: !p.blindingResolvers }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.blindingResolvers ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.blindingResolvers ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[11px] font-medium text-slate-600 w-12">
                        {properties.blindingResolvers ? 'Blinded' : 'Visible'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div className="space-y-1 max-w-lg">
                      <h4 className="text-xs font-bold text-slate-900">Decisions for reviewers</h4>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Decisions are blinded so a reviewer cannot know how other reviewers has screened
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() =>
                          setProperties((p) => ({ ...p, blindingReviewers: !p.blindingReviewers }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.blindingReviewers ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.blindingReviewers ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[11px] font-medium text-slate-600 w-12">
                        {properties.blindingReviewers ? 'Blinded' : 'Visible'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <div className="space-y-1 max-w-lg">
                      <h4 className="text-xs font-bold text-slate-900">Data for extractors</h4>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Data that other extractors has extracted wil not be visible.
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        onClick={() =>
                          setProperties((p) => ({ ...p, blindingExtractors: !p.blindingExtractors }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.blindingExtractors ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.blindingExtractors ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-[11px] font-medium text-slate-600 w-12">
                        {properties.blindingExtractors ? 'Blinded' : 'Visible'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Tab: Collaborators */}
            {activeTab === 'collaborators' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Collaborators</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      {isAdmin
                        ? 'Assign registered users or add collaborator details to grant access to this systematic review.'
                        : 'Collaborator details added by your Administrator for this systematic review.'}
                    </p>
                  </div>
                  {isAdmin && onOpenUserManagement && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenUserManagement();
                      }}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold cursor-pointer flex items-center space-x-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-teal-700" />
                      <span>Create Login Users</span>
                    </button>
                  )}
                </div>

                {collabToast && (
                  <div className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-3 py-2 rounded-xl border border-emerald-200">
                    {collabToast}
                  </div>
                )}

                {isAdmin ? (
                  <div className="space-y-4">
                    {/* Quick-Assign Registered User */}
                    <div className="bg-teal-50/50 border border-teal-200/80 rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-teal-900">
                          Assign Registered User Account to This Review
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <select
                          value={selectedRegisteredUserId}
                          onChange={(e) => setSelectedRegisteredUserId(e.target.value)}
                          className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-700"
                        >
                          <option value="">Select a registered user account...</option>
                          {registeredUsers
                            .filter((u) => u.role !== 'Owner / Admin')
                            .map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name} (@{u.username}) · {u.role}
                                {u.email ? ` · ${u.email}` : ''}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          disabled={!selectedRegisteredUserId}
                          onClick={handleAssignRegisteredUser}
                          className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center justify-center space-x-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Assign to Review</span>
                        </button>
                      </div>
                    </div>

                    {/* Manual Collaborator Details Form */}
                    <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                      <span className="text-xs font-bold text-slate-800 block">
                        Or Add Collaborator Details Manually
                      </span>
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                        <input
                          type="text"
                          placeholder="Full Name (e.g. Dr. Alex Chen)"
                          value={newCollabName}
                          onChange={(e) => setNewCollabName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleAddCollaborator()}
                          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-700"
                        />
                        <input
                          type="text"
                          placeholder="Username (for login access)"
                          value={newCollabUsername}
                          onChange={(e) => setNewCollabUsername(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleAddCollaborator()}
                          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-mono focus:outline-hidden focus:ring-2 focus:ring-teal-700"
                        />
                        <input
                          type="email"
                          placeholder="Email (optional)"
                          value={newCollabEmail}
                          onChange={(e) => setNewCollabEmail(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleAddCollaborator()}
                          className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs focus:outline-hidden focus:ring-2 focus:ring-teal-700"
                        />
                        <div className="flex items-center space-x-2">
                          <select
                            value={newCollabRole}
                            onChange={(e) => setNewCollabRole(e.target.value as any)}
                            className="px-2.5 py-2 bg-white border border-slate-200 rounded-lg text-xs flex-1 focus:outline-hidden focus:ring-2 focus:ring-teal-700"
                          >
                            <option value="Reviewer">Reviewer</option>
                            <option value="Extractor">Extractor</option>
                            <option value="Lead Researcher">Lead Researcher</option>
                            <option value="Viewer">Viewer</option>
                          </select>
                          <button
                            type="button"
                            onClick={handleAddCollaborator}
                            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold flex items-center space-x-1 cursor-pointer shadow-xs transition-colors shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center space-x-2.5 text-xs text-slate-600">
                    <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>
                      You are viewing collaborator details added by your Administrator. Only Administrators can add or remove project collaborators.
                    </span>
                  </div>
                )}

                {/* Collaborators List */}
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-700">Project Members ({collaborators.length})</span>
                  {collaborators.length === 0 ? (
                    <div className="p-5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-500 text-center">
                      No collaborators added yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden bg-white">
                      {collaborators.map((c) => (
                        <div key={c.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/60">
                          <div className="flex items-center space-x-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                              {c.initials}
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 truncate">{c.name}</div>
                              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                                {c.username && <span className="font-mono text-slate-700">@{c.username}</span>}
                                {c.email && <span>{c.email}</span>}
                                {c.addedBy && <span className="text-slate-400">· Added by {c.addedBy}</span>}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center space-x-3 shrink-0">
                            <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
                              {c.role}
                            </span>
                            {isAdmin && c.role !== 'Owner' && (
                              <button
                                type="button"
                                onClick={() => handleRemoveCollaborator(c.id)}
                                className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                                title="Remove collaborator"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tab: Assignment */}
            {activeTab === 'assignment' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Assignment</h2>
                  <p className="text-xs text-slate-400 mt-1">Configure study allocation and reviewer workload distribution</p>
                </div>

                {assignmentToast && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-semibold text-emerald-800">
                    {assignmentToast}
                  </div>
                )}

                <div className="p-5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">Automated Equal Workload Allocation</h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Evenly divide all {project.studies.length} studies across active reviewers.
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          setAssignmentToast(
                            `Allocated ${project.studies.length} studies equally across ${collaborators.length || 1} collaborators.`
                          )
                        }
                        className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                      >
                        Distribute Studies
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    {collaborators.map((c) => {
                      const count = Math.ceil(project.studies.length / (collaborators.length || 1));
                      return (
                        <div key={c.id} className="p-3 bg-white border border-slate-200/60 rounded-xl text-center">
                          <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center mx-auto mb-1.5">
                            {c.initials}
                          </div>
                          <div className="text-xs font-semibold text-slate-800 truncate">{c.name}</div>
                          <div className="text-[11px] text-slate-500 mt-1">{count} studies assigned</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* Tab: Phases matching image_c23451f7.png */}
            {activeTab === 'phases' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Phases</h2>
                  <p className="text-xs text-slate-400 mt-1">Configure what phases you want to see in your project</p>
                </div>

                {/* Combine full-text phases */}
                <div className="flex items-center justify-between py-4 border-b border-slate-100">
                  <div className="space-y-0.5">
                    <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                      <ListTodo className="w-4 h-4 text-slate-600" />
                      <span>Combine full-text phases</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Combine screening, data extraction and risk of bias into a single phase
                    </p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <button
                      onClick={() =>
                        setProperties((p) => ({
                          ...p,
                          combineFullTextPhases: !p.combineFullTextPhases,
                        }))
                      }
                      className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                        properties.combineFullTextPhases ? 'bg-slate-800' : 'bg-slate-200'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          properties.combineFullTextPhases ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <span className="text-xs font-medium text-slate-600 w-16">
                      {properties.combineFullTextPhases ? 'Combined' : 'Separate'}
                    </span>
                  </div>
                </div>

                {/* Available phases section */}
                <div className="space-y-4 pt-2">
                  <h3 className="text-sm font-bold text-slate-900">Available phases</h3>

                  {/* Abstract screening */}
                  <div className="flex items-center justify-between py-3 border-b border-slate-100">
                    <div className="space-y-0.5">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                        <ListTodo className="w-4 h-4 text-slate-600" />
                        <span>Abstract screening</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Enable screening of studies based on titles and abstracts
                      </p>
                    </div>
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            phaseAbstractScreening: !p.phaseAbstractScreening,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.phaseAbstractScreening ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.phaseAbstractScreening ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-xs font-medium text-slate-600 w-14">
                        {properties.phaseAbstractScreening ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </div>

                  {/* Full-text screening */}
                  <div className="flex items-center justify-between py-3 border-b border-slate-100">
                    <div className="space-y-0.5">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                        <ListTodo className="w-4 h-4 text-slate-600" />
                        <span>Full-text screening</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Enable screening of studies based on the full article
                      </p>
                    </div>
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            phaseFullTextScreening: !p.phaseFullTextScreening,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.phaseFullTextScreening ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.phaseFullTextScreening ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-xs font-medium text-slate-600 w-14">
                        {properties.phaseFullTextScreening ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </div>

                  {/* Data extraction */}
                  <div className="flex items-center justify-between py-3 border-b border-slate-100">
                    <div className="space-y-0.5">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                        <ListTodo className="w-4 h-4 text-slate-600" />
                        <span>Data extraction</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Enable data extraction of studies based on the full article
                      </p>
                    </div>
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            phaseDataExtraction: !p.phaseDataExtraction,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.phaseDataExtraction ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.phaseDataExtraction ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-xs font-medium text-slate-600 w-14">
                        {properties.phaseDataExtraction ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </div>

                  {/* Risk of Bias */}
                  <div className="flex items-center justify-between py-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-900">
                        <ListTodo className="w-4 h-4 text-slate-600" />
                        <span>Risk of Bias</span>
                      </div>
                      <p className="text-[11px] text-slate-400">
                        Enable risk of bias assessment of studies based on the full article
                      </p>
                    </div>
                    <div className="flex items-center space-x-3">
                      <button
                        onClick={() =>
                          setProperties((p) => ({
                            ...p,
                            phaseRiskOfBias: !p.phaseRiskOfBias,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors relative p-0.5 ${
                          properties.phaseRiskOfBias ? 'bg-slate-800' : 'bg-slate-200'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            properties.phaseRiskOfBias ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <span className="text-xs font-medium text-slate-600 w-14">
                        {properties.phaseRiskOfBias ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Save Action Button */}
            <div className="flex items-center justify-end pt-6 border-t border-slate-100">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={handleSaveChanges}
                  className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  {isSavedToast ? 'Changes Saved!' : 'Save changes'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Close
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
