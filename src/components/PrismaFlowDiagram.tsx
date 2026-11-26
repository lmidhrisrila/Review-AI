import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  GitFork,
  Download,
  FileText,
  Copy,
  Check,
  RotateCcw,
  Edit3,
  ArrowLeft,
  Image as ImageIcon,
  Table,
  SlidersHorizontal,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  ReviewProject,
  Study,
  ActiveTab,
  PrismaEditableData,
  PrismaNodeLabels,
  PrismaBreakdownItem,
} from '../types/review';
import { getProjectDedupStats } from '../utils/dedupUtils';
import { getBooleanHighlightKeywords } from '../utils/keywordMatcher';
import { classifyFullTextStudy } from '../utils/fullTextHelpers';
import { HighlightedText } from './HighlightedText';

interface PrismaFlowDiagramProps {
  project: ReviewProject;
  onNavigateStage?: (tab: ActiveTab) => void;
  onUpdateProject?: (project: ReviewProject) => void;
}

type PrismaBoxKey =
  | 'imported'
  | 'identified'
  | 'duplicates'
  | 'deduplication'
  | 'excludedTitle'
  | 'screening'
  | 'excludedFullText'
  | 'included';

type DataSourceMode = 'live_project' | 'custom';

const DEFAULT_PRISMA_LABELS: PrismaNodeLabels = {
  importedTitle: 'Imported studies',
  identifiedTitle: 'Records identified',
  duplicatesTitle: 'Duplicates removed',
  afterDedupTitle: 'Records after deduplication',
  excludedTitleHeader: 'Excluded by title or abstract',
  afterScreeningTitle: 'Records after screening',
  excludedFullTextHeader: 'Excluded by full text',
  includedTitle: 'Studies included',
};

const HEADER_COLOR_PRESETS = [
  { name: 'Slate Teal', hex: '#597475' },
  { name: 'Deep Teal', hex: '#0f766e' },
  { name: 'Navy', hex: '#1e3a5f' },
  { name: 'Charcoal', hex: '#334155' },
  { name: 'Indigo', hex: '#4338ca' },
  { name: 'Forest', hex: '#166534' },
];

const SAMPLE_TEMPLATE_PRESET: PrismaEditableData = {
  diagramTitle: '',
  headerColor: '#597475',
  autoCalculateTotals: true,
  importedStudies: 692,
  importedDatabaseBreakdown: [
    { reason: 'PubMed', count: 248 },
    { reason: 'Scopus', count: 214 },
    { reason: 'Web of Science', count: 142 },
    { reason: 'Embase', count: 88 },
  ],
  recordsIdentified: 692,
  duplicatesRemoved: 158,
  recordsAfterDeduplication: 534,
  excludedByTitle: 506,
  titleExclusionBreakdown: [
    { reason: 'Duplicate records', count: 8 },
    { reason: 'Full text not available', count: 1 },
    { reason: 'Low-level evidence', count: 10 },
    { reason: 'Non-clinical study', count: 70 },
    { reason: 'Not relevant subjects', count: 401 },
    { reason: 'Review', count: 9 },
    { reason: 'Secondary literature', count: 7 },
  ],
  recordsAfterScreening: 28,
  excludedByFullText: 12,
  fullTextExclusionBreakdown: [
    { reason: 'Borderline / weak relevance', count: 1 },
    { reason: 'Commercial product description only', count: 2 },
    { reason: 'Full text not available', count: 1 },
    { reason: 'Wrong process / outcome', count: 4 },
    { reason: 'Wrong study design', count: 4 },
  ],
  studiesIncluded: 15,
  labels: { ...DEFAULT_PRISMA_LABELS },
};

export type BreakdownFieldKey =
  | 'importedDatabaseBreakdown'
  | 'titleExclusionBreakdown'
  | 'fullTextExclusionBreakdown';

export function recalcTotals(data: PrismaEditableData): PrismaEditableData {
  if (!data.autoCalculateTotals) return data;
  const afterDedup = Math.max(0, data.recordsIdentified - data.duplicatesRemoved);
  const afterScreening = Math.max(0, afterDedup - data.excludedByTitle);
  const included = Math.max(0, afterScreening - data.excludedByFullText);
  return {
    ...data,
    recordsAfterDeduplication: afterDedup,
    recordsAfterScreening: afterScreening,
    studiesIncluded: included,
  };
}

export function applyBreakdownRowUpdate(
  data: PrismaEditableData,
  field: BreakdownFieldKey,
  nextList: PrismaBreakdownItem[],
  syncTotals: boolean
): PrismaEditableData {
  const nextData: PrismaEditableData = {
    ...data,
    [field]: nextList,
  };
  if (!syncTotals) return nextData;

  const sum = nextList.reduce((acc, item) => acc + (Number(item.count) || 0), 0);
  if (field === 'importedDatabaseBreakdown') {
    nextData.importedStudies = sum;
    nextData.recordsIdentified = sum;
  } else if (field === 'titleExclusionBreakdown') {
    nextData.excludedByTitle = sum;
  } else if (field === 'fullTextExclusionBreakdown') {
    nextData.excludedByFullText = sum;
  }

  return recalcTotals(nextData);
}

