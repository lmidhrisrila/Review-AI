import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileText,
  UploadCloud,
  CheckCircle2,
  XCircle,
  Sparkles,
  ExternalLink,
  BookOpen,
  ChevronsUp,
  ChevronsDown,
  LocateFixed,
  ListOrdered,
  Eye,
  FileCheck,
  TableProperties,
  X,
  Tag,
  Plus,
  ClipboardCheck,
  Table2,
  Download,
  AlertCircle,
  Globe,
  ChevronDown,
  FileSpreadsheet,
  Code2,
} from 'lucide-react';
import { ReviewProject, Study, AiScreeningResult } from '../types/review';
import {
  extractTextFromPdf,
  autoFetchPdf,
  screenFullTextWithAi,
  batchScreenFullTextWithAi,
} from '../services/aiService';
import {
  DEFAULT_INCLUSION_REASONS,
  STAGE2_EXCLUSION_CODES,
  getExclusionReasonFromAi,
  mergeInclusionKeywordGroups,
  resolveBooleanKeywordGroups,
} from '../utils/keywordMatcher';
import { exportFullTextScreeningLogCsv, exportFullTextMetadataByFormat } from '../utils/exportUtils';
import { hasStudyPdfBytes, setStudyPdfBytes } from '../utils/pdfBinaryCache';
import {
  classifyFullTextStudy,
  hasStudyFullText,
} from '../utils/fullTextHelpers';
import { downloadStudiesPdfZip } from '../utils/pdfZipExport';
import {
  extractPaperSection,
  extractStudyDataFromText,
  sanitizeManuscriptText,
  buildDefaultRiskOfBiasAssessment,
  buildDefaultLimitationsSynthesis,
} from '../utils/studyDataExtractor';
import { VisualPdfViewer } from './VisualPdfViewer';
import { SideScrollRail } from './SideScrollRail';
import { getUniqueStudies } from '../utils/dedupUtils';
import { HighlightedText } from './HighlightedText';

interface FullTextExtractionViewProps {
  project: ReviewProject;
  onUpdateStudy: (study: Study) => void;
  onUpdateStudies?: (studies: Study[]) => void;
  onUpdateProject?: (project: ReviewProject) => void;
  onUpdateProjectQuestions: (questions: any[]) => void;
  onNavigateToSummaryTable: () => void;
  onNavigateToScreening: () => void;
}

const CHUNK_SIZE = 50;

