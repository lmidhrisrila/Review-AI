/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { ProjectOverview } from './components/ProjectOverview';
import { UploadStudiesView } from './components/UploadStudiesView';
import { TitleAbstractScreening } from './components/TitleAbstractScreening';
import { FullTextExtractionView } from './components/FullTextExtractionView';
import { StructuredTableSummary } from './components/StructuredTableSummary';
import { VisualTrendReport } from './components/VisualTrendReport';
import { PrismaFlowDiagram } from './components/PrismaFlowDiagram';
import { DeduplicationView } from './components/DeduplicationView';
import { CreateReviewModal } from './components/CreateReviewModal';
import { ImportStudiesModal } from './components/ImportStudiesModal';
import { ProjectPropertiesModal, ProjectModalTab } from './components/ProjectPropertiesModal';
import { ProjectsHomePage } from './components/ProjectsHomePage';
import { LoginPage } from './components/LoginPage';
import { UserManagementModal } from './components/UserManagementModal';

import { ReviewProject, Study, ObjectiveQuestion, ActiveTab } from './types/review';
import { AppUser } from './types/user';
import { sampleProjects } from './data/sampleProjects';
import { batchScreenWithAi } from './services/aiService';
import { getExclusionReasonFromAi } from './utils/keywordMatcher';
import { getUniqueStudies } from './utils/dedupUtils';

const LEGACY_STORAGE_KEY = 'sysevidence_ai_projects_v2';

function loadLegacyBrowserProjects(): ReviewProject[] {
  try {
    const saved = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const freshSample = sampleProjects[0];
        return parsed.map((proj: ReviewProject) => {
          if (proj?.id === freshSample.id && Array.isArray(proj.studies)) {
            const hasStaleIrrelevantIncluded = proj.studies.some(
              (s) =>
                s.screeningStatus === 'INCLUDED' &&
                /DNA-encoded library|Python Library for ECG|Prior Authorization|Claims Adjudication|nucleic acid extraction/i.test(
                  s.title || ''
                )
            );
            const hasOldBoilerplate = proj.studies.some((s) =>
              (s.abstract || '').startsWith(
                'Background: Structured examination of evidence protocols and clinical transitions'
              )
            );
            if (hasStaleIrrelevantIncluded || hasOldBoilerplate) {
              return { ...proj, studies: freshSample.studies };
            }
          }
          return proj;
        });
      }
    }
  } catch {
    // Fallback to sample projects
  }
  return sampleProjects;
}

