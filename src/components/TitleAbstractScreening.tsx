import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Sparkles,
  Search,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ChevronRight,
  ChevronLeft,
  Filter,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronsUp,
  ChevronsDown,
  LocateFixed,
  ListOrdered,
  ExternalLink,
  BookOpen,
  ArrowLeft,
  ArrowRight,
  X,
  Tag,
  Plus,
  Home,
  CheckSquare,
  Square,
  ShieldCheck,
} from 'lucide-react';
import { ReviewProject, Study, AiScreeningResult, ActiveTab } from '../types/review';
import { screenAbstractWithAi } from '../services/aiService';
import {
  DEFAULT_INCLUSION_REASONS,
  STAGE1_EXCLUSION_CODES,
  analyzeStudyBooleanMatch,
  evaluateStudyWithKeywords,
  getExclusionReasonFromAi,
  mergeInclusionKeywordGroups,
  resolveBooleanKeywordGroups,
} from '../utils/keywordMatcher';
import { hasStudyFullText } from '../utils/fullTextHelpers';
import { SideScrollRail } from './SideScrollRail';
import { getUniqueStudies } from '../utils/dedupUtils';
import { HighlightedText, countTextSearchMatches, countAllKeywordMatches } from './HighlightedText';

interface TitleAbstractScreeningProps {
  project: ReviewProject;
  onUpdateStudy: (study: Study) => void;
  onUpdateStudies?: (studies: Study[]) => void;
  onUpdateProject?: (project: ReviewProject) => void;
  onBatchScreen: () => void;
  isAiProcessing: boolean;
  onNavigateStage?: (tab: ActiveTab) => void;
}

const EXCLUSION_REASONS = [
  ...STAGE1_EXCLUSION_CODES.map((c) => c.reason),
  'Wrong study population',
  'Wrong intervention / concept',
  'Study design ineligible (editorial/review/protocol)',
  'Foreign language without translation',
];

const CHUNK_SIZE = 50;