export const FullTextExtractionView: React.FC<FullTextExtractionViewProps> = ({
  project,
  onUpdateStudy,
  onUpdateStudies,
  onUpdateProject,
  onNavigateToSummaryTable,
  onNavigateToScreening,
}) => {
  // ONLY unique studies marked INCLUDED in Stage 1 Title & Abstract advance here
  const eligibleStudies = useMemo(
    () =>
      getUniqueStudies(project).filter(
        (s) => s.screeningStatus === 'INCLUDED'
      ),
    [project]
  );

  const [selectedStudyId, setSelectedStudyId] = useState<string | null>(eligibleStudies[0]?.id || null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'READY' | 'PDF_UPLOADED' | 'EXCLUDED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChunkIndex, setSelectedChunkIndex] = useState<number>(
    eligibleStudies.length > CHUNK_SIZE ? 0 : -1
  );

  const [viewMode, setViewMode] = useState<
    'embedded_pdf' | 'formatted' | 'raw_text' | 'checklist' | 'screening_log'
  >('embedded_pdf');
  const [activeSection, setActiveSection] = useState<
    'all' | 'abstract' | 'methods' | 'intervention' | 'results' | 'bias'
  >('all');

  const [isExclusionModalOpen, setIsExclusionModalOpen] = useState(false);
  const [isInclusionModalOpen, setIsInclusionModalOpen] = useState(false);
  const [selectedExclusionCode, setSelectedExclusionCode] = useState<string>('FT01');
  const [selectedExclusionReason, setSelectedExclusionReason] = useState<string>(
    `[${STAGE2_EXCLUSION_CODES[0].code}] ${STAGE2_EXCLUSION_CODES[0].reason}`
  );
  const [customExclusionInput, setCustomExclusionInput] = useState('');
  const [selectedInclusionReason, setSelectedInclusionReason] = useState<string>(
    DEFAULT_INCLUSION_REASONS[0]
  );
  const [customInclusionInput, setCustomInclusionInput] = useState('');

  const [autoScreenAfterUpload, setAutoScreenAfterUpload] = useState(true);
  const [autoSendToTables, setAutoSendToTables] = useState(true);
  const [highlightKeywords, setHighlightKeywords] = useState(true);
  const [isUploadingPdf, setIsUploadingPdf] = useState(false);
  const [isAutoFetching, setIsAutoFetching] = useState(false);
  const [showWebPageFetchBar, setShowWebPageFetchBar] = useState(false);
  const [webPageUrlInput, setWebPageUrlInput] = useState('');
  const [isBatchAutoFetching, setIsBatchAutoFetching] = useState(false);
  const [isSingleAiScreening, setIsSingleAiScreening] = useState(false);
  const [isBatchAiScreening, setIsBatchAiScreening] = useState(false);
  const [isBulkDownloadingPdfs, setIsBulkDownloadingPdfs] = useState(false);
  const [bulkDownloadProgress, setBulkDownloadProgress] = useState<{ current: number; total: number } | null>(null);
  const [isMetadataExportOpen, setIsMetadataExportOpen] = useState(false);
  const [isExportingMetadata, setIsExportingMetadata] = useState(false);
  const [metadataExportScope, setMetadataExportScope] = useState<'all' | 'filtered' | 'included'>('all');
  const metadataMenuRef = useRef<HTMLDivElement | null>(null);
  const [pdfRefreshKey, setPdfRefreshKey] = useState(0);
  const [quickGroupAInput, setQuickGroupAInput] = useState('');
  const [quickGroupBInput, setQuickGroupBInput] = useState('');
  const [quickExclusionInput, setQuickExclusionInput] = useState('');
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [doiBatchReport, setDoiBatchReport] = useState<
    Array<{
      studyId: string;
      title: string;
      doi?: string;
      status: 'downloaded' | 'paywalled' | 'no_doi';
      message: string;
      landingUrl?: string;
      numPages?: number;
    }> | null
  >(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const {
    groupA: activeGroupA,
    groupB: activeGroupB,
    operator: activeBooleanOp,
  } = useMemo(() => resolveBooleanKeywordGroups(project), [project]);

  const effectiveInclusionKeywords = useMemo(
    () =>
      mergeInclusionKeywordGroups(activeGroupA, activeGroupB, project.inclusionKeywords),
    [activeGroupA, activeGroupB, project.inclusionKeywords]
  );

  const listContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isMetadataExportOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (metadataMenuRef.current && !metadataMenuRef.current.contains(e.target as Node)) {
        setIsMetadataExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isMetadataExportOpen]);

  const allInclusionReasons = useMemo(
    () =>
      Array.from(
        new Set([...DEFAULT_INCLUSION_REASONS, ...(project.customInclusionReasons || [])])
      ),
    [project.customInclusionReasons]
  );

  const customExclusionReasons = project.customExclusionReasons || [];

  // Filter eligible studies
  const filteredStudies = useMemo(() => {
    return eligibleStudies.filter((s) => {
      if (statusFilter === 'READY') {
        if (classifyFullTextStudy(s).category !== 'INCLUDED') return false;
      } else if (statusFilter === 'PDF_UPLOADED') {
        if (!hasStudyFullText(s)) return false;
      } else if (statusFilter === 'EXCLUDED') {
        if (classifyFullTextStudy(s).category === 'INCLUDED') return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const inTitle = s.title.toLowerCase().includes(q);
        const inAuthors = s.authors.toLowerCase().includes(q);
        const inJournal = s.journal.toLowerCase().includes(q);
        if (!inTitle && !inAuthors && !inJournal) return false;
      }
      return true;
    });
  }, [eligibleStudies, statusFilter, searchQuery, pdfRefreshKey]);

  const includedFullTextStudies = useMemo(
    () => eligibleStudies.filter((s) => classifyFullTextStudy(s).category === 'INCLUDED'),
    [eligibleStudies, pdfRefreshKey]
  );

  const studiesNeedingPdf = useMemo(() => {
    return eligibleStudies.filter((s) => {
      if (classifyFullTextStudy(s).category === 'EXCLUDED_EXPLICIT') return false;
      if (hasStudyPdfBytes(s.id)) return false;
      if (s.fullTextPdfUrl && !s.fullTextPdfUrl.startsWith('blob:')) return false;
      return true;
    });
  }, [eligibleStudies, pdfRefreshKey]);

  const totalChunks = Math.ceil(filteredStudies.length / CHUNK_SIZE);
  useEffect(() => {
    if (filteredStudies.length > 200 && selectedChunkIndex === -1) {
      setSelectedChunkIndex(0);
    }
  }, [filteredStudies.length]);

  const displayedStudies = useMemo(() => {
    if (filteredStudies.length <= CHUNK_SIZE) {
      return filteredStudies;
    }
    if (selectedChunkIndex === -1) {
      return filteredStudies.slice(0, 200);
    }
    const start = selectedChunkIndex * CHUNK_SIZE;
    return filteredStudies.slice(start, start + CHUNK_SIZE);
  }, [filteredStudies, selectedChunkIndex]);

  const selectedStudy =
    eligibleStudies.find((s) => s.id === selectedStudyId) ||
    filteredStudies[0] ||
    eligibleStudies[0];
  const currentStudyIndex = filteredStudies.findIndex((s) => s.id === selectedStudy?.id);

  // Stage 2 screening summary stats aligned with PRISMA Full-Text box counts
  const stage2Summary = useMemo(() => {
    let includedCount = 0;
    let awaitingCount = 0;
    let explicitExcludedCount = 0;
    let attachedPdfCount = 0;
    const codeCounts: Record<string, number> = {};

    eligibleStudies.forEach((s) => {
      if (hasStudyFullText(s)) {
        attachedPdfCount += 1;
      }
      const c = classifyFullTextStudy(s);
      if (c.category === 'INCLUDED') {
        includedCount += 1;
      } else if (c.category === 'EXCLUDED_UNAVAILABLE') {
        awaitingCount += 1;
        codeCounts[c.reason] = (codeCounts[c.reason] || 0) + 1;
      } else {
        explicitExcludedCount += 1;
        const key = s.fullTextExclusionCode || c.reason;
        codeCounts[key] = (codeCounts[key] || 0) + 1;
      }
    });

    const topReasons = Object.entries(codeCounts).sort((a, b) => b[1] - a[1]).slice(0, 4);

    return {
      total: eligibleStudies.length,
      includedCount,
      attachedPdfCount,
      excludedCount: explicitExcludedCount + awaitingCount,
      explicitExcludedCount,
      awaitingCount,
      topReasons,
    };
  }, [eligibleStudies, pdfRefreshKey]);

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
    const el = document.getElementById(`ft-study-item-${selectedStudy?.id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  useEffect(() => {
    if (!selectedStudyId && eligibleStudies[0]) {
      setSelectedStudyId(eligibleStudies[0].id);
      return;
    }
    if (!selectedStudyId) return;
    const studyIdx = filteredStudies.findIndex((s) => s.id === selectedStudyId);
    if (studyIdx !== -1 && selectedChunkIndex !== -1) {
      const requiredChunk = Math.floor(studyIdx / CHUNK_SIZE);
      if (requiredChunk !== selectedChunkIndex) {
        setSelectedChunkIndex(requiredChunk);
      }
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(`ft-study-item-${selectedStudyId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 60);
    return () => clearTimeout(timer);
  }, [selectedStudyId, eligibleStudies.length]);

  const cleanStudyContent = selectedStudy?.fullTextContent
    ? sanitizeManuscriptText(selectedStudy.fullTextContent, {
        title: selectedStudy.title,
        authors: selectedStudy.authors,
        year: selectedStudy.year,
        journal: selectedStudy.journal,
        abstract: selectedStudy.abstract,
        doi: selectedStudy.doi,
      })
    : '';

  const triggerToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3500);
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

  const handleConfirmInclude = (reasonText: string) => {
    if (!selectedStudy) return;
    const updated: Study = {
      ...selectedStudy,
      screeningStatus: 'INCLUDED',
      fullTextStatus: 'READY_FOR_EXTRACTION',
      fullTextInclusionReason: reasonText,
      fullTextExclusionReason: undefined,
      fullTextExclusionCode: undefined,
    };
    onUpdateStudy(updated);
    setIsInclusionModalOpen(false);
    triggerToast(`Included in synthesis (${reasonText.slice(0, 48)}).`);
  };

  const handleConfirmExclude = (reasonText: string, code: string) => {
    if (!selectedStudy) return;
    const updated: Study = {
      ...selectedStudy,
      fullTextStatus: code === 'FT09' ? 'PENDING_UPLOAD' : 'EXCLUDED_FULLTEXT',
      fullTextExclusionReason: reasonText,
      fullTextExclusionCode: code,
      fullTextInclusionReason: undefined,
    };
    onUpdateStudy(updated);
    setIsExclusionModalOpen(false);
    triggerToast(`Excluded [${code}]: ${reasonText}`);
  };

  const applyAiResultToStudy = (study: Study, ai: AiScreeningResult): Study => {
    if (ai.decisionLabel === 'AWAITING_INFO' || ai.exclusionCode === 'FT09') {
      return {
        ...study,
        fullTextAiScreening: ai,
        fullTextChecklist: ai.checklist,
        fullTextStatus: 'PENDING_UPLOAD',
        fullTextExclusionCode: 'FT09',
        fullTextExclusionReason: '[FT09] Full text unavailable — awaiting retrieval',
      };
    }
    if (ai.recommendation === 'INCLUDE') {
      const sourceText =
        study.fullTextContent && study.fullTextContent.trim().length > 40
          ? study.fullTextContent
          : study.abstract || '';
      const ext = extractStudyDataFromText(
        sourceText,
        study.title,
        study.year,
        study.authors,
        study.journal,
        study.doi
      );
      const robAssessment = buildDefaultRiskOfBiasAssessment(study, ext);
      const limSynthesis = buildDefaultLimitationsSynthesis(study, ext);

      const hasReported = (val?: string) => Boolean(val && val !== 'NR' && val !== 'NA' && val !== 'NIL');

      return {
        ...study,
        fullTextAiScreening: ai,
        fullTextChecklist: ai.checklist,
        screeningStatus: 'INCLUDED',
        fullTextStatus: 'EXTRACTED',
        fullTextInclusionReason:
          ai.inclusionReasons?.[0] || 'Meets all active protocol 8-rule whole-PDF criteria',
        fullTextExclusionReason: undefined,
        fullTextExclusionCode: undefined,
        studyCharacteristics: {
          ...study.studyCharacteristics,
          studyId: ext.studyIdLabel,
          country: hasReported(ext.country) ? ext.country : study.studyCharacteristics?.country,
          setting: hasReported(ext.studySetting) ? ext.studySetting : study.studyCharacteristics?.setting,
          design: hasReported(ext.studyDesign) ? ext.studyDesign : study.studyCharacteristics?.design,
          objective: hasReported(ext.studyObjective) ? ext.studyObjective : study.studyCharacteristics?.objective,
          population: hasReported(ext.population) ? ext.population : study.studyCharacteristics?.population,
          sampleSize: hasReported(ext.totalSampleSize) ? ext.totalSampleSize : study.studyCharacteristics?.sampleSize,
          followUpTime: hasReported(ext.followUpDuration) ? ext.followUpDuration : study.studyCharacteristics?.followUpTime,
          outcome: hasReported(ext.outcome) ? ext.outcome : study.studyCharacteristics?.outcome,
          mainFindings: hasReported(ext.mainFindings) ? ext.mainFindings : study.studyCharacteristics?.mainFindings,
          limitations: hasReported(ext.authorsLimitations) ? ext.authorsLimitations : study.studyCharacteristics?.limitations,
        },
        extractedData: {
          ...study.extractedData,
          s1_study_id: ext.studyIdLabel,
          s1_country: ext.country,
          s1_design: ext.studyDesign,
          s1_setting: ext.studySetting,
          s1_objective: ext.studyObjective,
          s1_population: ext.population,
          s1_total_n: ext.totalSampleSize,
          s1_mean_age: ext.meanAge,
          s1_age_range: ext.ageRange,
          s1_gender: ext.genderSexDistribution,
          s1_int_details: ext.interventionDetails,
          s1_comp_details: ext.comparatorDetails,
          s1_outcome: ext.outcome,
          s1_out_inst: ext.outcomeInstrument,
          s1_eff_size: ext.effectSize,
          s1_ci95: ext.confidenceInterval95,
          s1_pvalue: ext.pValue,
          s1_weight: ext.weight,
          s1_findings: ext.mainFindings,
          s1_process: ext.processInterventionDelivery,
          s1_auth_lim: ext.authorsLimitations,
          s1_rev_lim: ext.reviewerIdentifiedLimitations,
        },
        riskOfBiasAssessment: study.riskOfBiasAssessment || robAssessment,
        limitationsSynthesis: study.limitationsSynthesis || limSynthesis,
      };
    }
    if (ai.recommendation === 'EXCLUDE') {
      return {
        ...study,
        fullTextAiScreening: ai,
        fullTextChecklist: ai.checklist,
        fullTextStatus: 'EXCLUDED_FULLTEXT',
        fullTextExclusionCode: ai.exclusionCode || 'FT11',
        fullTextExclusionReason: getExclusionReasonFromAi(ai, true),
        fullTextInclusionReason: undefined,
      };
    }
    return {
      ...study,
      fullTextAiScreening: ai,
      fullTextChecklist: ai.checklist,
    };
  };

  const uploadPdfFile = async (file: File) => {
    if (!file || !selectedStudy) return;

    setIsUploadingPdf(true);
    try {
      let extractedText = '';
      let pageCount = 6;
      let pdfObjectUrl: string | undefined = undefined;

      const isPdf = file.name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        const buffer = await file.arrayBuffer();
        setStudyPdfBytes(selectedStudy.id, new Uint8Array(buffer));
        pdfObjectUrl = URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
        try {
          const res = await extractTextFromPdf(file);
          extractedText = res.text;
          pageCount = res.numPages || 6;
        } catch {
          extractedText = `[PDF Document: ${file.name}]\nProcessed for evidence extraction.`;
        }
      } else {
        extractedText = await file.text();
      }

      const sanitized = sanitizeManuscriptText(extractedText, {
        title: selectedStudy.title,
        authors: selectedStudy.authors,
        year: selectedStudy.year,
        journal: selectedStudy.journal,
        abstract: selectedStudy.abstract,
        doi: selectedStudy.doi,
      });

      const wasUnavailableExclusion =
        selectedStudy.fullTextExclusionCode === 'FT09' ||
        selectedStudy.fullTextSourceType === 'unavailable' ||
        /full\s*text.*(unavailable|not available|missing|cannot retrieve)/i.test(
          selectedStudy.fullTextExclusionReason || ''
        );

      let updated: Study = {
        ...selectedStudy,
        fullTextFileName: file.name,
        fullTextContent: sanitized,
        fullTextPageCount: pageCount,
        fullTextPdfUrl: pdfObjectUrl || selectedStudy.fullTextPdfUrl,
        fullTextSourceType: 'manual_upload',
        fullTextFetchNote: `Manually uploaded file: ${file.name}`,
        fullTextStatus:
          selectedStudy.fullTextStatus === 'EXCLUDED_FULLTEXT' && !wasUnavailableExclusion
            ? 'EXCLUDED_FULLTEXT'
            : 'READY_FOR_EXTRACTION',
        fullTextExclusionCode: wasUnavailableExclusion ? undefined : selectedStudy.fullTextExclusionCode,
        fullTextExclusionReason: wasUnavailableExclusion ? undefined : selectedStudy.fullTextExclusionReason,
      };

      if (autoScreenAfterUpload) {
        const ai = await screenFullTextWithAi(
          updated,
          { inclusion: project.inclusionCriteria, exclusion: project.exclusionCriteria },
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
        updated = applyAiResultToStudy(updated, ai);
      }

      onUpdateStudy(updated);
      setPdfRefreshKey((k) => k + 1);
      setShowWebPageFetchBar(false);
      triggerToast(`PDF "${file.name}" uploaded${autoScreenAfterUpload ? ' & AI-screened' : ''}.`);
      setViewMode('embedded_pdf');
    } catch (err: any) {
      triggerToast('Failed to upload PDF: ' + err.message);
    } finally {
      setIsUploadingPdf(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await uploadPdfFile(file);
    }
    e.target.value = '';
  };

  const handleAutoFetchSingle = async (customPageUrl?: string) => {
    if (!selectedStudy) return;
    setIsAutoFetching(true);
    try {
      const res = await autoFetchPdf(selectedStudy, customPageUrl);

      if (!res.success) {
        const updatedUnavailable: Study = {
          ...selectedStudy,
          doi: res.doi || selectedStudy.doi,
          fullTextLandingUrl: res.landingUrl || selectedStudy.fullTextLandingUrl,
          fullTextSourceType: 'unavailable',
          fullTextFetchNote: res.message,
        };
        onUpdateStudy(updatedUnavailable);
        triggerToast(res.message);
        return;
      }

      const wasUnavailable =
        selectedStudy.fullTextExclusionCode === 'FT09' ||
        selectedStudy.fullTextSourceType === 'unavailable' ||
        /full\s*text.*(unavailable|not available|missing|cannot retrieve)/i.test(
          selectedStudy.fullTextExclusionReason || ''
        );

      let updated: Study = {
        ...selectedStudy,
        doi: res.doi || selectedStudy.doi,
        fullTextFileName: res.fileName,
        fullTextContent: res.fullTextContent,
        fullTextPageCount: res.numPages,
        fullTextPdfUrl: res.pdfBlobUrl || selectedStudy.fullTextPdfUrl,
        fullTextSourceUrl: res.pdfSourceUrl,
        fullTextLandingUrl: res.landingUrl || selectedStudy.fullTextLandingUrl,
        fullTextSourceType: 'journal_pdf',
        fullTextFetchNote: res.message,
        fullTextStatus:
          selectedStudy.fullTextStatus === 'EXCLUDED_FULLTEXT' && !wasUnavailable
            ? 'EXCLUDED_FULLTEXT'
            : 'READY_FOR_EXTRACTION',
        fullTextExclusionCode: wasUnavailable ? undefined : selectedStudy.fullTextExclusionCode,
        fullTextExclusionReason: wasUnavailable ? undefined : selectedStudy.fullTextExclusionReason,
        fullTextAutoRetrieved: true,
      };

      if (autoScreenAfterUpload) {
        const ai = await screenFullTextWithAi(
          updated,
          { inclusion: project.inclusionCriteria, exclusion: project.exclusionCriteria },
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
        updated = applyAiResultToStudy(updated, ai);
      }

      onUpdateStudy(updated);
      setPdfRefreshKey((k) => k + 1);
      setShowWebPageFetchBar(false);
      setWebPageUrlInput('');

      let hostLabel = 'journal website';
      try {
        if (res.pdfSourceUrl) hostLabel = new URL(res.pdfSourceUrl).hostname;
      } catch {
        // ignore URL parse error
      }

      triggerToast(
        `Downloaded & uploaded PDF from ${hostLabel} (${res.numPages} pages)${
          autoScreenAfterUpload && updated.fullTextAiScreening
            ? ` · AI: ${updated.fullTextAiScreening.recommendation}`
            : ''
        }.`
      );
      setViewMode('embedded_pdf');
    } catch (err: any) {
      triggerToast('Failed to check DOI or download PDF: ' + err.message);
    } finally {
      setIsAutoFetching(false);
    }
  };

  const handleBatchAutoFetch = async () => {
    const targets = studiesNeedingPdf.length > 0 ? studiesNeedingPdf : eligibleStudies.filter((s) => s.fullTextStatus !== 'EXCLUDED_FULLTEXT');
    if (targets.length === 0) {
      triggerToast('No non-excluded eligible studies available to check DOIs.');
      return;
    }
    setIsBatchAutoFetching(true);
    setBatchProgress({ current: 0, total: targets.length });
    setDoiBatchReport(null);

    try {
      const updatedMap = new Map<string, Study>();
      const downloadedList: Study[] = [];
      const reportEntries: Array<{
        studyId: string;
        title: string;
        doi?: string;
        status: 'downloaded' | 'paywalled' | 'no_doi';
        message: string;
        landingUrl?: string;
        numPages?: number;
      }> = [];
      let unavailableCount = 0;
      let completedCount = 0;
      let cursor = 0;

      const workerCount = Math.min(3, targets.length);
      const workers = Array.from({ length: workerCount }, async () => {
        while (cursor < targets.length) {
          const idx = cursor++;
          const study = targets[idx];
          const res = await autoFetchPdf(study);

          if (res.success) {
            const wasUnavailable =
              study.fullTextExclusionCode === 'FT09' ||
              study.fullTextSourceType === 'unavailable' ||
              /full\s*text.*(unavailable|not available|missing|cannot retrieve)/i.test(
                study.fullTextExclusionReason || ''
              );
            const updatedStudy: Study = {
              ...study,
              doi: res.doi || study.doi,
              fullTextFileName: res.fileName,
              fullTextContent: res.fullTextContent,
              fullTextPageCount: res.numPages,
              fullTextPdfUrl: res.pdfBlobUrl || study.fullTextPdfUrl,
              fullTextSourceUrl: res.pdfSourceUrl,
              fullTextLandingUrl: res.landingUrl || study.fullTextLandingUrl,
              fullTextSourceType: 'journal_pdf',
              fullTextFetchNote: res.message,
              fullTextStatus:
                study.fullTextStatus === 'EXCLUDED_FULLTEXT' && !wasUnavailable
                  ? 'EXCLUDED_FULLTEXT'
                  : 'READY_FOR_EXTRACTION',
              fullTextExclusionCode: wasUnavailable ? undefined : study.fullTextExclusionCode,
              fullTextExclusionReason: wasUnavailable ? undefined : study.fullTextExclusionReason,
              fullTextAutoRetrieved: true,
            };
            updatedMap.set(study.id, updatedStudy);
            downloadedList.push(updatedStudy);
            reportEntries[idx] = {
              studyId: study.id,
              title: study.title,
              doi: updatedStudy.doi,
              status: 'downloaded',
              message: res.message,
              landingUrl: updatedStudy.fullTextLandingUrl,
              numPages: res.numPages,
            };
          } else {
            unavailableCount++;
            const updatedUnavailable: Study = {
              ...study,
              doi: res.doi || study.doi,
              fullTextLandingUrl: res.landingUrl || study.fullTextLandingUrl,
              fullTextSourceType: 'unavailable',
              fullTextFetchNote: res.message,
            };
            updatedMap.set(study.id, updatedUnavailable);
            reportEntries[idx] = {
              studyId: study.id,
              title: study.title,
              doi: updatedUnavailable.doi,
              status: res.reasonCode === 'NO_DOI' ? 'no_doi' : 'paywalled',
              message: res.message,
              landingUrl: updatedUnavailable.fullTextLandingUrl,
            };
          }

          completedCount++;
          setBatchProgress({ current: completedCount, total: targets.length });
        }
      });

      await Promise.all(workers);

      let incCount = 0;
      let excCount = 0;

      if (autoScreenAfterUpload && downloadedList.length > 0) {
        const aiResults = await batchScreenFullTextWithAi(
          downloadedList,
          { inclusion: project.inclusionCriteria, exclusion: project.exclusionCriteria },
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

        downloadedList.forEach((st) => {
          const ai = aiResults[st.id];
          if (ai) {
            const evaluated = applyAiResultToStudy(st, ai);
            if (ai.recommendation === 'INCLUDE') incCount++;
            else if (ai.recommendation === 'EXCLUDE') excCount++;
            updatedMap.set(st.id, evaluated);
          }
        });
      }

      const nextAllStudies = project.studies.map((s) => updatedMap.get(s.id) || s);
      if (onUpdateStudies) {
        onUpdateStudies(nextAllStudies);
      } else {
        updatedMap.forEach((st) => onUpdateStudy(st));
      }

      setDoiBatchReport(reportEntries.filter(Boolean));
      if (downloadedList[0]) {
        setSelectedStudyId(downloadedList[0].id);
      }
      setPdfRefreshKey((k) => k + 1);
      if (downloadedList.length === 0) {
        triggerToast(
          `Checked ${completedCount} DOIs — no open-access PDFs were directly downloadable (paywalled or missing DOI). Open Journal Link to upload manually.`
        );
      } else {
        const screenSummary = autoScreenAfterUpload
          ? ` · AI screened whole PDFs: ${incCount} Included & extracted, ${excCount} Excluded`
          : '';
        const paywallSummary =
          unavailableCount > 0 ? ` (${unavailableCount} paywalled/no DOI)` : '';
        triggerToast(
          `Checked ${completedCount} DOIs: ${downloadedList.length} PDF(s) downloaded & uploaded into Full Text & PDF${paywallSummary}${screenSummary}.`
        );
      }
      setViewMode('embedded_pdf');
    } catch (err: any) {
      triggerToast('Batch fetch encountered an error: ' + err.message);
    } finally {
      setIsBatchAutoFetching(false);
      setBatchProgress(null);
    }
  };

  const handleSingleFullTextAiScreen = async () => {
    if (!selectedStudy) return;
    setIsSingleAiScreening(true);
    try {
      const result: AiScreeningResult = await screenFullTextWithAi(
        selectedStudy,
        { inclusion: project.inclusionCriteria, exclusion: project.exclusionCriteria },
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
      const updated = applyAiResultToStudy(selectedStudy, result);
      onUpdateStudy(updated);
      triggerToast(
        result.recommendation === 'INCLUDE'
          ? `Whole-PDF AI INCLUDED & extracted to 5. Structured Tables: ${result.inclusionReasons?.[0] || 'Passed protocol rules'}`
          : result.recommendation === 'EXCLUDE'
          ? `Whole-PDF AI EXCLUDED [${result.exclusionCode || 'FT11'}]: ${getExclusionReasonFromAi(result, true)}`
          : `Whole-PDF AI Status: ${result.decisionLabel || 'Awaiting Info (FT09)'}`
      );
    } finally {
      setIsSingleAiScreening(false);
    }
  };

  const handleBatchFullTextAiScreen = async () => {
    if (eligibleStudies.length === 0) return;
    setIsBatchAiScreening(true);
    try {
      const target = filteredStudies.length > 0 ? filteredStudies : eligibleStudies;
      const results = await batchScreenFullTextWithAi(
        target,
        { inclusion: project.inclusionCriteria, exclusion: project.exclusionCriteria },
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

      let incCount = 0;
      let excCount = 0;

      const updatedAll = project.studies.map((s) => {
        const ai = results[s.id];
        if (!ai) return s;
        if (ai.recommendation === 'INCLUDE') incCount++;
        else if (ai.recommendation === 'EXCLUDE') excCount++;
        return applyAiResultToStudy(s, ai);
      });

      if (onUpdateStudies) {
        onUpdateStudies(updatedAll);
      } else {
        updatedAll.forEach((u) => onUpdateStudy(u));
      }

      if (autoSendToTables && incCount > 0) {
        triggerToast(
          `Screened ${target.length} whole PDF(s): ${incCount} Included & extracted, ${excCount} Excluded. Sending to 5. Structured Tables...`
        );
        setTimeout(() => {
          onNavigateToSummaryTable();
        }, 750);
      } else {
        triggerToast(
          `Whole-PDF AI Screening complete: ${incCount} Included, ${excCount} Excluded (FT01–FT11).`
        );
      }
    } finally {
      setIsBatchAiScreening(false);
    }
  };

  const handleBulkDownloadIncludedPdfs = async () => {
    const targets = includedFullTextStudies;
    if (targets.length === 0) {
      triggerToast('No included full-text studies are ready for PDF download yet.');
      return;
    }

    setIsBulkDownloadingPdfs(true);
    setBulkDownloadProgress({ current: 0, total: targets.length });

    try {
      const result = await downloadStudiesPdfZip(
        targets,
        `${project.title || 'Systematic_Review'}_Included_PDFs`,
        (current, total) => setBulkDownloadProgress({ current, total })
      );

      triggerToast(
        `Downloaded ${result.count} included PDF(s) in ${result.zipFileName} (named "<First 3 Title Words>_<Author First Name>.pdf").`
      );
    } catch (err) {
      triggerToast(
        `Failed to create ZIP archive: ${err instanceof Error ? err.message : 'Unexpected error'}`
      );
    } finally {
      setIsBulkDownloadingPdfs(false);
      setBulkDownloadProgress(null);
    }
  };

  const handleBulkDownloadMetadata = async (format: 'ris' | 'csv' | 'xlsx' | 'bib') => {
    const targets =
      metadataExportScope === 'included'
        ? includedFullTextStudies
        : metadataExportScope === 'filtered'
        ? filteredStudies
        : eligibleStudies;

    if (targets.length === 0) {
      triggerToast('No studies available in the selected Full-Text & PDF scope to export.');
      return;
    }

    setIsExportingMetadata(true);
    try {
      const scopeLabel =
        metadataExportScope === 'included'
          ? 'Included'
          : metadataExportScope === 'filtered'
          ? 'Filtered'
          : 'All_FullText';
      const fileName = await exportFullTextMetadataByFormat(
        targets,
        format,
        `${project.title || 'Systematic_Review'}_${scopeLabel}_Metadata`
      );
      setIsMetadataExportOpen(false);
      triggerToast(`Downloaded metadata for ${targets.length} study record(s) as ${fileName}.`);
    } catch (err) {
      triggerToast(
        `Failed to export metadata: ${err instanceof Error ? err.message : 'Unexpected error'}`
      );
    } finally {
      setIsExportingMetadata(false);
    }
  };

  // Empty gate if Stage 1 has zero INCLUDED records
  if (eligibleStudies.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-50 text-center">
        <div className="max-w-md bg-white p-8 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">No Included Titles Ready for Full Text</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Stage 4 (Full Text &amp; PDF) only displays articles marked as{' '}
            <strong className="text-emerald-700">Included</strong> during Stage 3 Title &amp; Abstract screening.
            Maybe, Excluded, and Unscreened records remain in Title &amp; Abstract screening.
          </p>
          <button
            onClick={onNavigateToScreening}
            className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
          >
            &larr; Go to 3. Title &amp; Abstract Screening
          </button>
        </div>
      </div>
    );
  }

  const hasPdf = Boolean(
    selectedStudy &&
      (hasStudyPdfBytes(selectedStudy.id) ||
        (selectedStudy.fullTextPdfUrl && !selectedStudy.fullTextPdfUrl.startsWith('blob:')) ||
        (selectedStudy.fullTextContent && selectedStudy.fullTextContent.trim().length >= 60))
  );
  const doiUrl = selectedStudy?.doi
    ? /^https?:\/\//i.test(selectedStudy.doi.trim())
      ? selectedStudy.doi.trim()
      : `https://doi.org/${encodeURI(selectedStudy.doi.trim().replace(/^doi:\s*/i, ''))}`
    : null;
  const pubmedUrl = `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(selectedStudy?.title || '')}`;
  const scholarUrl = `https://scholar.google.com/scholar?q=${encodeURIComponent(selectedStudy?.title || '')}`;
  const europePmcUrl = `https://europepmc.org/search?query=${encodeURIComponent(selectedStudy?.title || '')}`;
  const activeChecklist = selectedStudy?.fullTextChecklist || selectedStudy?.fullTextAiScreening?.checklist || [];

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 overflow-hidden relative">
      {successToast && (
        <div className="absolute top-4 right-6 z-50 bg-slate-900 text-white px-4 py-2 rounded-xl shadow-xl text-xs font-semibold flex items-center space-x-2 border border-slate-700 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-teal-400" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Top Full Text Header */}
      <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              statusFilter === 'ALL' ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Eligible FT ({eligibleStudies.length})
          </button>
          <button
            onClick={() => setStatusFilter('READY')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              statusFilter === 'READY' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            Included ({stage2Summary.includedCount})
          </button>
          <button
            onClick={() => setStatusFilter('PDF_UPLOADED')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              statusFilter === 'PDF_UPLOADED' ? 'bg-teal-700 text-white shadow-xs' : 'bg-teal-50 text-teal-800 hover:bg-teal-100'
            }`}
          >
            PDF Attached ({stage2Summary.attachedPdfCount})
          </button>
          <button
            onClick={() => setStatusFilter('EXCLUDED')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              statusFilter === 'EXCLUDED' ? 'bg-rose-600 text-white shadow-xs' : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            Excluded ({stage2Summary.excludedCount})
          </button>

          {/* AI Batch Auto-Upload PDFs via DOI */}
          <button
            onClick={handleBatchAutoFetch}
            disabled={isBatchAutoFetching || eligibleStudies.length === 0}
            className="flex items-center space-x-1.5 px-3 py-1 bg-gradient-to-r from-teal-700 to-emerald-700 hover:from-teal-800 hover:to-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-all disabled:opacity-50"
            title="Check every eligible citation DOI (or discover via PMID/title), download open-access full PDFs from journal websites, and upload directly into Full Text & PDF"
          >
            <Sparkles className={`w-3.5 h-3.5 ${isBatchAutoFetching ? 'animate-spin text-amber-300' : 'text-teal-200'}`} />
            <span>
              {isBatchAutoFetching
                ? `Checking DOI & Downloading (${batchProgress?.current || 0}/${batchProgress?.total || 0})...`
                : `Check All DOIs & Download PDFs (${studiesNeedingPdf.length || eligibleStudies.length})`}
            </span>
          </button>

          <label className="flex items-center space-x-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-1 rounded-lg cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoScreenAfterUpload}
              onChange={(e) => setAutoScreenAfterUpload(e.target.checked)}
              className="accent-teal-700 cursor-pointer"
            />
            <span>Auto-Screen AI</span>
          </label>

          {/* AI Batch Screen PDFs */}
          <button
            onClick={handleBatchFullTextAiScreen}
            disabled={isBatchAiScreening || eligibleStudies.length === 0}
            className="flex items-center space-x-1.5 px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-all disabled:opacity-50"
            title="Run 8-rule AI screening across the entire PDF and send included studies to 5. Structured Tables"
          >
            <Sparkles className={`w-3.5 h-3.5 text-teal-400 ${isBatchAiScreening ? 'animate-spin' : ''}`} />
            <span>
              {isBatchAiScreening
                ? 'Screening Whole PDFs...'
                : `AI Batch Screen PDFs (${filteredStudies.length || eligibleStudies.length})`}
            </span>
          </button>

          <label
            className="flex items-center space-x-1 text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-1 rounded-lg cursor-pointer select-none"
            title="Automatically extract structured data and advance to 5. Structured Tables when batch screening finishes"
          >
            <input
              type="checkbox"
              checked={autoSendToTables}
              onChange={(e) => setAutoSendToTables(e.target.checked)}
              className="accent-teal-700 cursor-pointer"
            />
            <span>Auto-Send to 5. Tables</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Bulk Download All Full-Text & PDF Metadata (RIS, CSV, XLSX, BIB) */}
          <div className="relative" ref={metadataMenuRef}>
            <button
              type="button"
              onClick={() => setIsMetadataExportOpen((prev) => !prev)}
              disabled={isExportingMetadata || eligibleStudies.length === 0}
              className="flex items-center space-x-1.5 px-3 py-1 bg-indigo-700 hover:bg-indigo-800 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-all disabled:opacity-50"
              title="Bulk download Full Text & PDF metadata as RIS, CSV, Excel (.xlsx), or BibTeX (.bib)"
            >
              <Download className="w-3.5 h-3.5 text-indigo-200" />
              <span>
                {isExportingMetadata
                  ? 'Exporting...'
                  : `Bulk Download Metadata (${eligibleStudies.length})`}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-indigo-200" />
            </button>

            {isMetadataExportOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-64 bg-white border border-slate-200 shadow-xl rounded-xl p-2 z-50 space-y-2">
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1.5">
                    Records to Export
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setMetadataExportScope('all')}
                      className={`px-1.5 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                        metadataExportScope === 'all'
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      All ({eligibleStudies.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetadataExportScope('filtered')}
                      className={`px-1.5 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                        metadataExportScope === 'filtered'
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      View ({filteredStudies.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetadataExportScope('included')}
                      className={`px-1.5 py-1 rounded-md font-bold cursor-pointer transition-colors ${
                        metadataExportScope === 'included'
                          ? 'bg-emerald-700 text-white'
                          : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      Incl. ({includedFullTextStudies.length})
                    </button>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-1.5 space-y-0.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1.5 pb-0.5">
                    Download Format
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBulkDownloadMetadata('ris')}
                    className="w-full flex items-center justify-between px-2 py-1.5 hover:bg-indigo-50 rounded-lg text-xs font-semibold text-slate-700 hover:text-indigo-900 cursor-pointer"
                  >
                    <span className="flex items-center space-x-2">
                      <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                      <span>RIS (.ris)</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">EndNote/Zotero</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkDownloadMetadata('csv')}
                    className="w-full flex items-center justify-between px-2 py-1.5 hover:bg-emerald-50 rounded-lg text-xs font-semibold text-slate-700 hover:text-emerald-900 cursor-pointer"
                  >
                    <span className="flex items-center space-x-2">
                      <FileText className="w-3.5 h-3.5 text-emerald-600" />
                      <span>CSV (.csv)</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">All columns</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkDownloadMetadata('xlsx')}
                    className="w-full flex items-center justify-between px-2 py-1.5 hover:bg-teal-50 rounded-lg text-xs font-semibold text-slate-700 hover:text-teal-900 cursor-pointer"
                  >
                    <span className="flex items-center space-x-2">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600" />
                      <span>Excel (.xlsx)</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">Formatted sheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkDownloadMetadata('bib')}
                    className="w-full flex items-center justify-between px-2 py-1.5 hover:bg-amber-50 rounded-lg text-xs font-semibold text-slate-700 hover:text-amber-900 cursor-pointer"
                  >
                    <span className="flex items-center space-x-2">
                      <Code2 className="w-3.5 h-3.5 text-amber-600" />
                      <span>BibTeX (.bib)</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">LaTeX/JabRef</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Single-click Bulk Download all Included PDFs as ZIP */}
          <button
            type="button"
            onClick={handleBulkDownloadIncludedPdfs}
            disabled={isBulkDownloadingPdfs || includedFullTextStudies.length === 0}
            className="flex items-center space-x-1.5 px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer transition-all disabled:opacity-50"
            title="Download all included PDFs inside a single .zip archive (files named: first 3 title words + author first name)"
          >
            <Download className="w-3.5 h-3.5 text-emerald-200" />
            <span>
              {isBulkDownloadingPdfs
                ? `Creating ZIP (${bulkDownloadProgress?.current || 0}/${bulkDownloadProgress?.total || 0})...`
                : `Bulk Download Included PDFs (.zip) (${includedFullTextStudies.length})`}
            </span>
          </button>

          <button
            onClick={onNavigateToScreening}
            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-bold transition-colors cursor-pointer"
          >
            &larr; 3. Screening
          </button>
          <button
            onClick={onNavigateToSummaryTable}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold shadow-xs cursor-pointer"
          >
            <TableProperties className="w-3.5 h-3.5 text-teal-400" />
            <span>5. Tables &rarr;</span>
          </button>
        </div>
      </div>

      {/* Active Two-Area Boolean Keywords Bar */}
      <div className="bg-slate-50/90 border-b border-slate-200 px-4 py-2 space-y-1.5 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-700 flex items-center space-x-1">
              <Tag className="w-3 h-3 text-teal-700" />
              <span>Full-Text Boolean Keywords:</span>
            </span>
            {onUpdateProject ? (
              <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProject({
                      ...project,
                      inclusionKeywordGroupA: activeGroupA,
                      inclusionKeywordGroupB: activeGroupB,
                      inclusionBooleanOperator: 'AND',
                      inclusionKeywords: mergeInclusionKeywordGroups(activeGroupA, activeGroupB),
                    })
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
                    onUpdateProject({
                      ...project,
                      inclusionKeywordGroupA: activeGroupA,
                      inclusionKeywordGroupB: activeGroupB,
                      inclusionBooleanOperator: 'OR',
                      inclusionKeywords: mergeInclusionKeywordGroups(activeGroupA, activeGroupB),
                    })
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
          </div>
          {onUpdateProject && (project.inclusionKeywords.length > 0 || project.exclusionKeywords.length > 0) && (
            <button
              type="button"
              onClick={() =>
                onUpdateProject({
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

        <div className="flex flex-wrap items-center gap-2">
          {/* Area 1 */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white border border-emerald-200 rounded-lg px-2 py-1">
            <span className="font-bold text-emerald-800 text-[10px]">Area 1 ({activeGroupA.length}):</span>
            {activeGroupA.map((kw) => (
              <span
                key={`ft-a-${kw}`}
                className="inline-flex items-center space-x-1 px-1.5 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded font-medium"
              >
                <span>{kw}</span>
                {onUpdateProject && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextA = activeGroupA.filter((k) => k !== kw);
                      onUpdateProject({
                        ...project,
                        inclusionKeywordGroupA: nextA,
                        inclusionKeywordGroupB: activeGroupB,
                        inclusionKeywords: mergeInclusionKeywordGroups(nextA, activeGroupB),
                      });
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
                  const tokens = quickGroupAInput.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
                  if (tokens.length === 0) return;
                  const nextA = [...activeGroupA];
                  for (const t of tokens) {
                    if (!nextA.some((k) => k.toLowerCase() === t.toLowerCase())) nextA.push(t);
                  }
                  onUpdateProject({
                    ...project,
                    inclusionKeywordGroupA: nextA,
                    inclusionKeywordGroupB: activeGroupB,
                    inclusionBooleanOperator: project.inclusionBooleanOperator || activeBooleanOp,
                    inclusionKeywords: mergeInclusionKeywordGroups(nextA, activeGroupB),
                  });
                  setQuickGroupAInput('');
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
                key={`ft-b-${kw}`}
                className="inline-flex items-center space-x-1 px-1.5 py-0.5 bg-teal-50 border border-teal-200 text-teal-900 rounded font-medium"
              >
                <span>{kw}</span>
                {onUpdateProject && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextB = activeGroupB.filter((k) => k !== kw);
                      onUpdateProject({
                        ...project,
                        inclusionKeywordGroupA: activeGroupA,
                        inclusionKeywordGroupB: nextB,
                        inclusionKeywords: mergeInclusionKeywordGroups(activeGroupA, nextB),
                      });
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
                  const tokens = quickGroupBInput.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
                  if (tokens.length === 0) return;
                  const nextB = [...activeGroupB];
                  for (const t of tokens) {
                    if (!nextB.some((k) => k.toLowerCase() === t.toLowerCase())) nextB.push(t);
                  }
                  onUpdateProject({
                    ...project,
                    inclusionKeywordGroupA: activeGroupA,
                    inclusionKeywordGroupB: nextB,
                    inclusionBooleanOperator: project.inclusionBooleanOperator || activeBooleanOp,
                    inclusionKeywords: mergeInclusionKeywordGroups(activeGroupA, nextB),
                  });
                  setQuickGroupBInput('');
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
                key={`ft-e-${kw}`}
                className="inline-flex items-center space-x-1 px-1.5 py-0.5 bg-rose-50 border border-rose-200 text-rose-900 rounded font-medium"
              >
                <span>{kw}</span>
                {onUpdateProject && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProject({
                        ...project,
                        exclusionKeywords: project.exclusionKeywords.filter((k) => k !== kw),
                      })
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
                  const tokens = quickExclusionInput.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
                  if (tokens.length === 0) return;
                  const nextExc = [...project.exclusionKeywords];
                  for (const t of tokens) {
                    if (!nextExc.some((k) => k.toLowerCase() === t.toLowerCase())) nextExc.push(t);
                  }
                  onUpdateProject({
                    ...project,
                    exclusionKeywords: nextExc,
                  });
                  setQuickExclusionInput('');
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
      </div>

      {/* DOI Check & Full-Text PDF Download Report Banner */}
      {doiBatchReport && doiBatchReport.length > 0 && (
        <div className="bg-white border-b border-teal-200 px-4 py-2 text-[11px] shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-900">DOI Check &amp; PDF Upload Summary:</span>
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold tabular-nums">
                Downloaded &amp; Uploaded: {doiBatchReport.filter((r) => r.status === 'downloaded').length}
              </span>
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold tabular-nums">
                Paywalled / Manual Upload: {doiBatchReport.filter((r) => r.status === 'paywalled').length}
              </span>
              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold tabular-nums">
                No DOI Found: {doiBatchReport.filter((r) => r.status === 'no_doi').length}
              </span>
            </div>
            <div className="flex items-center space-x-2">
              {stage2Summary.includedCount > 0 && (
                <button
                  type="button"
                  onClick={onNavigateToSummaryTable}
                  className="px-2.5 py-1 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-md cursor-pointer"
                >
                  Open 5. Tables &rarr;
                </button>
              )}
              <button
                type="button"
                onClick={() => setDoiBatchReport(null)}
                className="text-slate-400 hover:text-slate-700 p-0.5 rounded cursor-pointer"
                title="Dismiss DOI batch report"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="max-h-28 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg bg-slate-50/70 titles-side-scrollbar">
            {doiBatchReport.map((entry) => (
              <div key={entry.studyId} className="px-2.5 py-1 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2 min-w-0 flex-1">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                      entry.status === 'downloaded'
                        ? 'bg-emerald-600 text-white'
                        : entry.status === 'paywalled'
                        ? 'bg-amber-200 text-amber-950'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {entry.status === 'downloaded'
                      ? `Uploaded (${entry.numPages || 1}p)`
                      : entry.status === 'paywalled'
                      ? 'Paywalled'
                      : 'No DOI'}
                  </span>
                  {entry.doi && (
                    <span className="font-mono text-[10px] text-teal-800 bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200 shrink-0">
                      {entry.doi}
                    </span>
                  )}
                  <span className="font-semibold text-slate-800 truncate">
                    <HighlightedText
                      text={entry.title}
                      inclusionKeywords={effectiveInclusionKeywords}
                      exclusionKeywords={project.exclusionKeywords}
                      searchQuery={searchQuery}
                      enabled={highlightKeywords}
                    />
                  </span>
                </div>
                <div className="flex items-center space-x-2 shrink-0">
                  {entry.landingUrl && (
                    <a
                      href={entry.landingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] font-bold text-teal-700 hover:underline flex items-center space-x-0.5"
                    >
                      <span>DOI Page</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudyId(entry.studyId);
                      setViewMode('embedded_pdf');
                    }}
                    className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 cursor-pointer"
                  >
                    Open Study
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Split Layout */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Left: Eligible Full-Text Studies List */}
        <div className="w-80 md:w-96 border-r border-slate-200 bg-white flex flex-col h-full overflow-hidden shrink-0 min-h-0 relative">
          <div className="p-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-600 flex items-center justify-between shrink-0">
            <div className="flex items-center space-x-1.5 truncate">
              <ListOrdered className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span className="font-bold text-slate-800">
                Showing {displayedStudies.length} of {filteredStudies.length} eligible
              </span>
            </div>
            {currentStudyIndex >= 0 && (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-100 text-teal-800 border border-teal-200 shrink-0">
                #{currentStudyIndex + 1}
              </span>
            )}
          </div>

          <div className="px-2.5 py-1.5 bg-slate-100/70 border-b border-slate-200 flex items-center justify-between text-xs shrink-0 gap-2">
            <div className="flex items-center space-x-1">
              <button
                onClick={scrollToTop}
                className="px-2 py-0.5 rounded bg-white hover:bg-slate-200 border border-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer flex items-center space-x-0.5"
              >
                <ChevronsUp className="w-3 h-3 text-teal-700" />
                <span>Top</span>
              </button>
              <button
                onClick={scrollToActive}
                className="px-2 py-0.5 rounded bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-[10px] font-bold cursor-pointer flex items-center space-x-0.5"
              >
                <LocateFixed className="w-3 h-3 text-teal-700" />
                <span>Active</span>
              </button>
              <button
                onClick={scrollToBottom}
                className="px-2 py-0.5 rounded bg-white hover:bg-slate-200 border border-slate-200 text-slate-700 text-[10px] font-bold cursor-pointer flex items-center space-x-0.5"
              >
                <ChevronsDown className="w-3 h-3 text-teal-700" />
                <span>Bottom</span>
              </button>
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter..."
              className="w-24 text-[11px] px-2 py-0.5 bg-white border border-slate-200 rounded outline-none focus:ring-1 focus:ring-teal-700"
            />
          </div>

          <div className="flex-1 flex overflow-hidden min-h-0 relative">
            <div
              ref={listContainerRef}
              className="flex-1 titles-side-scrollbar divide-y divide-slate-100 min-h-0"
            >
              {displayedStudies.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No eligible studies match this filter.
                </div>
              ) : (
                displayedStudies.map((study, idx) => {
                  const isSelected = study.id === selectedStudy?.id;
                  const studyHasPdf = hasStudyFullText(study);
                  const classified = classifyFullTextStudy(study);
                  const studyIncluded = classified.category === 'INCLUDED';
                  const studyExcludedExplicit = classified.category === 'EXCLUDED_EXPLICIT';
                  const isUnavailableFt = classified.category === 'EXCLUDED_UNAVAILABLE';
                  const globalIndex = selectedChunkIndex === -1 ? idx : selectedChunkIndex * CHUNK_SIZE + idx;

                  return (
                    <div
                      key={study.id}
                      id={`ft-study-item-${study.id}`}
                      onClick={() => setSelectedStudyId(study.id)}
                      className={`p-3 text-left cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-teal-50/80 border-l-4 border-teal-700'
                          : 'hover:bg-slate-50 border-l-4 border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] mb-1">
                        <div className="flex items-center space-x-1.5">
                          <span className="font-mono font-bold text-slate-400 bg-slate-100 px-1 py-0.5 rounded">
                            #{globalIndex + 1}
                          </span>
                          {studyIncluded ? (
                            <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              Included
                            </span>
                          ) : studyExcludedExplicit ? (
                            <span className="font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                              {study.fullTextExclusionCode || 'Excluded'}
                            </span>
                          ) : isUnavailableFt ? (
                            <span className="font-bold text-rose-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-300">
                              PDF Not Attached
                            </span>
                          ) : (
                            <span className="font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                              Pending
                            </span>
                          )}
                          {studyHasPdf ? (
                            <span className="text-teal-700 font-semibold flex items-center space-x-0.5">
                              <FileCheck className="w-3 h-3 text-teal-600" />
                              <span>PDF Attached</span>
                            </span>
                          ) : isUnavailableFt ? (
                            <span className="text-amber-600 font-medium">Upload PDF</span>
                          ) : (
                            <span className="text-amber-600 font-medium">PDF Not Attached</span>
                          )}
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">{study.year}</span>
                      </div>

                      <h4 className="font-semibold text-slate-900 line-clamp-2 leading-snug text-xs">
                        <HighlightedText
                          text={study.title}
                          inclusionKeywords={effectiveInclusionKeywords}
                          exclusionKeywords={project.exclusionKeywords}
                          searchQuery={searchQuery}
                          enabled={highlightKeywords}
                        />
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        <HighlightedText
                          text={`${study.authors} • ${study.journal}`}
                          inclusionKeywords={effectiveInclusionKeywords}
                          exclusionKeywords={project.exclusionKeywords}
                          searchQuery={searchQuery}
                          enabled={highlightKeywords}
                        />
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            <SideScrollRail
              containerRef={listContainerRef}
              totalItems={displayedStudies.length}
              activeItemIndex={currentStudyIndex >= 0 ? currentStudyIndex : undefined}
              label="Studies"
              onScrollToActive={scrollToActive}
            />
          </div>
        </div>

        {/* Right: Full-Text Document Reader, Checklist & Screening Log */}
        {selectedStudy ? (
          <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-100/70 p-4 space-y-3 min-h-0">
            {/* Study Header & Decision Actions */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center space-x-2 text-xs text-slate-500">
                    <span className="font-mono bg-teal-50 text-teal-800 border border-teal-200 px-1.5 py-0.5 rounded font-bold">
                      Study #{currentStudyIndex + 1}
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-slate-700">
                      <HighlightedText
                        text={selectedStudy.journal}
                        inclusionKeywords={effectiveInclusionKeywords}
                        exclusionKeywords={project.exclusionKeywords}
                        searchQuery={searchQuery}
                        enabled={highlightKeywords}
                      />
                    </span>
                    <span>•</span>
                    <span className="font-mono">{selectedStudy.year}</span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900 leading-snug mt-1">
                    <HighlightedText
                      text={selectedStudy.title}
                      inclusionKeywords={effectiveInclusionKeywords}
                      exclusionKeywords={project.exclusionKeywords}
                      searchQuery={searchQuery}
                      enabled={highlightKeywords}
                    />
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    onClick={handleSingleFullTextAiScreen}
                    disabled={isSingleAiScreening}
                    className="flex items-center space-x-1.5 px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className={`w-4 h-4 ${isSingleAiScreening ? 'animate-spin' : ''}`} />
                    <span>{isSingleAiScreening ? 'Evaluating PDF...' : 'AI Screen PDF'}</span>
                  </button>
                  <button
                    onClick={() => {
                      setSelectedInclusionReason(
                        selectedStudy.fullTextInclusionReason ||
                          selectedStudy.inclusionReason ||
                          allInclusionReasons[0]
                      );
                      setCustomInclusionInput('');
                      setIsInclusionModalOpen(true);
                    }}
                    className="flex items-center space-x-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Include in Synthesis</span>
                  </button>
                  <button
                    onClick={() => {
                      const def = STAGE2_EXCLUSION_CODES[0];
                      setSelectedExclusionCode(selectedStudy.fullTextExclusionCode || def.code);
                      setSelectedExclusionReason(
                        selectedStudy.fullTextExclusionReason || `[${def.code}] ${def.reason}`
                      );
                      setCustomExclusionInput('');
                      setIsExclusionModalOpen(true);
                    }}
                    className="flex items-center space-x-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" />
                    <span>Exclude Study</span>
                  </button>
                </div>
              </div>

              {/* Active Inclusion/Exclusion/AI Decision Banner */}
              {(selectedStudy.fullTextAiScreening ||
                selectedStudy.fullTextStatus === 'EXCLUDED_FULLTEXT' ||
                selectedStudy.fullTextInclusionReason) && (
                <div
                  className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                    selectedStudy.fullTextStatus === 'EXCLUDED_FULLTEXT' ||
                    selectedStudy.fullTextAiScreening?.recommendation === 'EXCLUDE'
                      ? 'bg-rose-50/80 border-rose-200 text-rose-950'
                      : selectedStudy.fullTextExclusionCode === 'FT09'
                      ? 'bg-amber-50/80 border-amber-200 text-amber-950'
                      : 'bg-emerald-50/80 border-emerald-200 text-emerald-950'
                  }`}
                >
                  <div className="space-y-0.5">
                    {selectedStudy.fullTextStatus === 'EXCLUDED_FULLTEXT' ? (
                      <>
                        <div className="font-bold flex items-center space-x-2">
                          <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          <span>
                            Excluded {selectedStudy.fullTextExclusionCode ? `[${selectedStudy.fullTextExclusionCode}]` : ''}:{' '}
                            <HighlightedText
                              text={selectedStudy.fullTextExclusionReason || ''}
                              inclusionKeywords={effectiveInclusionKeywords}
                              exclusionKeywords={project.exclusionKeywords}
                              searchQuery={searchQuery}
                              enabled={highlightKeywords}
                            />
                          </span>
                        </div>
                        {selectedStudy.fullTextAiScreening?.rationale && (
                          <p className="text-[11px] opacity-90">
                            <HighlightedText
                              text={selectedStudy.fullTextAiScreening.rationale}
                              inclusionKeywords={effectiveInclusionKeywords}
                              exclusionKeywords={project.exclusionKeywords}
                              searchQuery={searchQuery}
                              enabled={highlightKeywords}
                            />
                          </p>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="font-bold flex items-center space-x-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          <span>
                            Full-Text Status: Included —{' '}
                            <HighlightedText
                              text={
                                selectedStudy.fullTextInclusionReason ||
                                selectedStudy.fullTextAiScreening?.inclusionReasons?.[0] ||
                                'Meets all mandatory protocol criteria'
                              }
                              inclusionKeywords={effectiveInclusionKeywords}
                              exclusionKeywords={project.exclusionKeywords}
                              searchQuery={searchQuery}
                              enabled={highlightKeywords}
                            />
                          </span>
                        </div>
                        {selectedStudy.fullTextAiScreening?.rationale && (
                          <p className="text-[11px] opacity-90">
                            <HighlightedText
                              text={selectedStudy.fullTextAiScreening.rationale}
                              inclusionKeywords={effectiveInclusionKeywords}
                              exclusionKeywords={project.exclusionKeywords}
                              searchQuery={searchQuery}
                              enabled={highlightKeywords}
                            />
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedStudy.fullTextAiScreening?.matchedInclusionKeywords?.length ? (
                      <span className="text-[11px] font-semibold bg-white/80 px-2 py-0.5 rounded border border-emerald-200 text-emerald-800">
                        Matched: {selectedStudy.fullTextAiScreening.matchedInclusionKeywords.join(', ')}
                      </span>
                    ) : null}
                    {activeChecklist.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setViewMode('checklist')}
                        className="text-[11px] font-bold bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Checklist: {activeChecklist.filter((c) => c.status === 'PASS').length}/{activeChecklist.length} Passed
                      </button>
                    )}
                    {(selectedStudy.fullTextStatus === 'READY_FOR_EXTRACTION' ||
                      selectedStudy.fullTextStatus === 'EXTRACTED') && (
                      <button
                        type="button"
                        onClick={onNavigateToSummaryTable}
                        className="text-[11px] font-bold bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1 rounded-lg shadow-xs cursor-pointer flex items-center space-x-1"
                      >
                        <TableProperties className="w-3.5 h-3.5" />
                        <span>Send to 5. Structured Tables &rarr;</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Publisher Links & PDF Upload/Fetch Bar */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                {doiUrl && (
                  <a
                    href={doiUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center space-x-1 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-semibold"
                  >
                    <span>DOI Link</span>
                    <ExternalLink className="w-3 h-3 text-slate-500" />
                  </a>
                )}
                {selectedStudy?.fullTextLandingUrl && selectedStudy.fullTextLandingUrl !== doiUrl && (
                  <a
                    href={selectedStudy.fullTextLandingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center space-x-1 px-2.5 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 rounded-lg border border-teal-200 font-semibold"
                    title="Open resolved journal article webpage"
                  >
                    <span>Journal Page</span>
                    <ExternalLink className="w-3 h-3 text-teal-600" />
                  </a>
                )}
                <a
                  href={pubmedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-semibold"
                >
                  <span>PubMed</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
                <a
                  href={scholarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-semibold"
                >
                  <span>Google Scholar</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>
                <a
                  href={europePmcUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center space-x-1 px-2.5 py-1 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg border border-slate-200 font-semibold"
                >
                  <span>Europe PMC</span>
                  <ExternalLink className="w-3 h-3 text-slate-500" />
                </a>

                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleAutoFetchSingle()}
                    disabled={isAutoFetching}
                    className="flex items-center space-x-1.5 px-3 py-1.5 bg-gradient-to-r from-teal-700 to-teal-800 hover:from-teal-800 hover:to-teal-900 text-white rounded-lg text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${isAutoFetching ? 'animate-spin text-amber-300' : 'text-teal-200'}`} />
                    <span>
                      {isAutoFetching
                        ? 'Checking DOI & Web PDF...'
                        : hasPdf
                        ? 'Re-Download PDF via DOI'
                        : 'Check DOI & Download PDF'}
                    </span>
                  </button>

                  {!hasPdf && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowWebPageFetchBar((v) => !v);
                        if (!webPageUrlInput) {
                          setWebPageUrlInput(selectedStudy.fullTextLandingUrl || doiUrl || '');
                        }
                      }}
                      className={`flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                        showWebPageFetchBar
                          ? 'bg-teal-50 text-teal-800 border-teal-300'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                      title="Open a webpage or paste its PDF link to download and attach automatically"
                    >
                      <Globe className="w-3.5 h-3.5 text-teal-700" />
                      <span>Web Page PDF</span>
                    </button>
                  )}

                  <input
                    type="file"
                    accept=".pdf,.txt,.doc,.docx"
                    onChange={handleFileUpload}
                    className="hidden"
                    id="pdf-upload-input"
                  />
                  <label
                    htmlFor="pdf-upload-input"
                    className="flex items-center space-x-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg cursor-pointer shadow-xs transition-colors"
                  >
                    <UploadCloud className="w-3 h-3" />
                    <span>{isUploadingPdf ? 'Uploading...' : hasPdf ? 'Replace PDF' : 'Upload PDF'}</span>
                  </label>
                </div>
              </div>

              {!hasPdf && showWebPageFetchBar && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (webPageUrlInput.trim()) {
                      handleAutoFetchSingle(webPageUrlInput.trim());
                    }
                  }}
                  className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs"
                >
                  <Globe className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <input
                    type="url"
                    value={webPageUrlInput}
                    onChange={(e) => setWebPageUrlInput(e.target.value)}
                    placeholder="Paste article web page URL or copied PDF link..."
                    className="flex-1 min-w-[220px] px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs outline-none focus:ring-1 focus:ring-teal-600"
                  />
                  <button
                    type="submit"
                    disabled={isAutoFetching || !webPageUrlInput.trim()}
                    className="px-3 py-1 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg text-xs cursor-pointer disabled:opacity-50"
                  >
                    {isAutoFetching ? 'Downloading...' : 'Download Web PDF & Upload'}
                  </button>
                </form>
              )}
            </div>

            {/* View Mode Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white px-3 py-1.5 rounded-lg border border-slate-200 shrink-0">
              <div className="flex flex-wrap items-center gap-1">
                <span className="font-bold text-slate-500 uppercase text-[10px] mr-1">View Mode:</span>
                <button
                  onClick={() => setViewMode('embedded_pdf')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer flex items-center space-x-1 ${
                    viewMode === 'embedded_pdf' ? 'bg-teal-700 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>Visual PDF Reader</span>
                </button>
                <button
                  onClick={() => setViewMode('formatted')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer flex items-center space-x-1 ${
                    viewMode === 'formatted' ? 'bg-teal-700 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <BookOpen className="w-3 h-3" />
                  <span>Clean Manuscript</span>
                </button>
                <button
                  onClick={() => setViewMode('raw_text')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer flex items-center space-x-1 ${
                    viewMode === 'raw_text' ? 'bg-teal-700 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="w-3 h-3" />
                  <span>Transcript Text</span>
                </button>
                <button
                  onClick={() => setViewMode('checklist')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer flex items-center space-x-1 ${
                    viewMode === 'checklist' ? 'bg-teal-700 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <ClipboardCheck className="w-3 h-3" />
                  <span>Eligibility Checklist</span>
                </button>
                <button
                  onClick={() => setViewMode('screening_log')}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer flex items-center space-x-1 ${
                    viewMode === 'screening_log' ? 'bg-teal-700 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Table2 className="w-3 h-3" />
                  <span>Screening Log Table ({eligibleStudies.length})</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center space-x-1 font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={highlightKeywords}
                    onChange={(e) => setHighlightKeywords(e.target.checked)}
                    className="accent-yellow-500 cursor-pointer"
                  />
                  <span className="inline-block w-2.5 h-2.5 rounded-xs bg-yellow-300 border border-yellow-500" />
                  <span>Highlight Keywords</span>
                </label>

                {(viewMode === 'formatted' || viewMode === 'raw_text') && (
                  <div className="flex items-center space-x-1.5">
                    <span className="text-[10px] text-slate-400 font-semibold">Section:</span>
                    {(['all', 'abstract', 'methods', 'intervention', 'results', 'bias'] as const).map((sec) => (
                      <button
                        key={sec}
                        onClick={() => setActiveSection(sec)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold capitalize transition-colors cursor-pointer ${
                          activeSection === sec ? 'bg-teal-100 text-teal-800' : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        {sec}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Active Viewer / Checklist / Log Content */}
            <div className="flex-1 flex flex-col overflow-hidden min-h-0">
              {viewMode === 'embedded_pdf' ? (
                <VisualPdfViewer
                  study={selectedStudy}
                  refreshKey={pdfRefreshKey}
                  inclusionKeywords={highlightKeywords ? effectiveInclusionKeywords : []}
                  exclusionKeywords={highlightKeywords ? project.exclusionKeywords : []}
                  searchQuery={searchQuery}
                  onAutoFetchPdf={() => handleAutoFetchSingle()}
                  isAutoFetching={isAutoFetching}
                  onTriggerManualUpload={() => document.getElementById('pdf-upload-input')?.click()}
                  onFetchFromUrl={(url) => handleAutoFetchSingle(url)}
                  onDropPdfFile={uploadPdfFile}
                />
              ) : viewMode === 'raw_text' ? (
                <div className="flex-1 bg-slate-900 text-slate-100 rounded-xl p-5 overflow-y-auto font-mono text-xs leading-relaxed whitespace-pre-wrap titles-side-scrollbar">
                  {cleanStudyContent ? (
                    <HighlightedText
                      text={cleanStudyContent}
                      inclusionKeywords={effectiveInclusionKeywords}
                      exclusionKeywords={project.exclusionKeywords}
                      searchQuery={searchQuery}
                      enabled={highlightKeywords}
                    />
                  ) : (
                    'No full text extracted for this study yet.'
                  )}
                </div>
              ) : viewMode === 'formatted' ? (
                <div className="flex-1 bg-white border border-slate-200 rounded-xl p-6 overflow-y-auto font-serif text-slate-800 text-xs leading-relaxed titles-side-scrollbar">
                  {(() => {
                    const sec = extractPaperSection(cleanStudyContent, activeSection, selectedStudy);
                    return (
                      <div className="whitespace-pre-wrap">
                        <HighlightedText
                          text={sec.content || cleanStudyContent}
                          inclusionKeywords={effectiveInclusionKeywords}
                          exclusionKeywords={project.exclusionKeywords}
                          searchQuery={searchQuery}
                          enabled={highlightKeywords}
                        />
                      </div>
                    );
                  })()}
                </div>
              ) : viewMode === 'checklist' ? (
                <div className="flex-1 bg-white border border-slate-200 rounded-xl p-5 overflow-y-auto space-y-4 titles-side-scrollbar text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        8-Rule Whole-PDF Screening Checklist
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Evaluates Topic, Population, Concept, Context, Study Type, Outcomes, Publication Type, and Date/Language across the whole PDF — enforcing only rules active in your review protocol.
                      </p>
                    </div>
                    <button
                      onClick={handleSingleFullTextAiScreen}
                      disabled={isSingleAiScreening}
                      className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg text-xs cursor-pointer"
                    >
                      {isSingleAiScreening ? 'Evaluating Whole PDF...' : 'Run / Refresh Checklist'}
                    </button>
                  </div>

                  {activeChecklist.length === 0 ? (
                    <div className="p-6 text-center bg-slate-50 rounded-xl text-slate-500 space-y-2">
                      <AlertCircle className="w-6 h-6 text-slate-400 mx-auto" />
                      <p>Click "AI Screen PDF" or "Run / Refresh Checklist" to evaluate the whole PDF against your protocol rules.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {activeChecklist.map((item) => (
                        <div
                          key={item.id}
                          className={`p-3 rounded-xl border flex items-start justify-between gap-3 ${
                            item.status === 'PASS'
                              ? item.applicable === false
                                ? 'bg-slate-50/70 border-slate-200'
                                : 'bg-emerald-50/50 border-emerald-200'
                              : 'bg-rose-50/50 border-rose-200'
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="font-bold text-slate-900 flex flex-wrap items-center gap-2">
                              <span>
                                <HighlightedText
                                  text={item.criterion}
                                  inclusionKeywords={effectiveInclusionKeywords}
                                  exclusionKeywords={project.exclusionKeywords}
                                  searchQuery={searchQuery}
                                  enabled={highlightKeywords}
                                />
                              </span>
                              {item.applicable === false ? (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded">
                                  Optional / Not Restricted
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 bg-teal-100 text-teal-800 rounded">
                                  Protocol Rule
                                </span>
                              )}
                              {item.status === 'FAIL' && item.codeOnFail && (
                                <span className="font-mono text-[10px] px-1.5 py-0.5 bg-rose-200 text-rose-900 rounded">
                                  {item.codeOnFail}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600">
                              <HighlightedText
                                text={item.evidence}
                                inclusionKeywords={effectiveInclusionKeywords}
                                exclusionKeywords={project.exclusionKeywords}
                                searchQuery={searchQuery}
                                enabled={highlightKeywords}
                              />
                            </p>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              item.status === 'PASS'
                                ? item.applicable === false
                                  ? 'bg-slate-500 text-white'
                                  : 'bg-emerald-600 text-white'
                                : 'bg-rose-600 text-white'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex-1 bg-white border border-slate-200 rounded-xl p-5 overflow-y-auto space-y-4 titles-side-scrollbar text-xs">
                  {/* Final Summary + Export CSV */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Stage 2 Full-Text Screening Log &amp; PRISMA Summary
                      </h3>
                      <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px]">
                        <span>
                          Screened: <strong className="font-mono text-slate-900">{stage2Summary.total}</strong>
                        </span>
                        <span className="text-emerald-700 font-bold">
                          Included: <span className="font-mono">{stage2Summary.includedCount}</span>
                        </span>
                        <span className="text-rose-700 font-bold">
                          Excluded by Full Text (PRISMA): <span className="font-mono">{stage2Summary.excludedCount}</span>
                        </span>
                        <span className="text-amber-700 font-bold">
                          Full Text Not Available: <span className="font-mono">{stage2Summary.awaitingCount}</span>
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        exportFullTextScreeningLogCsv(
                          eligibleStudies,
                          `${project.title.slice(0, 24).replace(/[^a-zA-Z0-9]/g, '_')}_FullText_Log.csv`
                        )
                      }
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-xs cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-teal-400" />
                      <span>Export CSV Log</span>
                    </button>
                  </div>

                  {/* Standardized Screening Output Table */}
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead className="bg-slate-100 text-slate-700 font-bold uppercase text-[10px]">
                        <tr>
                          <th className="p-2.5 border-b border-slate-200">ID</th>
                          <th className="p-2.5 border-b border-slate-200">Article Title</th>
                          <th className="p-2.5 border-b border-slate-200">Year</th>
                          <th className="p-2.5 border-b border-slate-200">Decision</th>
                          <th className="p-2.5 border-b border-slate-200">Primary Code / Reason</th>
                          <th className="p-2.5 border-b border-slate-200">Explanation</th>
                          <th className="p-2.5 border-b border-slate-200">Criteria</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {eligibleStudies.map((st, i) => {
                          const classified = classifyFullTextStudy(st);
                          const isInc = classified.category === 'INCLUDED';
                          const isExcExplicit = classified.category === 'EXCLUDED_EXPLICIT';
                          const isUnavailableFt = classified.category === 'EXCLUDED_UNAVAILABLE';
                          const cl = st.fullTextChecklist || st.fullTextAiScreening?.checklist || [];
                          const passedCount = cl.filter((c) => c.status === 'PASS').length;

                          return (
                            <tr
                              key={st.id}
                              onClick={() => {
                                setSelectedStudyId(st.id);
                                setViewMode('checklist');
                              }}
                              className="hover:bg-slate-50 cursor-pointer"
                            >
                              <td className="p-2.5 font-mono text-slate-500">#{i + 1}</td>
                              <td className="p-2.5 font-semibold text-slate-900 max-w-xs truncate">
                                <HighlightedText
                                  text={st.title}
                                  inclusionKeywords={effectiveInclusionKeywords}
                                  exclusionKeywords={project.exclusionKeywords}
                                  searchQuery={searchQuery}
                                  enabled={highlightKeywords}
                                />
                              </td>
                              <td className="p-2.5 font-mono text-slate-600">{st.year}</td>
                              <td className="p-2.5">
                                {isInc ? (
                                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                                    Include
                                  </span>
                                ) : isExcExplicit ? (
                                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                                    Exclude
                                  </span>
                                ) : isUnavailableFt ? (
                                  <span className="px-2 py-0.5 rounded bg-amber-100 text-rose-800 font-bold">
                                    PDF Not Attached
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                                    Pending
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5 font-mono text-slate-700 max-w-[180px] truncate">
                                <HighlightedText
                                  text={
                                    isInc
                                      ? st.fullTextInclusionReason || 'All criteria met'
                                      : isUnavailableFt
                                      ? 'Full text not available'
                                      : st.fullTextExclusionCode || st.fullTextExclusionReason || '—'
                                  }
                                  inclusionKeywords={effectiveInclusionKeywords}
                                  exclusionKeywords={project.exclusionKeywords}
                                  searchQuery={searchQuery}
                                  enabled={highlightKeywords}
                                />
                              </td>
                              <td className="p-2.5 text-slate-600 max-w-xs truncate">
                                <HighlightedText
                                  text={
                                    isInc
                                      ? st.fullTextAiScreening?.rationale || st.fullTextInclusionReason || 'Eligible'
                                      : isUnavailableFt
                                      ? 'Upload PDF or fetch via DOI to include in synthesis'
                                      : st.fullTextExclusionReason || st.fullTextAiScreening?.rationale || '—'
                                  }
                                  inclusionKeywords={effectiveInclusionKeywords}
                                  exclusionKeywords={project.exclusionKeywords}
                                  searchQuery={searchQuery}
                                  enabled={highlightKeywords}
                                />
                              </td>
                              <td className="p-2.5 font-mono text-slate-600">
                                {cl.length > 0 ? `${passedCount}/${cl.length}` : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400">
            Select a study to view full text and appraisal.
          </div>
        )}
      </div>

      {/* Full-Text Inclusion Reason Modal */}
      {isInclusionModalOpen && selectedStudy && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Include Study in Full-Text Synthesis
                  </h3>
                  <p className="text-[11px] text-slate-500 line-clamp-1 max-w-md">{selectedStudy.title}</p>
                </div>
              </div>
              <button
                onClick={() => setIsInclusionModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Select Primary Inclusion Reason:
              </label>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 titles-side-scrollbar">
                {allInclusionReasons.map((reason) => {
                  const isSelected = selectedInclusionReason === reason;
                  return (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => setSelectedInclusionReason(reason)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span>{reason}</span>
                      {isSelected && (
                        <span className="text-[10px] bg-emerald-200 text-emerald-900 px-2 py-0.5 rounded font-bold">
                          Selected
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Add More Custom Inclusion Reason (Saved to Protocol):
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customInclusionInput}
                    onChange={(e) => setCustomInclusionInput(e.target.value)}
                    placeholder="e.g. Reports validated subgroup readmission outcomes..."
                    className="flex-1 text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <button
                    type="button"
                    disabled={!customInclusionInput.trim()}
                    onClick={() => {
                      const clean = customInclusionInput.trim();
                      if (!clean) return;
                      saveCustomReasonToProject('inclusion', clean);
                      setSelectedInclusionReason(clean);
                      setCustomInclusionInput('');
                    }}
                    className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-xs rounded-lg cursor-pointer"
                  >
                    + Add Reason
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
              <button
                type="button"
                onClick={() => setIsInclusionModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const finalInc = customInclusionInput.trim() || selectedInclusionReason;
                  if (customInclusionInput.trim()) {
                    saveCustomReasonToProject('inclusion', customInclusionInput.trim());
                  }
                  handleConfirmInclude(finalInc);
                }}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs cursor-pointer flex items-center space-x-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirm Inclusion</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Text Priority Exclusion Code Modal (FT01–FT11 + Custom) */}
      {isExclusionModalOpen && selectedStudy && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">
                    Exclude Study from Full-Text Synthesis (FT01–FT11)
                  </h3>
                  <p className="text-[11px] text-slate-500 line-clamp-1 max-w-md">{selectedStudy.title}</p>
                </div>
              </div>
              <button
                onClick={() => setIsExclusionModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                Select Primary Exclusion Reason (Fixed Priority Order):
              </label>

              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1 titles-side-scrollbar">
                {STAGE2_EXCLUSION_CODES.map((item) => {
                  const fullLabel = `[${item.code}] ${item.reason}`;
                  const isSelected = selectedExclusionCode === item.code && selectedExclusionReason === fullLabel;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        setSelectedExclusionCode(item.code);
                        setSelectedExclusionReason(fullLabel);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-rose-50 border-rose-300 text-rose-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start space-x-2">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 shrink-0">
                          {item.code}
                        </span>
                        <div>
                          <div className="font-bold">{item.reason}</div>
                          <div className="text-[10px] text-slate-500 font-normal">{item.definition}</div>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="text-[10px] font-semibold text-rose-700 bg-rose-100 px-2 py-0.5 rounded shrink-0">
                          Selected
                        </span>
                      )}
                    </button>
                  );
                })}

                {customExclusionReasons.map((r) => {
                  const isSelected = selectedExclusionReason === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setSelectedExclusionCode('FT11');
                        setSelectedExclusionReason(r);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-rose-50 border-rose-300 text-rose-900 font-bold'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          Custom
                        </span>
                        <span>{r}</span>
                      </div>
                      {isSelected && (
                        <span className="text-[10px] font-semibold text-rose-700 bg-rose-100 px-2 py-0.5 rounded">
                          Selected
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  Add Specific Custom Exclusion Reason (Saved to Protocol):
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customExclusionInput}
                    onChange={(e) => setCustomExclusionInput(e.target.value)}
                    placeholder="e.g. Corporate context instead of public library setting..."
                    className="flex-1 text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 outline-none focus:ring-2 focus:ring-rose-500"
                  />
                  <button
                    type="button"
                    disabled={!customExclusionInput.trim()}
                    onClick={() => {
                      const clean = customExclusionInput.trim();
                      if (!clean) return;
                      saveCustomReasonToProject('exclusion', clean);
                      setSelectedExclusionCode('FT11');
                      setSelectedExclusionReason(clean);
                      setCustomExclusionInput('');
                    }}
                    className="px-3 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-bold text-xs rounded-lg cursor-pointer"
                  >
                    + Add Reason
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
              <button
                type="button"
                onClick={() => setIsExclusionModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const finalReason = customExclusionInput.trim() || selectedExclusionReason;
                  const finalCode = customExclusionInput.trim() ? 'FT11' : selectedExclusionCode;
                  if (customExclusionInput.trim()) {
                    saveCustomReasonToProject('exclusion', customExclusionInput.trim());
                  }
                  handleConfirmExclude(finalReason, finalCode);
                }}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center space-x-1.5"
              >
                <XCircle className="w-4 h-4" />
                <span>Confirm Exclusion</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