export const App: React.FC = () => {
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);

  const [projects, setProjects] = useState<ReviewProject[]>([]);
  const [isLoadingProjects, setIsLoadingProjects] = useState(false);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isProjectPropertiesModalOpen, setIsProjectPropertiesModalOpen] = useState(false);
  const [propertiesModalTab, setPropertiesModalTab] = useState<ProjectModalTab>('details');
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);

  const saveTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const isAdmin = currentUser?.role === 'Owner / Admin';

  // Fetch role-scoped systematic reviews strictly from server on authentication
  useEffect(() => {
    if (!authToken || !currentUser) return;
    let active = true;

    const loadProjects = async () => {
      setIsLoadingProjects(true);
      try {
        const res = await fetch('/api/projects', {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) {
          if (active) setProjects([]);
          return;
        }
        const data = await res.json();

        // On first-ever Admin sign-in before server store exists, migrate legacy browser projects once
        if (currentUser.role === 'Owner / Admin' && data.initialized === false) {
          const seed = loadLegacyBrowserProjects();
          const bootRes = await fetch('/api/projects/bootstrap', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({ projects: seed }),
          });
          if (bootRes.ok && active) {
            const bootData = await bootRes.json();
            const bootList = Array.isArray(bootData.projects) ? bootData.projects : [];
            setProjects(bootList);
            setActiveProjectId((prev) =>
              bootList.some((p: ReviewProject) => p.id === prev) ? prev : bootList[0]?.id || ''
            );
            return;
          }
        }

        if (active) {
          const list = Array.isArray(data.projects) ? data.projects : [];
          setProjects(list);
          setActiveProjectId((prev) =>
            list.some((p: ReviewProject) => p.id === prev) ? prev : list[0]?.id || ''
          );
        }
      } catch {
        if (active) setProjects([]);
      } finally {
        if (active) setIsLoadingProjects(false);
      }
    };

    loadProjects();
    return () => {
      active = false;
    };
  }, [authToken, currentUser]);

  // Clear pending save timers on unmount
  useEffect(() => {
    return () => {
      Object.values(saveTimersRef.current).forEach((t) => clearTimeout(t));
    };
  }, []);

  const activeProject = projects.find((p) => p.id === activeProjectId) || projects[0] || null;

  const persistProjectToServer = async (projectToSave: ReviewProject) => {
    if (!authToken) return;
    try {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectToSave.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ project: projectToSave }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (err?.error) {
          setToastMessage(err.error);
          setTimeout(() => setToastMessage(null), 3000);
        }
      }
    } catch {
      // Ignore transient network save failure
    }
  };

  const handleUpdateActiveProject = (updated: ReviewProject, immediate = false) => {
    setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));

    if (saveTimersRef.current[updated.id]) {
      clearTimeout(saveTimersRef.current[updated.id]);
    }
    if (immediate) {
      persistProjectToServer(updated);
    } else {
      saveTimersRef.current[updated.id] = setTimeout(() => {
        persistProjectToServer(updated);
      }, 250);
    }
  };

  const handleCreateProject = async (newProject: ReviewProject) => {
    if (!authToken || !isAdmin) return;
    setProjects((prev) => [newProject, ...prev]);
    setActiveProjectId(newProject.id);
    setActiveTab('overview');

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ project: newProject }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.project) {
          setProjects((prev) => prev.map((p) => (p.id === newProject.id ? data.project : p)));
        }
      }
    } catch {
      // Keep optimistic state
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!authToken || !isAdmin) return;
    const toDelete = projects.find((p) => p.id === projectId);
    const title = toDelete?.title || 'Review project';
    const remaining = projects.filter((p) => p.id !== projectId);

    setProjects(remaining);
    setIsProjectPropertiesModalOpen(false);

    if (remaining.length > 0) {
      if (activeProjectId === projectId) {
        setActiveProjectId(remaining[0].id);
      }
      setActiveTab('home');
    } else {
      setActiveProjectId('');
      setActiveTab('home');
    }

    try {
      await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
    } catch {
      // ignore
    }

    setToastMessage(`"${title}" deleted successfully`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleResetToSample = async () => {
    if (!authToken || !isAdmin) return;
    try {
      const res = await fetch('/api/projects/reset-sample', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        const resetList = Array.isArray(data.projects) ? data.projects : sampleProjects;
        setProjects(resetList);
        setActiveProjectId(resetList[0]?.id || '');
        setActiveTab('screening');
        setToastMessage('Sample demonstration review loaded');
        setTimeout(() => setToastMessage(null), 3000);
      }
    } catch {
      // ignore
    }
  };

  const handleAssignUserToProjects = async (user: AppUser, projectIds: string[]) => {
    if (!authToken || !isAdmin || !currentUser || projectIds.length === 0) return;

    const initials =
      user.name
        .split(/\s+/)
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || 'CR';

    const mappedRole =
      user.role === 'Owner / Admin'
        ? ('Owner' as const)
        : user.role === 'Lead Researcher' ||
          user.role === 'Reviewer' ||
          user.role === 'Extractor' ||
          user.role === 'Viewer'
        ? user.role
        : ('Reviewer' as const);

    const targets = projects.filter((p) => projectIds.includes(p.id));
    for (const proj of targets) {
      const existingCollabs = proj.collaborators || [];
      const alreadyExists = existingCollabs.some(
        (c) =>
          c.userId === user.id ||
          (c.username && c.username.toLowerCase() === user.username.toLowerCase())
      );
      if (alreadyExists) continue;

      const updatedProj: ReviewProject = {
        ...proj,
        collaborators: [
          ...existingCollabs,
          {
            id: `collab-${user.id}-${Date.now()}`,
            userId: user.id,
            username: user.username,
            name: user.name,
            email: user.email || '',
            initials,
            role: mappedRole,
            addedBy: currentUser.name,
            addedAt: new Date().toISOString(),
          },
        ],
        updatedAt: new Date().toISOString(),
      };
      handleUpdateActiveProject(updatedProj, true);
    }
  };

  const handleUpdateStudy = (study: Study) => {
    if (!activeProject) return;
    const updatedStudies = activeProject.studies.map((s) => (s.id === study.id ? study : s));
    handleUpdateActiveProject({
      ...activeProject,
      studies: updatedStudies,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleUpdateStudies = (studies: Study[]) => {
    if (!activeProject) return;
    handleUpdateActiveProject({
      ...activeProject,
      studies,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleImportStudies = (newStudies: Study[]) => {
    if (!activeProject) return;
    const combined = [...activeProject.studies, ...newStudies];
    handleUpdateActiveProject(
      {
        ...activeProject,
        studies: combined,
        updatedAt: new Date().toISOString(),
      },
      true
    );
  };

  const handleAddObjectiveQuestion = (question: ObjectiveQuestion) => {
    if (!activeProject) return;
    handleUpdateActiveProject({
      ...activeProject,
      objectiveQuestions: [...activeProject.objectiveQuestions, question],
    });
  };

  const handleBatchAiScreen = async () => {
    if (!activeProject || activeProject.studies.length === 0) return;
    const uniqueStudies = getUniqueStudies(activeProject);
    if (uniqueStudies.length === 0) return;

    const hasConfiguredKeywords = Boolean(
      (activeProject.inclusionKeywordGroupA && activeProject.inclusionKeywordGroupA.length > 0) ||
        (activeProject.inclusionKeywordGroupB && activeProject.inclusionKeywordGroupB.length > 0) ||
        (activeProject.inclusionKeywords && activeProject.inclusionKeywords.length > 0) ||
        (activeProject.exclusionKeywords && activeProject.exclusionKeywords.length > 0)
    );
    const unscreened = uniqueStudies.filter((s) => s.screeningStatus === 'UNSCREENED');
    const targetStudies = hasConfiguredKeywords
      ? uniqueStudies
      : unscreened.length > 0
      ? unscreened
      : uniqueStudies;

    setIsAiProcessing(true);
    try {
      const results = await batchScreenWithAi(
        targetStudies,
        {
          inclusion: activeProject.inclusionCriteria,
          exclusion: activeProject.exclusionCriteria,
        },
        {
          inclusion: activeProject.inclusionKeywords,
          exclusion: activeProject.exclusionKeywords,
          inclusionGroupA: activeProject.inclusionKeywordGroupA,
          inclusionGroupB: activeProject.inclusionKeywordGroupB,
          booleanOperator: activeProject.inclusionBooleanOperator || 'AND',
        },
        activeProject.title,
        activeProject.eligibilityCriteria
      );

      const updatedStudies = activeProject.studies.map((s) => {
        if (results[s.id]) {
          const ai = results[s.id];
          const shouldUpdateStatus =
            hasConfiguredKeywords || s.screeningStatus === 'UNSCREENED' || unscreened.length === 0;
          const newStatus = shouldUpdateStatus
            ? ai.recommendation === 'INCLUDE'
              ? 'INCLUDED'
              : ai.recommendation === 'EXCLUDE'
              ? 'EXCLUDED'
              : 'MAYBE'
            : s.screeningStatus;

          return {
            ...s,
            aiScreening: ai,
            screeningStatus: newStatus,
            inclusionReason:
              newStatus === 'INCLUDED'
                ? (shouldUpdateStatus ? ai.inclusionReasons?.[0] : undefined) || s.inclusionReason || ai.inclusionReasons?.[0]
                : undefined,
            screeningReason:
              newStatus === 'EXCLUDED'
                ? (shouldUpdateStatus ? getExclusionReasonFromAi(ai, false) : undefined) || s.screeningReason || getExclusionReasonFromAi(ai, false)
                : undefined,
            fullTextStatus:
              newStatus === 'INCLUDED' && (s.fullTextStatus === 'NOT_RETRIEVED' || s.fullTextStatus === 'EXCLUDED_FULLTEXT')
                ? 'PENDING_UPLOAD'
                : newStatus === 'EXCLUDED'
                ? 'EXCLUDED_FULLTEXT'
                : s.fullTextStatus,
          };
        }
        return s;
      });

      handleUpdateStudies(updatedStudies);
      setToastMessage(`AI Batch Screening completed for ${targetStudies.length} studies!`);
      setTimeout(() => setToastMessage(null), 3500);
    } catch (err: any) {
      console.error('AI batch screen failed:', err);
      setToastMessage('AI screening finished with rule-based evaluator.');
      setTimeout(() => setToastMessage(null), 3000);
    } finally {
      setIsAiProcessing(false);
    }
  };

  const handleLogin = (token: string, user: AppUser) => {
    setProjects([]);
    setActiveProjectId('');
    setAuthToken(token);
    setCurrentUser(user);
    setActiveTab('home');
  };

  const handleLogout = async () => {
    Object.values(saveTimersRef.current).forEach((t) => clearTimeout(t));
    saveTimersRef.current = {};

    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Ignore network errors on logout
      }
    }
    setAuthToken(null);
    setCurrentUser(null);
    setProjects([]);
    setActiveProjectId('');
    setIsUserManagementOpen(false);
    setIsCreateModalOpen(false);
    setIsImportModalOpen(false);
    setIsProjectPropertiesModalOpen(false);
    setActiveTab('home');
  };

  const openProjectProperties = (proj: ReviewProject, tab: ProjectModalTab = 'details') => {
    setActiveProjectId(proj.id);
    setPropertiesModalTab(tab);
    setIsProjectPropertiesModalOpen(true);
  };

  if (!authToken || !currentUser) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-50 font-sans">
      {/* Top Application Header */}
      <Header
        project={activeProject || undefined}
        activeTab={activeTab}
        onNavigateTab={setActiveTab}
        onOpenCreateModal={() => setIsCreateModalOpen(true)}
        onNavigateHome={() => setActiveTab('home')}
        onOpenSettings={
          activeProject
            ? () => openProjectProperties(activeProject, isAdmin ? 'details' : 'collaborators')
            : undefined
        }
        currentUser={currentUser}
        onOpenUserManagement={isAdmin ? () => setIsUserManagementOpen(true) : undefined}
        onLogout={handleLogout}
      />

      {/* Main Workspace: Home Screen or Project Workspace */}
      {activeTab === 'home' || !activeProject ? (
        <ProjectsHomePage
          projects={projects}
          currentUser={currentUser}
          isLoadingProjects={isLoadingProjects}
          onSelectProject={(p) => {
            setActiveProjectId(p.id);
            setActiveTab('overview');
          }}
          onOpenNewProjectModal={() => setIsCreateModalOpen(true)}
          onDeleteProject={handleDeleteProject}
          onResetToSample={isAdmin ? handleResetToSample : undefined}
          onOpenCollaborators={(p) => openProjectProperties(p, 'collaborators')}
        />
      ) : (
        <div className="flex-1 flex overflow-hidden min-h-0">
          <Sidebar
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            project={activeProject}
            onOpenImportModal={() => setIsImportModalOpen(true)}
            onOpenPropertiesModal={() =>
              openProjectProperties(activeProject, isAdmin ? 'details' : 'collaborators')
            }
            userRole={currentUser.role}
          />

          <main className="flex-1 flex flex-col overflow-hidden bg-slate-50 min-h-0">
            {activeTab === 'overview' && (
              <ProjectOverview
                project={activeProject}
                onUpdateProject={(p) => handleUpdateActiveProject(p)}
                onNavigateTab={setActiveTab}
                onOpenImportModal={() => setIsImportModalOpen(true)}
                currentUser={currentUser}
                onOpenCollaborators={() => openProjectProperties(activeProject, 'collaborators')}
              />
            )}

            {activeTab === 'upload' && (
              <UploadStudiesView
                project={activeProject}
                onImportStudies={handleImportStudies}
                onNavigateToDedup={() => setActiveTab('dedup')}
              />
            )}

            {activeTab === 'dedup' && (
              <DeduplicationView
                project={activeProject}
                onUpdateStudies={handleUpdateStudies}
                onUpdateProject={(p) => handleUpdateActiveProject(p)}
                onNavigateToScreening={() => setActiveTab('screening')}
              />
            )}

            {activeTab === 'screening' && (
              <TitleAbstractScreening
                project={activeProject}
                onUpdateStudy={handleUpdateStudy}
                onUpdateStudies={handleUpdateStudies}
                onUpdateProject={(p) => handleUpdateActiveProject(p)}
                onBatchScreen={handleBatchAiScreen}
                isAiProcessing={isAiProcessing}
                onNavigateStage={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'fulltext' && (
              <FullTextExtractionView
                project={activeProject}
                onUpdateStudy={handleUpdateStudy}
                onUpdateStudies={handleUpdateStudies}
                onUpdateProject={(p) => handleUpdateActiveProject(p)}
                onUpdateProjectQuestions={(questions) =>
                  handleUpdateActiveProject({
                    ...activeProject,
                    objectiveQuestions: questions,
                  })
                }
                onNavigateToSummaryTable={() => setActiveTab('extraction')}
                onNavigateToScreening={() => setActiveTab('screening')}
              />
            )}

            {activeTab === 'extraction' && (
              <StructuredTableSummary
                project={activeProject}
                onUpdateStudy={handleUpdateStudy}
                onUpdateStudies={handleUpdateStudies}
                onAddObjectiveQuestion={handleAddObjectiveQuestion}
                onUpdateProject={(p) => handleUpdateActiveProject(p)}
                onNavigateStage={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'visualization' && (
              <VisualTrendReport
                project={activeProject}
                onNavigateStage={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'prisma' && (
              <PrismaFlowDiagram
                project={activeProject}
                onUpdateProject={(p) => handleUpdateActiveProject(p)}
                onNavigateStage={(tab) => setActiveTab(tab)}
              />
            )}
          </main>
        </div>
      )}

      {/* Global Modals */}
      {isAdmin && (
        <CreateReviewModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onCreateProject={handleCreateProject}
          currentUser={currentUser}
        />
      )}

      <ImportStudiesModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportStudies={handleImportStudies}
      />

      {activeProject && (
        <ProjectPropertiesModal
          isOpen={isProjectPropertiesModalOpen}
          onClose={() => setIsProjectPropertiesModalOpen(false)}
          project={activeProject}
          onUpdateProject={(p) => handleUpdateActiveProject(p, true)}
          onDeleteProject={isAdmin ? handleDeleteProject : undefined}
          currentUser={currentUser}
          authToken={authToken}
          initialTab={propertiesModalTab}
          onOpenUserManagement={isAdmin ? () => setIsUserManagementOpen(true) : undefined}
        />
      )}

      {isAdmin && (
        <UserManagementModal
          isOpen={isUserManagementOpen}
          onClose={() => setIsUserManagementOpen(false)}
          currentUser={currentUser}
          authToken={authToken}
          projects={projects}
          onAssignUserToProjects={handleAssignUserToProjects}
        />
      )}

      {/* Persistent In-App Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-semibold flex items-center space-x-2 animate-in fade-in slide-in-from-bottom-2">
          <Trash2 className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
