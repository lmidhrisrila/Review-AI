import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  UploadCloud,
  CheckSquare,
  TableProperties,
  Calendar,
  Plus,
  X,
  Tag,
  SlidersHorizontal,
  Save,
  Users,
} from 'lucide-react';
import { ReviewProject, ActiveTab, EligibilityCriteriaConfig } from '../types/review';
import { AppUser } from '../types/user';
import { getReviewTypeDef } from '../data/reviewTaxonomy';
import { getProjectDedupStats } from '../utils/dedupUtils';
import {
  DEFAULT_INCLUSION_REASONS,
  STAGE2_EXCLUSION_CODES,
  mergeInclusionKeywordGroups,
  resolveBooleanKeywordGroups,
  getBooleanHighlightKeywords,
} from '../utils/keywordMatcher';
import { HighlightedText } from './HighlightedText';

interface ProjectOverviewProps {
  project: ReviewProject;
  onUpdateProject: (project: ReviewProject) => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onOpenImportModal: () => void;
  currentUser?: AppUser;
  onOpenCollaborators?: () => void;
}

export const ProjectOverview: React.FC<ProjectOverviewProps> = ({
  project,
  onUpdateProject,
  onNavigateTab,
  onOpenImportModal,
  currentUser,
  onOpenCollaborators,
}) => {
  const [newGroupAKeyword, setNewGroupAKeyword] = useState('');
  const [newGroupBKeyword, setNewGroupBKeyword] = useState('');
  const [newExcKeyword, setNewExcKeyword] = useState('');
  const [newIncReason, setNewIncReason] = useState('');
  const [newExcReason, setNewExcReason] = useState('');
  const [isEditingCriteria, setIsEditingCriteria] = useState(false);

  const [criteriaDraft, setCriteriaDraft] = useState<EligibilityCriteriaConfig>({
    population: project.eligibilityCriteria?.population || '',
    interventionConcept: project.eligibilityCriteria?.interventionConcept || '',
    comparator: project.eligibilityCriteria?.comparator || '',
    outcomes: project.eligibilityCriteria?.outcomes || '',
    language: project.eligibilityCriteria?.language || 'English only',
    geographySetting: project.eligibilityCriteria?.geographySetting || '',
    dateRange: project.eligibilityCriteria?.dateRange || {},
    studyDesigns: project.eligibilityCriteria?.studyDesigns || [
      'Randomized Controlled Trial (RCT)',
      'Cohort / Longitudinal Study',
      'Cross-Sectional / Observational',
      'Qualitative / Mixed-Methods',
    ],
    publicationTypes: project.eligibilityCriteria?.publicationTypes || ['Peer-Reviewed Journal Articles'],
  });

  const dedupStats = getProjectDedupStats(project);
  const uniqueStudies = dedupStats.uniqueStudies;

  const counts = {
    total: uniqueStudies.length,
    unscreened: uniqueStudies.filter((s) => s.screeningStatus === 'UNSCREENED').length,
    included: uniqueStudies.filter((s) => s.screeningStatus === 'INCLUDED').length,
    excluded: uniqueStudies.filter((s) => s.screeningStatus === 'EXCLUDED').length,
    fullTextReady: uniqueStudies.filter(
      (s) =>
        s.screeningStatus === 'INCLUDED' &&
        (s.fullTextStatus === 'READY_FOR_EXTRACTION' || s.fullTextStatus === 'EXTRACTED')
    ).length,
  };

  const typeDef = getReviewTypeDef(project.reviewType || project.protocolType);
  const displayProtocolLabel =
    project.reviewTypeLabel || typeDef?.label || project.protocolType.replace(/_/g, ' ');

  const customInclusionReasons = project.customInclusionReasons || [];
  const customExclusionReasons = project.customExclusionReasons || [];

  const {
    groupA: activeGroupA,
    groupB: activeGroupB,
    operator: activeBooleanOp,
  } = resolveBooleanKeywordGroups(project);
  const booleanHighlight = getBooleanHighlightKeywords(project);

  const handleAddKeyword = (type: 'groupA' | 'groupB' | 'exclusion') => {
    const raw =
      type === 'groupA' ? newGroupAKeyword : type === 'groupB' ? newGroupBKeyword : newExcKeyword;
    const tokens = raw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;

    const current =
      type === 'groupA'
        ? activeGroupA
        : type === 'groupB'
        ? activeGroupB
        : project.exclusionKeywords;
    const existingSet = new Set(current.map((k) => k.toLowerCase()));
    const next = [...current];
    for (const token of tokens) {
      if (!existingSet.has(token.toLowerCase())) {
        existingSet.add(token.toLowerCase());
        next.push(token);
      }
    }

    const nextGroupA = type === 'groupA' ? next : activeGroupA;
    const nextGroupB = type === 'groupB' ? next : activeGroupB;

    onUpdateProject({
      ...project,
      inclusionKeywordGroupA: type === 'exclusion' ? project.inclusionKeywordGroupA : nextGroupA,
      inclusionKeywordGroupB: type === 'exclusion' ? project.inclusionKeywordGroupB : nextGroupB,
      inclusionBooleanOperator: project.inclusionBooleanOperator || activeBooleanOp,
      inclusionKeywords:
        type === 'exclusion'
          ? project.inclusionKeywords
          : mergeInclusionKeywordGroups(nextGroupA, nextGroupB),
      exclusionKeywords: type === 'exclusion' ? next : project.exclusionKeywords,
      updatedAt: new Date().toISOString(),
    });

    if (type === 'groupA') setNewGroupAKeyword('');
    else if (type === 'groupB') setNewGroupBKeyword('');
    else setNewExcKeyword('');
  };

  const handleRemoveKeyword = (type: 'groupA' | 'groupB' | 'exclusion', keyword: string) => {
    const nextGroupA =
      type === 'groupA' ? activeGroupA.filter((k) => k !== keyword) : activeGroupA;
    const nextGroupB =
      type === 'groupB' ? activeGroupB.filter((k) => k !== keyword) : activeGroupB;

    onUpdateProject({
      ...project,
      inclusionKeywordGroupA: type === 'exclusion' ? project.inclusionKeywordGroupA : nextGroupA,
      inclusionKeywordGroupB: type === 'exclusion' ? project.inclusionKeywordGroupB : nextGroupB,
      inclusionKeywords:
        type === 'exclusion'
          ? project.inclusionKeywords
          : mergeInclusionKeywordGroups(nextGroupA, nextGroupB),
      exclusionKeywords:
        type === 'exclusion'
          ? project.exclusionKeywords.filter((k) => k !== keyword)
          : project.exclusionKeywords,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleClearKeywordGroup = (type: 'groupA' | 'groupB' | 'exclusion') => {
    const nextGroupA = type === 'groupA' ? [] : activeGroupA;
    const nextGroupB = type === 'groupB' ? [] : activeGroupB;
    onUpdateProject({
      ...project,
      inclusionKeywordGroupA: type === 'exclusion' ? project.inclusionKeywordGroupA : nextGroupA,
      inclusionKeywordGroupB: type === 'exclusion' ? project.inclusionKeywordGroupB : nextGroupB,
      inclusionKeywords:
        type === 'exclusion'
          ? project.inclusionKeywords
          : mergeInclusionKeywordGroups(nextGroupA, nextGroupB),
      exclusionKeywords: type === 'exclusion' ? [] : project.exclusionKeywords,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleToggleBooleanOperator = (nextOp: 'AND' | 'OR') => {
    onUpdateProject({
      ...project,
      inclusionKeywordGroupA: activeGroupA,
      inclusionKeywordGroupB: activeGroupB,
      inclusionBooleanOperator: nextOp,
      inclusionKeywords: mergeInclusionKeywordGroups(activeGroupA, activeGroupB),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddReason = (type: 'inclusion' | 'exclusion') => {
    const val = (type === 'inclusion' ? newIncReason : newExcReason).trim();
    if (!val) return;
    if (type === 'inclusion') {
      const next = customInclusionReasons.includes(val)
        ? customInclusionReasons
        : [...customInclusionReasons, val];
      onUpdateProject({ ...project, customInclusionReasons: next, updatedAt: new Date().toISOString() });
      setNewIncReason('');
    } else {
      const next = customExclusionReasons.includes(val)
        ? customExclusionReasons
        : [...customExclusionReasons, val];
      onUpdateProject({ ...project, customExclusionReasons: next, updatedAt: new Date().toISOString() });
      setNewExcReason('');
    }
  };

  const handleSaveEligibilityCriteria = () => {
    onUpdateProject({
      ...project,
      eligibilityCriteria: criteriaDraft,
      updatedAt: new Date().toISOString(),
    });
    setIsEditingCriteria(false);
  };

  return (
    <div className="flex-1 overflow-y-auto p-8 space-y-8 bg-slate-50 titles-side-scrollbar">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Title Banner */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-teal-800">
            <span className="bg-teal-100 px-2.5 py-0.5 rounded">{displayProtocolLabel}</span>
            {project.framework && (
              <>
                <span className="text-slate-300">·</span>
                <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded">
                  Framework: {project.framework}
                </span>
              </>
            )}
            <span className="text-slate-300">·</span>
            <span className="flex items-center space-x-1 text-slate-500 font-medium">
              <Calendar className="w-3.5 h-3.5" />
              <span>Created: {new Date(project.createdAt).toLocaleDateString()}</span>
            </span>
          </div>

          <h1 className="text-xl md:text-2xl font-bold text-slate-900 leading-tight">
            <HighlightedText
              text={project.title}
              inclusionKeywords={booleanHighlight.inclusion}
              exclusionKeywords={booleanHighlight.exclusion}
              enabled={true}
            />
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed max-w-3xl font-sans">
            <HighlightedText
              text={project.description}
              inclusionKeywords={booleanHighlight.inclusion}
              exclusionKeywords={booleanHighlight.exclusion}
              enabled={true}
            />
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              onClick={() => onNavigateTab('screening')}
              className="flex items-center space-x-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <CheckSquare className="w-4 h-4" />
              <span>Resume Title Screening &rarr;</span>
            </button>
            <button
              onClick={() => onNavigateTab('extraction')}
              className="flex items-center space-x-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <TableProperties className="w-4 h-4 text-teal-400" />
              <span>View Structured Synthesis Tables</span>
            </button>
            <button
              onClick={onOpenImportModal}
              className="flex items-center space-x-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl border border-slate-200 transition-colors cursor-pointer"
            >
              <UploadCloud className="w-4 h-4 text-slate-600" />
              <span>Import More Studies</span>
            </button>
          </div>
        </div>

        {/* Pipeline Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400">1. Imported</div>
            <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {dedupStats.preDedupTotal}
            </div>
            <div className="text-[10px] text-slate-500">Pre-dedup records</div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('dedup')}
            className="bg-white p-4 rounded-2xl border border-amber-200 hover:border-amber-400 shadow-2xs space-y-1 text-left transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-bold uppercase text-amber-700">2. Deduplication</div>
            <div className="text-2xl font-bold text-amber-700 font-mono tabular-nums">
              {dedupStats.totalDeduplicationCount}
            </div>
            <div className="text-[10px] text-slate-500">
              {dedupStats.detectedDuplicateCount} pending · {dedupStats.removedDuplicateCount} purged
            </div>
          </button>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
            <div className="text-[10px] font-bold uppercase text-teal-700">3. Screened</div>
            <div className="text-2xl font-bold text-teal-800 font-mono tabular-nums">{counts.total}</div>
            <div className="text-[10px] text-slate-500">Titles &amp; abstracts</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
            <div className="text-[10px] font-bold uppercase text-emerald-700">4. Eligible FT</div>
            <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">{counts.included}</div>
            <div className="text-[10px] text-slate-500">Included + Maybe</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-800">5. Tables</div>
            <div className="text-2xl font-bold text-slate-800 font-mono tabular-nums">
              {counts.fullTextReady || counts.included}
            </div>
            <div className="text-[10px] text-slate-500">Structured synthesis</div>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-1">
            <div className="text-[10px] font-bold uppercase text-teal-700">6. Ready PDFs</div>
            <div className="text-2xl font-bold text-teal-800 font-mono tabular-nums">
              {project.studies.filter((s) => Boolean(s.fullTextContent || s.fullTextPdfUrl)).length}
            </div>
            <div className="text-[10px] text-slate-500">Full-text manuscripts</div>
          </div>
        </div>

        {/* Team & Collaborators Details (Added by Admin, Viewable by Assigned Users) */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
              <Users className="w-4 h-4 text-teal-700" />
              <span>Review Collaborators ({(project.collaborators || []).length})</span>
            </div>
            {onOpenCollaborators && (
              <button
                type="button"
                onClick={onOpenCollaborators}
                className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold cursor-pointer"
              >
                {currentUser?.role === 'Owner / Admin' ? 'Add / Manage Collaborators' : 'View Collaborator Details'}
              </button>
            )}
          </div>

          {(project.collaborators || []).length === 0 ? (
            <p className="text-xs text-slate-500">
              No collaborators have been added to this systematic review yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(project.collaborators || []).map((collab) => (
                <div
                  key={collab.id}
                  className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center space-x-3"
                >
                  <div className="w-9 h-9 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {collab.initials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 truncate">{collab.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {collab.username ? `@${collab.username} · ` : ''}
                      {collab.role}
                    </div>
                    {collab.email && (
                      <div className="text-[11px] text-slate-400 truncate">{collab.email}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Structured Two-Stage Protocol Eligibility Criteria */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
              <SlidersHorizontal className="w-4 h-4 text-teal-700" />
              <span>Protocol Eligibility Criteria (Stage 1 Liberal &amp; Stage 2 Strict Checklist)</span>
            </div>
            <button
              type="button"
              onClick={() => setIsEditingCriteria((v) => !v)}
              className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold cursor-pointer"
            >
              {isEditingCriteria ? 'Cancel Edit' : 'Edit Eligibility Criteria'}
            </button>
          </div>

          {isEditingCriteria ? (
            <div className="space-y-3 pt-2 border-t border-slate-100 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Population / Participants:</label>
                  <input
                    type="text"
                    value={criteriaDraft.population || ''}
                    onChange={(e) => setCriteriaDraft({ ...criteriaDraft, population: e.target.value })}
                    placeholder="e.g. Hospitalized older adults >= 65 years"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Intervention / Exposure / Concept:</label>
                  <input
                    type="text"
                    value={criteriaDraft.interventionConcept || ''}
                    onChange={(e) => setCriteriaDraft({ ...criteriaDraft, interventionConcept: e.target.value })}
                    placeholder="e.g. Transitional care coordination"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Comparator:</label>
                  <input
                    type="text"
                    value={criteriaDraft.comparator || ''}
                    onChange={(e) => setCriteriaDraft({ ...criteriaDraft, comparator: e.target.value })}
                    placeholder="e.g. Usual discharge care"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Primary &amp; Secondary Outcomes:</label>
                  <input
                    type="text"
                    value={criteriaDraft.outcomes || ''}
                    onChange={(e) => setCriteriaDraft({ ...criteriaDraft, outcomes: e.target.value })}
                    placeholder="e.g. 30-day hospital readmission, mortality"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Geography / Setting:</label>
                  <input
                    type="text"
                    value={criteriaDraft.geographySetting || ''}
                    onChange={(e) => setCriteriaDraft({ ...criteriaDraft, geographySetting: e.target.value })}
                    placeholder="e.g. Acute inpatient hospitals, community clinics"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Language Restriction:</label>
                  <input
                    type="text"
                    value={criteriaDraft.language || ''}
                    onChange={(e) => setCriteriaDraft({ ...criteriaDraft, language: e.target.value })}
                    placeholder="e.g. English only"
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Start Year:</label>
                    <input
                      type="number"
                      value={criteriaDraft.dateRange?.startYear || ''}
                      onChange={(e) =>
                        setCriteriaDraft({
                          ...criteriaDraft,
                          dateRange: {
                            ...criteriaDraft.dateRange,
                            startYear: e.target.value ? parseInt(e.target.value, 10) : undefined,
                          },
                        })
                      }
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">End Year:</label>
                    <input
                      type="number"
                      value={criteriaDraft.dateRange?.endYear || ''}
                      onChange={(e) =>
                        setCriteriaDraft({
                          ...criteriaDraft,
                          dateRange: {
                            ...criteriaDraft.dateRange,
                            endYear: e.target.value ? parseInt(e.target.value, 10) : undefined,
                          },
                        })
                      }
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Date Range Justification:</label>
                  <input
                    type="text"
                    value={criteriaDraft.dateRange?.justification || ''}
                    onChange={(e) =>
                      setCriteriaDraft({
                        ...criteriaDraft,
                        dateRange: { ...criteriaDraft.dateRange, justification: e.target.value },
                      })
                    }
                    placeholder="Justification for publication window..."
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleSaveEligibilityCriteria}
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl text-xs flex items-center space-x-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Eligibility Criteria</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Population</span>
                <span className="font-semibold text-slate-800">
                  <HighlightedText
                    text={project.eligibilityCriteria?.population || 'Not restricted / Defined by keywords'}
                    inclusionKeywords={booleanHighlight.inclusion}
                    exclusionKeywords={booleanHighlight.exclusion}
                    enabled={true}
                  />
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Intervention / Concept</span>
                <span className="font-semibold text-slate-800">
                  <HighlightedText
                    text={project.eligibilityCriteria?.interventionConcept || 'Defined by inclusion keywords'}
                    inclusionKeywords={booleanHighlight.inclusion}
                    exclusionKeywords={booleanHighlight.exclusion}
                    enabled={true}
                  />
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Outcomes</span>
                <span className="font-semibold text-slate-800">
                  <HighlightedText
                    text={project.eligibilityCriteria?.outcomes || 'Primary & secondary empirical outcomes'}
                    inclusionKeywords={booleanHighlight.inclusion}
                    exclusionKeywords={booleanHighlight.exclusion}
                    enabled={true}
                  />
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Setting &amp; Study Design</span>
                <span className="font-semibold text-slate-800">
                  <HighlightedText
                    text={`${project.eligibilityCriteria?.geographySetting || 'Any eligible setting'} · ${(project.eligibilityCriteria?.studyDesigns || ['RCT', 'Cohort', 'Cross-sectional']).slice(0, 2).join(', ')}`}
                    inclusionKeywords={booleanHighlight.inclusion}
                    exclusionKeywords={booleanHighlight.exclusion}
                    enabled={true}
                  />
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Date Range &amp; Language</span>
                <span className="font-semibold text-slate-800">
                  {project.eligibilityCriteria?.dateRange?.startYear || 'Any'}–
                  {project.eligibilityCriteria?.dateRange?.endYear || 'Present'} ·{' '}
                  {project.eligibilityCriteria?.language || 'English only'}
                </span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Two-Stage Screening Attitude</span>
                <span className="font-semibold text-teal-800">
                  Stage 1: Liberal (Maybe advances) · Stage 2: Strict (FT01–FT11)
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Two-Area Boolean Operator Keywords Editor */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2 text-xs font-bold text-slate-900 uppercase tracking-wider">
              <Tag className="w-4 h-4 text-teal-700" />
              <span>Boolean Screening Keywords (Title/Abstract &amp; Full-Text PDF)</span>
            </div>
            <div className="flex items-center space-x-2">
              <span className="text-[11px] font-semibold text-slate-500">Operator between Area 1 &amp; 2:</span>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => handleToggleBooleanOperator('AND')}
                  className={`px-2.5 py-0.5 rounded-md font-mono font-bold text-[11px] cursor-pointer ${
                    activeBooleanOp === 'AND' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  AND
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleBooleanOperator('OR')}
                  className={`px-2.5 py-0.5 rounded-md font-mono font-bold text-[11px] cursor-pointer ${
                    activeBooleanOp === 'OR' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  OR
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Inclusion Area 1 (Group A) */}
            <div className="p-3.5 bg-emerald-50/30 border border-emerald-200/80 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-emerald-800">
                  Inclusion Area 1 — Group A ({activeGroupA.length})
                </label>
                {activeGroupA.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleClearKeywordGroup('groupA')}
                    className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    Clear Area 1
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newGroupAKeyword}
                  onChange={(e) => setNewGroupAKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddKeyword('groupA');
                    }
                  }}
                  placeholder="Add Area 1 keyword(s)..."
                  className="flex-1 text-xs px-3 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => handleAddKeyword('groupA')}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center space-x-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeGroupA.length === 0 ? (
                  <span className="text-[11px] text-slate-400 italic">No Area 1 keywords set.</span>
                ) : (
                  activeGroupA.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-white border border-emerald-200 text-emerald-900 rounded-lg text-[11px] font-semibold"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveKeyword('groupA', kw)}
                        className="text-emerald-600 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Inclusion Area 2 (Group B) */}
            <div className="p-3.5 bg-teal-50/30 border border-teal-200/80 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-teal-800">
                  Inclusion Area 2 — Group B ({activeGroupB.length})
                </label>
                {activeGroupB.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleClearKeywordGroup('groupB')}
                    className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    Clear Area 2
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newGroupBKeyword}
                  onChange={(e) => setNewGroupBKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddKeyword('groupB');
                    }
                  }}
                  placeholder="Add Area 2 keyword(s)..."
                  className="flex-1 text-xs px-3 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="button"
                  onClick={() => handleAddKeyword('groupB')}
                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center space-x-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {activeGroupB.length === 0 ? (
                  <span className="text-[11px] text-slate-400 italic">No Area 2 keywords set.</span>
                ) : (
                  activeGroupB.map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-white border border-teal-200 text-teal-900 rounded-lg text-[11px] font-semibold"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveKeyword('groupB', kw)}
                        className="text-teal-600 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Exclusion Keywords (NOT Operator) */}
          <div className="p-3.5 bg-rose-50/30 border border-rose-200/80 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-rose-800">
                Exclusion Keywords — NOT Operator ({project.exclusionKeywords.length})
              </label>
              {project.exclusionKeywords.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleClearKeywordGroup('exclusion')}
                  className="text-[11px] font-semibold text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newExcKeyword}
                onChange={(e) => setNewExcKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddKeyword('exclusion');
                  }
                }}
                placeholder="Add exclusion keyword(s)..."
                className="flex-1 text-xs px-3 py-1.5 bg-white border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-rose-500"
              />
              <button
                type="button"
                onClick={() => handleAddKeyword('exclusion')}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {project.exclusionKeywords.length === 0 ? (
                <span className="text-[11px] text-slate-400 italic">No exclusion keywords set.</span>
              ) : (
                project.exclusionKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-white border border-rose-200 text-rose-900 rounded-lg text-[11px] font-semibold"
                  >
                    <span>{kw}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveKeyword('exclusion', kw)}
                      className="text-rose-600 hover:text-rose-800 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Custom Inclusion & Exclusion Reasons Manager */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Inclusion Reasons & Criteria */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center space-x-2 text-xs font-bold text-emerald-800 uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Inclusion Criteria &amp; Saved Inclusion Reasons</span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newIncReason}
                onChange={(e) => setNewIncReason(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddReason('inclusion');
                  }
                }}
                placeholder="Add custom inclusion reason..."
                className="flex-1 text-xs px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="button"
                onClick={() => handleAddReason('inclusion')}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            <ul className="space-y-1.5 text-xs text-slate-700">
              {project.inclusionCriteria.map((c, i) => (
                <li key={`crit-${i}`} className="flex items-start space-x-2">
                  <span className="font-bold text-emerald-600 shrink-0">&check;</span>
                  <span>
                    <HighlightedText
                      text={c}
                      inclusionKeywords={booleanHighlight.inclusion}
                      exclusionKeywords={booleanHighlight.exclusion}
                      enabled={true}
                    />
                  </span>
                </li>
              ))}
              {DEFAULT_INCLUSION_REASONS.slice(0, 3).map((r, i) => (
                <li key={`def-inc-${i}`} className="flex items-start space-x-2 text-slate-600">
                  <span className="font-bold text-emerald-500 shrink-0">&bull;</span>
                  <span>
                    <HighlightedText
                      text={r}
                      inclusionKeywords={booleanHighlight.inclusion}
                      exclusionKeywords={booleanHighlight.exclusion}
                      enabled={true}
                    />
                  </span>
                </li>
              ))}
              {customInclusionReasons.map((r) => (
                <li key={r} className="flex items-center justify-between bg-emerald-50/60 px-2.5 py-1 rounded-lg border border-emerald-200">
                  <span className="text-emerald-900 font-medium">
                    <HighlightedText
                      text={r}
                      inclusionKeywords={booleanHighlight.inclusion}
                      exclusionKeywords={booleanHighlight.exclusion}
                      enabled={true}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProject({
                        ...project,
                        customInclusionReasons: customInclusionReasons.filter((x) => x !== r),
                      })
                    }
                    className="text-emerald-700 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Exclusion Codes (FT01-FT11) & Custom Exclusion Reasons */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center space-x-2 text-xs font-bold text-rose-800 uppercase tracking-wider">
              <XCircle className="w-4 h-4 text-rose-600" />
              <span>Exclusion Codes (FT01–FT11) &amp; Saved Reasons</span>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newExcReason}
                onChange={(e) => setNewExcReason(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddReason('exclusion');
                  }
                }}
                placeholder="Add custom exclusion reason..."
                className="flex-1 text-xs px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-rose-500"
              />
              <button
                type="button"
                onClick={() => handleAddReason('exclusion')}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg cursor-pointer flex items-center space-x-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>

            <ul className="space-y-1.5 text-xs text-slate-700 max-h-52 overflow-y-auto pr-1 titles-side-scrollbar">
              {STAGE2_EXCLUSION_CODES.slice(0, 6).map((item) => (
                <li key={item.code} className="flex items-start space-x-2">
                  <span className="font-mono font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200 text-[10px] shrink-0">
                    {item.code}
                  </span>
                  <span>
                    <strong className="text-slate-800">
                      <HighlightedText
                        text={item.reason}
                        inclusionKeywords={booleanHighlight.inclusion}
                        exclusionKeywords={booleanHighlight.exclusion}
                        enabled={true}
                      />:
                    </strong>{' '}
                    <HighlightedText
                      text={item.definition}
                      inclusionKeywords={booleanHighlight.inclusion}
                      exclusionKeywords={booleanHighlight.exclusion}
                      enabled={true}
                    />
                  </span>
                </li>
              ))}
              {customExclusionReasons.map((r) => (
                <li key={r} className="flex items-center justify-between bg-rose-50/60 px-2.5 py-1 rounded-lg border border-rose-200">
                  <span className="text-rose-900 font-medium">
                    <HighlightedText
                      text={r}
                      inclusionKeywords={booleanHighlight.inclusion}
                      exclusionKeywords={booleanHighlight.exclusion}
                      enabled={true}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProject({
                        ...project,
                        customExclusionReasons: customExclusionReasons.filter((x) => x !== r),
                      })
                    }
                    className="text-rose-700 hover:text-rose-900 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
