import React, { useState, useMemo } from 'react';
import {
  CopyCheck,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  Search,
  Download,
  FileSpreadsheet,
  FileText,
  BookOpen,
  Code2,
  ChevronDown,
  ArrowLeftRight,
  Columns2,
  XCircle,
} from 'lucide-react';
import { ReviewProject, Study } from '../types/review';
import { exportCitationsByFormat } from '../utils/exportUtils';
import { detectDuplicatePairs, DuplicatePair } from '../utils/dedupUtils';
import { getBooleanHighlightKeywords } from '../utils/keywordMatcher';
import { HighlightedText } from './HighlightedText';

interface DeduplicationViewProps {
  project: ReviewProject;
  onUpdateStudies: (studies: Study[]) => void;
  onUpdateProject?: (project: ReviewProject) => void;
  onNavigateToScreening?: () => void;
}

const DEDUP_PAGE_SIZE = 50;

export const DeduplicationView: React.FC<DeduplicationViewProps> = ({
  project,
  onUpdateStudies,
  onUpdateProject,
  onNavigateToScreening,
}) => {
  const [threshold, setThreshold] = useState(85);
  const [removedDuplicates, setRemovedDuplicates] = useState<Study[]>([]);
  const [ignoredPairIds, setIgnoredPairIds] = useState<Set<string>>(
    () => new Set(project.ignoredDuplicatePairIds || [])
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeDropdown, setActiveDropdown] = useState<'pre_dedup' | 'duplicates' | 'unique' | null>(null);
  const [selectedTitlesArea, setSelectedTitlesArea] = useState<'all' | 'duplicates' | 'unique'>('duplicates');
  const [titlesSearchQuery, setTitlesSearchQuery] = useState('');
  const [expandedCompareIds, setExpandedCompareIds] = useState<Set<string>>(new Set());
  const [titlesPage, setTitlesPage] = useState(1);
  const [pairsPage, setPairsPage] = useState(1);
  const booleanHighlight = useMemo(() => getBooleanHighlightKeywords(project), [project]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const mergedIgnoredIds = useMemo(() => {
    const next = new Set(ignoredPairIds);
    (project.ignoredDuplicatePairIds || []).forEach((id) => next.add(id));
    return next;
  }, [ignoredPairIds, project.ignoredDuplicatePairIds]);

  // Detect active duplicate pairs excluding pairs explicitly marked "Not Duplicate"
  const duplicatePairs = useMemo(() => {
    return detectDuplicatePairs(project.studies, threshold).filter(
      (p) => !mergedIgnoredIds.has(p.id)
    );
  }, [project.studies, threshold, mergedIgnoredIds]);

  const duplicateStudies = useMemo(() => {
    const list: Study[] = [];
    const seen = new Set<string>();

    duplicatePairs.forEach((p) => {
      if (!seen.has(p.duplicate.id)) {
        seen.add(p.duplicate.id);
        list.push(p.duplicate);
      }
    });

    project.studies.forEach((s) => {
      if (s.isDuplicate && !seen.has(s.id)) {
        seen.add(s.id);
        list.push(s);
      }
    });

    removedDuplicates.forEach((s) => {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        list.push(s);
      }
    });

    return list;
  }, [duplicatePairs, project.studies, removedDuplicates]);

  const uniqueStudies = useMemo(() => {
    const dupIdSet = new Set(duplicatePairs.map((p) => p.duplicate.id));
    return project.studies.filter((s) => !dupIdSet.has(s.id) && !s.isDuplicate);
  }, [project.studies, duplicatePairs]);

  const totalPreDedupStudies = useMemo(() => {
    const map = new Map<string, Study>();
    project.studies.forEach((s) => map.set(s.id, s));
    duplicateStudies.forEach((s) => map.set(s.id, s));
    return Array.from(map.values());
  }, [project.studies, duplicateStudies]);

  const totalDedupCount =
    duplicatePairs.length +
    project.studies.filter((s) => s.isDuplicate).length +
    (project.dedupRemovedCount || 0);

  const preDedupTotalCount = project.studies.length + (project.dedupRemovedCount || 0);

  const dupIds = useMemo(() => {
    const set = new Set<string>();
    duplicatePairs.forEach((p) => set.add(p.duplicate.id));
    project.studies.forEach((s) => {
      if (s.isDuplicate) set.add(s.id);
    });
    removedDuplicates.forEach((s) => set.add(s.id));
    return set;
  }, [duplicatePairs, project.studies, removedDuplicates]);

  const displayedAreaStudies = useMemo(() => {
    let base: Study[] = [];
    if (selectedTitlesArea === 'all') {
      base = totalPreDedupStudies;
    } else if (selectedTitlesArea === 'duplicates') {
      base = duplicateStudies;
    } else {
      base = uniqueStudies;
    }

    if (!titlesSearchQuery.trim()) return base;
    const q = titlesSearchQuery.toLowerCase();
    return base.filter((s) => {
      const inTitle = (s.title || '').toLowerCase().includes(q);
      const inAuthors = (s.authors || '').toLowerCase().includes(q);
      const inJournal = (s.journal || '').toLowerCase().includes(q);
      const inDoi = (s.doi || '').toLowerCase().includes(q);
      const inPmid = (s.pmid || '').toLowerCase().includes(q);
      return inTitle || inAuthors || inJournal || inDoi || inPmid;
    });
  }, [selectedTitlesArea, totalPreDedupStudies, duplicateStudies, uniqueStudies, titlesSearchQuery]);

  const pairByDuplicateId = useMemo(() => {
    const map = new Map<string, DuplicatePair>();
    for (let i = 0; i < duplicatePairs.length; i++) {
      const p = duplicatePairs[i];
      if (!map.has(p.duplicate.id)) {
        map.set(p.duplicate.id, p);
      }
    }
    return map;
  }, [duplicatePairs]);

  const totalTitlesPages = Math.max(1, Math.ceil(displayedAreaStudies.length / DEDUP_PAGE_SIZE));
  const safeTitlesPage = Math.min(titlesPage, totalTitlesPages);
  const paginatedAreaStudies = useMemo(() => {
    const start = (safeTitlesPage - 1) * DEDUP_PAGE_SIZE;
    return displayedAreaStudies.slice(start, start + DEDUP_PAGE_SIZE);
  }, [displayedAreaStudies, safeTitlesPage]);

  const totalPairsPages = Math.max(1, Math.ceil(duplicatePairs.length / DEDUP_PAGE_SIZE));
  const safePairsPage = Math.min(pairsPage, totalPairsPages);
  const paginatedPairs = useMemo(() => {
    const start = (safePairsPage - 1) * DEDUP_PAGE_SIZE;
    return duplicatePairs.slice(start, start + DEDUP_PAGE_SIZE);
  }, [duplicatePairs, safePairsPage]);

  const mergePurgedDatabaseCounts = (
    existing: Record<string, number> | undefined,
    removedStudies: Study[]
  ): Record<string, number> => {
    const next = { ...(existing || {}) };
    removedStudies.forEach((s) => {
      const db = (s.databaseSource || 'Other / Imported').trim() || 'Other / Imported';
      next[db] = (next[db] || 0) + 1;
    });
    return next;
  };

  const handleRemoveDuplicates = () => {
    const targetIds = new Set(duplicatePairs.map((p) => p.duplicate.id));
    project.studies.forEach((s) => {
      if (s.isDuplicate) targetIds.add(s.id);
    });
    if (targetIds.size === 0) return;

    const newlyRemoved = project.studies.filter((s) => targetIds.has(s.id));
    setRemovedDuplicates((prev) => [...prev, ...newlyRemoved]);
    const deduped = project.studies.filter((s) => !targetIds.has(s.id));
    const nextRemovedCount = (project.dedupRemovedCount || 0) + targetIds.size;
    const nextPurgedDbCounts = mergePurgedDatabaseCounts(project.purgedDatabaseCounts, newlyRemoved);

    if (onUpdateProject) {
      onUpdateProject({
        ...project,
        studies: deduped,
        dedupRemovedCount: nextRemovedCount,
        purgedDatabaseCounts: nextPurgedDbCounts,
        updatedAt: new Date().toISOString(),
      });
    } else {
      onUpdateStudies(deduped);
    }

    showToast(`Purged ${targetIds.size} duplicate records. Deduplication total: ${nextRemovedCount}.`);
  };

  const handleProceedWithUniqueOnly = () => {
    const targetIds = new Set(duplicatePairs.map((p) => p.duplicate.id));
    project.studies.forEach((s) => {
      if (s.isDuplicate) targetIds.add(s.id);
    });
    if (targetIds.size > 0) {
      const newlyRemoved = project.studies.filter((s) => targetIds.has(s.id));
      const deduped = project.studies.filter((s) => !targetIds.has(s.id));
      const nextRemovedCount = (project.dedupRemovedCount || 0) + targetIds.size;
      const nextPurgedDbCounts = mergePurgedDatabaseCounts(project.purgedDatabaseCounts, newlyRemoved);
      if (onUpdateProject) {
        onUpdateProject({
          ...project,
          studies: deduped,
          dedupRemovedCount: nextRemovedCount,
          purgedDatabaseCounts: nextPurgedDbCounts,
          updatedAt: new Date().toISOString(),
        });
      } else {
        onUpdateStudies(deduped);
      }
    }
    if (onNavigateToScreening) {
      onNavigateToScreening();
    }
  };

  const handlePurgeSingleDuplicate = (pair: DuplicatePair) => {
    setRemovedDuplicates((prev) => [...prev, pair.duplicate]);
    const deduped = project.studies.filter((s) => s.id !== pair.duplicate.id);
    const nextRemovedCount = (project.dedupRemovedCount || 0) + 1;
    const nextPurgedDbCounts = mergePurgedDatabaseCounts(project.purgedDatabaseCounts, [pair.duplicate]);

    if (onUpdateProject) {
      onUpdateProject({
        ...project,
        studies: deduped,
        dedupRemovedCount: nextRemovedCount,
        purgedDatabaseCounts: nextPurgedDbCounts,
        updatedAt: new Date().toISOString(),
      });
    } else {
      onUpdateStudies(deduped);
    }
    showToast(`Removed duplicate "${pair.duplicate.title.slice(0, 35)}..." and kept primary record.`);
  };

  const handleSwapPair = (pair: DuplicatePair) => {
    const idxOrig = project.studies.findIndex((s) => s.id === pair.original.id);
    const idxDup = project.studies.findIndex((s) => s.id === pair.duplicate.id);
    if (idxOrig === -1 || idxDup === -1) return;

    const nextStudies = [...project.studies];
    const temp = nextStudies[idxOrig];
    nextStudies[idxOrig] = nextStudies[idxDup];
    nextStudies[idxDup] = temp;

    onUpdateStudies(nextStudies);
    showToast('Swapped Primary & Duplicate records — previously flagged record is now Primary.');
  };

  const handleMarkNotDuplicate = (pair: DuplicatePair) => {
    const nextSet = new Set(mergedIgnoredIds);
    nextSet.add(pair.id);
    setIgnoredPairIds(nextSet);
    if (onUpdateProject) {
      onUpdateProject({
        ...project,
        ignoredDuplicatePairIds: Array.from(nextSet),
        updatedAt: new Date().toISOString(),
      });
    }
    showToast('Marked as distinct citations — both records retained in unique corpus.');
  };

  const toggleCompare = (studyId: string) => {
    setExpandedCompareIds((prev) => {
      const next = new Set(prev);
      if (next.has(studyId)) next.delete(studyId);
      else next.add(studyId);
      return next;
    });
  };

  const handleDownload = (
    dataset: 'pre_dedup' | 'duplicates' | 'unique',
    format: 'csv' | 'ris' | 'nbib' | 'bib'
  ) => {
    let studies: Study[] = [];
    let name = '';
    let label = '';

    if (dataset === 'pre_dedup') {
      studies = totalPreDedupStudies;
      name = `pre_dedup_citations_total_${studies.length}`;
      label = `Total Pre-Dedup Citations`;
    } else if (dataset === 'duplicates') {
      studies = duplicateStudies;
      name = `duplicate_citations_${studies.length}`;
      label = `Duplicate Citations`;
    } else {
      studies = uniqueStudies;
      name = `unique_citations_${studies.length}`;
      label = `Unique Citations`;
    }

    if (studies.length === 0) {
      showToast(`No citations found in ${label} to download.`);
      return;
    }

    exportCitationsByFormat(studies, format, name);
    setActiveDropdown(null);
    showToast(`Downloaded ${studies.length} records from ${label} as .${format.toUpperCase()}`);
  };

  const formatLabels: { key: 'csv' | 'ris' | 'nbib' | 'bib'; label: string; icon: React.ReactNode }[] = [
    { key: 'csv', label: 'CSV (.csv)', icon: <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> },
    { key: 'ris', label: 'RIS (.ris)', icon: <BookOpen className="w-3.5 h-3.5 text-indigo-600" /> },
    { key: 'nbib', label: 'NBIB (.nbib)', icon: <FileText className="w-3.5 h-3.5 text-blue-600" /> },
    { key: 'bib', label: 'BibTeX (.bib)', icon: <Code2 className="w-3.5 h-3.5 text-amber-600" /> },
  ];

  const renderSideBySideComparison = (pair: DuplicatePair) => (
    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 bg-white p-3.5 rounded-xl border border-slate-200">
      {/* Primary (Kept) Column */}
      <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-700 text-white">
            Primary (Kept)
          </span>
          <span className="text-[10px] font-mono text-emerald-800 font-semibold">
            {pair.original.databaseSource || 'Source 1'}
          </span>
        </div>
        <h5 className="font-bold text-slate-900 text-xs leading-snug">
          <HighlightedText
            text={pair.original.title}
            inclusionKeywords={booleanHighlight.inclusion}
            exclusionKeywords={booleanHighlight.exclusion}
            searchQuery={titlesSearchQuery}
            enabled={true}
          />
        </h5>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-600">
          <div>
            <strong className="text-slate-800">Authors:</strong>{' '}
            <HighlightedText
              text={pair.original.authors || 'N/A'}
              inclusionKeywords={booleanHighlight.inclusion}
              exclusionKeywords={booleanHighlight.exclusion}
              searchQuery={titlesSearchQuery}
              enabled={true}
            />
          </div>
          <div><strong className="text-slate-800">Year:</strong> <span className="font-mono">{pair.original.year || 'N/A'}</span></div>
          <div>
            <strong className="text-slate-800">Journal:</strong>{' '}
            <HighlightedText
              text={pair.original.journal || 'N/A'}
              inclusionKeywords={booleanHighlight.inclusion}
              exclusionKeywords={booleanHighlight.exclusion}
              searchQuery={titlesSearchQuery}
              enabled={true}
            />
          </div>
          <div><strong className="text-slate-800">DOI:</strong> <span className="font-mono text-teal-800">{pair.original.doi || '—'}</span></div>
          <div><strong className="text-slate-800">PMID:</strong> <span className="font-mono">{pair.original.pmid || '—'}</span></div>
          <div><strong className="text-slate-800">Status:</strong> {pair.original.screeningStatus}</div>
        </div>
        <div className="text-[11px] text-slate-700 bg-white/80 p-2 rounded border border-emerald-100 line-clamp-3 font-serif">
          <HighlightedText
            text={pair.original.abstract || 'No abstract available.'}
            inclusionKeywords={booleanHighlight.inclusion}
            exclusionKeywords={booleanHighlight.exclusion}
            searchQuery={titlesSearchQuery}
            enabled={true}
          />
        </div>
      </div>

      {/* Duplicate (Flagged) Column */}
      <div className="p-3 rounded-lg bg-rose-50/60 border border-rose-200 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-rose-600 text-white">
            Duplicate (Flagged)
          </span>
          <span className="text-[10px] font-mono text-rose-800 font-semibold">
            {pair.duplicate.databaseSource || 'Source 2'}
          </span>
        </div>
        <h5 className="font-bold text-slate-900 text-xs leading-snug">
          <HighlightedText
            text={pair.duplicate.title}
            inclusionKeywords={booleanHighlight.inclusion}
            exclusionKeywords={booleanHighlight.exclusion}
            searchQuery={titlesSearchQuery}
            enabled={true}
          />
        </h5>
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-600">
          <div>
            <strong className="text-slate-800">Authors:</strong>{' '}
            <HighlightedText
              text={pair.duplicate.authors || 'N/A'}
              inclusionKeywords={booleanHighlight.inclusion}
              exclusionKeywords={booleanHighlight.exclusion}
              searchQuery={titlesSearchQuery}
              enabled={true}
            />
          </div>
          <div><strong className="text-slate-800">Year:</strong> <span className="font-mono">{pair.duplicate.year || 'N/A'}</span></div>
          <div>
            <strong className="text-slate-800">Journal:</strong>{' '}
            <HighlightedText
              text={pair.duplicate.journal || 'N/A'}
              inclusionKeywords={booleanHighlight.inclusion}
              exclusionKeywords={booleanHighlight.exclusion}
              searchQuery={titlesSearchQuery}
              enabled={true}
            />
          </div>
          <div><strong className="text-slate-800">DOI:</strong> <span className="font-mono text-rose-800">{pair.duplicate.doi || '—'}</span></div>
          <div><strong className="text-slate-800">PMID:</strong> <span className="font-mono">{pair.duplicate.pmid || '—'}</span></div>
          <div><strong className="text-slate-800">Match:</strong> {pair.matchBasis} ({pair.similarity}%)</div>
        </div>
        <div className="text-[11px] text-slate-700 bg-white/80 p-2 rounded border border-rose-100 line-clamp-3 font-serif">
          <HighlightedText
            text={pair.duplicate.abstract || 'No abstract available.'}
            inclusionKeywords={booleanHighlight.inclusion}
            exclusionKeywords={booleanHighlight.exclusion}
            searchQuery={titlesSearchQuery}
            enabled={true}
          />
        </div>
      </div>

      {/* Pair Actions Bar */}
      <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5 text-slate-600">
          <span className="font-bold text-slate-700">Matching Fields:</span>
          {pair.sharedFields.map((f) => (
            <span key={f} className="px-1.5 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 rounded font-semibold">
              {f}
            </span>
          ))}
        </div>
        <div className="flex items-center space-x-2">
          <button
            type="button"
            onClick={() => handleSwapPair(pair)}
            className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg flex items-center space-x-1 cursor-pointer"
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span>Keep Duplicate Instead</span>
          </button>
          <button
            type="button"
            onClick={() => handleMarkNotDuplicate(pair)}
            className="px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold rounded-lg flex items-center space-x-1 cursor-pointer"
          >
            <XCircle className="w-3 h-3" />
            <span>Not Duplicate (Keep Both)</span>
          </button>
          <button
            type="button"
            onClick={() => handlePurgeSingleDuplicate(pair)}
            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg flex items-center space-x-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Purge Duplicate</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 bg-slate-50 titles-side-scrollbar">
      <div className="max-w-5xl mx-auto space-y-6">
        {toastMessage && (
          <div className="fixed top-16 right-8 z-50 bg-teal-800 text-white px-4 py-2.5 rounded-xl shadow-lg border border-teal-700 flex items-center space-x-2 text-xs font-semibold animate-in fade-in slide-in-from-top-2">
            <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Header Banner */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-teal-800">
              <CopyCheck className="w-4 h-4 text-teal-700" />
              <span>PRISMA 2020 Phase 2: Deduplication</span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              Citation Deduplication &amp; Side-by-Side Comparison
            </h1>
            <p className="text-xs text-slate-600 font-sans max-w-2xl">
              Compare duplicate citation titles side-by-side against their primary records, resolve edge cases, purge duplicates, and export datasets in CSV, RIS, NBIB, or BibTeX format.
            </p>
          </div>

          {onNavigateToScreening && (
            <button
              onClick={handleProceedWithUniqueOnly}
              className="flex items-center space-x-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <span>Proceed with {uniqueStudies.length} Unique to 3. Screening &rarr;</span>
            </button>
          )}
        </div>

        {/* Numerical Metrics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Card 1: Total Pre-Dedup */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between relative">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-slate-400">Total Pre-Dedup</span>
                <span className="text-[10px] font-semibold text-slate-400">All Searches</span>
              </div>
              <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
                {preDedupTotalCount}
              </div>
              <span className="text-[11px] text-slate-500 block">Total records prior to deduplication</span>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-100 relative">
              <button
                type="button"
                onClick={() => setActiveDropdown(activeDropdown === 'pre_dedup' ? null : 'pre_dedup')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 transition-colors cursor-pointer"
              >
                <span className="flex items-center space-x-1.5">
                  <Download className="w-3.5 h-3.5 text-slate-600" />
                  <span>Download Total ({totalPreDedupStudies.length})</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {activeDropdown === 'pre_dedup' && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 shadow-xl rounded-xl p-1.5 z-30 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
                    Export Format
                  </div>
                  {formatLabels.map((fmt) => (
                    <button
                      key={fmt.key}
                      type="button"
                      onClick={() => handleDownload('pre_dedup', fmt.key)}
                      className="w-full flex items-center space-x-2 px-2.5 py-1.5 hover:bg-teal-50 rounded-lg text-xs font-medium text-slate-700 hover:text-teal-900 transition-colors cursor-pointer text-left"
                    >
                      {fmt.icon}
                      <span>{fmt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Duplicate Citations */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between relative">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-rose-600">Duplicate Citations</span>
                <span className="text-[10px] font-semibold text-rose-500">
                  {duplicatePairs.length} pending · {project.dedupRemovedCount || 0} purged
                </span>
              </div>
              <div className="text-2xl font-bold text-rose-700 font-mono tabular-nums">
                {totalDedupCount}
              </div>
              <span className="text-[11px] text-slate-500 block">Identical DOIs, PMIDs or matching titles</span>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-100 relative">
              <button
                type="button"
                onClick={() => setActiveDropdown(activeDropdown === 'duplicates' ? null : 'duplicates')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold rounded-lg border border-rose-200 transition-colors cursor-pointer"
              >
                <span className="flex items-center space-x-1.5">
                  <Download className="w-3.5 h-3.5 text-rose-600" />
                  <span>Download Dups ({duplicateStudies.length})</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-rose-400" />
              </button>

              {activeDropdown === 'duplicates' && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 shadow-xl rounded-xl p-1.5 z-30 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
                    Export Format
                  </div>
                  {formatLabels.map((fmt) => (
                    <button
                      key={fmt.key}
                      type="button"
                      onClick={() => handleDownload('duplicates', fmt.key)}
                      className="w-full flex items-center space-x-2 px-2.5 py-1.5 hover:bg-rose-50 rounded-lg text-xs font-medium text-slate-700 hover:text-rose-900 transition-colors cursor-pointer text-left"
                    >
                      {fmt.icon}
                      <span>{fmt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Unique Citations */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between relative">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase text-emerald-700">Unique Citations</span>
                <span className="text-[10px] font-semibold text-emerald-600">Clean Set</span>
              </div>
              <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums">
                {uniqueStudies.length}
              </div>
              <span className="text-[11px] text-slate-500 block">Clean records retained for screening</span>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-100 relative">
              <button
                type="button"
                onClick={() => setActiveDropdown(activeDropdown === 'unique' ? null : 'unique')}
                className="w-full flex items-center justify-between px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-lg border border-emerald-200 transition-colors cursor-pointer"
              >
                <span className="flex items-center space-x-1.5">
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Download Unique ({uniqueStudies.length})</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-emerald-400" />
              </button>

              {activeDropdown === 'unique' && (
                <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 shadow-xl rounded-xl p-1.5 z-30 space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">
                    Export Format
                  </div>
                  {formatLabels.map((fmt) => (
                    <button
                      key={fmt.key}
                      type="button"
                      onClick={() => handleDownload('unique', fmt.key)}
                      className="w-full flex items-center space-x-2 px-2.5 py-1.5 hover:bg-emerald-50 rounded-lg text-xs font-medium text-slate-700 hover:text-emerald-900 transition-colors cursor-pointer text-left"
                    >
                      {fmt.icon}
                      <span>{fmt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Card 4: Deduplication Rate */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div className="space-y-1">
              <span className="text-[10px] font-bold uppercase text-teal-700">Deduplication Rate</span>
              <div className="text-2xl font-bold text-teal-800 font-mono tabular-nums">
                {preDedupTotalCount > 0
                  ? ((totalDedupCount / preDedupTotalCount) * 100).toFixed(1)
                  : '0.0'}
                %
              </div>
              <span className="text-[11px] text-slate-500 block">Identified overlap reduction</span>
            </div>

            <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500 font-medium">
              <span>PRISMA 2020</span>
              <span className="text-teal-700 font-bold">Phase 2 Flow</span>
            </div>
          </div>
        </div>

        {/* Citation Titles & Side-by-Side Comparison Browser */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center space-x-2">
                <Columns2 className="w-4 h-4 text-teal-700" />
                <h3 className="font-bold text-sm text-slate-900">
                  Citation Titles &amp; Duplicate Comparison (
                  {selectedTitlesArea === 'all'
                    ? 'Total Pre-Dedup'
                    : selectedTitlesArea === 'duplicates'
                    ? 'Duplicate Citations'
                    : 'Unique Citations'}
                  )
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Select Duplicate Citation Titles to compare primary vs duplicate metadata side-by-side before purging.
              </p>
            </div>

            <div className="flex items-center space-x-1.5 text-xs">
              <span className="text-[11px] font-semibold text-slate-400 mr-1">Download view:</span>
              {(['csv', 'ris', 'nbib', 'bib'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() =>
                    handleDownload(
                      selectedTitlesArea === 'all'
                        ? 'pre_dedup'
                        : selectedTitlesArea === 'duplicates'
                        ? 'duplicates'
                        : 'unique',
                      fmt
                    )
                  }
                  className="px-2.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold rounded-lg text-[11px] cursor-pointer uppercase transition-colors"
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-1 bg-slate-100 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => {
                  setSelectedTitlesArea('duplicates');
                  setTitlesPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                  selectedTitlesArea === 'duplicates'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-rose-700 hover:bg-rose-100/50'
                }`}
              >
                <span>Duplicate Citation Titles</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    selectedTitlesArea === 'duplicates'
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {duplicateStudies.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedTitlesArea('unique');
                  setTitlesPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                  selectedTitlesArea === 'unique'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-emerald-700 hover:bg-emerald-100/50'
                }`}
              >
                <span>Unique Citation Titles</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    selectedTitlesArea === 'unique'
                      ? 'bg-white/20 text-white'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {uniqueStudies.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedTitlesArea('all');
                  setTitlesPage(1);
                }}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer flex items-center space-x-1.5 ${
                  selectedTitlesArea === 'all'
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>Total Pre-Dedup Titles</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    selectedTitlesArea === 'all'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {totalPreDedupStudies.length}
                </span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search titles, authors, DOI..."
                value={titlesSearchQuery}
                onChange={(e) => {
                  setTitlesSearchQuery(e.target.value);
                  setTitlesPage(1);
                }}
                className="text-xs pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg w-56 focus:outline-none focus:ring-1 focus:ring-teal-700"
              />
            </div>
          </div>

          <div className="space-y-3 max-h-[580px] overflow-y-auto pr-1 titles-side-scrollbar">
            {paginatedAreaStudies.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs bg-slate-50 rounded-xl">
                {titlesSearchQuery
                  ? `No titles matching "${titlesSearchQuery}" found in this area.`
                  : 'No citations in this category.'}
              </div>
            ) : (
              paginatedAreaStudies.map((study, idx) => {
                const isDup = dupIds.has(study.id) || study.isDuplicate;
                const matchPair = pairByDuplicateId.get(study.id);
                const isCompareOpen =
                  (selectedTitlesArea === 'duplicates' && Boolean(matchPair)) ||
                  expandedCompareIds.has(study.id);

                return (
                  <div
                    key={study.id || idx}
                    className={`p-4 rounded-xl border text-xs transition-all ${
                      isDup
                        ? 'bg-rose-50/40 border-rose-200 hover:border-rose-300'
                        : 'bg-slate-50/60 border-slate-200 hover:border-teal-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-slate-400">
                            #{(safeTitlesPage - 1) * DEDUP_PAGE_SIZE + idx + 1}
                          </span>
                          {isDup ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 border border-rose-200">
                              Duplicate ({matchPair ? `${matchPair.similarity}% ${matchPair.matchBasis}` : 'Removed / Flagged'})
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                              Unique Citation
                            </span>
                          )}
                          {study.databaseSource && (
                            <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-slate-200 text-slate-700">
                              {study.databaseSource}
                            </span>
                          )}
                        </div>

                        <h4 className="font-bold text-slate-900 text-xs sm:text-sm leading-snug">
                          <HighlightedText
                            text={study.title}
                            inclusionKeywords={booleanHighlight.inclusion}
                            exclusionKeywords={booleanHighlight.exclusion}
                            searchQuery={titlesSearchQuery}
                            enabled={true}
                          />
                        </h4>

                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>
                            <HighlightedText
                              text={study.authors || 'Unknown Authors'}
                              inclusionKeywords={booleanHighlight.inclusion}
                              exclusionKeywords={booleanHighlight.exclusion}
                              searchQuery={titlesSearchQuery}
                              enabled={true}
                            />
                          </span>
                          <span>&bull;</span>
                          <span>
                            <HighlightedText
                              text={study.journal || 'Journal not stated'}
                              inclusionKeywords={booleanHighlight.inclusion}
                              exclusionKeywords={booleanHighlight.exclusion}
                              searchQuery={titlesSearchQuery}
                              enabled={true}
                            />
                          </span>
                          <span>&bull;</span>
                          <span className="font-mono">{study.year || '2026'}</span>
                          {study.doi && (
                            <>
                              <span>&bull;</span>
                              <span className="font-mono text-teal-800">DOI: {study.doi}</span>
                            </>
                          )}
                        </div>
                      </div>

                      {matchPair && (
                        <button
                          type="button"
                          onClick={() => toggleCompare(study.id)}
                          className="text-[11px] font-bold text-teal-700 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 shrink-0 cursor-pointer px-2.5 py-1 rounded-lg flex items-center space-x-1 transition-colors"
                        >
                          <Columns2 className="w-3.5 h-3.5" />
                          <span>{isCompareOpen ? 'Hide Comparison' : 'Compare Side-by-Side'}</span>
                        </button>
                      )}
                    </div>

                    {isCompareOpen && matchPair && renderSideBySideComparison(matchPair)}
                  </div>
                );
              })
            )}
          </div>

          {displayedAreaStudies.length > DEDUP_PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
              <span className="font-mono text-[11px]">
                Showing {(safeTitlesPage - 1) * DEDUP_PAGE_SIZE + 1}–{Math.min(safeTitlesPage * DEDUP_PAGE_SIZE, displayedAreaStudies.length)} of {displayedAreaStudies.length} titles
              </span>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  disabled={safeTitlesPage <= 1}
                  onClick={() => setTitlesPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  Previous
                </button>
                <span className="px-2 font-mono font-bold text-slate-800">
                  Page {safeTitlesPage} / {totalTitlesPages}
                </span>
                <button
                  type="button"
                  disabled={safeTitlesPage >= totalTitlesPages}
                  onClick={() => setTitlesPage((p) => Math.min(totalTitlesPages, p + 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Similarity Threshold & Batch Purge Control */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center space-x-3 text-xs">
            <span className="font-bold text-slate-700">Title Similarity Threshold:</span>
            <input
              type="range"
              min={70}
              max={100}
              value={threshold}
              onChange={(e) => setThreshold(parseInt(e.target.value, 10))}
              className="accent-teal-700 cursor-pointer"
            />
            <span className="font-mono font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
              {threshold}% match
            </span>
          </div>

          <button
            onClick={handleRemoveDuplicates}
            disabled={duplicatePairs.length === 0}
            className="flex items-center space-x-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Remove {duplicatePairs.length} Pending Duplicate Records</span>
          </button>
        </div>

        {/* Side-by-Side Detected Pairs Review */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-800 border-b border-slate-100 pb-3">
            <span>Side-by-Side Duplicate Pair Comparison ({duplicatePairs.length})</span>
            <span className="text-slate-400 font-normal">
              Verify title, authors, journal, DOI, and abstract before purging
            </span>
          </div>

          {duplicatePairs.length === 0 ? (
            <div className="p-8 text-center text-slate-400 text-xs">
              <ShieldCheck className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
              No pending duplicate pairs detected.
              {(project.dedupRemovedCount || 0) > 0 && (
                <span className="block mt-1 font-semibold text-teal-700">
                  {project.dedupRemovedCount} duplicates already purged and recorded in PRISMA 2020.
                </span>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {paginatedPairs.map((p, i) => (
                <div key={p.id} className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="font-mono font-bold text-teal-800 text-[11px] bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                        {p.similarity}% {p.matchBasis}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Pair #{(safePairsPage - 1) * DEDUP_PAGE_SIZE + i + 1}
                      </span>
                    </div>
                  </div>
                  {renderSideBySideComparison(p)}
                </div>
              ))}

              {duplicatePairs.length > DEDUP_PAGE_SIZE && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <span className="font-mono text-[11px]">
                    Showing {(safePairsPage - 1) * DEDUP_PAGE_SIZE + 1}–{Math.min(safePairsPage * DEDUP_PAGE_SIZE, duplicatePairs.length)} of {duplicatePairs.length} pairs
                  </span>
                  <div className="flex items-center space-x-1.5">
                    <button
                      type="button"
                      disabled={safePairsPage <= 1}
                      onClick={() => setPairsPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
                    >
                      Previous
                    </button>
                    <span className="px-2 font-mono font-bold text-slate-800">
                      Page {safePairsPage} / {totalPairsPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePairsPage >= totalPairsPages}
                      onClick={() => setPairsPage((p) => Math.min(totalPairsPages, p + 1))}
                      className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