function truncateSvgText(text: string, maxChars: number): string {
  const clean = (text || '').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1)}…`;
}

export function normalizeExclusionCategory(
  rawReason: string | undefined,
  stage: 'title' | 'fulltext',
  exclusionCode?: string
): string {
  const raw = (rawReason || '').trim();
  if (!raw && !exclusionCode) {
    return stage === 'title' ? 'Wrong topic / concept' : 'Other protocol reason';
  }
  if (/^no (title\/abstract|full-text) exclusions yet$/i.test(raw)) {
    return raw;
  }

  // Strip AI prefixes and bracketed TA/FT codes
  const cleaned = raw
    .replace(/^Whole-PDF AI EXCLUDED\s*(?:\[[^\]]+\])?[:\s-]*/i, '')
    .replace(/^\[?(?:TA\d+|FT\d+)\]?[:\s-]*/i, '')
    .trim();

  // Extract base label before em-dash / en-dash / spaced hyphen detail
  const basePart = cleaned.split(/\s*[—–]\s*|\s+-\s+/)[0].trim();
  const checkTarget = (basePart || cleaned).toLowerCase();
  const fullLower = cleaned.toLowerCase();

  // Check explicit unavailable full-text first
  if (
    exclusionCode === 'FT09' ||
    /full\s*text.*(unavailable|not available|missing|cannot retrieve|awaiting retrieval)|pending\s*full[\s-]*text/i.test(
      fullLower
    )
  ) {
    return 'Full text not available';
  }

  if (stage === 'title') {
    if (/wrong\s*publication\s*type|publication\s*type|wrong\s*language/i.test(checkTarget)) {
      return 'Wrong publication type / language';
    }
    if (/wrong\s*study\s*design|study\s*design|ineligible\s*design/i.test(checkTarget)) {
      return 'Wrong study design';
    }
    if (/wrong\s*population|wrong\s*subject|population\s*\/?\s*subject/i.test(checkTarget)) {
      return 'Wrong population / subject';
    }
    if (/outside\s*date\s*range|date\s*range\s*\/\s*duplicate/i.test(checkTarget)) {
      return 'Outside date range / duplicate';
    }
    if (/wrong\s*topic|wrong\s*concept|topic\s*\/\s*concept/i.test(checkTarget)) {
      return 'Wrong topic / concept';
    }

    if (exclusionCode === 'TA02') return 'Wrong population / subject';
    if (exclusionCode === 'TA03') return 'Wrong study design';
    if (exclusionCode === 'TA04') return 'Wrong publication type / language';
    if (exclusionCode === 'TA05') return 'Outside date range / duplicate';
    if (exclusionCode === 'TA01') return 'Wrong topic / concept';

    if (
      /matched\s*exclusion\s*keyword|missing\s*required|missing\s*group|matched\s*only\s*group|boolean.*not\s*met|no\s*inclusion\s*keyword|title\s*&\s*abstract\s*outside|outside.*topic|outside.*scope/i.test(
        fullLower
      )
    ) {
      return 'Wrong topic / concept';
    }
  } else {
    if (/wrong\s*population|population\s*\/?\s*subject/i.test(checkTarget)) {
      return 'Wrong population / subject';
    }
    if (/wrong\s*concept|wrong\s*topic|topic\s*\/\s*concept/i.test(checkTarget)) {
      return 'Wrong concept';
    }
    if (/wrong\s*context/i.test(checkTarget)) {
      return 'Wrong context';
    }
    if (/wrong\s*study\s*design/i.test(checkTarget)) {
      return 'Wrong study design';
    }
    if (/wrong\s*publication\s*type/i.test(checkTarget)) {
      return 'Wrong publication type';
    }
    if (/wrong\s*outcome|outcome\s*\/?\s*information/i.test(checkTarget)) {
      return 'Wrong outcome / information';
    }
    if (/outside\s*date/i.test(checkTarget)) {
      return 'Outside date range';
    }
    if (/wrong\s*language/i.test(checkTarget)) {
      return 'Wrong language';
    }
    if (/duplicate\s*publication/i.test(checkTarget)) {
      return 'Duplicate publication';
    }
    if (/other\s*protocol/i.test(checkTarget)) {
      return 'Other protocol reason';
    }

    if (exclusionCode === 'FT01') return 'Wrong population / subject';
    if (exclusionCode === 'FT02') return 'Wrong concept';
    if (exclusionCode === 'FT03') return 'Wrong context';
    if (exclusionCode === 'FT04') return 'Wrong study design';
    if (exclusionCode === 'FT05') return 'Wrong publication type';
    if (exclusionCode === 'FT06') return 'Wrong outcome / information';
    if (exclusionCode === 'FT07') return 'Outside date range';
    if (exclusionCode === 'FT08') return 'Wrong language';
    if (exclusionCode === 'FT10') return 'Duplicate publication';
    if (exclusionCode === 'FT11') return 'Other protocol reason';

    if (
      /matched\s*exclusion\s*keyword|missing\s*required|missing\s*group|matched\s*only\s*group/i.test(
        fullLower
      )
    ) {
      return 'Wrong concept';
    }
  }

  return basePart || (stage === 'title' ? 'Wrong topic / concept' : 'Other protocol reason');
}

export function consolidateBreakdownItems(
  items: PrismaBreakdownItem[] | undefined,
  stage: 'title' | 'fulltext'
): PrismaBreakdownItem[] {
  if (!items || items.length === 0) return [];
  const mergedMap = new Map<string, { reason: string; count: number }>();
  items.forEach((item) => {
    const label = normalizeExclusionCategory(item.reason, stage);
    const key = label.toLowerCase();
    const existing = mergedMap.get(key);
    const cnt = Number(item.count) || 0;
    if (existing) {
      existing.count += cnt;
    } else {
      mergedMap.set(key, { reason: label, count: cnt });
    }
  });
  return Array.from(mergedMap.values()).sort((a, b) => b.count - a.count);
}

export function computeLivePrismaData(project: ReviewProject): PrismaEditableData {
  const dedupStats = getProjectDedupStats(project);
  const studies = dedupStats.uniqueStudies;
  const duplicates = dedupStats.totalDeduplicationCount;
  const imported = dedupStats.preDedupTotal;
  const identified = imported;
  const afterDedup = dedupStats.uniqueCount;

  // Database-wise breakdown for Box 1 (Imported studies): combine active records + purged duplicate counts
  const dbCountMap: Record<string, number> = {};
  project.studies.forEach((s) => {
    const dbName = (s.databaseSource || '').trim() || 'Other / Imported';
    dbCountMap[dbName] = (dbCountMap[dbName] || 0) + 1;
  });
  let sumPurgedTracked = 0;
  if (project.purgedDatabaseCounts) {
    Object.entries(project.purgedDatabaseCounts).forEach(([db, cnt]) => {
      const n = Number(cnt) || 0;
      if (n > 0) {
        const dbName = db.trim() || 'Other / Imported';
        dbCountMap[dbName] = (dbCountMap[dbName] || 0) + n;
        sumPurgedTracked += n;
      }
    });
  }
  const untrackedRemoved = Math.max(0, dedupStats.removedDuplicateCount - sumPurgedTracked);
  if (untrackedRemoved > 0) {
    dbCountMap['Purged Duplicates'] = (dbCountMap['Purged Duplicates'] || 0) + untrackedRemoved;
  }

  const importedDatabaseBreakdown: PrismaBreakdownItem[] =
    Object.keys(dbCountMap).length > 0
      ? Object.entries(dbCountMap)
          .sort((a, b) => b[1] - a[1])
          .map(([reason, count]) => ({ reason: reason.slice(0, 38), count }))
      : [{ reason: 'No imported studies yet', count: 0 }];

  const excludedTitleStudies = studies.filter((s) => s.screeningStatus === 'EXCLUDED');
  const titleBreakdownMap = new Map<string, { reason: string; count: number }>();
  excludedTitleStudies.forEach((s) => {
    const category = normalizeExclusionCategory(
      s.screeningReason,
      'title',
      s.aiScreening?.exclusionCode
    );
    const key = category.toLowerCase();
    const existing = titleBreakdownMap.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      titleBreakdownMap.set(key, { reason: category, count: 1 });
    }
  });

  const titleBreakdown: PrismaBreakdownItem[] =
    titleBreakdownMap.size > 0
      ? Array.from(titleBreakdownMap.values()).sort((a, b) => b.count - a.count)
      : [{ reason: 'No title/abstract exclusions yet', count: 0 }];

  const excludedTitleCount = excludedTitleStudies.length;
  const afterScreeningStudies = studies.filter((s) => s.screeningStatus === 'INCLUDED');
  const afterScreening = afterScreeningStudies.length;

  const ftBreakdownMap = new Map<string, { reason: string; count: number }>();
  let excludedFtCount = 0;
  let includedCount = 0;

  afterScreeningStudies.forEach((s) => {
    const classified = classifyFullTextStudy(s);
    if (classified.category === 'INCLUDED') {
      includedCount += 1;
    } else {
      excludedFtCount += 1;
      const category = normalizeExclusionCategory(
        classified.reason,
        'fulltext',
        classified.category === 'EXCLUDED_UNAVAILABLE'
          ? 'FT09'
          : s.fullTextExclusionCode || s.fullTextAiScreening?.exclusionCode
      );
      const key = category.toLowerCase();
      const existing = ftBreakdownMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        ftBreakdownMap.set(key, { reason: category, count: 1 });
      }
    }
  });

  const fullTextBreakdown: PrismaBreakdownItem[] =
    ftBreakdownMap.size > 0
      ? Array.from(ftBreakdownMap.values()).sort((a, b) => b.count - a.count)
      : [{ reason: 'No full-text exclusions yet', count: 0 }];

  return {
    diagramTitle: '',
    headerColor: '#597475',
    autoCalculateTotals: true,
    importedStudies: imported,
    importedDatabaseBreakdown,
    recordsIdentified: identified,
    duplicatesRemoved: duplicates,
    recordsAfterDeduplication: afterDedup,
    excludedByTitle: excludedTitleCount,
    titleExclusionBreakdown: titleBreakdown,
    recordsAfterScreening: afterScreening,
    excludedByFullText: excludedFtCount,
    fullTextExclusionBreakdown: fullTextBreakdown,
    studiesIncluded: includedCount,
    labels: { ...DEFAULT_PRISMA_LABELS },
  };
}

export const PrismaFlowDiagram: React.FC<PrismaFlowDiagramProps> = ({
  project,
  onNavigateStage,
  onUpdateProject,
}) => {
  const booleanHighlight = useMemo(() => getBooleanHighlightKeywords(project), [project]);
  // Dynamic live data computed from current project studies
  const liveData: PrismaEditableData = useMemo(() => computeLivePrismaData(project), [project]);

  const [dataMode, setDataMode] = useState<DataSourceMode>(() => (project.prismaConfig ? 'custom' : 'live_project'));
  const [customData, setCustomData] = useState<PrismaEditableData>(() =>
    project.prismaConfig
      ? {
          ...liveData,
          ...project.prismaConfig,
          importedDatabaseBreakdown:
            project.prismaConfig.importedDatabaseBreakdown && project.prismaConfig.importedDatabaseBreakdown.length > 0
              ? project.prismaConfig.importedDatabaseBreakdown
              : liveData.importedDatabaseBreakdown,
          titleExclusionBreakdown:
            project.prismaConfig.titleExclusionBreakdown && project.prismaConfig.titleExclusionBreakdown.length > 0
              ? consolidateBreakdownItems(project.prismaConfig.titleExclusionBreakdown, 'title')
              : liveData.titleExclusionBreakdown,
          fullTextExclusionBreakdown:
            project.prismaConfig.fullTextExclusionBreakdown && project.prismaConfig.fullTextExclusionBreakdown.length > 0
              ? consolidateBreakdownItems(project.prismaConfig.fullTextExclusionBreakdown, 'fulltext')
              : liveData.fullTextExclusionBreakdown,
          labels: { ...DEFAULT_PRISMA_LABELS, ...(project.prismaConfig.labels || {}) },
        }
      : liveData
  );
  const [isEditingCustom, setIsEditingCustom] = useState(false);
  const [activeEditorBox, setActiveEditorBox] = useState<PrismaBoxKey | null>(null);
  const [copiedToast, setCopiedToast] = useState(false);
  const [selectedBoxModal, setSelectedBoxModal] = useState<PrismaBoxKey | null>(null);

  const editorSectionRefs = useRef<Partial<Record<PrismaBoxKey, HTMLDivElement | null>>>({});

  // Sync local editable state when switching projects
  useEffect(() => {
    if (project.prismaConfig) {
      setCustomData({
        ...liveData,
        ...project.prismaConfig,
        importedDatabaseBreakdown:
          project.prismaConfig.importedDatabaseBreakdown && project.prismaConfig.importedDatabaseBreakdown.length > 0
            ? project.prismaConfig.importedDatabaseBreakdown
            : liveData.importedDatabaseBreakdown,
        titleExclusionBreakdown:
          project.prismaConfig.titleExclusionBreakdown && project.prismaConfig.titleExclusionBreakdown.length > 0
            ? consolidateBreakdownItems(project.prismaConfig.titleExclusionBreakdown, 'title')
            : liveData.titleExclusionBreakdown,
        fullTextExclusionBreakdown:
          project.prismaConfig.fullTextExclusionBreakdown && project.prismaConfig.fullTextExclusionBreakdown.length > 0
            ? consolidateBreakdownItems(project.prismaConfig.fullTextExclusionBreakdown, 'fulltext')
            : liveData.fullTextExclusionBreakdown,
        labels: { ...DEFAULT_PRISMA_LABELS, ...(project.prismaConfig.labels || {}) },
      });
      setDataMode('custom');
    } else {
      setCustomData(liveData);
      setDataMode('live_project');
    }
    setIsEditingCustom(false);
    setActiveEditorBox(null);
  }, [project.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const persistPrismaConfig = (next: PrismaEditableData) => {
    setCustomData(next);
    if (onUpdateProject) {
      onUpdateProject({
        ...project,
        prismaConfig: next,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const updateCustomData = (updater: (prev: PrismaEditableData) => PrismaEditableData, applyAutoCalc = true) => {
    const rawNext = updater(customData);
    const next = applyAutoCalc ? recalcTotals(rawNext) : rawNext;
    persistPrismaConfig(next);
  };

  const handleEnterEditMode = () => {
    if (!project.prismaConfig && dataMode === 'live_project') {
      persistPrismaConfig(liveData);
    }
    setDataMode('custom');
    setIsEditingCustom(true);
  };

  const handleSyncFromLive = () => {
    const synced: PrismaEditableData = {
      ...liveData,
      diagramTitle: customData.diagramTitle,
      headerColor: customData.headerColor || '#597475',
      autoCalculateTotals: customData.autoCalculateTotals ?? true,
      labels: customData.labels || { ...DEFAULT_PRISMA_LABELS },
    };
    persistPrismaConfig(synced);
  };

  const handleLoadSamplePreset = () => {
    persistPrismaConfig({
      ...SAMPLE_TEMPLATE_PRESET,
      headerColor: customData.headerColor || '#597475',
      labels: { ...DEFAULT_PRISMA_LABELS },
    });
  };

  const activeData: PrismaEditableData = useMemo(() => {
    return dataMode === 'custom' ? customData : liveData;
  }, [dataMode, customData, liveData]);

  const headerColor = activeData.headerColor || '#597475';

  // Dynamic SVG geometry preventing overlap/clipping for any number of exclusion breakdown rows
  const layout = useMemo(() => {
    const hasTitle = Boolean(activeData.diagramTitle && activeData.diagramTitle.trim().length > 0);
    const topY = hasTitle ? 48 : 14;

    const boxW = 220;
    const rightBoxW = 264;
    const boxH = 72; // 34 header + 38 body

    const importedItems =
      activeData.importedDatabaseBreakdown && activeData.importedDatabaseBreakdown.length > 0
        ? activeData.importedDatabaseBreakdown
        : [{ reason: 'All Databases', count: activeData.importedStudies }];
    const importedHeaderH = 34;
    const importedBodyH = Math.max(62, 46 + importedItems.length * 19);
    const importedY = topY;
    const importedBottomY = importedY + 30 + importedBodyH;

    const identifiedY = importedBottomY + 42;
    const duplicatesY = identifiedY + 74;
    const dedupY = identifiedY + 180;

    const titleRows = Math.max(1, activeData.titleExclusionBreakdown.length);
    const excludedTitleHeaderH = 34;
    const excludedTitleBodyH = Math.max(92, 46 + titleRows * 22 + 12);
    const excludedTitleY = dedupY + 38;
    const excludedTitleBottom = excludedTitleY + excludedTitleHeaderH + excludedTitleBodyH;

    const screeningY = Math.max(dedupY + 260, excludedTitleBottom + 28);

    const ftRows = Math.max(1, activeData.fullTextExclusionBreakdown.length);
    const excludedFtHeaderH = 34;
    const excludedFtBodyH = Math.max(92, 46 + ftRows * 22 + 12);
    const excludedFtY = screeningY + 56;
    const excludedFtBottom = excludedFtY + excludedFtHeaderH + excludedFtBodyH;

    const includedY = Math.max(screeningY + 216, excludedFtBottom + 28);
    const svgHeight = includedY + boxH + 22;

    return {
      hasTitle,
      boxW,
      rightBoxW,
      boxH,
      importedY,
      importedHeaderH,
      importedBodyH,
      importedBottomY,
      importedItems,
      identifiedY,
      duplicatesY,
      dedupY,
      excludedTitleY,
      excludedTitleHeaderH,
      excludedTitleBodyH,
      screeningY,
      excludedFtY,
      excludedFtHeaderH,
      excludedFtBodyH,
      includedY,
      svgHeight,
    };
  }, [activeData]);

  // Accurate study list per clicked PRISMA box
  const modalBoxStudies: Study[] = useMemo(() => {
    if (!selectedBoxModal) return [];
    const dedupStats = getProjectDedupStats(project);
    const unique = dedupStats.uniqueStudies;
    switch (selectedBoxModal) {
      case 'imported':
      case 'identified':
        return project.studies;
      case 'duplicates':
        return project.studies.filter((s) => s.isDuplicate);
      case 'deduplication':
        return unique;
      case 'excludedTitle':
        return unique.filter((s) => s.screeningStatus === 'EXCLUDED');
      case 'screening':
        return unique.filter((s) => s.screeningStatus === 'INCLUDED');
      case 'excludedFullText':
        return unique.filter(
          (s) => s.screeningStatus === 'INCLUDED' && classifyFullTextStudy(s).category !== 'INCLUDED'
        );
      case 'included':
        return unique.filter(
          (s) => s.screeningStatus === 'INCLUDED' && classifyFullTextStudy(s).category === 'INCLUDED'
        );
      default:
        return [];
    }
  }, [selectedBoxModal, project]);

  const handleSvgBoxClick = (boxKey: PrismaBoxKey) => {
    if (isEditingCustom && dataMode === 'custom') {
      setActiveEditorBox(boxKey);
      const el = editorSectionRefs.current[boxKey];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    } else {
      setSelectedBoxModal(boxKey);
    }
  };

  // Copy PRISMA summary table to clipboard
  const handleCopySummary = () => {
    const L = activeData.labels;
    const dbBreakdown = activeData.importedDatabaseBreakdown || [];
    const summary = [
      activeData.diagramTitle ? `${activeData.diagramTitle} — PRISMA 2020 FLOW DIAGRAM` : `PRISMA 2020 FLOW DIAGRAM SUMMARY`,
      `Project: ${project.title}`,
      `1. ${L.importedTitle}: Total n = ${activeData.importedStudies}`,
      ...dbBreakdown.map((b) => `   - ${b.reason}: n = ${b.count}`),
      `2. ${L.identifiedTitle}: n = ${activeData.recordsIdentified}`,
      `3. ${L.duplicatesTitle}: n = ${activeData.duplicatesRemoved}`,
      `4. ${L.afterDedupTitle}: n = ${activeData.recordsAfterDeduplication}`,
      `5. ${L.excludedTitleHeader}: n = ${activeData.excludedByTitle}`,
      `   Breakdown:`,
      ...activeData.titleExclusionBreakdown.map((b) => `   - ${b.reason}: n = ${b.count}`),
      `6. ${L.afterScreeningTitle}: n = ${activeData.recordsAfterScreening}`,
      `7. ${L.excludedFullTextHeader}: n = ${activeData.excludedByFullText}`,
      `   Breakdown:`,
      ...activeData.fullTextExclusionBreakdown.map((b) => `   - ${b.reason}: n = ${b.count}`),
      `8. ${L.includedTitle}: n = ${activeData.studiesIncluded}`,
    ].join('\n');

    navigator.clipboard.writeText(summary);
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2500);
  };

  const getCleanSvgString = (): string | null => {
    const svgElement = document.getElementById('prisma-flow-svg-canvas');
    if (!svgElement) return null;
    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(svgElement);
    if (!source.match(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)) {
      source = source.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    return source;
  };

  // Export Vector SVG
  const handleExportSvg = () => {
    const source = getCleanSvgString();
    if (!source) return;
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.slice(0, 30).replace(/[^a-zA-Z0-9]/g, '_')}_PRISMA_2020.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Export High-Resolution PNG
  const handleExportPng = () => {
    const source = getCleanSvgString();
    if (!source) return;
    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = 760 * scale;
      canvas.height = layout.svgHeight * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((pngBlob) => {
          if (!pngBlob) return;
          const pngUrl = URL.createObjectURL(pngBlob);
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `${project.title.slice(0, 30).replace(/[^a-zA-Z0-9]/g, '_')}_PRISMA_2020.png`;
          a.click();
          URL.revokeObjectURL(pngUrl);
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  // Export CSV Table
  const handleExportCsv = () => {
    const L = activeData.labels;
    const dbBreakdown = activeData.importedDatabaseBreakdown || [];
    const rows = [
      ['PRISMA 2020 Phase', 'Category / Item', 'Number of Records (n)'],
      ['Identification', `${L.importedTitle} (Total)`, activeData.importedStudies],
      ...dbBreakdown.map((b) => ['Identification (Database)', b.reason, b.count]),
      ['Identification', L.identifiedTitle, activeData.recordsIdentified],
      ['Deduplication', L.duplicatesTitle, activeData.duplicatesRemoved],
      ['Screening', L.afterDedupTitle, activeData.recordsAfterDeduplication],
      ['Screening', `${L.excludedTitleHeader} (Total)`, activeData.excludedByTitle],
      ...activeData.titleExclusionBreakdown.map((b) => ['Screening Exclusion Reason', b.reason, b.count]),
      ['Eligibility', L.afterScreeningTitle, activeData.recordsAfterScreening],
      ['Eligibility', `${L.excludedFullTextHeader} (Total)`, activeData.excludedByFullText],
      ...activeData.fullTextExclusionBreakdown.map((b) => ['Full-Text Exclusion Reason', b.reason, b.count]),
      ['Included', L.includedTitle, activeData.studiesIncluded],
    ];

    const csvContent = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.slice(0, 30).replace(/[^a-zA-Z0-9]/g, '_')}_PRISMA_Table.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Helper to update breakdown items cleanly and auto-sync totals on count edits or deletions
  const updateBreakdownRow = (
    field: BreakdownFieldKey,
    index: number,
    patch: Partial<PrismaBreakdownItem>
  ) => {
    const shouldSyncTotals = patch.count !== undefined;
    updateCustomData((prev) => {
      const currentList = prev[field] || [];
      const nextList = currentList.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
      return applyBreakdownRowUpdate(prev, field, nextList, shouldSyncTotals);
    }, false);
  };

  const addBreakdownRow = (field: BreakdownFieldKey) => {
    const defaultLabel = field === 'importedDatabaseBreakdown' ? 'New Database' : 'New exclusion reason';
    updateCustomData((prev) => ({
      ...prev,
      [field]: [...(prev[field] || []), { reason: defaultLabel, count: 0 }],
    }), false);
  };

  const removeBreakdownRow = (field: BreakdownFieldKey, index: number) => {
    updateCustomData((prev) => {
      const nextList = (prev[field] || []).filter((_, idx) => idx !== index);
      return applyBreakdownRowUpdate(prev, field, nextList, true);
    }, false);
  };

  const handleDeleteStudyFromModal = (studyId: string) => {
    if (!onUpdateProject) return;
    const nextStudies = project.studies.filter((st) => st.id !== studyId);
    const updatedProject: ReviewProject = {
      ...project,
      studies: nextStudies,
      updatedAt: new Date().toISOString(),
    };
    if (project.prismaConfig) {
      const syncedLive = computeLivePrismaData(updatedProject);
      const nextCustom: PrismaEditableData = {
        ...syncedLive,
        diagramTitle: customData.diagramTitle,
        headerColor: customData.headerColor || '#597475',
        autoCalculateTotals: customData.autoCalculateTotals ?? true,
        labels: customData.labels || { ...DEFAULT_PRISMA_LABELS },
      };
      setCustomData(nextCustom);
      onUpdateProject({
        ...updatedProject,
        prismaConfig: nextCustom,
      });
    } else {
      onUpdateProject(updatedProject);
    }
  };

  const moveBreakdownRow = (field: BreakdownFieldKey, index: number, dir: -1 | 1) => {
    updateCustomData((prev) => {
      const arr = [...(prev[field] || [])];
      const target = index + dir;
      if (target < 0 || target >= arr.length) return prev;
      [arr[index], arr[target]] = [arr[target], arr[index]];
      return { ...prev, [field]: arr };
    }, false);
  };

  const sumBreakdownToTotal = (
    field: BreakdownFieldKey,
    totalField: 'importedStudies' | 'excludedByTitle' | 'excludedByFullText'
  ) => {
    updateCustomData((prev) => {
      const sum = (prev[field] || []).reduce((acc, item) => acc + (Number(item.count) || 0), 0);
      if (totalField === 'importedStudies') {
        return { ...prev, importedStudies: sum, recordsIdentified: sum };
      }
      return { ...prev, [totalField]: sum };
    });
  };

  const renderSimpleBox = (
    boxKey: PrismaBoxKey,
    x: number,
    y: number,
    w: number,
    title: string,
    count: number
  ) => {
    const cx = x + w / 2;
    const isSelectedForEdit = isEditingCustom && dataMode === 'custom' && activeEditorBox === boxKey;
    return (
      <g className="cursor-pointer group" onClick={() => handleSvgBoxClick(boxKey)}>
        {isSelectedForEdit && (
          <rect
            x={x - 4}
            y={y - 4}
            width={w + 8}
            height={80}
            rx="14"
            fill="none"
            stroke="#0f766e"
            strokeWidth="2.5"
            strokeDasharray="5 3"
          />
        )}
        <rect x={x} y={y} width={w} height="34" rx="12" fill={headerColor} />
        <rect x={x} y={y + 30} width={w} height="38" rx="12" fill="#e9eef0" />
        <rect x={x} y={y + 22} width={w} height="16" fill="#e9eef0" />
        <rect x={x} y={y + 20} width={w} height="6" fill={headerColor} />
        <text
          x={cx}
          y={y + 22}
          textAnchor="middle"
          fill="#ffffff"
          fontWeight="bold"
          fontSize="12.5"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {truncateSvgText(title, 28)}
        </text>
        <text
          x={cx}
          y={y + 54}
          textAnchor="middle"
          fill="#1f2937"
          fontWeight="600"
          fontSize="13"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          (n = {count})
        </text>
      </g>
    );
  };

  const renderBreakdownBox = (
    boxKey: PrismaBoxKey,
    x: number,
    y: number,
    w: number,
    headerH: number,
    bodyH: number,
    title: string,
    totalCount: number,
    items: PrismaBreakdownItem[]
  ) => {
    const cx = x + w / 2;
    const isSelectedForEdit = isEditingCustom && dataMode === 'custom' && activeEditorBox === boxKey;
    return (
      <g className="cursor-pointer group" onClick={() => handleSvgBoxClick(boxKey)}>
        {isSelectedForEdit && (
          <rect
            x={x - 4}
            y={y - 4}
            width={w + 8}
            height={headerH + bodyH + 4}
            rx="14"
            fill="none"
            stroke="#0f766e"
            strokeWidth="2.5"
            strokeDasharray="5 3"
          />
        )}
        <rect x={x} y={y} width={w} height={headerH} rx="12" fill={headerColor} />
        <rect x={x} y={y + 30} width={w} height={bodyH} rx="12" fill="#e9eef0" />
        <rect x={x} y={y + 22} width={w} height="16" fill="#e9eef0" />
        <rect x={x} y={y + 20} width={w} height="6" fill={headerColor} />

        <text
          x={cx}
          y={y + 22}
          textAnchor="middle"
          fill="#ffffff"
          fontWeight="bold"
          fontSize="12.5"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {truncateSvgText(title, 30)}
        </text>

        <text
          x={cx}
          y={y + 54}
          textAnchor="middle"
          fill="#1f2937"
          fontWeight="600"
          fontSize="13"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          (n = {totalCount})
        </text>

        {items.map((item, idx) => {
          const rowY = y + 78 + idx * 22;
          return (
            <g key={idx}>
              <title>{`${item.reason}: ${item.count}`}</title>
              <text
                x={x + 14}
                y={rowY}
                fill="#334155"
                fontSize="11"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {truncateSvgText(item.reason, 35)}
              </text>
              <text
                x={x + w - 14}
                y={rowY}
                textAnchor="end"
                fill="#0f172a"
                fontWeight="600"
                fontSize="11"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {item.count}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  const renderImportedBreakdownBox = (
    x: number,
    y: number,
    w: number,
    headerH: number,
    bodyH: number,
    title: string,
    totalCount: number,
    items: PrismaBreakdownItem[]
  ) => {
    const cx = x + w / 2;
    const isSelectedForEdit = isEditingCustom && dataMode === 'custom' && activeEditorBox === 'imported';
    const lineY = y + 43 + items.length * 19;
    const totalY = lineY + 17;

    return (
      <g className="cursor-pointer group" onClick={() => handleSvgBoxClick('imported')}>
        {isSelectedForEdit && (
          <rect
            x={x - 4}
            y={y - 4}
            width={w + 8}
            height={30 + bodyH + 8}
            rx="14"
            fill="none"
            stroke="#0f766e"
            strokeWidth="2.5"
            strokeDasharray="5 3"
          />
        )}
        <rect x={x} y={y} width={w} height={headerH} rx="12" fill={headerColor} />
        <rect x={x} y={y + 30} width={w} height={bodyH} rx="12" fill="#e9eef0" />
        <rect x={x} y={y + 22} width={w} height="16" fill="#e9eef0" />
        <rect x={x} y={y + 20} width={w} height="6" fill={headerColor} />

        <text
          x={cx}
          y={y + 22}
          textAnchor="middle"
          fill="#ffffff"
          fontWeight="bold"
          fontSize="12.5"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {truncateSvgText(title, 28)}
        </text>

        {items.map((item, idx) => {
          const rowY = y + 53 + idx * 19;
          return (
            <g key={idx}>
              <title>{`${item.reason}: ${item.count}`}</title>
              <text
                x={x + 14}
                y={rowY}
                fill="#334155"
                fontSize="11"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {truncateSvgText(item.reason, 22)}
              </text>
              <text
                x={x + w - 14}
                y={rowY}
                textAnchor="end"
                fill="#0f172a"
                fontWeight="600"
                fontSize="11"
                fontFamily="system-ui, -apple-system, sans-serif"
              >
                {item.count}
              </text>
            </g>
          );
        })}

        <line x1={x + 12} y1={lineY} x2={x + w - 12} y2={lineY} stroke="#cbd5e1" strokeWidth="1" />

        <text
          x={x + 14}
          y={totalY}
          fill="#0f172a"
          fontWeight="700"
          fontSize="12"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          Total
        </text>
        <text
          x={x + w - 14}
          y={totalY}
          textAnchor="end"
          fill="#0f172a"
          fontWeight="700"
          fontSize="12"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          (n = {totalCount})
        </text>
      </g>
    );
  };

  const editorBoxClass = (key: PrismaBoxKey) =>
    `p-3.5 rounded-xl border transition-all space-y-2.5 ${
      activeEditorBox === key
        ? 'border-teal-600 bg-teal-50/40 ring-2 ring-teal-500/20'
        : 'border-slate-200 bg-slate-50/60'
    }`;

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 bg-slate-50 titles-side-scrollbar">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Top Header Card */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-teal-800">
              <GitFork className="w-4 h-4 text-[#597475]" />
              <span>Cochrane PRISMA Phase 7: Study Flow</span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              PRISMA 2020 Flow Diagram
            </h1>
            <p className="text-xs text-slate-600 font-sans max-w-2xl">
              Editable PRISMA 2020 flow chart showing identification, deduplication, title/abstract screening, full-text exclusions with itemized reasons, and included studies.
            </p>
          </div>

          {/* Export Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleCopySummary}
              className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Copy PRISMA numbers summary to clipboard"
            >
              {copiedToast ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-600" />}
              <span>{copiedToast ? 'Copied!' : 'Copy Summary'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Export CSV of all PRISMA items and exclusion reasons"
            >
              <Table className="w-3.5 h-3.5 text-slate-600" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handleExportPng}
              className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Download high-resolution PNG image"
            >
              <ImageIcon className="w-3.5 h-3.5 text-slate-600" />
              <span>Download PNG</span>
            </button>

            <button
              type="button"
              onClick={handleExportSvg}
              className="flex items-center space-x-1.5 px-3.5 py-2 bg-[#597475] hover:bg-[#486162] text-white rounded-xl font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Download Vector SVG"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download SVG</span>
            </button>
          </div>
        </div>

        {/* Mode & Editor Toggle Bar */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
              Data Source:
            </span>
            <button
              type="button"
              onClick={() => {
                setDataMode('live_project');
                setIsEditingCustom(false);
              }}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                dataMode === 'live_project'
                  ? 'bg-[#597475] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Live Project Data ({project.studies.length} studies)
            </button>
            <button
              type="button"
              onClick={handleEnterEditMode}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                dataMode === 'custom'
                  ? 'bg-[#597475] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Editable PRISMA Chart</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {dataMode === 'custom' ? (
              <button
                type="button"
                onClick={() => setIsEditingCustom((v) => !v)}
                className={`flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isEditingCustom
                    ? 'bg-slate-900 text-white hover:bg-slate-800'
                    : 'bg-teal-50 text-teal-900 border border-teal-300 hover:bg-teal-100'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{isEditingCustom ? 'Done Editing' : 'Open Editor Panel'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleEnterEditMode}
                className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg font-bold bg-teal-50 text-teal-900 border border-teal-300 hover:bg-teal-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Flow Chart</span>
              </button>
            )}
            <span className="text-slate-500 text-[11px] hidden sm:inline">
              {isEditingCustom && dataMode === 'custom'
                ? 'Click any box on the chart to jump to its editor'
                : 'Click any box to inspect studies'}
            </span>
          </div>
        </div>

        {/* Main Workspace: Side-by-Side Live Editor + Diagram when Editing, or Full-Width Diagram */}
        <div className={isEditingCustom && dataMode === 'custom' ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start' : ''}>
          {/* Live PRISMA Flow Chart Editor Panel */}
          {isEditingCustom && dataMode === 'custom' && (
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col max-h-[84vh] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
                <div className="flex items-center space-x-2">
                  <SlidersHorizontal className="w-4 h-4 text-teal-700" />
                  <h3 className="text-xs font-bold text-slate-900">PRISMA Flow Chart Editor</h3>
                </div>
                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    onClick={handleSyncFromLive}
                    className="flex items-center space-x-1 px-2 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                    title="Sync counts and exclusion breakdowns from current project studies"
                  >
                    <RefreshCw className="w-3 h-3 text-teal-700" />
                    <span>Sync Live</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSamplePreset}
                    className="flex items-center space-x-1 px-2 py-1 rounded-md bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                    title="Load 692-record sample PRISMA template"
                  >
                    <RotateCcw className="w-3 h-3 text-slate-600" />
                    <span>Sample (692)</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs titles-side-scrollbar">
                {/* Diagram Settings */}
                <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Diagram Appearance &amp; Math
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Optional Chart Title (embedded in SVG/PNG export)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., PRISMA 2020 Flow Diagram — Transitional Care Review"
                      value={customData.diagramTitle || ''}
                      onChange={(e) => updateCustomData((prev) => ({ ...prev, diagramTitle: e.target.value }), false)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-xs text-slate-900 outline-none focus:ring-1 focus:ring-teal-700"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center space-x-1.5">
                      <span className="text-[11px] font-semibold text-slate-700 mr-1">Box Color:</span>
                      {HEADER_COLOR_PRESETS.map((preset) => (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() => updateCustomData((prev) => ({ ...prev, headerColor: preset.hex }), false)}
                          style={{ backgroundColor: preset.hex }}
                          className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                            headerColor.toLowerCase() === preset.hex.toLowerCase()
                              ? 'border-slate-900 scale-110'
                              : 'border-white shadow-xs'
                          }`}
                          title={preset.name}
                        />
                      ))}
                      <input
                        type="color"
                        value={headerColor}
                        onChange={(e) => updateCustomData((prev) => ({ ...prev, headerColor: e.target.value }), false)}
                        className="w-6 h-6 rounded border border-slate-300 cursor-pointer p-0 bg-transparent"
                        title="Custom header color"
                      />
                    </div>

                    <label className="flex items-center space-x-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(customData.autoCalculateTotals)}
                        onChange={(e) =>
                          updateCustomData((prev) => ({ ...prev, autoCalculateTotals: e.target.checked }), e.target.checked)
                        }
                        className="rounded text-teal-700 focus:ring-0 w-3.5 h-3.5"
                      />
                      <span>Auto-calc totals</span>
                    </label>
                  </div>
                </div>

                {/* Box 1: Imported */}
                <div
                  ref={(el) => {
                    editorSectionRefs.current.imported = el;
                  }}
                  className={editorBoxClass('imported')}
                >
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Box 1 Heading</label>
                      <input
                        type="text"
                        value={customData.labels.importedTitle}
                        onChange={(e) =>
                          updateCustomData(
                            (prev) => ({ ...prev, labels: { ...prev.labels, importedTitle: e.target.value } }),
                            false
                          )
                        }
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">n =</label>
                      <input
                        type="number"
                        min={0}
                        value={customData.importedStudies}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          updateCustomData((prev) => ({
                            ...prev,
                            importedStudies: val,
                            recordsIdentified: val,
                          }));
                        }}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>

                  {/* Database-wise counts editor */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-600">
                        Databases ({(customData.importedDatabaseBreakdown || []).length})
                      </span>
                      <button
                        type="button"
                        onClick={() => sumBreakdownToTotal('importedDatabaseBreakdown', 'importedStudies')}
                        className="text-teal-700 hover:text-teal-900 font-semibold cursor-pointer tabular-nums"
                      >
                        Sum rows ({(customData.importedDatabaseBreakdown || []).reduce((a, b) => a + (b.count || 0), 0)}) → Total
                      </button>
                    </div>
                    {(customData.importedDatabaseBreakdown || []).map((item, idx, arr) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={item.reason}
                          onChange={(e) => updateBreakdownRow('importedDatabaseBreakdown', idx, { reason: e.target.value })}
                          className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] text-slate-800"
                          placeholder="Database (e.g. PubMed, Scopus)"
                        />
                        <input
                          type="number"
                          min={0}
                          value={item.count}
                          onChange={(e) =>
                            updateBreakdownRow('importedDatabaseBreakdown', idx, {
                              count: Math.max(0, parseInt(e.target.value, 10) || 0),
                            })
                          }
                          className="w-16 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-bold text-slate-900 text-right tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveBreakdownRow('importedDatabaseBreakdown', idx, -1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === arr.length - 1}
                          onClick={() => moveBreakdownRow('importedDatabaseBreakdown', idx, 1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                          title="Move down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBreakdownRow('importedDatabaseBreakdown', idx)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove database"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addBreakdownRow('importedDatabaseBreakdown')}
                      className="flex items-center space-x-1 text-[11px] font-bold text-teal-700 hover:text-teal-900 pt-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Database Source</span>
                    </button>
                  </div>
                </div>

                {/* Box 2: Records Identified */}
                <div
                  ref={(el) => {
                    editorSectionRefs.current.identified = el;
                  }}
                  className={editorBoxClass('identified')}
                >
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Box 2 Heading</label>
                      <input
                        type="text"
                        value={customData.labels.identifiedTitle}
                        onChange={(e) =>
                          updateCustomData(
                            (prev) => ({ ...prev, labels: { ...prev.labels, identifiedTitle: e.target.value } }),
                            false
                          )
                        }
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">n =</label>
                      <input
                        type="number"
                        min={0}
                        value={customData.recordsIdentified}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          updateCustomData((prev) => ({ ...prev, recordsIdentified: val }));
                        }}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Right Box 1: Duplicates Removed */}
                <div
                  ref={(el) => {
                    editorSectionRefs.current.duplicates = el;
                  }}
                  className={editorBoxClass('duplicates')}
                >
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Duplicates Branch Heading</label>
                      <input
                        type="text"
                        value={customData.labels.duplicatesTitle}
                        onChange={(e) =>
                          updateCustomData(
                            (prev) => ({ ...prev, labels: { ...prev.labels, duplicatesTitle: e.target.value } }),
                            false
                          )
                        }
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">n =</label>
                      <input
                        type="number"
                        min={0}
                        value={customData.duplicatesRemoved}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          updateCustomData((prev) => ({ ...prev, duplicatesRemoved: val }));
                        }}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Box 3: After Deduplication */}
                <div
                  ref={(el) => {
                    editorSectionRefs.current.deduplication = el;
                  }}
                  className={editorBoxClass('deduplication')}
                >
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Box 3 Heading</label>
                      <input
                        type="text"
                        value={customData.labels.afterDedupTitle}
                        onChange={(e) =>
                          updateCustomData(
                            (prev) => ({ ...prev, labels: { ...prev.labels, afterDedupTitle: e.target.value } }),
                            false
                          )
                        }
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">n =</label>
                      <input
                        type="number"
                        min={0}
                        value={customData.recordsAfterDeduplication}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          updateCustomData(
                            (prev) => ({ ...prev, autoCalculateTotals: false, recordsAfterDeduplication: val }),
                            false
                          );
                        }}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Right Box 2: Excluded by Title or Abstract + Itemized Reasons */}
                <div
                  ref={(el) => {
                    editorSectionRefs.current.excludedTitle = el;
                  }}
                  className={editorBoxClass('excludedTitle')}
                >
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Title/Abstract Exclusions</label>
                      <input
                        type="text"
                        value={customData.labels.excludedTitleHeader}
                        onChange={(e) =>
                          updateCustomData(
                            (prev) => ({ ...prev, labels: { ...prev.labels, excludedTitleHeader: e.target.value } }),
                            false
                          )
                        }
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">n =</label>
                      <input
                        type="number"
                        min={0}
                        value={customData.excludedByTitle}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          updateCustomData((prev) => ({ ...prev, excludedByTitle: val }));
                        }}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-600">Itemized Reasons ({customData.titleExclusionBreakdown.length})</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateCustomData((prev) => ({
                              ...prev,
                              titleExclusionBreakdown: consolidateBreakdownItems(prev.titleExclusionBreakdown, 'title'),
                            }), false)
                          }
                          className="text-slate-600 hover:text-teal-800 font-semibold cursor-pointer"
                          title="Combine related reasons into one row per category"
                        >
                          Combine related
                        </button>
                        <button
                          type="button"
                          onClick={() => sumBreakdownToTotal('titleExclusionBreakdown', 'excludedByTitle')}
                          className="text-teal-700 hover:text-teal-900 font-semibold cursor-pointer tabular-nums"
                        >
                          Sum rows ({customData.titleExclusionBreakdown.reduce((a, b) => a + (b.count || 0), 0)}) → Total
                        </button>
                      </div>
                    </div>
                    {customData.titleExclusionBreakdown.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={item.reason}
                          onChange={(e) => updateBreakdownRow('titleExclusionBreakdown', idx, { reason: e.target.value })}
                          className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] text-slate-800"
                          placeholder="Exclusion reason"
                        />
                        <input
                          type="number"
                          min={0}
                          value={item.count}
                          onChange={(e) =>
                            updateBreakdownRow('titleExclusionBreakdown', idx, {
                              count: Math.max(0, parseInt(e.target.value, 10) || 0),
                            })
                          }
                          className="w-16 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-bold text-slate-900 text-right tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveBreakdownRow('titleExclusionBreakdown', idx, -1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === customData.titleExclusionBreakdown.length - 1}
                          onClick={() => moveBreakdownRow('titleExclusionBreakdown', idx, 1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                          title="Move down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBreakdownRow('titleExclusionBreakdown', idx)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove reason"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addBreakdownRow('titleExclusionBreakdown')}
                      className="flex items-center space-x-1 text-[11px] font-bold text-teal-700 hover:text-teal-900 pt-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Title/Abstract Reason</span>
                    </button>
                  </div>
                </div>

                {/* Box 4: After Screening */}
                <div
                  ref={(el) => {
                    editorSectionRefs.current.screening = el;
                  }}
                  className={editorBoxClass('screening')}
                >
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Box 4 Heading</label>
                      <input
                        type="text"
                        value={customData.labels.afterScreeningTitle}
                        onChange={(e) =>
                          updateCustomData(
                            (prev) => ({ ...prev, labels: { ...prev.labels, afterScreeningTitle: e.target.value } }),
                            false
                          )
                        }
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">n =</label>
                      <input
                        type="number"
                        min={0}
                        value={customData.recordsAfterScreening}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          updateCustomData(
                            (prev) => ({ ...prev, autoCalculateTotals: false, recordsAfterScreening: val }),
                            false
                          );
                        }}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Right Box 3: Excluded by Full Text + Itemized Reasons */}
                <div
                  ref={(el) => {
                    editorSectionRefs.current.excludedFullText = el;
                  }}
                  className={editorBoxClass('excludedFullText')}
                >
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Full-Text Exclusions</label>
                      <input
                        type="text"
                        value={customData.labels.excludedFullTextHeader}
                        onChange={(e) =>
                          updateCustomData(
                            (prev) => ({ ...prev, labels: { ...prev.labels, excludedFullTextHeader: e.target.value } }),
                            false
                          )
                        }
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">n =</label>
                      <input
                        type="number"
                        min={0}
                        value={customData.excludedByFullText}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          updateCustomData((prev) => ({ ...prev, excludedByFullText: val }));
                        }}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-slate-600">Itemized Reasons ({customData.fullTextExclusionBreakdown.length})</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            updateCustomData((prev) => ({
                              ...prev,
                              fullTextExclusionBreakdown: consolidateBreakdownItems(prev.fullTextExclusionBreakdown, 'fulltext'),
                            }), false)
                          }
                          className="text-slate-600 hover:text-teal-800 font-semibold cursor-pointer"
                          title="Combine related reasons into one row per category"
                        >
                          Combine related
                        </button>
                        <button
                          type="button"
                          onClick={() => sumBreakdownToTotal('fullTextExclusionBreakdown', 'excludedByFullText')}
                          className="text-teal-700 hover:text-teal-900 font-semibold cursor-pointer tabular-nums"
                        >
                          Sum rows ({customData.fullTextExclusionBreakdown.reduce((a, b) => a + (b.count || 0), 0)}) → Total
                        </button>
                      </div>
                    </div>
                    {customData.fullTextExclusionBreakdown.map((item, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={item.reason}
                          onChange={(e) => updateBreakdownRow('fullTextExclusionBreakdown', idx, { reason: e.target.value })}
                          className="flex-1 min-w-0 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] text-slate-800"
                          placeholder="Full-text exclusion reason"
                        />
                        <input
                          type="number"
                          min={0}
                          value={item.count}
                          onChange={(e) =>
                            updateBreakdownRow('fullTextExclusionBreakdown', idx, {
                              count: Math.max(0, parseInt(e.target.value, 10) || 0),
                            })
                          }
                          className="w-16 px-2 py-1 rounded border border-slate-300 bg-white text-[11px] font-bold text-slate-900 text-right tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveBreakdownRow('fullTextExclusionBreakdown', idx, -1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                          title="Move up"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === customData.fullTextExclusionBreakdown.length - 1}
                          onClick={() => moveBreakdownRow('fullTextExclusionBreakdown', idx, 1)}
                          className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                          title="Move down"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBreakdownRow('fullTextExclusionBreakdown', idx)}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove reason"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => addBreakdownRow('fullTextExclusionBreakdown')}
                      className="flex items-center space-x-1 text-[11px] font-bold text-teal-700 hover:text-teal-900 pt-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Full-Text Reason</span>
                    </button>
                  </div>
                </div>

                {/* Box 5: Studies Included */}
                <div
                  ref={(el) => {
                    editorSectionRefs.current.included = el;
                  }}
                  className={editorBoxClass('included')}
                >
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-8">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">Final Box Heading</label>
                      <input
                        type="text"
                        value={customData.labels.includedTitle}
                        onChange={(e) =>
                          updateCustomData(
                            (prev) => ({ ...prev, labels: { ...prev.labels, includedTitle: e.target.value } }),
                            false
                          )
                        }
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold text-slate-800"
                      />
                    </div>
                    <div className="col-span-4">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase">n =</label>
                      <input
                        type="number"
                        min={0}
                        value={customData.studiesIncluded}
                        onChange={(e) => {
                          const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                          updateCustomData(
                            (prev) => ({ ...prev, autoCalculateTotals: false, studiesIncluded: val }),
                            false
                          );
                        }}
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-slate-900 tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PRISMA Diagram Canvas Container */}
          <div
            className={`${
              isEditingCustom && dataMode === 'custom' ? 'lg:col-span-7' : ''
            } bg-white p-4 md:p-8 rounded-3xl border border-slate-200 shadow-sm flex flex-col items-center justify-center overflow-x-auto`}
          >
            <div className="w-full max-w-[760px] min-w-[640px] relative select-none">
              <svg
                id="prisma-flow-svg-canvas"
                viewBox={`0 0 760 ${layout.svgHeight}`}
                className="w-full h-auto"
              >
                <defs>
                  <marker
                    id="prisma-arrow"
                    viewBox="0 0 10 10"
                    refX="6"
                    refY="5"
                    markerWidth="7"
                    markerHeight="7"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#cbd5e1" />
                  </marker>
                </defs>

                {/* Optional Diagram Title inside SVG for export fidelity */}
                {layout.hasTitle && (
                  <text
                    x="380"
                    y="26"
                    textAnchor="middle"
                    fill="#0f172a"
                    fontWeight="bold"
                    fontSize="16"
                    fontFamily="system-ui, -apple-system, sans-serif"
                  >
                    {truncateSvgText(activeData.diagramTitle || '', 72)}
                  </text>
                )}

                {/* 1. Downward line: Imported -> Identified */}
                <line
                  x1="220"
                  y1={layout.importedBottomY}
                  x2="220"
                  y2={layout.identifiedY - 4}
                  stroke="#cbd5e1"
                  strokeWidth="2.5"
                  markerEnd="url(#prisma-arrow)"
                />

                {/* 2. Downward line: Identified -> After Dedup + Branch to Duplicates */}
                <line
                  x1="220"
                  y1={layout.identifiedY + 68}
                  x2="220"
                  y2={layout.dedupY - 4}
                  stroke="#cbd5e1"
                  strokeWidth="2.5"
                  markerEnd="url(#prisma-arrow)"
                />
                <line
                  x1="220"
                  y1={layout.duplicatesY + 34}
                  x2="476"
                  y2={layout.duplicatesY + 34}
                  stroke="#cbd5e1"
                  strokeWidth="2.5"
                />

                {/* 3. Downward line: After Dedup -> After Screening + Branch to Title Exclusions */}
                <line
                  x1="220"
                  y1={layout.dedupY + 68}
                  x2="220"
                  y2={layout.screeningY - 4}
                  stroke="#cbd5e1"
                  strokeWidth="2.5"
                  markerEnd="url(#prisma-arrow)"
                />
                <line
                  x1="220"
                  y1={layout.excludedTitleY + 60}
                  x2="476"
                  y2={layout.excludedTitleY + 60}
                  stroke="#cbd5e1"
                  strokeWidth="2.5"
                />

                {/* 4. Downward line: After Screening -> Included + Branch to Full-Text Exclusions */}
                <line
                  x1="220"
                  y1={layout.screeningY + 68}
                  x2="220"
                  y2={layout.includedY - 4}
                  stroke="#cbd5e1"
                  strokeWidth="2.5"
                  markerEnd="url(#prisma-arrow)"
                />
                <line
                  x1="220"
                  y1={layout.excludedFtY + 56}
                  x2="476"
                  y2={layout.excludedFtY + 56}
                  stroke="#cbd5e1"
                  strokeWidth="2.5"
                />

                {/* Left Column Main Flow Boxes */}
                {renderImportedBreakdownBox(
                  110,
                  layout.importedY,
                  layout.boxW,
                  layout.importedHeaderH,
                  layout.importedBodyH,
                  activeData.labels.importedTitle,
                  activeData.importedStudies,
                  layout.importedItems
                )}
                {renderSimpleBox('identified', 110, layout.identifiedY, layout.boxW, activeData.labels.identifiedTitle, activeData.recordsIdentified)}
                {renderSimpleBox('deduplication', 110, layout.dedupY, layout.boxW, activeData.labels.afterDedupTitle, activeData.recordsAfterDeduplication)}
                {renderSimpleBox('screening', 110, layout.screeningY, layout.boxW, activeData.labels.afterScreeningTitle, activeData.recordsAfterScreening)}
                {renderSimpleBox('included', 110, layout.includedY, layout.boxW, activeData.labels.includedTitle, activeData.studiesIncluded)}

                {/* Right Column Exclusion Branches */}
                {renderSimpleBox('duplicates', 476, layout.duplicatesY, layout.rightBoxW, activeData.labels.duplicatesTitle, activeData.duplicatesRemoved)}
                {renderBreakdownBox(
                  'excludedTitle',
                  476,
                  layout.excludedTitleY,
                  layout.rightBoxW,
                  layout.excludedTitleHeaderH,
                  layout.excludedTitleBodyH,
                  activeData.labels.excludedTitleHeader,
                  activeData.excludedByTitle,
                  activeData.titleExclusionBreakdown
                )}
                {renderBreakdownBox(
                  'excludedFullText',
                  476,
                  layout.excludedFtY,
                  layout.rightBoxW,
                  layout.excludedFtHeaderH,
                  layout.excludedFtBodyH,
                  activeData.labels.excludedFullTextHeader,
                  activeData.excludedByFullText,
                  activeData.fullTextExclusionBreakdown
                )}
              </svg>
            </div>
          </div>
        </div>

        {/* Modal: Study Records Inspection for clicked box (when not in edit mode) */}
        {selectedBoxModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center space-x-2">
                  <div
                    className="w-8 h-8 rounded-lg text-white flex items-center justify-center"
                    style={{ backgroundColor: headerColor }}
                  >
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      {selectedBoxModal === 'imported' && activeData.labels.importedTitle}
                      {selectedBoxModal === 'identified' && activeData.labels.identifiedTitle}
                      {selectedBoxModal === 'duplicates' && activeData.labels.duplicatesTitle}
                      {selectedBoxModal === 'deduplication' && activeData.labels.afterDedupTitle}
                      {selectedBoxModal === 'excludedTitle' && activeData.labels.excludedTitleHeader}
                      {selectedBoxModal === 'screening' && activeData.labels.afterScreeningTitle}
                      {selectedBoxModal === 'excludedFullText' && activeData.labels.excludedFullTextHeader}
                      {selectedBoxModal === 'included' && activeData.labels.includedTitle}
                    </h3>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {modalBoxStudies.length} matching project study record(s)
                      {dataMode === 'custom' ? ' · Editable PRISMA mode active' : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedBoxModal(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {selectedBoxModal === 'imported' && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
                    <span>Database-Wise Import Breakdown</span>
                    <span className="text-teal-800 tabular-nums">Total: n = {activeData.importedStudies}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(activeData.importedDatabaseBreakdown || []).map((db, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-800 tabular-nums"
                      >
                        <span>{db.reason}:</span>
                        <span className="font-bold text-teal-800">{db.count}</span>
                      </span>
                    ))}
                  </div>
                  {(project.dedupRemovedCount || 0) > 0 && (
                    <p className="text-[10px] text-slate-500">
                      Includes {project.dedupRemovedCount} duplicate record(s) previously purged during deduplication.
                    </p>
                  )}
                </div>
              )}

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs pr-1 titles-side-scrollbar">
                {modalBoxStudies.length === 0 ? (
                  <div className="py-8 text-center text-slate-400">
                    No project study records fall under this PRISMA stage yet.
                  </div>
                ) : (
                  modalBoxStudies.slice(0, 50).map((s, idx) => (
                    <div key={s.id || idx} className="py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 line-clamp-1">
                          <HighlightedText
                            text={s.title}
                            inclusionKeywords={booleanHighlight.inclusion}
                            exclusionKeywords={booleanHighlight.exclusion}
                            enabled={true}
                          />
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-mono text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded tabular-nums">
                            #{idx + 1}
                          </span>
                          {onUpdateProject && (
                            <button
                              type="button"
                              onClick={() => handleDeleteStudyFromModal(s.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete study record from project and recalculate PRISMA counts"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        <HighlightedText
                          text={`${s.authors} • ${s.year} • ${s.journal}${selectedBoxModal === 'excludedTitle' && s.screeningReason ? ` • Reason: ${s.screeningReason}` : ''}${selectedBoxModal === 'excludedFullText' ? ` • Reason: ${classifyFullTextStudy(s).reason}` : ''}`}
                          inclusionKeywords={booleanHighlight.inclusion}
                          exclusionKeywords={booleanHighlight.exclusion}
                          enabled={true}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                <span className="text-slate-400 font-medium tabular-nums">
                  {modalBoxStudies.length > 50 ? `Showing top 50 of ${modalBoxStudies.length} records` : 'PRISMA stage record preview'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedBoxModal(null)}
                  className="px-4 py-1.5 text-white font-bold rounded-xl cursor-pointer"
                  style={{ backgroundColor: headerColor }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Stage Progression Navigation Footer */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => onNavigateStage && onNavigateStage('visualization')}
            className="flex items-center space-x-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#597475]" />
            <span>&larr; Previous Stage: 6. Meta-Analysis &amp; Trends</span>
          </button>

          <span className="text-[11px] text-slate-400 font-semibold">
            Stage 7 of 7 • Editable PRISMA 2020 Flow Diagram
          </span>

          <button
            type="button"
            onClick={() => onNavigateStage && onNavigateStage('extraction')}
            className="flex items-center space-x-1.5 px-4 py-2 bg-[#597475] hover:bg-[#486162] text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <span>Review Structured Tables &rarr;</span>
          </button>
        </div>
      </div>
    </div>
  );
};