export const TitleAbstractScreening: React.FC<TitleAbstractScreeningProps> = ({
  project,
  onUpdateStudy,
  onUpdateStudies,
  onUpdateProject,
  onBatchScreen,
  isAiProcessing,
  onNavigateStage,
}) => {
  const uniqueStudies = useMemo(() => getUniqueStudies(project), [project]);
  const hiddenDuplicateCount = Math.max(0, project.studies.length - uniqueStudies.length);

  const [selectedStudyId, setSelectedStudyId] = useState<string | null>(uniqueStudies[0]?.id || null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNSCREENED' | 'INCLUDED' | 'EXCLUDED' | 'MAYBE'>('ALL');
  const [booleanFilter, setBooleanFilter] = useState<
    'ALL' | 'MET_BOTH' | 'MET_TWO_PLUS' | 'PASSED_OPERATOR' | 'PARTIAL_ONE' | 'NOT_EXCLUDED'
  >('ALL');
  const [selectedForBulkIds, setSelectedForBulkIds] = useState<Set<string>>(new Set());
  const [booleanToast, setBooleanToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<'title' | 'authors' | 'year' | 'journal' | 'status' | 'aiScore' | 'source'>('title');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [selectedChunkIndex, setSelectedChunkIndex] = useState<number>(
    uniqueStudies.length > CHUNK_SIZE ? 0 : -1
  );
  const [jumpInput, setJumpInput] = useState('');
  const [reviewerNotes, setReviewerNotes] = useState('');
  const [exclusionReason, setExclusionReason] = useState(EXCLUSION_REASONS[0]);
  const [inclusionReason, setInclusionReason] = useState(DEFAULT_INCLUSION_REASONS[0]);
  const [isSingleScreening, setIsSingleScreening] = useState(false);
  const [isExclusionModalOpen, setIsExclusionModalOpen] = useState(false);
  const [isInclusionModalOpen, setIsInclusionModalOpen] = useState(false);
  const [customExclusionInput, setCustomExclusionInput] = useState('');
  const [customInclusionInput, setCustomInclusionInput] = useState('');
  const [quickGroupAInput, setQuickGroupAInput] = useState('');
  const [quickGroupBInput, setQuickGroupBInput] = useState('');
  const [quickExclusionInput, setQuickExclusionInput] = useState('');
  const [highlightKeywords, setHighlightKeywords] = useState(true);
  const [textHighlightQuery, setTextHighlightQuery] = useState('');

  const {
    groupA: activeGroupA,
    groupB: activeGroupB,
    operator: activeBooleanOp,
  } = useMemo(() => resolveBooleanKeywordGroups(project), [project]);

  const parseQuickTokens = (raw: string): string[] =>
    raw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

  const liveHighlightInclusionKeywords = useMemo(
    () =>
      Array.from(
        new Set([
          ...(project.inclusionKeywords || []),
          ...mergeInclusionKeywordGroups(activeGroupA, activeGroupB),
          ...parseQuickTokens(quickGroupAInput),
          ...parseQuickTokens(quickGroupBInput),
        ])
      ),
    [project.inclusionKeywords, activeGroupA, activeGroupB, quickGroupAInput, quickGroupBInput]
  );

  const liveHighlightExclusionKeywords = useMemo(
    () =>
      Array.from(
        new Set([
          ...(project.exclusionKeywords || []),
          ...parseQuickTokens(quickExclusionInput),
        ])
      ),
    [project.exclusionKeywords, quickExclusionInput]
  );

  const effectiveInclusionKeywords = liveHighlightInclusionKeywords;

  const combinedSearchHighlight = useMemo(
    () =>
      [textHighlightQuery.trim(), searchQuery.trim()]
        .filter(Boolean)
        .join(', '),
    [textHighlightQuery, searchQuery]
  );

  const booleanMatchMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof analyzeStudyBooleanMatch>>();
    const kwConfig = {
      inclusion: project.inclusionKeywords,
      exclusion: project.exclusionKeywords,
      inclusionGroupA: activeGroupA,
      inclusionGroupB: activeGroupB,
      booleanOperator: activeBooleanOp,
    };
    for (const st of uniqueStudies) {
      map.set(st.id, analyzeStudyBooleanMatch(st, kwConfig, 'abstract'));
    }
    return map;
  }, [uniqueStudies, project.inclusionKeywords, project.exclusionKeywords, activeGroupA, activeGroupB, activeBooleanOp]);

  const booleanStats = useMemo(() => {
    let metBothCount = 0;
    let metTwoPlusCount = 0;
    let passedRuleCount = 0;
    let partialOneCount = 0;
    let notBlockedCount = 0;
    for (const st of uniqueStudies) {
      const m = booleanMatchMap.get(st.id);
      if (!m) continue;
      if (m.metBothAreas && !m.exclusionBlocked) metBothCount++;
      if (m.metTwoPlusKeywords && !m.exclusionBlocked) metTwoPlusCount++;
      if (m.passedBooleanRule) passedRuleCount++;
      if (m.metPartialOneArea && !m.exclusionBlocked) partialOneCount++;
      if (m.exclusionBlocked) notBlockedCount++;
    }
    return { metBothCount, metTwoPlusCount, passedRuleCount, partialOneCount, notBlockedCount };
  }, [uniqueStudies, booleanMatchMap]);

  const showBooleanToast = (msg: string) => {
    setBooleanToast(msg);
    setTimeout(() => setBooleanToast(null), 3500);
  };

  const allExclusionReasons = useMemo(
    () =>
      Array.from(
        new Set([
          ...EXCLUSION_REASONS,
          ...(project.customExclusionReasons || []).map((r) =>
            r.replace(/^\[?TA0[1-5]\]?\s*[-:]?\s*/i, '').trim()
          ).filter(Boolean),
        ])
      ),
    [project.customExclusionReasons]
  );

  const allInclusionReasons = useMemo(
    () => Array.from(new Set([...DEFAULT_INCLUSION_REASONS, ...(project.customInclusionReasons || [])])),
    [project.customInclusionReasons]
  );

  const listContainerRef = useRef<HTMLDivElement | null>(null);

  const matchesBooleanFilter = (studyId: string, filter: typeof booleanFilter): boolean => {
    if (filter === 'ALL') return true;
    const m = booleanMatchMap.get(studyId);
    if (!m) return false;
    if (filter === 'MET_BOTH') return m.metBothAreas && !m.exclusionBlocked;
    if (filter === 'MET_TWO_PLUS') return m.metTwoPlusKeywords && !m.exclusionBlocked;
    if (filter === 'PASSED_OPERATOR') return m.passedBooleanRule;
    if (filter === 'PARTIAL_ONE') return m.metPartialOneArea && !m.exclusionBlocked;
    if (filter === 'NOT_EXCLUDED') return m.exclusionBlocked;
    return true;
  };

  // Filter unique citations only (after deduplication)
  const filteredStudies = useMemo(() => {
    return uniqueStudies.filter((s) => {
      if (statusFilter !== 'ALL' && s.screeningStatus !== statusFilter) {
        return false;
      }
      if (!matchesBooleanFilter(s.id, booleanFilter)) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const inTitle = s.title.toLowerCase().includes(q);
        const inAuthors = s.authors.toLowerCase().includes(q);
        const inAbstract = (s.abstract || '').toLowerCase().includes(q);
        if (!inTitle && !inAuthors && !inAbstract) return false;
      }
      return true;
    });
  }, [uniqueStudies, statusFilter, booleanFilter, booleanMatchMap, searchQuery]);

  // Sort studies
  const sortedStudies = useMemo(() => {
    return [...filteredStudies].sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case 'title':
          comparison = a.title.localeCompare(b.title);
          break;
        case 'authors':
          comparison = a.authors.localeCompare(b.authors);
          break;
        case 'year':
          comparison = (a.year || 0) - (b.year || 0);
          break;
        case 'journal':
          comparison = a.journal.localeCompare(b.journal);
          break;
        case 'status':
          comparison = a.screeningStatus.localeCompare(b.screeningStatus);
          break;
        case 'aiScore': {
          const scoreA = a.aiScreening?.confidence ?? (a.aiScreening?.recommendation === 'INCLUDE' ? 100 : 0);
          const scoreB = b.aiScreening?.confidence ?? (b.aiScreening?.recommendation === 'INCLUDE' ? 100 : 0);
          comparison = scoreA - scoreB;
          break;
        }
        case 'source':
          comparison = (a.databaseSource || '').localeCompare(b.databaseSource || '');
          break;
        default:
          comparison = 0;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });
  }, [filteredStudies, sortField, sortDirection]);

  const totalChunks = Math.ceil(sortedStudies.length / CHUNK_SIZE);

  const sortedStudiesRef = useRef<Study[]>([]);

  // Reset filters and selection when switching review projects
  useEffect(() => {
    setStatusFilter('ALL');
    setBooleanFilter('ALL');
    setSelectedForBulkIds(new Set());
    setSearchQuery('');
    const nextUnique = getUniqueStudies(project);
    setSelectedChunkIndex(nextUnique.length > CHUNK_SIZE ? 0 : -1);
    setSelectedStudyId(nextUnique[0]?.id || null);
  }, [project.id]);

  // Clamp chunk index if filtering reduces total chunks (prevents blank slice when clicking Included/Excluded)
  useEffect(() => {
    if (sortedStudies.length <= CHUNK_SIZE) {
      if (selectedChunkIndex !== -1) setSelectedChunkIndex(-1);
    } else if (selectedChunkIndex >= totalChunks) {
      setSelectedChunkIndex(0);
    }
  }, [sortedStudies.length, totalChunks, selectedChunkIndex]);

  const handleStatusFilterChange = (nextFilter: 'ALL' | 'UNSCREENED' | 'INCLUDED' | 'EXCLUDED' | 'MAYBE') => {
    setStatusFilter(nextFilter);
    const nextFiltered = uniqueStudies.filter((s) => {
      if (nextFilter !== 'ALL' && s.screeningStatus !== nextFilter) return false;
      if (!matchesBooleanFilter(s.id, booleanFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.title.toLowerCase().includes(q) ||
          s.authors.toLowerCase().includes(q) ||
          (s.abstract || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
    setSelectedChunkIndex(nextFiltered.length > CHUNK_SIZE ? 0 : -1);
    setSelectedStudyId(nextFiltered[0]?.id || null);
  };

  useEffect(() => {
    sortedStudiesRef.current = sortedStudies;
  }, [sortedStudies]);

  const displayedStudies = useMemo(() => {
    if (sortedStudies.length <= CHUNK_SIZE) {
      return sortedStudies;
    }
    if (selectedChunkIndex === -1) {
      return sortedStudies.slice(0, 200);
    }
    const start = selectedChunkIndex * CHUNK_SIZE;
    return sortedStudies.slice(start, start + CHUNK_SIZE);
  }, [sortedStudies, selectedChunkIndex]);

  const selectedStudy =
    statusFilter === 'ALL' && booleanFilter === 'ALL' && !searchQuery.trim()
      ? uniqueStudies.find((s) => s.id === selectedStudyId) || sortedStudies[0]
      : sortedStudies.find((s) => s.id === selectedStudyId) || sortedStudies[0];
  const currentStudyIndex = sortedStudies.findIndex((s) => s.id === selectedStudy?.id);

  // Sync active item and auto-scroll
  useEffect(() => {
    if (!selectedStudyId) return;
    const studyIdx = sortedStudies.findIndex((s) => s.id === selectedStudyId);
    if (studyIdx !== -1 && selectedChunkIndex !== -1) {
      const requiredChunk = Math.floor(studyIdx / CHUNK_SIZE);
      if (requiredChunk !== selectedChunkIndex) {
        setSelectedChunkIndex(requiredChunk);
      }
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(`study-item-${selectedStudyId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [selectedStudyId]);

  const scrollToTop = () => {
    if (listContainerRef.current) {
      listContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const scrollToBottom = () => {
    if (listContainerRef.current) {
      listContainerRef.current.scrollTo({
        top: listContainerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  };

  const scrollToActive = () => {
    const el = document.getElementById(`study-item-${selectedStudy?.id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(jumpInput, 10);
    if (!isNaN(num) && num >= 1 && num <= sortedStudies.length) {
      const target = sortedStudies[num - 1];
      if (target) {
        setSelectedStudyId(target.id);
        setJumpInput('');
      }
    }
  };

  useEffect(() => {
    if (selectedStudy) {
      setReviewerNotes(selectedStudy.screeningNotes || '');
      if (!selectedStudy.aiScreening && selectedStudy.screeningStatus === 'UNSCREENED' && !isSingleScreening) {
        handleRunAiScreeningSingle();
      }
    }
  }, [selectedStudy?.id]);

  // Keyboard navigation (I, E, M, J, K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
        return;
      }
      if (!selectedStudy) return;

      if (e.key === 'i' || e.key === 'I') {
        handleDecision('INCLUDED');
      } else if (e.key === 'e' || e.key === 'E') {
        setIsExclusionModalOpen(true);
      } else if (e.key === 'm' || e.key === 'M') {
        handleDecision('MAYBE');
      } else if (e.key === 'j' || e.key === 'J') {
        navigateNext();
      } else if (e.key === 'k' || e.key === 'K') {
        navigatePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedStudy, exclusionReason, sortedStudies]);

  const navigateNext = () => {
    const currentIndex = sortedStudies.findIndex((s) => s.id === selectedStudy?.id);
    if (currentIndex >= 0 && currentIndex < sortedStudies.length - 1) {
      setSelectedStudyId(sortedStudies[currentIndex + 1].id);
    }
  };

  const navigatePrev = () => {
    const currentIndex = sortedStudies.findIndex((s) => s.id === selectedStudy?.id);
    if (currentIndex > 0) {
      setSelectedStudyId(sortedStudies[currentIndex - 1].id);
    }
  };

  const saveCustomReasonToProject = (type: 'inclusion' | 'exclusion', reasonText: string) => {
    if (!onUpdateProject || !reasonText.trim()) return;
    const clean = reasonText.trim();
    if (type === 'inclusion') {
      const prev = project.customInclusionReasons || [];
      if (!prev.includes(clean)) {
        onUpdateProject({ ...project, customInclusionReasons: [...prev, clean] });
      }
    } else {
      const prev = project.customExclusionReasons || [];
      if (!prev.includes(clean)) {
        onUpdateProject({ ...project, customExclusionReasons: [...prev, clean] });
      }
    }
  };

  const handleDecision = (status: 'INCLUDED' | 'EXCLUDED' | 'MAYBE', reason?: string) => {
    if (!selectedStudy) return;
    const cleanReason =
      status === 'EXCLUDED'
        ? (reason || exclusionReason).replace(/^\[?TA0[1-5]\]?\s*[-:]?\s*/i, '').trim()
        : undefined;
    const nextFullTextStatus =
      status === 'INCLUDED'
        ? hasStudyFullText(selectedStudy)
          ? selectedStudy.fullTextStatus === 'EXTRACTED'
            ? 'EXTRACTED'
            : 'READY_FOR_EXTRACTION'
          : 'PENDING_UPLOAD'
        : selectedStudy.fullTextStatus;
    const updated: Study = {
      ...selectedStudy,
      screeningStatus: status,
      screeningReason: cleanReason,
      inclusionReason: status === 'INCLUDED' ? reason || inclusionReason : selectedStudy.inclusionReason,
      screeningNotes: reviewerNotes,
      fullTextStatus: nextFullTextStatus,
    };
    onUpdateStudy(updated);
    navigateNext();
  };

  const handleRunAiScreeningSingle = async () => {
    if (!selectedStudy) return;
    setIsSingleScreening(true);
    try {
      const result: AiScreeningResult = await screenAbstractWithAi(
        selectedStudy,
        {
          inclusion: project.inclusionCriteria,
          exclusion: project.exclusionCriteria,
        },
        {
          inclusion: project.inclusionKeywords,
          exclusion: project.exclusionKeywords,
          inclusionGroupA: project.inclusionKeywordGroupA,
          inclusionGroupB: project.inclusionKeywordGroupB,
          booleanOperator: project.inclusionBooleanOperator || 'AND',
        },
        project.title,
        project.eligibilityCriteria
      );
      const updated: Study = {
        ...selectedStudy,
        aiScreening: result,
      };
      onUpdateStudy(updated);
    } finally {
      setIsSingleScreening(false);
    }
  };

  const counts = {
    all: uniqueStudies.length,
    unscreened: uniqueStudies.filter((s) => s.screeningStatus === 'UNSCREENED').length,
    included: uniqueStudies.filter((s) => s.screeningStatus === 'INCLUDED').length,
    excluded: uniqueStudies.filter((s) => s.screeningStatus === 'EXCLUDED').length,
    maybe: uniqueStudies.filter((s) => s.screeningStatus === 'MAYBE').length,
  };

  // If user screened on UNSCREENED filter and batch screening just completed leaving 0 unscreened, switch to INCLUDED or ALL so included titles remain visible
  const prevProcessingRef = useRef(isAiProcessing);
  useEffect(() => {
    if (prevProcessingRef.current && !isAiProcessing) {
      if (statusFilter === 'UNSCREENED' && counts.unscreened === 0) {
        const nextTab = counts.included > 0 ? 'INCLUDED' : 'ALL';
        handleStatusFilterChange(nextTab);
      }
    }
    prevProcessingRef.current = isAiProcessing;
  }, [isAiProcessing, statusFilter, counts.unscreened, counts.included]);

  const toggleBulkStudySelection = (studyId: string) => {
    setSelectedForBulkIds((prev) => {
      const next = new Set(prev);
      if (next.has(studyId)) next.delete(studyId);
      else next.add(studyId);
      return next;
    });
  };

  const handleSelectStudiesMeetingTwoKeywords = () => {
    const ids = uniqueStudies
      .filter((s) => {
        const m = booleanMatchMap.get(s.id);
        return m && (activeGroupA.length > 0 && activeGroupB.length > 0 ? m.metBothAreas : m.metTwoPlusKeywords) && !m.exclusionBlocked;
      })
      .map((s) => s.id);
    setSelectedForBulkIds(new Set(ids));
    setBooleanFilter(activeGroupA.length > 0 && activeGroupB.length > 0 ? 'MET_BOTH' : 'MET_TWO_PLUS');
    showBooleanToast(`Selected ${ids.length} article(s) that met two Boolean keywords.`);
  };

  const handleBulkDecisionChosen = (targetStatus: 'INCLUDED' | 'EXCLUDED') => {
    if (selectedForBulkIds.size === 0) return;
    const kwConfig = {
      inclusion: project.inclusionKeywords,
      exclusion: project.exclusionKeywords,
      inclusionGroupA: activeGroupA,
      inclusionGroupB: activeGroupB,
      booleanOperator: activeBooleanOp,
    };

    const updatedAll = project.studies.map((s) => {
      if (!selectedForBulkIds.has(s.id)) return s;
      const m = booleanMatchMap.get(s.id) || analyzeStudyBooleanMatch(s, kwConfig, 'abstract');
      const matchedDesc =
        m.metBothAreas
          ? `Met Boolean Areas (${m.matchedGroupA.join(', ')} ${activeBooleanOp} ${m.matchedGroupB.join(', ')})`
          : m.matchedAllInclusion.length > 0
          ? `Matched keywords: ${m.matchedAllInclusion.join(', ')}`
          : inclusionReason;
      return {
        ...s,
        screeningStatus: targetStatus,
        inclusionReason: targetStatus === 'INCLUDED' ? matchedDesc : undefined,
        screeningReason:
          targetStatus === 'EXCLUDED'
            ? m.matchedExclusion.length > 0
              ? `Excluded (NOT): ${m.matchedExclusion.join(', ')}`
              : exclusionReason
            : undefined,
        fullTextStatus:
          targetStatus === 'INCLUDED'
            ? hasStudyFullText(s)
              ? s.fullTextStatus === 'EXTRACTED'
                ? 'EXTRACTED'
                : 'READY_FOR_EXTRACTION'
              : 'PENDING_UPLOAD'
            : s.fullTextStatus,
      };
    });

    if (onUpdateStudies) {
      onUpdateStudies(updatedAll);
    } else {
      updatedAll.forEach((u) => {
        if (selectedForBulkIds.has(u.id)) onUpdateStudy(u);
      });
    }

    const chosenCount = selectedForBulkIds.size;
    setSelectedForBulkIds(new Set());
    showBooleanToast(
      targetStatus === 'INCLUDED'
        ? `Included ${chosenCount} chosen article(s) and queued for 4. Full Text & PDF.`
        : `Excluded ${chosenCount} chosen article(s).`
    );
  };

  const applyBooleanKeywordsAndRescreen = (nextProject: ReviewProject, actionLabel?: string) => {
    const resolved = resolveBooleanKeywordGroups(nextProject);
    const hasAnyKeywords =
      resolved.groupA.length > 0 ||
      resolved.groupB.length > 0 ||
      resolved.flatLegacy.length > 0 ||
      resolved.exclusion.length > 0;

    const uniqueIds = new Set(uniqueStudies.map((u) => u.id));
    let inc = 0;
    let exc = 0;
    let maybe = 0;

    const updatedAll = nextProject.studies.map((s) => {
      if (!uniqueIds.has(s.id)) return s;
      if (!hasAnyKeywords) {
        return {
          ...s,
          screeningStatus: 'UNSCREENED' as const,
          inclusionReason: undefined,
          screeningReason: undefined,
          aiScreening: undefined,
          fullTextStatus: s.fullTextStatus === 'NOT_RETRIEVED' ? ('NOT_RETRIEVED' as const) : ('PENDING_UPLOAD' as const),
        };
      }

      const ai = evaluateStudyWithKeywords(
        s,
        {
          inclusion: nextProject.inclusionCriteria,
          exclusion: nextProject.exclusionCriteria,
        },
        {
          inclusion: nextProject.inclusionKeywords,
          exclusion: nextProject.exclusionKeywords,
          inclusionGroupA: resolved.groupA,
          inclusionGroupB: resolved.groupB,
          booleanOperator: resolved.operator,
        },
        nextProject.title,
        'abstract',
        nextProject.eligibilityCriteria
      );
      const nextStatus: Study['screeningStatus'] =
        ai.recommendation === 'INCLUDE'
          ? 'INCLUDED'
          : ai.recommendation === 'EXCLUDE'
          ? 'EXCLUDED'
          : 'MAYBE';
      if (nextStatus === 'INCLUDED') inc++;
      else if (nextStatus === 'EXCLUDED') exc++;
      else maybe++;

      return {
        ...s,
        aiScreening: ai,
        screeningStatus: nextStatus,
        inclusionReason: nextStatus === 'INCLUDED' ? ai.inclusionReasons?.[0] || inclusionReason : undefined,
        screeningReason: nextStatus === 'EXCLUDED' ? getExclusionReasonFromAi(ai, false) : undefined,
        fullTextStatus:
          nextStatus === 'INCLUDED' && (s.fullTextStatus === 'NOT_RETRIEVED' || s.fullTextStatus === 'EXCLUDED_FULLTEXT')
            ? ('PENDING_UPLOAD' as const)
            : nextStatus === 'EXCLUDED'
            ? ('EXCLUDED_FULLTEXT' as const)
            : s.fullTextStatus,
      };
    });

    const syncedProject: ReviewProject = {
      ...nextProject,
      studies: updatedAll,
      updatedAt: new Date().toISOString(),
    };

    if (onUpdateProject) {
      onUpdateProject(syncedProject);
    } else if (onUpdateStudies) {
      onUpdateStudies(updatedAll);
    }

    if (!hasAnyKeywords) {
      showBooleanToast('All Boolean keywords cleared — studies reset to Unscreened.');
    } else {
      showBooleanToast(
        `${actionLabel || `Checked Boolean (${resolved.operator}/NOT)`}: ${inc} Included, ${exc} Excluded, ${maybe} Maybe.`
      );
    }
  };

  const commitPendingDraftKeywords = () => {
    const draftA = parseQuickTokens(quickGroupAInput);
    const draftB = parseQuickTokens(quickGroupBInput);
    const draftE = parseQuickTokens(quickExclusionInput);

    const nextA = [...activeGroupA];
    for (const t of draftA) {
      if (!nextA.some((k) => k.toLowerCase() === t.toLowerCase())) nextA.push(t);
    }
    const nextB = [...activeGroupB];
    for (const t of draftB) {
      if (!nextB.some((k) => k.toLowerCase() === t.toLowerCase())) nextB.push(t);
    }
    const nextE = [...project.exclusionKeywords];
    for (const t of draftE) {
      if (!nextE.some((k) => k.toLowerCase() === t.toLowerCase())) nextE.push(t);
    }

    if (draftA.length > 0) setQuickGroupAInput('');
    if (draftB.length > 0) setQuickGroupBInput('');
    if (draftE.length > 0) setQuickExclusionInput('');

    return {
      ...project,
      inclusionKeywordGroupA: nextA,
      inclusionKeywordGroupB: nextB,
      inclusionBooleanOperator: project.inclusionBooleanOperator || activeBooleanOp,
      inclusionKeywords: mergeInclusionKeywordGroups(nextA, nextB),
      exclusionKeywords: nextE,
    };
  };

  const handleRunBooleanOperatorCheck = () => {
    const syncedProj = commitPendingDraftKeywords();
    applyBooleanKeywordsAndRescreen(
      syncedProj,
      `Checked Boolean (${syncedProj.inclusionBooleanOperator || activeBooleanOp}/NOT)`
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 overflow-hidden relative">
      {booleanToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-semibold flex items-center space-x-2 border border-slate-700 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          <span>{booleanToast}</span>
        </div>
      )}
      {/* Top Screening Toolbar */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Status Filters */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {hiddenDuplicateCount > 0 && (
            <span
              className="px-2 py-1 rounded-lg bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold"
              title="Duplicate records are excluded after Phase 2 Deduplication"
            >
              Unique Only ({uniqueStudies.length} · {hiddenDuplicateCount} dup{hiddenDuplicateCount > 1 ? 's' : ''} excluded)
            </span>
          )}
          <button
            onClick={() => handleStatusFilterChange('ALL')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            All ({counts.all})
          </button>
          <button
            onClick={() => handleStatusFilterChange('UNSCREENED')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
              statusFilter === 'UNSCREENED'
                ? 'bg-teal-700 text-white shadow-xs'
                : 'bg-teal-50 text-teal-800 hover:bg-teal-100 border border-teal-200/60'
            }`}
          >
            Unscreened ({counts.unscreened})
          </button>
          <button
            onClick={() => handleStatusFilterChange('INCLUDED')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
              statusFilter === 'INCLUDED'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200/60'
            }`}
          >
            Included ({counts.included})
          </button>
          <button
            onClick={() => handleStatusFilterChange('EXCLUDED')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
              statusFilter === 'EXCLUDED'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'bg-rose-50 text-rose-800 hover:bg-rose-100 border border-rose-200/60'
            }`}
          >
            Excluded ({counts.excluded})
          </button>
          <button
            onClick={() => handleStatusFilterChange('MAYBE')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all cursor-pointer ${
              statusFilter === 'MAYBE'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200/60'
            }`}
          >
            Maybe ({counts.maybe})
          </button>
        </div>

        {/* Sort, Search, Batch AI */}
        <div className="flex items-center space-x-2 text-xs shrink-0">
          <div className="flex items-center space-x-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
            <ArrowUpDown className="w-3.5 h-3.5 text-teal-700" />
            <span className="text-slate-500 font-medium text-[11px]">Sort:</span>
            <select
              value={sortField}
              onChange={(e) => setSortField(e.target.value as any)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
            >
              <option value="title">Title</option>
              <option value="authors">Authors</option>
              <option value="year">Year</option>
              <option value="journal">Journal</option>
              <option value="status">Status</option>
              <option value="aiScore">AI Score</option>
              <option value="source">Source</option>
            </select>
            <button
              onClick={() => setSortDirection((p) => (p === 'asc' ? 'desc' : 'asc'))}
              className="p-0.5 hover:bg-slate-200 rounded text-slate-600 cursor-pointer"
              title={sortDirection === 'asc' ? 'Ascending (A-Z)' : 'Descending (Z-A)'}
            >
              {sortDirection === 'asc' ? <ArrowUp className="w-3 h-3 text-teal-700" /> : <ArrowDown className="w-3 h-3 text-teal-700" />}
            </button>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search titles, authors..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="text-xs pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg w-48 focus:outline-none focus:ring-1 focus:ring-teal-700"
            />
          </div>

          <button
            onClick={() => {
              if (
                quickGroupAInput.trim() ||
                quickGroupBInput.trim() ||
                quickExclusionInput.trim()
              ) {
                handleRunBooleanOperatorCheck();
              } else {
                onBatchScreen();
              }
            }}
            disabled={isAiProcessing || uniqueStudies.length === 0}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
            title="Screen all citations with AI based on current Boolean keywords and protocol criteria"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isAiProcessing ? 'animate-spin' : ''}`} />
            <span>
              {isAiProcessing
                ? 'Screening with AI...'
                : effectiveInclusionKeywords.length > 0 || liveHighlightExclusionKeywords.length > 0
                ? `AI Batch Screen (${uniqueStudies.length})`
                : counts.unscreened > 0
                ? `AI Batch Screen (${counts.unscreened})`
                : `AI Batch Screen (${sortedStudies.length})`}
            </span>
          </button>

          {onNavigateStage && (
            <div className="flex items-center space-x-1 pl-2 border-l border-slate-200">
              <button
                type="button"
                onClick={() => onNavigateStage('home')}
                className="flex items-center space-x-1 px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                title="Go to Home Screen"
              >
                <Home className="w-3.5 h-3.5 text-teal-700" />
                <span className="hidden xl:inline">Home</span>
              </button>
              <button
                onClick={() => onNavigateStage('dedup')}
                className="flex items-center space-x-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                title="Go to Previous Stage: 2. Deduplication"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-teal-700" />
                <span className="hidden xl:inline">Prev Stage</span>
              </button>
              <button
                onClick={() => onNavigateStage('fulltext')}
                className="flex items-center space-x-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer"
                title={`Go to Next Stage: 4. Full-Text PDF (${counts.included} included)`}
              >
                <span className="hidden xl:inline">Next: Full Text ({counts.included})</span>
                <ArrowRight className="w-3.5 h-3.5 text-teal-300" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Active Two-Area Boolean Keywords Bar */}
      <div className="bg-slate-50/90 border-b border-slate-200 px-4 py-2 space-y-1.5 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-700 flex items-center space-x-1">
              <Tag className="w-3 h-3 text-teal-700" />
              <span>Boolean Keywords:</span>
            </span>
            {onUpdateProject ? (
              <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    applyBooleanKeywordsAndRescreen(
                      {
                        ...project,
                        inclusionKeywordGroupA: activeGroupA,
                        inclusionKeywordGroupB: activeGroupB,
                        inclusionBooleanOperator: 'AND',
                        inclusionKeywords: mergeInclusionKeywordGroups(activeGroupA, activeGroupB),
                      },
                      'Switched to AND operator'
                    )
                  }
                  className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] cursor-pointer ${
                    activeBooleanOp === 'AND' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  AND
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyBooleanKeywordsAndRescreen(
                      {
                        ...project,
                        inclusionKeywordGroupA: activeGroupA,
                        inclusionKeywordGroupB: activeGroupB,
                        inclusionBooleanOperator: 'OR',
                        inclusionKeywords: mergeInclusionKeywordGroups(activeGroupA, activeGroupB),
                      },
                      'Switched to OR operator'
                    )
                  }
                  className={`px-2 py-0.5 rounded font-mono font-bold text-[10px] cursor-pointer ${
                    activeBooleanOp === 'OR' ? 'bg-teal-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  OR
                </button>
              </div>
            ) : (
              <span className="px-2 py-0.5 rounded bg-teal-700 text-white font-mono font-bold text-[10px]">
                {activeBooleanOp}
              </span>
            )}
            <span className="text-[10px] text-slate-500">
              {activeGroupA.length > 0 && activeGroupB.length > 0
                ? activeBooleanOp === 'AND'
                  ? 'Articles must match Area 1 AND Area 2 (unless excluded)'
                  : 'Articles matching Area 1 OR Area 2 qualify (unless excluded)'
                : 'Add keywords to Area 1 & Area 2 to screen with Boolean operators'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center space-x-1.5 text-[10px] font-bold text-slate-800 bg-yellow-100 border border-yellow-300 px-2 py-0.5 rounded-md cursor-pointer select-none">
              <input
                type="checkbox"
                checked={highlightKeywords}
                onChange={(e) => setHighlightKeywords(e.target.checked)}
                className="accent-teal-700 cursor-pointer"
              />
              <span>Yellow Highlighter ({effectiveInclusionKeywords.length + liveHighlightExclusionKeywords.length})</span>
            </label>
            {onUpdateProject && (project.inclusionKeywords.length > 0 || project.exclusionKeywords.length > 0) && (
              <button
                type="button"
                onClick={() =>
                  applyBooleanKeywordsAndRescreen({
                    ...project,
                    inclusionKeywordGroupA: [],
                    inclusionKeywordGroupB: [],
                    inclusionKeywords: [],
                    exclusionKeywords: [],
                  })
                }
                className="text-[10px] font-bold text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                Clear All Keywords
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Area 1 */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white border border-emerald-200 rounded-lg px-2 py-1">
            <span className="font-bold text-emerald-800 text-[10px]">Area 1 ({activeGroupA.length}):</span>
            {activeGroupA.map((kw) => (
              <span
                key={`a-${kw}`}
                className="inline-flex items-center space-x-1 px-1.5 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded font-medium"
              >
                <span>{kw}</span>
                {onUpdateProject && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextA = activeGroupA.filter((k) => k !== kw);
                      applyBooleanKeywordsAndRescreen(
                        {
                          ...project,
                          inclusionKeywordGroupA: nextA,
                          inclusionKeywordGroupB: activeGroupB,
                          inclusionKeywords: mergeInclusionKeywordGroups(nextA, activeGroupB),
                        },
                        `Removed "${kw}"`
                      );
                    }}
                    className="text-emerald-600 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </span>
            ))}
            {onUpdateProject && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const tokens = parseQuickTokens(quickGroupAInput);
                  if (tokens.length === 0) return;
                  const nextA = [...activeGroupA];
                  for (const t of tokens) {
                    if (!nextA.some((k) => k.toLowerCase() === t.toLowerCase())) nextA.push(t);
                  }
                  setQuickGroupAInput('');
                  applyBooleanKeywordsAndRescreen(
                    {
                      ...project,
                      inclusionKeywordGroupA: nextA,
                      inclusionKeywordGroupB: activeGroupB,
                      inclusionBooleanOperator: project.inclusionBooleanOperator || activeBooleanOp,
                      inclusionKeywords: mergeInclusionKeywordGroups(nextA, activeGroupB),
                    },
                    `Added Area 1 (${tokens.join(', ')})`
                  );
                }}
                className="flex items-center space-x-1"
              >
                <input
                  type="text"
                  value={quickGroupAInput}
                  onChange={(e) => setQuickGroupAInput(e.target.value)}
                  placeholder="+ Area 1 keyword..."
                  className="px-1.5 py-0.5 text-[11px] bg-slate-50 border border-slate-200 rounded w-32 outline-none focus:ring-1 focus:ring-emerald-600"
                />
                <button
                  type="submit"
                  className="px-1.5 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[10px] font-bold cursor-pointer flex items-center"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </form>
            )}
          </div>

          <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 font-mono font-bold text-[10px]">
            {activeBooleanOp}
          </span>

          {/* Area 2 */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white border border-teal-200 rounded-lg px-2 py-1">
            <span className="font-bold text-teal-800 text-[10px]">Area 2 ({activeGroupB.length}):</span>
            {activeGroupB.map((kw) => (
              <span
                key={`b-${kw}`}
                className="inline-flex items-center space-x-1 px-1.5 py-0.5 bg-teal-50 border border-teal-200 text-teal-900 rounded font-medium"
              >
                <span>{kw}</span>
                {onUpdateProject && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextB = activeGroupB.filter((k) => k !== kw);
                      applyBooleanKeywordsAndRescreen(
                        {
                          ...project,
                          inclusionKeywordGroupA: activeGroupA,
                          inclusionKeywordGroupB: nextB,
                          inclusionKeywords: mergeInclusionKeywordGroups(activeGroupA, nextB),
                        },
                        `Removed "${kw}"`
                      );
                    }}
                    className="text-teal-600 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </span>
            ))}
            {onUpdateProject && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const tokens = parseQuickTokens(quickGroupBInput);
                  if (tokens.length === 0) return;
                  const nextB = [...activeGroupB];
                  for (const t of tokens) {
                    if (!nextB.some((k) => k.toLowerCase() === t.toLowerCase())) nextB.push(t);
                  }
                  setQuickGroupBInput('');
                  applyBooleanKeywordsAndRescreen(
                    {
                      ...project,
                      inclusionKeywordGroupA: activeGroupA,
                      inclusionKeywordGroupB: nextB,
                      inclusionBooleanOperator: project.inclusionBooleanOperator || activeBooleanOp,
                      inclusionKeywords: mergeInclusionKeywordGroups(activeGroupA, nextB),
                    },
                    `Added Area 2 (${tokens.join(', ')})`
                  );
                }}
                className="flex items-center space-x-1"
              >
                <input
                  type="text"
                  value={quickGroupBInput}
                  onChange={(e) => setQuickGroupBInput(e.target.value)}
                  placeholder="+ Area 2 keyword..."
                  className="px-1.5 py-0.5 text-[11px] bg-slate-50 border border-slate-200 rounded w-32 outline-none focus:ring-1 focus:ring-teal-600"
                />
                <button
                  type="submit"
                  className="px-1.5 py-0.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-[10px] font-bold cursor-pointer flex items-center"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </form>
            )}
          </div>

          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-900 font-mono font-bold text-[10px]">
            NOT
          </span>

          {/* Exclusion NOT Area */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white border border-rose-200 rounded-lg px-2 py-1">
            <span className="font-bold text-rose-800 text-[10px]">Exclude ({project.exclusionKeywords.length}):</span>
            {project.exclusionKeywords.map((kw) => (
              <span
                key={`e-${kw}`}
                className="inline-flex items-center space-x-1 px-1.5 py-0.5 bg-rose-50 border border-rose-200 text-rose-900 rounded font-medium"
              >
                <span>{kw}</span>
                {onUpdateProject && (
                  <button
                    type="button"
                    onClick={() =>
                      applyBooleanKeywordsAndRescreen(
                        {
                          ...project,
                          exclusionKeywords: project.exclusionKeywords.filter((k) => k !== kw),
                        },
                        `Removed exclusion "${kw}"`
                      )
                    }
                    className="text-rose-600 hover:text-rose-800 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </span>
            ))}
            {onUpdateProject && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const tokens = parseQuickTokens(quickExclusionInput);
                  if (tokens.length === 0) return;
                  const nextExc = [...project.exclusionKeywords];
                  for (const t of tokens) {
                    if (!nextExc.some((k) => k.toLowerCase() === t.toLowerCase())) nextExc.push(t);
                  }
                  setQuickExclusionInput('');
                  applyBooleanKeywordsAndRescreen(
                    {
                      ...project,
                      exclusionKeywords: nextExc,
                    },
                    `Added Exclusion (${tokens.join(', ')})`
                  );
                }}
                className="flex items-center space-x-1"
              >
                <input
                  type="text"
                  value={quickExclusionInput}
                  onChange={(e) => setQuickExclusionInput(e.target.value)}
                  placeholder="+ Exclude keyword..."
                  className="px-1.5 py-0.5 text-[11px] bg-slate-50 border border-slate-200 rounded w-32 outline-none focus:ring-1 focus:ring-rose-500"
                />
                <button
                  type="submit"
                  className="px-1.5 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-[10px] font-bold cursor-pointer flex items-center"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Boolean Match Filter & Choose Matched Articles Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[10px] font-bold text-slate-600 mr-1">Boolean Filter:</span>
            <button
              type="button"
              onClick={() => setBooleanFilter('ALL')}
              className={`px-2 py-0.5 rounded-md font-semibold text-[10px] cursor-pointer whitespace-nowrap shrink-0 ${
                booleanFilter === 'ALL' ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              All ({uniqueStudies.length})
            </button>
            <button
              type="button"
              onClick={() => setBooleanFilter('MET_BOTH')}
              className={`px-2 py-0.5 rounded-md font-semibold text-[10px] tabular-nums cursor-pointer whitespace-nowrap shrink-0 ${
                booleanFilter === 'MET_BOTH'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-white border border-emerald-200 text-emerald-800 hover:bg-emerald-50'
              }`}
              title="Articles that matched at least one keyword from BOTH Area 1 and Area 2"
            >
              Met Both Areas ({booleanStats.metBothCount})
            </button>
            <button
              type="button"
              onClick={() => setBooleanFilter('MET_TWO_PLUS')}
              className={`px-2 py-0.5 rounded-md font-semibold text-[10px] tabular-nums cursor-pointer whitespace-nowrap shrink-0 ${
                booleanFilter === 'MET_TWO_PLUS'
                  ? 'bg-teal-700 text-white'
                  : 'bg-white border border-teal-200 text-teal-800 hover:bg-teal-50'
              }`}
              title="Articles matching 2 or more inclusion keywords"
            >
              Met 2+ Keywords ({booleanStats.metTwoPlusCount})
            </button>
            <button
              type="button"
              onClick={() => setBooleanFilter('PASSED_OPERATOR')}
              className={`px-2 py-0.5 rounded-md font-semibold text-[10px] tabular-nums cursor-pointer whitespace-nowrap shrink-0 ${
                booleanFilter === 'PASSED_OPERATOR'
                  ? 'bg-teal-800 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title={`Articles passing (${activeBooleanOp}) without hitting Exclusion (NOT) keywords`}
            >
              Passed {activeBooleanOp} NOT ({booleanStats.passedRuleCount})
            </button>
            <button
              type="button"
              onClick={() => setBooleanFilter('PARTIAL_ONE')}
              className={`px-2 py-0.5 rounded-md font-semibold text-[10px] tabular-nums cursor-pointer whitespace-nowrap shrink-0 ${
                booleanFilter === 'PARTIAL_ONE'
                  ? 'bg-amber-600 text-white'
                  : 'bg-white border border-amber-200 text-amber-800 hover:bg-amber-50'
              }`}
            >
              1 Area Only ({booleanStats.partialOneCount})
            </button>
            <button
              type="button"
              onClick={() => setBooleanFilter('NOT_EXCLUDED')}
              className={`px-2 py-0.5 rounded-md font-semibold text-[10px] tabular-nums cursor-pointer whitespace-nowrap shrink-0 ${
                booleanFilter === 'NOT_EXCLUDED'
                  ? 'bg-rose-600 text-white'
                  : 'bg-white border border-rose-200 text-rose-800 hover:bg-rose-50'
              }`}
            >
              NOT Blocked ({booleanStats.notBlockedCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleRunBooleanOperatorCheck}
              className="inline-flex items-center space-x-1 px-2.5 py-1 bg-white hover:bg-teal-50 text-teal-900 border border-teal-300 rounded-lg text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0"
              title={`Re-evaluate all articles against current Boolean operators (${activeBooleanOp} / NOT)`}
            >
              <ShieldCheck className="w-3 h-3 text-teal-700" />
              <span>Check Operators ({activeBooleanOp}/NOT)</span>
            </button>
            <button
              type="button"
              onClick={handleSelectStudiesMeetingTwoKeywords}
              className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0"
              title="Filter & select articles that met two Boolean keywords so you can review or include them"
            >
              <CheckSquare className="w-3 h-3 text-emerald-700" />
              <span>Choose Met 2 Keywords</span>
            </button>
            {filteredStudies.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const visibleIds = filteredStudies.map((s) => s.id);
                  const allSelected = visibleIds.every((id) => selectedForBulkIds.has(id));
                  setSelectedForBulkIds(allSelected ? new Set() : new Set(visibleIds));
                }}
                className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {filteredStudies.every((s) => selectedForBulkIds.has(s.id)) ? 'Unselect Visible' : `Select Visible (${filteredStudies.length})`}
              </button>
            )}
            {selectedForBulkIds.size > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handleBulkDecisionChosen('INCLUDED')}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Include Chosen ({selectedForBulkIds.size})
                </button>
                <button
                  type="button"
                  onClick={() => handleBulkDecisionChosen('EXCLUDED')}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                >
                  Exclude Chosen ({selectedForBulkIds.size})
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedForBulkIds(new Set())}
                  className="px-1.5 py-1 text-slate-500 hover:text-slate-800 text-[10px] font-semibold cursor-pointer"
                >
                  Clear
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Interface */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Left: Titles list column with dedicated SideScrollRail */}
        <div className="w-84 md:w-96 lg:w-[420px] border-r border-slate-200 bg-white flex flex-col h-full overflow-hidden shrink-0 min-h-0 relative">
          {/* Top Position Header */}
          <div className="p-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-600 flex items-center justify-between shrink-0 shadow-2xs z-10">
            <div className="flex items-center space-x-1.5 truncate">
              <ListOrdered className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span className="font-bold text-slate-800">
                {selectedChunkIndex === -1
                  ? `Showing all ${sortedStudies.length} studies`
                  : `Showing ${displayedStudies.length} of ${sortedStudies.length} studies`}
              </span>
            </div>
            {currentStudyIndex >= 0 && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-100 text-teal-800 border border-teal-200 shrink-0">
                Study #{currentStudyIndex + 1} active
              </span>
            )}
          </div>

          {/* Quick Jump & Scroll Navigation Bar */}
          <div className="px-2.5 py-1.5 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between gap-1.5 text-xs shrink-0">
            <div className="flex items-center space-x-1">
              <button
                onClick={scrollToTop}
                className="flex items-center space-x-0.5 px-2 py-1 rounded bg-white hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
                title="Scroll immediately to Top of list"
              >
                <ChevronsUp className="w-3 h-3 text-teal-700" />
                <span>Top</span>
              </button>
              <button
                onClick={scrollToBottom}
                className="flex items-center space-x-0.5 px-2 py-1 rounded bg-white hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
                title="Scroll immediately to Bottom of list"
              >
                <ChevronsDown className="w-3 h-3 text-teal-700" />
                <span>Bottom</span>
              </button>
              <button
                onClick={scrollToActive}
                className="flex items-center space-x-0.5 px-2 py-1 rounded bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-[11px] font-bold shadow-2xs transition-colors cursor-pointer"
                title="Scroll to currently active selected study"
              >
                <LocateFixed className="w-3 h-3 text-teal-700" />
                <span>Active</span>
              </button>
            </div>

            {/* Jump to study number form */}
            <form onSubmit={handleJumpSubmit} className="flex items-center space-x-1">
              <span className="text-[10px] text-slate-500 font-semibold">#</span>
              <input
                type="number"
                min={1}
                max={sortedStudies.length}
                placeholder={currentStudyIndex >= 0 ? `${currentStudyIndex + 1}` : '1'}
                value={jumpInput}
                onChange={(e) => setJumpInput(e.target.value)}
                className="w-14 px-1.5 py-0.5 text-xs bg-white border border-slate-200 rounded text-center font-mono focus:outline-none focus:ring-1 focus:ring-teal-700"
              />
              <button
                type="submit"
                className="px-2 py-0.5 bg-teal-700 hover:bg-teal-800 text-white text-[10px] font-bold rounded shadow-2xs cursor-pointer"
              >
                Jump
              </button>
            </form>
          </div>

          {/* Range Selector for Large Datasets (50 studies per batch) */}
          {sortedStudies.length > 50 && (
            <div className="px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center space-x-1.5 overflow-x-auto text-[11px] shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 shrink-0">
                Range:
              </span>
              <button
                onClick={() => setSelectedChunkIndex(-1)}
                className={`px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  selectedChunkIndex === -1
                    ? 'bg-teal-700 text-white shadow-2xs'
                    : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-200'
                }`}
              >
                All ({sortedStudies.length})
              </button>
              {Array.from({ length: totalChunks }).map((_, idx) => {
                const start = idx * CHUNK_SIZE + 1;
                const end = Math.min((idx + 1) * CHUNK_SIZE, sortedStudies.length);
                const isCurrentChunk = selectedChunkIndex === idx;
                return (
                  <button
                    key={idx}
                    onClick={() => setSelectedChunkIndex(idx)}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      isCurrentChunk
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-200'
                    }`}
                  >
                    {start}–{end}
                  </button>
                );
              })}
            </div>
          )}

          {/* Scrollable Titles Area: Two columns side-by-side (Cards + Physical Side Scroll Rail) */}
          <div className="flex-1 flex overflow-hidden min-h-0 relative">
            {/* Scrollable Cards Container */}
            <div
              ref={listContainerRef}
              className="flex-1 titles-side-scrollbar divide-y divide-slate-100 min-h-0"
            >
              {displayedStudies.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No studies match the selected filter.
                </div>
              ) : (
                displayedStudies.map((study, idx) => {
                  const isSelected = study.id === selectedStudy?.id;
                  const isBulkChecked = selectedForBulkIds.has(study.id);
                  const globalIndex = selectedChunkIndex === -1 ? idx : selectedChunkIndex * CHUNK_SIZE + idx;
                  const bMatch = booleanMatchMap.get(study.id);

                  return (
                    <div
                      key={study.id}
                      id={`study-item-${study.id}`}
                      onClick={() => setSelectedStudyId(study.id)}
                      className={`p-3.5 cursor-pointer text-xs transition-all ${
                        isSelected
                          ? study.screeningStatus === 'INCLUDED'
                            ? 'bg-emerald-50 border-l-4 border-emerald-600'
                            : 'bg-slate-100/95 border-l-4 border-teal-700'
                          : study.screeningStatus === 'INCLUDED'
                          ? 'bg-emerald-50/35 hover:bg-emerald-50/70 border-l-4 border-emerald-400'
                          : 'hover:bg-slate-50 border-l-4 border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center space-x-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleBulkStudySelection(study.id);
                            }}
                            aria-label={`Select study ${globalIndex + 1} for bulk decision`}
                            className="p-0.5 text-slate-400 hover:text-teal-700 cursor-pointer"
                            title="Check to include or exclude chosen articles"
                          >
                            {isBulkChecked ? (
                              <CheckSquare className="w-3.5 h-3.5 text-teal-700" />
                            ) : (
                              <Square className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <span className="font-mono font-bold text-slate-400 bg-slate-100 px-1 py-0.5 rounded text-[10px]">
                            #{globalIndex + 1}
                          </span>
                          {study.screeningStatus === 'INCLUDED' && (
                            <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                              <span>Included</span>
                            </span>
                          )}
                          {study.screeningStatus === 'EXCLUDED' && (
                            <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                              <XCircle className="w-2.5 h-2.5 text-rose-600" />
                              <span>Excluded</span>
                            </span>
                          )}
                          {study.screeningStatus === 'MAYBE' && (
                            <span className="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              <HelpCircle className="w-2.5 h-2.5 text-amber-600" />
                              <span>Maybe</span>
                            </span>
                          )}
                          {study.screeningStatus === 'UNSCREENED' && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500">
                              Unscreened
                            </span>
                          )}
                        </div>

                        {study.aiScreening && (
                          <span
                            className={`inline-flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              study.aiScreening?.recommendation === 'INCLUDE'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                : study.aiScreening?.recommendation === 'EXCLUDE'
                                ? 'bg-rose-50 text-rose-800 border-rose-300'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>AI: {study.aiScreening?.recommendation}</span>
                          </span>
                        )}
                      </div>

                      <h4 className="font-semibold text-slate-900 line-clamp-2 leading-snug">
                        <HighlightedText
                          text={study.title}
                          inclusionKeywords={effectiveInclusionKeywords}
                          exclusionKeywords={liveHighlightExclusionKeywords}
                          searchQuery={combinedSearchHighlight}
                          enabled={highlightKeywords}
                        />
                      </h4>

                      <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">
                        <HighlightedText
                          text={`${study.authors} · ${study.year} · ${study.journal}`}
                          inclusionKeywords={effectiveInclusionKeywords}
                          exclusionKeywords={liveHighlightExclusionKeywords}
                          searchQuery={combinedSearchHighlight}
                          enabled={highlightKeywords}
                        />
                      </p>

                      {bMatch && (activeGroupA.length > 0 || activeGroupB.length > 0 || project.exclusionKeywords.length > 0) && (
                        <div className="text-[10px] mt-1 flex flex-wrap items-center gap-x-2 text-slate-500">
                          {bMatch.exclusionBlocked ? (
                            <span className="font-semibold text-rose-700">
                              NOT Excluded: {bMatch.matchedExclusion.join(', ')}
                            </span>
                          ) : bMatch.metBothAreas ? (
                            <span className="font-semibold text-emerald-700">
                              Met 2/2 Areas · A1: {bMatch.matchedGroupA.slice(0, 2).join(', ')} · A2: {bMatch.matchedGroupB.slice(0, 2).join(', ')}
                            </span>
                          ) : bMatch.matchedAllInclusion.length > 0 ? (
                            <span className="font-medium text-amber-700">
                              Matched {bMatch.matchedAllInclusion.length} keyword(s): {bMatch.matchedAllInclusion.slice(0, 3).join(', ')}
                            </span>
                          ) : (
                            <span>0 Boolean keyword hits</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Permanent, Physical Side Scroll Rail with Up/Down buttons and Draggable Slider */}
            <SideScrollRail
              containerRef={listContainerRef}
              totalItems={displayedStudies.length}
              activeItemIndex={currentStudyIndex >= 0 ? currentStudyIndex : undefined}
              label="Studies"
              onScrollToActive={scrollToActive}
            />
          </div>
        </div>

        {/* Right: Study Details & Abstract Screening Decision Area */}
        {selectedStudy ? (
          <div className="flex-1 flex flex-col h-full overflow-y-auto bg-slate-50 p-6 titles-side-scrollbar">
            <div className="max-w-4xl mx-auto w-full space-y-6">
              {/* Dynamic Text-Search Yellow Highlighter Bar */}
              <div className="bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center space-x-2 flex-1 min-w-[240px]">
                  <Search className="w-4 h-4 text-teal-700 shrink-0" />
                  <input
                    type="text"
                    value={textHighlightQuery}
                    onChange={(e) => setTextHighlightQuery(e.target.value)}
                    placeholder="Find & highlight keywords in Title and Abstract (comma-separated)..."
                    aria-label="Search and highlight keywords in title and abstract"
                    className="w-full text-xs px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-yellow-500"
                  />
                  {textHighlightQuery && (
                    <button
                      type="button"
                      onClick={() => setTextHighlightQuery('')}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
                      title="Clear search highlight"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center space-x-3 text-[11px] shrink-0">
                  {(() => {
                    const searchHits = combinedSearchHighlight
                      ? countTextSearchMatches(selectedStudy.title, combinedSearchHighlight) +
                        countTextSearchMatches(selectedStudy.abstract || '', combinedSearchHighlight)
                      : 0;
                    const totalYellowHits =
                      countAllKeywordMatches(
                        `${selectedStudy.title} ${selectedStudy.abstract || ''}`,
                        effectiveInclusionKeywords,
                        liveHighlightExclusionKeywords,
                        combinedSearchHighlight,
                        highlightKeywords
                      );
                    if (combinedSearchHighlight) {
                      return (
                        <span className="font-mono font-bold tabular-nums px-2 py-1 rounded-md bg-yellow-300 text-slate-950 border border-yellow-400">
                          {searchHits} search · {totalYellowHits} yellow hits
                        </span>
                      );
                    }
                    if (totalYellowHits > 0) {
                      return (
                        <span className="font-mono font-bold tabular-nums px-2 py-1 rounded-md bg-yellow-300 text-slate-950 border border-yellow-400">
                          {totalYellowHits} yellow keyword {totalYellowHits === 1 ? 'hit' : 'hits'}
                        </span>
                      );
                    }
                    return (
                      <span className="text-slate-500 font-medium">
                        Boolean &amp; search matches highlight in yellow
                      </span>
                    );
                  })()}
                </div>
              </div>

              {/* Study Header Card */}
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <div className="flex items-center space-x-2">
                    <span className="font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded font-bold tabular-nums">
                      Study #{currentStudyIndex + 1} of {sortedStudies.length}
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-teal-800">
                      <HighlightedText
                        text={selectedStudy.journal}
                        inclusionKeywords={effectiveInclusionKeywords}
                        exclusionKeywords={liveHighlightExclusionKeywords}
                        searchQuery={combinedSearchHighlight}
                        enabled={highlightKeywords}
                      />
                    </span>
                    <span>•</span>
                    <span className="tabular-nums">{selectedStudy.year}</span>
                  </div>
                  {selectedStudy.doi && (
                    <a
                      href={`https://doi.org/${selectedStudy.doi}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center space-x-1 text-teal-700 hover:text-teal-900 hover:underline font-mono"
                    >
                      <span>DOI: {selectedStudy.doi}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <h2 className="text-lg font-bold text-slate-900 leading-snug">
                  <HighlightedText
                    text={selectedStudy.title}
                    inclusionKeywords={effectiveInclusionKeywords}
                    exclusionKeywords={liveHighlightExclusionKeywords}
                    searchQuery={combinedSearchHighlight}
                    enabled={highlightKeywords}
                  />
                </h2>
                <p className="text-xs text-slate-600 font-medium">
                  <HighlightedText
                    text={selectedStudy.authors}
                    inclusionKeywords={effectiveInclusionKeywords}
                    exclusionKeywords={liveHighlightExclusionKeywords}
                    searchQuery={combinedSearchHighlight}
                    enabled={highlightKeywords}
                  />
                </p>
              </div>

              {/* AI Screening Recommendation Card */}
              {selectedStudy.aiScreening && (
                <div
                  className={`p-4 rounded-xl border space-y-2.5 ${
                    selectedStudy.aiScreening.recommendation === 'INCLUDE'
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : selectedStudy.aiScreening.recommendation === 'EXCLUDE'
                      ? 'bg-rose-50/70 border-rose-200'
                      : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center space-x-2">
                      <Sparkles
                        className={`w-4 h-4 ${
                          selectedStudy.aiScreening.recommendation === 'INCLUDE'
                            ? 'text-emerald-700'
                            : selectedStudy.aiScreening.recommendation === 'EXCLUDE'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      />
                      <span className="font-bold text-xs uppercase tracking-wider">
                        AI Keyword Recommendation: {selectedStudy.aiScreening.recommendation}
                      </span>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-mono font-bold tabular-nums">
                        Confidence: {selectedStudy.aiScreening.confidence}%
                      </span>
                      <button
                        type="button"
                        onClick={handleRunAiScreeningSingle}
                        disabled={isSingleScreening}
                        className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        {isSingleScreening ? 'Evaluating...' : 'Re-run AI'}
                      </button>
                      {selectedStudy.aiScreening.recommendation === 'INCLUDE' ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleDecision(
                              'INCLUDED',
                              selectedStudy.aiScreening?.inclusionReasons?.[0] || inclusionReason
                            )
                          }
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Apply AI Include
                        </button>
                      ) : selectedStudy.aiScreening.recommendation === 'EXCLUDE' ? (
                        <button
                          type="button"
                          onClick={() =>
                            handleDecision('EXCLUDED', getExclusionReasonFromAi(selectedStudy.aiScreening!, false))
                          }
                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Apply AI Exclude
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDecision('MAYBE')}
                          className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                        >
                          Apply AI Maybe (Hold)
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed font-sans">
                    <HighlightedText
                      text={selectedStudy.aiScreening.rationale}
                      inclusionKeywords={effectiveInclusionKeywords}
                      exclusionKeywords={liveHighlightExclusionKeywords}
                      searchQuery={combinedSearchHighlight}
                      enabled={highlightKeywords}
                    />
                  </p>
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    {selectedStudy.aiScreening.matchedGroupAKeywords?.length ? (
                      <span className="px-2 py-0.5 rounded bg-white/80 border border-emerald-200 text-emerald-800 font-semibold">
                        Area 1 Hits: {selectedStudy.aiScreening.matchedGroupAKeywords.join(', ')}
                      </span>
                    ) : null}
                    {selectedStudy.aiScreening.matchedGroupBKeywords?.length ? (
                      <span className="px-2 py-0.5 rounded bg-white/80 border border-teal-200 text-teal-800 font-semibold">
                        Area 2 Hits: {selectedStudy.aiScreening.matchedGroupBKeywords.join(', ')}
                      </span>
                    ) : null}
                    {!selectedStudy.aiScreening.matchedGroupAKeywords?.length &&
                      !selectedStudy.aiScreening.matchedGroupBKeywords?.length &&
                      selectedStudy.aiScreening.matchedInclusionKeywords?.length > 0 && (
                        <span className="text-emerald-800 font-semibold">
                          Matched Inclusion Keywords: {selectedStudy.aiScreening.matchedInclusionKeywords.join(', ')}
                        </span>
                      )}
                    {selectedStudy.aiScreening.matchedExclusionKeywords?.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-white/80 border border-rose-200 text-rose-800 font-semibold">
                        Excluded (NOT) Hits: {selectedStudy.aiScreening.matchedExclusionKeywords.join(', ')}
                      </span>
                    )}
                    {selectedStudy.aiScreening.matchedInclusionKeywords?.length === 0 &&
                      selectedStudy.aiScreening.recommendation === 'EXCLUDE' && (
                        <span className="text-rose-800 font-semibold">
                          Did not match protocol Boolean inclusion criteria
                        </span>
                      )}
                  </div>
                </div>
              )}

              {/* Study Abstract Card */}
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <BookOpen className="w-4 h-4 text-teal-700" />
                    <span>Abstract</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                    {highlightKeywords && (effectiveInclusionKeywords.length > 0 || liveHighlightExclusionKeywords.length > 0) && (
                      <div className="flex items-center space-x-2 text-slate-500">
                        {effectiveInclusionKeywords.length > 0 && (
                          <span className="inline-flex items-center space-x-1">
                            <span className="w-2.5 h-2.5 rounded-xs bg-yellow-300 border border-yellow-500 inline-block" />
                            <span>Include Keyword</span>
                          </span>
                        )}
                        {liveHighlightExclusionKeywords.length > 0 && (
                          <span className="inline-flex items-center space-x-1">
                            <span className="w-2.5 h-2.5 rounded-xs bg-yellow-200 border border-rose-500 inline-block" />
                            <span className="underline decoration-rose-500">Exclude Keyword</span>
                          </span>
                        )}
                      </div>
                    )}
                    <label className="flex items-center space-x-1 font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={highlightKeywords}
                        onChange={(e) => setHighlightKeywords(e.target.checked)}
                        className="accent-teal-700 cursor-pointer"
                      />
                      <span>Highlight Keywords</span>
                    </label>
                  </div>
                </div>
                <div className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap font-serif">
                  {selectedStudy.abstract ? (
                    <HighlightedText
                      text={selectedStudy.abstract}
                      inclusionKeywords={effectiveInclusionKeywords}
                      exclusionKeywords={liveHighlightExclusionKeywords}
                      searchQuery={combinedSearchHighlight}
                      enabled={highlightKeywords}
                    />
                  ) : (
                    'No abstract text available for this publication.'
                  )}
                </div>
              </div>

              {/* Reviewer Decision Controls */}
              <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
                <div className="font-bold text-xs uppercase tracking-wider text-slate-700">
                  Screening Decision
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    onClick={() => handleDecision('INCLUDED', inclusionReason)}
                    className="flex items-center justify-center space-x-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Include Study (I)</span>
                  </button>

                  <button
                    onClick={() => setIsExclusionModalOpen(true)}
                    className="flex items-center justify-center space-x-2 py-3 px-4 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Exclude Study (E)</span>
                  </button>

                  <button
                    onClick={() => handleDecision('MAYBE')}
                    className="flex items-center justify-center space-x-2 py-3 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <HelpCircle className="w-4 h-4" />
                    <span>Maybe / Unsure (M)</span>
                  </button>
                </div>

                {/* Inclusion Reason Display & Custom Inclusion Selector */}
                {selectedStudy.screeningStatus === 'INCLUDED' ? (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-900 animate-in fade-in">
                    <div className="flex items-center space-x-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <span className="font-bold">Inclusion Reason: </span>
                        <span>{selectedStudy.inclusionReason || inclusionReason}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsInclusionModalOpen(true)}
                      className="px-2.5 py-1 bg-white hover:bg-emerald-100 text-emerald-700 border border-emerald-300 rounded-lg text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                    >
                      Change / Add Reason
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-emerald-700 block">
                        Inclusion Reason (Applied when Including):
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsInclusionModalOpen(true)}
                        className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                      >
                        + Add / choose inclusion reason &rarr;
                      </button>
                    </div>
                    <select
                      value={inclusionReason}
                      onChange={(e) => setInclusionReason(e.target.value)}
                      className="w-full text-xs p-2 bg-emerald-50/40 border border-emerald-200 rounded-lg text-slate-800 outline-none focus:ring-1 focus:ring-emerald-600 cursor-pointer"
                    >
                      {allInclusionReasons.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Exclusion Reason Display and Quick Selector */}
                {selectedStudy.screeningStatus === 'EXCLUDED' ? (
                  <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-xs text-rose-900 animate-in fade-in">
                    <div className="flex items-center space-x-2">
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <div>
                        <span className="font-bold">Exclusion Reason: </span>
                        <span>{selectedStudy.screeningReason || exclusionReason}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsExclusionModalOpen(true)}
                      className="px-2.5 py-1 bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 rounded-lg text-xs font-bold cursor-pointer transition-colors shadow-2xs"
                    >
                      Change Reason
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] font-semibold text-slate-600 block">
                        Exclusion Reason (Applied when Excluding):
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsExclusionModalOpen(true)}
                        className="text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                      >
                        Browse / add exclusion reasons &rarr;
                      </button>
                    </div>
                    <select
                      value={exclusionReason}
                      onChange={(e) => setExclusionReason(e.target.value)}
                      className="w-full text-xs p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 outline-none focus:ring-1 focus:ring-teal-700 cursor-pointer"
                    >
                      {allExclusionReasons.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Reviewer Notes */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 block">
                    Reviewer Notes:
                  </label>
                  <textarea
                    rows={2}
                    value={reviewerNotes}
                    onChange={(e) => setReviewerNotes(e.target.value)}
                    placeholder="Enter screening rationale, notes on eligibility criteria..."
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 outline-none focus:ring-1 focus:ring-teal-700"
                  />
                </div>

                {/* Navigation prev/next footer */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <button
                    onClick={navigatePrev}
                    disabled={currentStudyIndex <= 0}
                    className="flex items-center space-x-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-30 rounded-lg font-semibold text-slate-700 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Previous (K)</span>
                  </button>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Use keyboard: I (Include), E (Exclude), M (Maybe), J (Next), K (Prev)
                  </span>
                  <button
                    onClick={navigateNext}
                    disabled={currentStudyIndex >= sortedStudies.length - 1}
                    className="flex items-center space-x-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-30 rounded-lg font-semibold text-slate-700 cursor-pointer"
                  >
                    <span>Next (J)</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
            Select a study from the titles column on the left to begin screening.
          </div>
        )}
      </div>

      {/* Interactive Exclusion Reason Modal Dialog */}
      {isExclusionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-rose-50/50">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center font-bold">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Select Exclusion Reason</h3>
                  <p className="text-[11px] text-slate-500">Choose why this study is excluded from the review</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsExclusionModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Study title snippet */}
            {selectedStudy && (
              <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-100 text-[11px] text-slate-600 line-clamp-2 italic">
                {selectedStudy.title}
              </div>
            )}

            {/* Modal Body: Standard Exclusion Criteria */}
            <div className="p-5 space-y-3 max-h-[55vh] overflow-y-auto">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Standard Criteria (Click to Exclude)
              </div>
              <div className="space-y-1.5">
                {allExclusionReasons.map((reason) => {
                  const isCurrent = (selectedStudy?.screeningReason || exclusionReason) === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => {
                        setExclusionReason(reason);
                        handleDecision('EXCLUDED', reason);
                        setIsExclusionModalOpen(false);
                      }}
                      className={`w-full text-left p-3 rounded-xl border text-xs flex items-center justify-between transition-all cursor-pointer ${
                        isCurrent
                          ? 'bg-rose-50 border-rose-300 text-rose-900 font-bold shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span>{reason}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${
                        isCurrent ? 'bg-rose-200 text-rose-800' : 'bg-slate-100 text-slate-500'
                      }`}>
                        Apply
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Custom reason write-in (also saves to project for reuse) */}
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Add Custom Exclusion Reason
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customExclusionInput}
                    onChange={(e) => setCustomExclusionInput(e.target.value)}
                    placeholder="Enter specific custom exclusion reason..."
                    className="flex-1 text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 outline-none focus:ring-1 focus:ring-rose-500"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customExclusionInput.trim()) {
                        e.preventDefault();
                        const r = customExclusionInput.trim();
                        saveCustomReasonToProject('exclusion', r);
                        setExclusionReason(r);
                        handleDecision('EXCLUDED', r);
                        setCustomExclusionInput('');
                        setIsExclusionModalOpen(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={!customExclusionInput.trim()}
                    onClick={() => {
                      const r = customExclusionInput.trim();
                      if (r) {
                        saveCustomReasonToProject('exclusion', r);
                        setExclusionReason(r);
                        handleDecision('EXCLUDED', r);
                        setCustomExclusionInput('');
                        setIsExclusionModalOpen(false);
                      }
                    }}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    Save &amp; Exclude
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 sm:px-5 border-t border-slate-100 flex items-center justify-end bg-slate-50">
              <button
                type="button"
                onClick={() => setIsExclusionModalOpen(false)}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Inclusion Reason Modal Dialog */}
      {isInclusionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden flex flex-col">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-emerald-50/50">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Select or Add Inclusion Reason</h3>
                  <p className="text-[11px] text-slate-500">Record why this study qualifies for Full-Text review</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsInclusionModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 max-h-[60vh] overflow-y-auto">
              <div className="space-y-1.5">
                {allInclusionReasons.map((reason) => {
                  const isCurrent = (selectedStudy?.inclusionReason || inclusionReason) === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => {
                        setInclusionReason(reason);
                        handleDecision('INCLUDED', reason);
                        setIsInclusionModalOpen(false);
                      }}
                      className={`w-full text-left p-3 rounded-xl border text-xs flex items-center justify-between transition-all cursor-pointer ${
                        isCurrent
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{reason}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-md font-semibold bg-emerald-100 text-emerald-800">
                        Apply &amp; Include
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2">
                <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Add More Custom Inclusion Reason
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customInclusionInput}
                    onChange={(e) => setCustomInclusionInput(e.target.value)}
                    placeholder="Enter specific inclusion rationale..."
                    className="flex-1 text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 outline-none focus:ring-1 focus:ring-emerald-600"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customInclusionInput.trim()) {
                        e.preventDefault();
                        const r = customInclusionInput.trim();
                        saveCustomReasonToProject('inclusion', r);
                        setInclusionReason(r);
                        handleDecision('INCLUDED', r);
                        setCustomInclusionInput('');
                        setIsInclusionModalOpen(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={!customInclusionInput.trim()}
                    onClick={() => {
                      const r = customInclusionInput.trim();
                      if (r) {
                        saveCustomReasonToProject('inclusion', r);
                        setInclusionReason(r);
                        handleDecision('INCLUDED', r);
                        setCustomInclusionInput('');
                        setIsInclusionModalOpen(false);
                      }
                    }}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer shrink-0"
                  >
                    Save &amp; Include
                  </button>
                </div>
              </div>
            </div>

            <div className="p-3 sm:px-5 border-t border-slate-100 flex items-center justify-end bg-slate-50">
              <button
                type="button"
                onClick={() => setIsInclusionModalOpen(false)}
                className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

