import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Table as TableIcon,
  Plus,
  Trash2,
  Edit2,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  X,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  FileText,
  FileUp,
  Globe,
  Loader2,
  Check,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import {
  ReviewProject,
  Study,
  CustomTableColumn,
  ActiveTab,
  GradeOutcomeRow,
  GradeCertaintyLevel,
  RiskOfBiasJudgment,
  StudyRiskOfBiasAssessment,
  StudyLimitationsSynthesis,
} from '../types/review';
import {
  extractStudyDataFromText,
  ExtractedStudyData,
  buildDefaultRiskOfBiasAssessment,
  buildDefaultLimitationsSynthesis,
  buildDefaultGradeSummaryRows,
  sanitizeManuscriptText,
} from '../utils/studyDataExtractor';
import { extractStudyWithExpertAi, extractTextFromPdf, autoFetchPdf } from '../services/aiService';
import { setStudyPdfBytes, getStudyPdfBytes } from '../utils/pdfBinaryCache';
import { exportMasterWorkbookXlsx, WorkbookSheetSpec } from '../utils/exportUtils';
import { getUniqueStudies } from '../utils/dedupUtils';
import { getBooleanHighlightKeywords } from '../utils/keywordMatcher';
import { downloadStudiesPdfZip } from '../utils/pdfZipExport';
import { SideScrollRail } from './SideScrollRail';
import { HighlightedText } from './HighlightedText';

interface StructuredTableSummaryProps {
  project: ReviewProject;
  onUpdateStudy: (study: Study) => void;
  onUpdateStudies: (studies: Study[]) => void;
  onAddObjectiveQuestion: (question: any) => void;
  onUpdateProject: (project: ReviewProject) => void;
  onNavigateStage?: (tab: ActiveTab) => void;
}

const ROB_JUDGMENT_OPTIONS: RiskOfBiasJudgment[] = [
  'Low risk of bias',
  'Some concerns',
  'High risk of bias',
  'Requires Full-Text PDF (NR)',
  'NA',
];

const GRADE_RATING_OPTIONS = [
  'Not serious',
  'Serious',
  'Very serious',
  'Undetected',
  'Suspected',
  'Requires Full-Text RoB',
  'NA',
];

const GRADE_CERTAINTY_OPTIONS: GradeCertaintyLevel[] = [
  'High',
  'Moderate',
  'Low',
  'Very Low',
  'Pending GRADE appraisal',
];

const META_INCLUDED_OPTIONS: Array<'Yes' | 'No' | 'Pending'> = ['Yes', 'No', 'Pending'];

// Complete 4-Sheet Column Registry (Section 11)
const SHEET1_COLUMNS: CustomTableColumn[] = [
  { id: 's1_study_id', title: 'Study ID', description: 'Unique identifier (Author-Year)', category: 'characteristics' },
  { id: 's1_author', title: 'Author', description: 'Study authors (first/full citation)', category: 'characteristics' },
  { id: 's1_year', title: 'Publication Year', description: 'Year published', category: 'characteristics' },
  { id: 's1_title', title: 'Title', description: 'Complete manuscript title', category: 'characteristics' },
  { id: 's1_journal', title: 'Journal', description: 'Journal or publication source', category: 'characteristics' },
  { id: 's1_doi', title: 'DOI', description: 'Digital Object Identifier / URL', category: 'characteristics' },
  { id: 's1_country', title: 'Country', description: 'Location of study conduct', category: 'characteristics' },
  { id: 's1_design', title: 'Study Design', description: 'RCT, cohort, cross-sectional, qualitative, etc.', category: 'characteristics' },
  { id: 's1_setting', title: 'Study Setting', description: 'Hospital, university, community, clinic, etc.', category: 'characteristics' },
  { id: 's1_objective', title: 'Study Objective', description: 'Main study objective / research question', category: 'characteristics' },
  { id: 's1_population', title: 'Population', description: 'Target participants studied', category: 'characteristics' },
  { id: 's1_recruitment', title: 'Recruitment Method', description: 'Random, consecutive, convenience, purposive, etc.', category: 'characteristics' },
  { id: 's1_total_n', title: 'Total Sample Size', description: 'Total enrolled / analyzed N', category: 'characteristics' },
  { id: 's1_int_n', title: 'Sample Size - Intervention', description: 'Reported intervention arm N (or NA if non-intervention)', category: 'characteristics' },
  { id: 's1_ctrl_n', title: 'Sample Size - Control', description: 'Reported control arm N (or NA if non-intervention)', category: 'characteristics' },
  { id: 's1_mean_age', title: 'Mean Age', description: 'Reported Mean ± SD (strict NR if only age range/category given)', category: 'characteristics' },
  { id: 's1_age_range', title: 'Age Range', description: 'Reported minimum–maximum age or category', category: 'characteristics' },
  { id: 's1_gender', title: 'Gender / Sex Distribution', description: 'Reported female/male counts or percentages', category: 'characteristics' },
  { id: 's1_char', title: 'Participant Characteristics', description: 'Baseline demographic & clinical profile', category: 'characteristics' },
  { id: 's1_inc_crit', title: 'Inclusion Criteria', description: 'Participant eligibility inclusion rules', category: 'characteristics' },
  { id: 's1_exc_crit', title: 'Exclusion Criteria', description: 'Participant exclusion criteria', category: 'characteristics' },
  { id: 's1_int_details', title: 'Intervention Details', description: 'What was delivered (or NA for non-intervention)', category: 'characteristics' },
  { id: 's1_int_dur', title: 'Intervention Duration', description: 'Length of intervention (or NA)', category: 'characteristics' },
  { id: 's1_int_freq', title: 'Intervention Frequency', description: 'Number / schedule of sessions (or NA)', category: 'characteristics' },
  { id: 's1_int_prov', title: 'Intervention Provider', description: 'Who delivered the intervention (or NA)', category: 'characteristics' },
  { id: 's1_comp_details', title: 'Comparator Details', description: 'Usual care, active comparator, placebo, or NA', category: 'characteristics' },
  { id: 's1_ctrl_details', title: 'Control Group Details', description: 'Control group conditions / baseline profile (or NA)', category: 'characteristics' },
  { id: 's1_followup', title: 'Follow-up Duration', description: 'Follow-up timeframe (e.g., 30 days, 6 months)', category: 'characteristics' },
  { id: 's1_attrition', title: 'Attrition', description: 'Withdrawals, dropout %, lost to follow-up & reasons', category: 'characteristics' },
  { id: 's1_outcome', title: 'Outcome', description: 'Primary outcome assessed', category: 'characteristics' },
  { id: 's1_out_def', title: 'Outcome Definition', description: 'Operational definition of outcome', category: 'characteristics' },
  { id: 's1_out_inst', title: 'Outcome Measure / Instrument', description: 'Scale, tool, test, or metric used', category: 'characteristics' },
  { id: 's1_inst_val', title: 'Instrument Validity / Reliability', description: 'Reported Cronbach alpha, ICC, or validation citation', category: 'characteristics' },
  { id: 's1_timepoint', title: 'Measurement Time Point', description: 'Baseline, post-test, follow-up points', category: 'characteristics' },
  { id: 's1_res_base', title: 'Baseline Results', description: 'Pre-test / baseline values', category: 'characteristics' },
  { id: 's1_res_post', title: 'Post-intervention Results', description: 'Post-test / follow-up overall values', category: 'characteristics' },
  { id: 's1_res_int', title: 'Intervention Group Results', description: 'Intervention arm mean/SD or event counts (or NA)', category: 'characteristics' },
  { id: 's1_res_ctrl', title: 'Control Group Results', description: 'Control arm mean/SD or event counts (or NA)', category: 'characteristics' },
  { id: 's1_eff_size', title: 'Effect Size', description: 'Reported magnitude (MD, SMD, RR, OR, HR, r)', category: 'characteristics' },
  { id: 's1_eff_type', title: 'Effect Size Type', description: 'MD / SMD / RR / OR / RD / HR / r', category: 'characteristics' },
  { id: 's1_ci95', title: '95% Confidence Interval', description: 'Precision interval around effect estimate', category: 'characteristics' },
  { id: 's1_pvalue', title: 'P-value', description: 'Reported statistical significance', category: 'characteristics' },
  { id: 's1_weight', title: 'Weight', description: 'Meta-analysis contribution % (NA if narrative)', category: 'characteristics' },
  { id: 's1_adj', title: 'Adjusted / Unadjusted', description: 'Whether effect estimate controlled for confounders', category: 'characteristics' },
  { id: 's1_confound', title: 'Confounding Factors', description: 'Covariates controlled in statistical model', category: 'characteristics' },
  { id: 's1_findings', title: 'Main Findings', description: 'Authors’ reported key results', category: 'characteristics' },
  { id: 's1_process', title: 'Process / Intervention Delivery', description: 'How intervention/study was executed (separate from findings)', category: 'characteristics' },
  { id: 's1_conclusion', title: "Authors' Conclusion", description: 'Authors’ stated conclusion', category: 'characteristics' },
  { id: 's1_funding', title: 'Funding Source', description: 'Reported grants or sponsors', category: 'characteristics' },
  { id: 's1_coi', title: 'Conflict of Interest', description: 'Disclosed conflicts or declarations', category: 'characteristics' },
  { id: 's1_reg', title: 'Study Registration / Protocol', description: 'PROSPERO / ClinicalTrials.gov / ISRCTN ID', category: 'characteristics' },
  { id: 's1_auth_lim', title: "Authors' Limitations", description: 'Limitations explicitly stated by paper authors', category: 'characteristics' },
  { id: 's1_rev_lim', title: 'Reviewer-Identified Limitations', description: 'Independent methodological concerns identified by reviewer', category: 'characteristics' },
  { id: 's1_location', title: 'Extraction Page / Table / Figure', description: 'Source page, table, or figure citation', category: 'characteristics' },
  { id: 's1_notes', title: 'Reviewer Notes', description: 'Decision & extraction notes', category: 'characteristics' },
];

const SHEET2_COLUMNS: CustomTableColumn[] = [
  { id: 's2_study_id', title: 'Study ID', description: 'Author-Year identifier', category: 'rob' },
  { id: 's2_design', title: 'Study Design', description: 'Methodological design determining tool', category: 'rob' },
  { id: 's2_tool', title: 'Risk of Bias Tool', description: 'RoB 2 (RCT), ROBINS-I, JBI Checklist, QUADAS-2, or AMSTAR 2', category: 'rob' },
  { id: 's2_d1_name', title: 'Domain 1', description: 'Design-specific Domain 1 name', category: 'rob' },
  { id: 's2_d1_judg', title: 'Domain 1 Judgment', description: 'Low risk of bias / Some concerns / High risk of bias', category: 'rob' },
  { id: 's2_d1_just', title: 'Domain 1 Justification', description: 'Evidence / quote supporting Domain 1', category: 'rob' },
  { id: 's2_d2_name', title: 'Domain 2', description: 'Design-specific Domain 2 name', category: 'rob' },
  { id: 's2_d2_judg', title: 'Domain 2 Judgment', description: 'Low risk of bias / Some concerns / High risk of bias', category: 'rob' },
  { id: 's2_d2_just', title: 'Domain 2 Justification', description: 'Evidence / quote supporting Domain 2', category: 'rob' },
  { id: 's2_d3_name', title: 'Domain 3', description: 'Design-specific Domain 3 name', category: 'rob' },
  { id: 's2_d3_judg', title: 'Domain 3 Judgment', description: 'Low risk of bias / Some concerns / High risk of bias', category: 'rob' },
  { id: 's2_d3_just', title: 'Domain 3 Justification', description: 'Evidence / quote supporting Domain 3', category: 'rob' },
  { id: 's2_d4_name', title: 'Domain 4', description: 'Design-specific Domain 4 name', category: 'rob' },
  { id: 's2_d4_judg', title: 'Domain 4 Judgment', description: 'Low risk of bias / Some concerns / High risk of bias', category: 'rob' },
  { id: 's2_d4_just', title: 'Domain 4 Justification', description: 'Evidence / quote supporting Domain 4', category: 'rob' },
  { id: 's2_d5_name', title: 'Domain 5', description: 'Design-specific Domain 5 name', category: 'rob' },
  { id: 's2_d5_judg', title: 'Domain 5 Judgment', description: 'Low risk of bias / Some concerns / High risk of bias', category: 'rob' },
  { id: 's2_d5_just', title: 'Domain 5 Justification', description: 'Evidence / quote supporting Domain 5', category: 'rob' },
  { id: 's2_overall', title: 'Overall Risk of Bias', description: 'Overall study risk judgment', category: 'rob' },
  { id: 's2_page', title: 'Supporting Page / Paragraph', description: 'Methods/Results location for RoB', category: 'rob' },
  { id: 's2_notes', title: 'Reviewer Notes', description: 'RoB appraisal notes', category: 'rob' },
];

const SHEET3_COLUMNS: Array<{ id: keyof GradeOutcomeRow; title: string; isDropdown?: string[]; isCertainty?: boolean }> = [
  { id: 'outcomeId', title: 'Outcome ID' },
  { id: 'outcomeName', title: 'Outcome Name' },
  { id: 'measurementInstrument', title: 'Measurement Instrument' },
  { id: 'timePoint', title: 'Time Point' },
  { id: 'numberOfStudies', title: 'Number of Studies' },
  { id: 'totalParticipants', title: 'Total Participants' },
  { id: 'interventionGroupResults', title: 'Intervention Group Results' },
  { id: 'controlGroupResults', title: 'Control Group Results' },
  { id: 'effectMeasure', title: 'Effect Measure' },
  { id: 'pooledEffectEstimate', title: 'Pooled Effect Estimate' },
  { id: 'confidenceInterval95', title: '95% Confidence Interval' },
  { id: 'pValue', title: 'P-value' },
  { id: 'heterogeneityI2', title: 'Heterogeneity I2' },
  { id: 'heterogeneityTau2', title: 'Heterogeneity Tau2' },
  { id: 'heterogeneityChi2', title: 'Heterogeneity Chi-square' },
  { id: 'riskOfBiasRating', title: 'Risk of Bias Rating', isDropdown: GRADE_RATING_OPTIONS },
  { id: 'riskOfBiasDowngrade', title: 'Risk of Bias Downgrade' },
  { id: 'inconsistencyRating', title: 'Inconsistency Rating', isDropdown: GRADE_RATING_OPTIONS },
  { id: 'inconsistencyDowngrade', title: 'Inconsistency Downgrade' },
  { id: 'indirectnessRating', title: 'Indirectness Rating', isDropdown: GRADE_RATING_OPTIONS },
  { id: 'indirectnessDowngrade', title: 'Indirectness Downgrade' },
  { id: 'imprecisionRating', title: 'Imprecision Rating', isDropdown: GRADE_RATING_OPTIONS },
  { id: 'imprecisionDowngrade', title: 'Imprecision Downgrade' },
  { id: 'publicationBiasRating', title: 'Publication Bias Rating', isDropdown: GRADE_RATING_OPTIONS },
  { id: 'publicationBiasDowngrade', title: 'Publication Bias Downgrade' },
  { id: 'otherUpgradeFactors', title: 'Other Upgrade Factors' },
  { id: 'overallCertainty', title: 'Overall Certainty', isDropdown: GRADE_CERTAINTY_OPTIONS, isCertainty: true },
  { id: 'certaintyJustification', title: 'Certainty Rating Justification' },
  { id: 'summaryOfFindings', title: 'Summary of Findings' },
  { id: 'absoluteEffect', title: 'Absolute Effect (if applicable)' },
  { id: 'plainLanguageInterpretation', title: 'Plain Language Interpretation' },
];

const SHEET4_COLUMNS: CustomTableColumn[] = [
  { id: 's4_study_id', title: 'Study ID', description: 'Author-Year identifier', category: 'limitations' },
  { id: 's4_auth_lim', title: "Authors' Reported Limitations", description: 'Weaknesses acknowledged by authors', category: 'limitations' },
  { id: 's4_rev_lim', title: 'Reviewer-Identified Limitations', description: 'Independent weaknesses identified by review team', category: 'limitations' },
  { id: 's4_bias', title: 'Potential Bias', description: 'Selection, recall, confounding, measurement bias', category: 'limitations' },
  { id: 's4_gen', title: 'Generalizability', description: 'External validity to target setting/population', category: 'limitations' },
  { id: 's4_strengths', title: 'Strengths of Study', description: 'Key methodological strengths', category: 'limitations' },
  { id: 's4_gaps', title: 'Evidence Gaps', description: 'Unaddressed questions or missing data', category: 'limitations' },
  { id: 's4_interp', title: 'Reviewer Interpretation', description: 'Critical reviewer interpretation', category: 'limitations' },
  { id: 's4_synth', title: 'Reviewer Synthesis', description: 'Cross-study synthesis statement (Section 8)', category: 'limitations' },
  { id: 's4_contrib_q', title: 'Contribution to Review Question', description: 'How this study answers the PICO/PCC question', category: 'limitations' },
  { id: 's4_meta_inc', title: 'Included in Meta-analysis (Yes/No)', description: 'Pooling eligibility', category: 'limitations' },
  { id: 's4_meta_reason', title: 'Reason Not Included in Meta-analysis', description: 'Clinical/methodological heterogeneity or NA', category: 'limitations' },
  { id: 's4_narr', title: 'Contribution to Narrative Synthesis', description: 'Narrative synthesis takeaway', category: 'limitations' },
  { id: 's4_notes', title: 'Final Reviewer Notes', description: 'Final adjudication remarks', category: 'limitations' },
];

function getRobBadgeClasses(val: string): string {
  if (val === 'Low risk of bias') return 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold';
  if (val === 'Some concerns') return 'bg-amber-100 text-amber-900 border-amber-300 font-bold';
  if (val === 'High risk of bias') return 'bg-rose-100 text-rose-900 border-rose-300 font-bold';
  if (val === 'NA') return 'bg-slate-100 text-slate-500 border-slate-200 italic';
  return 'bg-slate-100 text-slate-700 border-slate-300 font-semibold';
}

function getGradeBadgeClasses(val: string): string {
  if (val === 'High') return 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold';
  if (val === 'Moderate') return 'bg-amber-100 text-amber-900 border-amber-300 font-bold';
  if (val === 'Low') return 'bg-orange-100 text-orange-900 border-orange-300 font-bold';
  if (val === 'Very Low') return 'bg-rose-100 text-rose-900 border-rose-300 font-bold';
  return 'bg-slate-100 text-slate-700 border-slate-300 font-semibold';
}

export const StructuredTableSummary: React.FC<StructuredTableSummaryProps> = ({
  project,
  onUpdateStudy,
  onUpdateStudies,
  onUpdateProject,
  onNavigateStage,
}) => {
  const booleanHighlight = useMemo(() => getBooleanHighlightKeywords(project), [project]);
  // 4 Core Expert Workbook Sheets + user-created tables
  const [tablesList, setTablesList] = useState<
    Array<{
      id: string;
      name: string;
      description: string;
      sheetKind: 'characteristics' | 'rob' | 'grade' | 'limitations' | 'custom';
      columnIds: string[];
    }>
  >([
    {
      id: 'sheet-characteristics',
      name: '1. Study Characteristics & Extraction',
      description: 'Sheet 1 — Master 55-column extraction ledger (strict NR / NA rules)',
      sheetKind: 'characteristics',
      columnIds: SHEET1_COLUMNS.map((c) => c.id),
    },
    {
      id: 'sheet-rob',
      name: '2. Risk of Bias Assessment',
      description: 'Sheet 2 — Tool matched by design (RoB 2 / ROBINS-I / JBI / QUADAS-2) with domain dropdowns',
      sheetKind: 'rob',
      columnIds: SHEET2_COLUMNS.map((c) => c.id),
    },
    {
      id: 'sheet-grade',
      name: '3. GRADE & Summary of Findings',
      description: 'Sheet 3 — Outcome-level certainty of evidence (High / Moderate / Low / Very Low)',
      sheetKind: 'grade',
      columnIds: SHEET3_COLUMNS.map((c) => String(c.id)),
    },
    {
      id: 'sheet-limitations',
      name: "4. Reviewer's Notes & Limitations",
      description: 'Sheet 4 — Author vs Reviewer limitations, bias, generalizability & meta-analysis eligibility',
      sheetKind: 'limitations',
      columnIds: SHEET4_COLUMNS.map((c) => c.id),
    },
  ]);

  const [activeTableId, setActiveTableId] = useState<string>('sheet-characteristics');

  // Table Management Modals
  const [isAddTableModalOpen, setIsAddTableModalOpen] = useState(false);
  const [newTableName, setNewTableName] = useState('');
  const [newTableDescription, setNewTableDescription] = useState('');
  const [newTableSelectedCols, setNewTableSelectedCols] = useState<string[]>([
    's1_study_id',
    's1_author',
    's1_year',
    's1_design',
    's1_total_n',
    's1_findings',
  ]);
  const [isDeleteTableModalOpen, setIsDeleteTableModalOpen] = useState(false);
  const [tablePendingDelete, setTablePendingDelete] = useState<{ id: string; name: string } | null>(null);

  // Column Modal States
  const [isCreateColumnModalOpen, setIsCreateColumnModalOpen] = useState(false);
  const [editingColumn, setEditingColumn] = useState<CustomTableColumn | null>(null);
  const [pastedColumnNames, setPastedColumnNames] = useState('');
  const [newColumnDescription, setNewColumnDescription] = useState('');

  // Inline Cell Editor State
  const [editingCell, setEditingCell] = useState<{
    rowKey: string;
    colId: string;
    value: string;
  } | null>(null);

  // Search, Filter & Pagination
  const [tableSearch, setTableSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'ALL' | 'FT_VERIFIED'>('ALL');
  const [tablePage, setTablePage] = useState(1);
  const [isExtractingAll, setIsExtractingAll] = useState(false);
  const [isExportingXlsx, setIsExportingXlsx] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Bulk PDF Manager Modal State
  const [isBulkPdfModalOpen, setIsBulkPdfModalOpen] = useState(false);
  const [bulkPdfTab, setBulkPdfTab] = useState<'upload' | 'fetch' | 'export'>('upload');
  const [bulkUploadQueue, setBulkUploadQueue] = useState<
    Array<{
      id: string;
      file: File;
      matchedStudyId: string;
      matchHint: string;
      status: 'pending' | 'processing' | 'done' | 'error';
      errorMsg?: string;
    }>
  >([]);
  const [isBulkUploading, setIsBulkUploading] = useState(false);
  const [bulkUploadProgress, setBulkUploadProgress] = useState({ current: 0, total: 0 });
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const bulkFileInputRef = useRef<HTMLInputElement | null>(null);

  const [isBulkFetching, setIsBulkFetching] = useState(false);
  const [bulkFetchProgress, setBulkFetchProgress] = useState({ current: 0, total: 0, succeeded: 0, failed: 0 });
  const [bulkFetchLog, setBulkFetchLog] = useState<Record<string, { status: 'fetched' | 'failed'; message: string }>>({});

  const [selectedExportStudyIds, setSelectedExportStudyIds] = useState<Set<string>>(new Set());
  const [isBulkExportingPdf, setIsBulkExportingPdf] = useState(false);
  const [bulkExportProgress, setBulkExportProgress] = useState({ current: 0, total: 0 });

  // Scrollbar refs & metrics
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const hTrackRef = useRef<HTMLDivElement | null>(null);
  const [hMetrics, setHMetrics] = useState({ thumbLeft: 0, thumbWidth: 120, canScrollH: false });
  const [isDraggingH, setIsDraggingH] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragStartScrollLeft, setDragStartScrollLeft] = useState(0);

  const updateHorizontalMetrics = useCallback(() => {
    const el = tableScrollRef.current;
    const track = hTrackRef.current;
    if (!el || !track) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    const trackWidth = track.clientWidth;
    if (scrollWidth <= clientWidth + 2 || trackWidth <= 0) {
      setHMetrics({ thumbLeft: 0, thumbWidth: trackWidth || 100, canScrollH: false });
      return;
    }
    const thumbWidth = Math.max(48, Math.min(trackWidth * 0.85, (clientWidth / scrollWidth) * trackWidth));
    const availableTrack = Math.max(1, trackWidth - thumbWidth);
    const ratio = Math.max(0, Math.min(1, scrollLeft / Math.max(1, scrollWidth - clientWidth)));
    setHMetrics({ thumbLeft: ratio * availableTrack, thumbWidth, canScrollH: true });
  }, []);

  useEffect(() => {
    if (!isDraggingH) return;
    const onMove = (e: MouseEvent) => {
      const el = tableScrollRef.current;
      const track = hTrackRef.current;
      if (!el || !track) return;
      const availableTrack = Math.max(1, track.clientWidth - hMetrics.thumbWidth);
      const availableScroll = Math.max(1, el.scrollWidth - el.clientWidth);
      const deltaX = e.clientX - dragStartX;
      el.scrollLeft = Math.max(0, Math.min(availableScroll, dragStartScrollLeft + (deltaX / availableTrack) * availableScroll));
      updateHorizontalMetrics();
    };
    const onUp = () => setIsDraggingH(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [isDraggingH, dragStartX, dragStartScrollLeft, hMetrics.thumbWidth, updateHorizontalMetrics]);

  const triggerToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // All columns pool
  const allAvailableColumns = useMemo(() => {
    const map = new Map<string, CustomTableColumn>();
    [...SHEET1_COLUMNS, ...SHEET2_COLUMNS, ...SHEET4_COLUMNS].forEach((c) => map.set(c.id, c));
    project.customColumns.forEach((c) => map.set(c.id, c));
    return Array.from(map.values());
  }, [project.customColumns]);

  const activeTable = useMemo(() => {
    return tablesList.find((t) => t.id === activeTableId) || tablesList[0];
  }, [tablesList, activeTableId]);

  const visibleStudyColumns = useMemo(() => {
    if (!activeTable || activeTable.sheetKind === 'grade') return [];
    const idSet = new Set(activeTable.columnIds);
    // Keep table column order aligned to activeTable.columnIds
    return activeTable.columnIds
      .map((id) => allAvailableColumns.find((c) => c.id === id))
      .filter((c): c is CustomTableColumn => Boolean(c) && idSet.has(c!.id));
  }, [allAvailableColumns, activeTable]);

  // Unique included studies (Title & Abstract INCLUDED and not excluded or FT09 pending)
  const includedStudies = useMemo(() => {
    const list = getUniqueStudies(project).filter(
      (s) =>
        s.screeningStatus === 'INCLUDED' &&
        s.fullTextStatus !== 'EXCLUDED_FULLTEXT' &&
        s.fullTextExclusionCode !== 'FT09'
    );
    return [...list].sort((a, b) => {
      const aVerified = a.fullTextStatus === 'EXTRACTED' || a.fullTextAiScreening?.recommendation === 'INCLUDE' ? 1 : 0;
      const bVerified = b.fullTextStatus === 'EXTRACTED' || b.fullTextAiScreening?.recommendation === 'INCLUDE' ? 1 : 0;
      if (bVerified !== aVerified) return bVerified - aVerified;
      return (b.year || 0) - (a.year || 0);
    });
  }, [project]);

  const verifiedFullTextCount = useMemo(
    () =>
      includedStudies.filter(
        (s) => s.fullTextStatus === 'EXTRACTED' || s.fullTextAiScreening?.recommendation === 'INCLUDE'
      ).length,
    [includedStudies]
  );

  const filteredStudies = useMemo(() => {
    return includedStudies.filter((s) => {
      if (stageFilter === 'FT_VERIFIED') {
        const isVerified = s.fullTextStatus === 'EXTRACTED' || s.fullTextAiScreening?.recommendation === 'INCLUDE';
        if (!isVerified) return false;
      }
      if (!tableSearch.trim()) return true;
      const q = tableSearch.toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        s.authors.toLowerCase().includes(q) ||
        (s.journal || '').toLowerCase().includes(q) ||
        (s.doi || '').toLowerCase().includes(q)
      );
    });
  }, [includedStudies, tableSearch, stageFilter]);

  // Memoize whole-PDF extraction once per study
  const extractedByStudyId = useMemo(() => {
    const map = new Map<string, ExtractedStudyData>();
    for (let i = 0; i < includedStudies.length; i++) {
      const s = includedStudies[i];
      const sourceText =
        s.fullTextContent && s.fullTextContent.trim().length > 40 ? s.fullTextContent : s.abstract || '';
      map.set(s.id, extractStudyDataFromText(sourceText, s.title, s.year, s.authors, s.journal, s.doi));
    }
    return map;
  }, [includedStudies]);

  // Computed / Persisted GRADE Summary of Findings Rows (Sheet 3)
  const gradeRows: GradeOutcomeRow[] = useMemo(() => {
    if (project.gradeSummaryRows && project.gradeSummaryRows.length > 0) {
      return project.gradeSummaryRows;
    }
    return buildDefaultGradeSummaryRows(includedStudies, extractedByStudyId);
  }, [project.gradeSummaryRows, includedStudies, extractedByStudyId]);

  const filteredGradeRows = useMemo(() => {
    if (!tableSearch.trim()) return gradeRows;
    const q = tableSearch.toLowerCase();
    return gradeRows.filter(
      (r) =>
        r.outcomeName.toLowerCase().includes(q) ||
        r.outcomeId.toLowerCase().includes(q) ||
        r.summaryOfFindings.toLowerCase().includes(q) ||
        r.overallCertainty.toLowerCase().includes(q)
    );
  }, [gradeRows, tableSearch]);

  useEffect(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    updateHorizontalMetrics();
    const onScroll = () => updateHorizontalMetrics();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateHorizontalMetrics);
    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateHorizontalMetrics);
    };
  }, [updateHorizontalMetrics, visibleStudyColumns.length, filteredStudies.length, filteredGradeRows.length, activeTableId]);

  // Helper to get RoB object for a study
  const getStudyRob = useCallback(
    (study: Study): StudyRiskOfBiasAssessment => {
      if (study.riskOfBiasAssessment) return study.riskOfBiasAssessment;
      const ext =
        extractedByStudyId.get(study.id) ||
        extractStudyDataFromText(study.fullTextContent || study.abstract || '', study.title, study.year, study.authors, study.journal, study.doi);
      return buildDefaultRiskOfBiasAssessment(study, ext);
    },
    [extractedByStudyId]
  );

  // Helper to get Sheet 4 Limitations & Synthesis object
  const getStudyLim = useCallback(
    (study: Study): StudyLimitationsSynthesis => {
      if (study.limitationsSynthesis) return study.limitationsSynthesis;
      const ext =
        extractedByStudyId.get(study.id) ||
        extractStudyDataFromText(study.fullTextContent || study.abstract || '', study.title, study.year, study.authors, study.journal, study.doi);
      return buildDefaultLimitationsSynthesis(study, ext);
    },
    [extractedByStudyId]
  );

  // Read any Sheet 1, Sheet 2, Sheet 4, or Custom cell value
  const getStudyCellData = useCallback(
    (study: Study, col: CustomTableColumn): string => {
      // Explicit saved override on study.extractedData takes priority (except when empty)
      if (study.extractedData && typeof study.extractedData[col.id] === 'string' && study.extractedData[col.id] !== '') {
        return study.extractedData[col.id];
      }
      if (study.extractedData && typeof study.extractedData[col.title] === 'string' && study.extractedData[col.title] !== '') {
        return study.extractedData[col.title];
      }

      const ext =
        extractedByStudyId.get(study.id) ||
        extractStudyDataFromText(study.fullTextContent || study.abstract || '', study.title, study.year, study.authors, study.journal, study.doi);
      const rob = getStudyRob(study);
      const lim = getStudyLim(study);

      // Sheet 1 exact mapping
      switch (col.id) {
        case 's1_study_id':
        case 's2_study_id':
        case 's4_study_id':
          return ext.studyIdLabel;
        case 's1_author':
          return ext.author;
        case 's1_year':
          return ext.publicationYear;
        case 's1_title':
          return ext.title;
        case 's1_journal':
          return ext.journal;
        case 's1_doi':
          return ext.doi;
        case 's1_country':
          return study.studyCharacteristics?.country || ext.country;
        case 's1_design':
        case 's2_design':
          return study.studyCharacteristics?.design || ext.studyDesign;
        case 's1_setting':
          return study.studyCharacteristics?.setting || ext.studySetting;
        case 's1_objective':
          return study.studyCharacteristics?.objective || ext.studyObjective;
        case 's1_population':
          return study.studyCharacteristics?.population || ext.population;
        case 's1_recruitment':
          return ext.recruitmentMethod;
        case 's1_total_n':
          return study.studyCharacteristics?.sampleSize || ext.totalSampleSize;
        case 's1_int_n':
          return ext.sampleSizeIntervention;
        case 's1_ctrl_n':
          return ext.sampleSizeControl;
        case 's1_mean_age':
          return ext.meanAge;
        case 's1_age_range':
          return ext.ageRange;
        case 's1_gender':
          return ext.genderSexDistribution;
        case 's1_char':
          return ext.participantCharacteristics;
        case 's1_inc_crit':
          return ext.inclusionCriteria;
        case 's1_exc_crit':
          return ext.exclusionCriteria;
        case 's1_int_details':
          return ext.interventionDetails;
        case 's1_int_dur':
          return ext.interventionDuration;
        case 's1_int_freq':
          return ext.interventionFrequency;
        case 's1_int_prov':
          return ext.interventionProvider;
        case 's1_comp_details':
          return ext.comparatorDetails;
        case 's1_ctrl_details':
          return ext.controlGroupDetails;
        case 's1_followup':
          return study.studyCharacteristics?.followUpTime || ext.followUpDuration;
        case 's1_attrition':
          return ext.attrition;
        case 's1_outcome':
          return study.studyCharacteristics?.outcome || ext.outcome;
        case 's1_out_def':
          return ext.outcomeDefinition;
        case 's1_out_inst':
          return ext.outcomeInstrument;
        case 's1_inst_val':
          return ext.instrumentValidityReliability;
        case 's1_timepoint':
          return ext.measurementTimePoint;
        case 's1_res_base':
          return ext.baselineResults;
        case 's1_res_post':
          return ext.postInterventionResults;
        case 's1_res_int':
          return ext.interventionGroupResults;
        case 's1_res_ctrl':
          return ext.controlGroupResults;
        case 's1_eff_size':
          return ext.effectSize;
        case 's1_eff_type':
          return ext.effectSizeType;
        case 's1_ci95':
          return ext.confidenceInterval95;
        case 's1_pvalue':
          return ext.pValue;
        case 's1_weight':
          return ext.weight;
        case 's1_adj':
          return ext.adjustedUnadjusted;
        case 's1_confound':
          return ext.confoundingFactors;
        case 's1_findings':
          return study.studyCharacteristics?.mainFindings || ext.mainFindings;
        case 's1_process':
          return ext.processInterventionDelivery;
        case 's1_conclusion':
          return ext.authorsConclusion;
        case 's1_funding':
          return ext.fundingSource;
        case 's1_coi':
          return ext.conflictOfInterest;
        case 's1_reg':
          return ext.studyRegistrationProtocol;
        case 's1_auth_lim':
        case 's4_auth_lim':
          return study.studyCharacteristics?.limitations || lim.authorsReportedLimitations;
        case 's1_rev_lim':
        case 's4_rev_lim':
          return lim.reviewerIdentifiedLimitations;
        case 's1_location':
          return ext.extractionLocation;
        case 's1_notes':
          return ext.reviewerNotes;

        // Sheet 2 exact mapping
        case 's2_tool':
          return rob.tool;
        case 's2_d1_name':
          return rob.domains[0].domainName;
        case 's2_d1_judg':
          return rob.domains[0].judgment;
        case 's2_d1_just':
          return rob.domains[0].justification;
        case 's2_d2_name':
          return rob.domains[1].domainName;
        case 's2_d2_judg':
          return rob.domains[1].judgment;
        case 's2_d2_just':
          return rob.domains[1].justification;
        case 's2_d3_name':
          return rob.domains[2].domainName;
        case 's2_d3_judg':
          return rob.domains[2].judgment;
        case 's2_d3_just':
          return rob.domains[2].justification;
        case 's2_d4_name':
          return rob.domains[3].domainName;
        case 's2_d4_judg':
          return rob.domains[3].judgment;
        case 's2_d4_just':
          return rob.domains[3].justification;
        case 's2_d5_name':
          return rob.domains[4].domainName;
        case 's2_d5_judg':
          return rob.domains[4].judgment;
        case 's2_d5_just':
          return rob.domains[4].justification;
        case 's2_overall':
          return rob.overallRiskOfBias;
        case 's2_page':
          return rob.supportingPageParagraph;
        case 's2_notes':
          return rob.reviewerNotes;

        // Sheet 4 exact mapping
        case 's4_bias':
          return lim.potentialBias;
        case 's4_gen':
          return lim.generalizability;
        case 's4_strengths':
          return lim.strengthsOfStudy;
        case 's4_gaps':
          return lim.evidenceGaps;
        case 's4_interp':
          return lim.reviewerInterpretation;
        case 's4_synth':
          return lim.reviewerSynthesis;
        case 's4_contrib_q':
          return lim.contributionToReviewQuestion;
        case 's4_meta_inc':
          return lim.includedInMetaAnalysis;
        case 's4_meta_reason':
          return lim.reasonNotIncludedInMetaAnalysis;
        case 's4_narr':
          return lim.contributionToNarrativeSynthesis;
        case 's4_notes':
          return lim.finalReviewerNotes;
      }

      return 'NR';
    },
    [extractedByStudyId, getStudyRob, getStudyLim]
  );

  // Persist cell update for Sheet 1, Sheet 2, Sheet 4, or Custom column
  const handleSaveStudyCell = (study: Study, colId: string, newVal: string) => {
    const val = newVal.trim() === '' ? 'NR' : newVal.trim();

    if (colId.startsWith('s2_')) {
      const rob = { ...getStudyRob(study), domains: [...getStudyRob(study).domains] as StudyRiskOfBiasAssessment['domains'] };
      if (colId === 's2_tool') rob.tool = val;
      else if (colId === 's2_overall') rob.overallRiskOfBias = val as RiskOfBiasJudgment;
      else if (colId === 's2_page') rob.supportingPageParagraph = val;
      else if (colId === 's2_notes') rob.reviewerNotes = val;
      else {
        const m = colId.match(/^s2_d([1-5])_(name|judg|just)$/);
        if (m) {
          const dIdx = parseInt(m[1], 10) - 1;
          const field = m[2];
          const domainCopy = { ...rob.domains[dIdx] };
          if (field === 'name') domainCopy.domainName = val;
          else if (field === 'judg') domainCopy.judgment = val as RiskOfBiasJudgment;
          else domainCopy.justification = val;
          rob.domains[dIdx] = domainCopy;
        }
      }
      onUpdateStudy({
        ...study,
        riskOfBiasAssessment: rob,
        extractedData: { ...study.extractedData, [colId]: val },
      });
      return;
    }

    if (colId.startsWith('s4_')) {
      const lim = { ...getStudyLim(study) };
      if (colId === 's4_auth_lim') lim.authorsReportedLimitations = val;
      else if (colId === 's4_rev_lim') lim.reviewerIdentifiedLimitations = val;
      else if (colId === 's4_bias') lim.potentialBias = val;
      else if (colId === 's4_gen') lim.generalizability = val;
      else if (colId === 's4_strengths') lim.strengthsOfStudy = val;
      else if (colId === 's4_gaps') lim.evidenceGaps = val;
      else if (colId === 's4_interp') lim.reviewerInterpretation = val;
      else if (colId === 's4_synth') lim.reviewerSynthesis = val;
      else if (colId === 's4_contrib_q') lim.contributionToReviewQuestion = val;
      else if (colId === 's4_meta_inc') lim.includedInMetaAnalysis = val as 'Yes' | 'No' | 'Pending';
      else if (colId === 's4_meta_reason') lim.reasonNotIncludedInMetaAnalysis = val;
      else if (colId === 's4_narr') lim.contributionToNarrativeSynthesis = val;
      else if (colId === 's4_notes') lim.finalReviewerNotes = val;
      onUpdateStudy({
        ...study,
        limitationsSynthesis: lim,
        extractedData: { ...study.extractedData, [colId]: val },
      });
      return;
    }

    onUpdateStudy({
      ...study,
      extractedData: {
        ...study.extractedData,
        [colId]: val,
      },
    });
  };

  // Persist Sheet 3 Outcome Row update
  const handleSaveGradeCell = (outcomeId: string, field: keyof GradeOutcomeRow, newVal: string) => {
    const current = [...gradeRows];
    const updated = current.map((r) => (r.outcomeId === outcomeId ? { ...r, [field]: newVal } : r));
    onUpdateProject({
      ...project,
      gradeSummaryRows: updated,
    });
  };

  const handleAddGradeOutcomeRow = () => {
    const nextIdx = gradeRows.length + 1;
    const newRow: GradeOutcomeRow = {
      outcomeId: `OUT-${String(nextIdx).padStart(2, '0')}`,
      outcomeName: 'New Outcome (Click to edit)',
      measurementInstrument: 'NR',
      timePoint: 'NR',
      numberOfStudies: '0',
      totalParticipants: 'NR',
      interventionGroupResults: 'NR',
      controlGroupResults: 'NR',
      effectMeasure: 'Narrative',
      pooledEffectEstimate: 'NA',
      confidenceInterval95: 'NA',
      pValue: 'NA',
      heterogeneityI2: 'NA',
      heterogeneityTau2: 'NA',
      heterogeneityChi2: 'NA',
      riskOfBiasRating: 'Requires Full-Text RoB',
      riskOfBiasDowngrade: '0',
      inconsistencyRating: 'Pending cross-study comparison',
      inconsistencyDowngrade: '0',
      indirectnessRating: 'Not serious',
      indirectnessDowngrade: '0',
      imprecisionRating: 'Not serious',
      imprecisionDowngrade: '0',
      publicationBiasRating: 'Undetected (Funnel plot requires >=10 studies)',
      publicationBiasDowngrade: '0',
      otherUpgradeFactors: 'None',
      overallCertainty: 'Pending GRADE appraisal',
      certaintyJustification: 'Specify starting certainty and downgrade/upgrade rationale',
      summaryOfFindings: 'NR',
      absoluteEffect: 'NA',
      plainLanguageInterpretation: 'NR',
    };
    onUpdateProject({
      ...project,
      gradeSummaryRows: [...gradeRows, newRow],
    });
    triggerToast(`Added ${newRow.outcomeId} to Sheet 3 GRADE Summary of Findings.`);
  };

  const handleRebuildGradeFromStudies = () => {
    const rebuilt = buildDefaultGradeSummaryRows(includedStudies, extractedByStudyId);
    onUpdateProject({
      ...project,
      gradeSummaryRows: rebuilt,
    });
    triggerToast(`Rebuilt ${rebuilt.length} GRADE outcome row(s) from included studies.`);
  };

  // Column visibility & management
  const toggleColumnSelection = (colId: string) => {
    if (!activeTable || activeTable.sheetKind === 'grade') return;
    const exists = activeTable.columnIds.includes(colId);
    const updatedIds = exists
      ? activeTable.columnIds.filter((id) => id !== colId)
      : [...activeTable.columnIds, colId];
    setTablesList((prev) => prev.map((t) => (t.id === activeTable.id ? { ...t, columnIds: updatedIds } : t)));
  };

  const handleRemoveColumnFromActiveTable = (colId: string, colTitle: string) => {
    if (!activeTable) return;
    setTablesList((prev) =>
      prev.map((t) => (t.id === activeTable.id ? { ...t, columnIds: t.columnIds.filter((id) => id !== colId) } : t))
    );
    triggerToast(`Column "${colTitle}" hidden from active table.`);
  };

  const handleCreateNewTable = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTableName.trim()) return;
    const newId = `tab-custom-${Date.now()}`;
    const newTable = {
      id: newId,
      name: newTableName.trim(),
      description: newTableDescription.trim() || 'Custom structured evidence synthesis table',
      sheetKind: 'custom' as const,
      columnIds:
        newTableSelectedCols.length > 0
          ? newTableSelectedCols
          : ['s1_study_id', 's1_author', 's1_year', 's1_design', 's1_total_n', 's1_findings'],
    };
    setTablesList((prev) => [...prev, newTable]);
    setActiveTableId(newId);
    setIsAddTableModalOpen(false);
    setNewTableName('');
    setNewTableDescription('');
    triggerToast(`Table "${newTable.name}" created.`);
  };

  const handleConfirmDeleteTable = () => {
    if (!tablePendingDelete) return;
    if (tablesList.length <= 1) {
      triggerToast('Cannot delete the only remaining sheet.');
      setIsDeleteTableModalOpen(false);
      setTablePendingDelete(null);
      return;
    }
    const remaining = tablesList.filter((t) => t.id !== tablePendingDelete.id);
    setTablesList(remaining);
    if (activeTableId === tablePendingDelete.id) {
      setActiveTableId(remaining[0].id);
    }
    triggerToast(`Sheet "${tablePendingDelete.name}" removed.`);
    setIsDeleteTableModalOpen(false);
    setTablePendingDelete(null);
  };

  const handleCreatePastedColumns = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pastedColumnNames.trim()) return;
    let rawNames = pastedColumnNames
      .split(/[,;\n\r]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawNames.length === 1 && pastedColumnNames.includes(' ') && !pastedColumnNames.includes(',')) {
      rawNames = pastedColumnNames.split(/\s{2,}|\t/).map((s) => s.trim()).filter(Boolean);
    }
    const newCols: CustomTableColumn[] = rawNames.map((name, idx) => ({
      id: `col-custom-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      title: name,
      description: newColumnDescription || `Extracted directly from study PDF files (${name})`,
      category: 'custom',
    }));
    onUpdateProject({
      ...project,
      customColumns: [...project.customColumns, ...newCols],
    });
    if (activeTable && activeTable.sheetKind !== 'grade') {
      const addedIds = newCols.map((c) => c.id);
      setTablesList((prev) =>
        prev.map((t) => (t.id === activeTable.id ? { ...t, columnIds: [...t.columnIds, ...addedIds] } : t))
      );
    }
    setPastedColumnNames('');
    setNewColumnDescription('');
    setIsCreateColumnModalOpen(false);
    triggerToast(`Added ${newCols.length} column(s) to table.`);
  };

  const handleSaveEditColumn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingColumn) return;
    const updated = project.customColumns.map((c) => (c.id === editingColumn.id ? editingColumn : c));
    if (!project.customColumns.some((c) => c.id === editingColumn.id)) {
      updated.push(editingColumn);
    }
    onUpdateProject({ ...project, customColumns: updated });
    setEditingColumn(null);
    triggerToast(`Updated column "${editingColumn.title}".`);
  };

  // Export Active Sheet CSV
  const handleExportActiveCsv = () => {
    const cleanTitle = (project.title || 'Systematic_Review').slice(0, 28).replace(/[^a-zA-Z0-9]/g, '_');
    if (activeTable?.sheetKind === 'grade') {
      if (filteredGradeRows.length === 0) {
        triggerToast('No outcome rows to export.');
        return;
      }
      const headers = SHEET3_COLUMNS.map((c) => `"${c.title.replace(/"/g, '""')}"`);
      const rows = [headers.join(',')];
      filteredGradeRows.forEach((r) => {
        const row = SHEET3_COLUMNS.map((c) => `"${String(r[c.id] ?? 'NR').replace(/"/g, '""')}"`);
        rows.push(row.join(','));
      });
      const blob = new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${cleanTitle}_Sheet3_GRADE_SoF.csv`;
      a.click();
      URL.revokeObjectURL(url);
      triggerToast('Sheet 3 GRADE Summary of Findings exported as CSV.');
      return;
    }

    if (visibleStudyColumns.length === 0 || filteredStudies.length === 0) {
      triggerToast('No columns or studies to export.');
      return;
    }

    const headers = visibleStudyColumns.map((c) => `"${c.title.replace(/"/g, '""')}"`);
    const rows = [headers.join(',')];
    filteredStudies.forEach((study) => {
      const row = visibleStudyColumns.map((col) => `"${getStudyCellData(study, col).replace(/"/g, '""')}"`);
      rows.push(row.join(','));
    });

    const blob = new Blob([rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cleanTitle}_${activeTable?.name.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    triggerToast(`${activeTable?.name} exported as CSV!`);
  };

  // Export Complete 4-Sheet Master Excel Workbook (.xlsx) with dropdowns & formatting
  const handleExportMasterWorkbookXlsx = async () => {
    if (includedStudies.length === 0 && gradeRows.length === 0) {
      triggerToast('Include at least one study before exporting the Master Workbook.');
      return;
    }
    setIsExportingXlsx(true);
    try {
      const sheet1Cols = [...SHEET1_COLUMNS, ...project.customColumns].map((c) => ({
        id: c.id,
        title: c.title,
      }));
      const sheet1Rows = includedStudies.map((s) => {
        const obj: Record<string, string> = {};
        [...SHEET1_COLUMNS, ...project.customColumns].forEach((col) => {
          obj[col.id] = getStudyCellData(s, col);
        });
        return obj;
      });

      const sheet2Cols = SHEET2_COLUMNS.map((c) => ({
        id: c.id,
        title: c.title,
        dropdownOptions: c.id.endsWith('_judg') || c.id === 's2_overall' ? ROB_JUDGMENT_OPTIONS : undefined,
      }));
      const sheet2Rows = includedStudies.map((s) => {
        const obj: Record<string, string> = {};
        SHEET2_COLUMNS.forEach((col) => {
          obj[col.id] = getStudyCellData(s, col);
        });
        return obj;
      });

      const sheet3Cols = SHEET3_COLUMNS.map((c) => ({
        id: String(c.id),
        title: c.title,
        dropdownOptions: c.isDropdown,
      }));
      const sheet3Rows = gradeRows.map((r) => {
        const obj: Record<string, string> = {};
        SHEET3_COLUMNS.forEach((col) => {
          obj[String(col.id)] = String(r[col.id] ?? 'NR');
        });
        return obj;
      });

      const sheet4Cols = SHEET4_COLUMNS.map((c) => ({
        id: c.id,
        title: c.title,
        dropdownOptions: c.id === 's4_meta_inc' ? META_INCLUDED_OPTIONS : undefined,
      }));
      const sheet4Rows = includedStudies.map((s) => {
        const obj: Record<string, string> = {};
        SHEET4_COLUMNS.forEach((col) => {
          obj[col.id] = getStudyCellData(s, col);
        });
        return obj;
      });

      const specs: WorkbookSheetSpec[] = [
        { sheetName: '1_Characteristics_Extraction', columns: sheet1Cols, rows: sheet1Rows },
        { sheetName: '2_Risk_of_Bias', columns: sheet2Cols, rows: sheet2Rows },
        { sheetName: '3_GRADE_Summary_Findings', columns: sheet3Cols, rows: sheet3Rows },
        { sheetName: '4_Limitations_Synthesis', columns: sheet4Cols, rows: sheet4Rows },
      ];

      const cleanTitle = (project.title || 'Systematic_Review').slice(0, 32).replace(/[^a-zA-Z0-9]/g, '_');
      await exportMasterWorkbookXlsx(specs, `${cleanTitle}_Master_4Sheet_Workbook.xlsx`);
      triggerToast('4-Sheet Excel Workbook (.xlsx) with dropdowns exported!');
    } catch (err: any) {
      triggerToast(`Excel export error: ${err?.message || 'Failed to build workbook'}`);
    } finally {
      setIsExportingXlsx(false);
    }
  };

  // Reusable 8-step expert extraction helper for a single study
  const runExpertExtractionForStudy = useCallback(async (s: Study, reviewQuestion?: string): Promise<Study> => {
    const res = await extractStudyWithExpertAi(s, reviewQuestion);
    const ext = res.extracted;
    const enriched = res.enrichedStudy;
    return {
      ...enriched,
      fullTextStatus: enriched.fullTextContent ? ('EXTRACTED' as const) : enriched.fullTextStatus,
      studyCharacteristics: {
        ...enriched.studyCharacteristics,
        studyId: ext.studyIdLabel,
        country: ext.country !== 'NR' ? ext.country : enriched.studyCharacteristics?.country,
        setting: ext.studySetting !== 'NR' ? ext.studySetting : enriched.studyCharacteristics?.setting,
        design: ext.studyDesign !== 'NR' ? ext.studyDesign : enriched.studyCharacteristics?.design,
        objective: ext.studyObjective !== 'NR' ? ext.studyObjective : enriched.studyCharacteristics?.objective,
        population: ext.population !== 'NR' ? ext.population : enriched.studyCharacteristics?.population,
        sampleSize: ext.totalSampleSize !== 'NR' ? ext.totalSampleSize : enriched.studyCharacteristics?.sampleSize,
        followUpTime: ext.followUpDuration !== 'NR' ? ext.followUpDuration : enriched.studyCharacteristics?.followUpTime,
        outcome: ext.outcome !== 'NR' ? ext.outcome : enriched.studyCharacteristics?.outcome,
        mainFindings: ext.mainFindings !== 'NR' ? ext.mainFindings : enriched.studyCharacteristics?.mainFindings,
        limitations: ext.authorsLimitations !== 'NR' ? ext.authorsLimitations : enriched.studyCharacteristics?.limitations,
      },
      effectivenessData: {
        ...enriched.effectivenessData,
        interventionGroup: ext.interventionDetails,
        controlGroup: ext.comparatorDetails,
        outcomeMeasure: ext.outcomeMeasure,
        effectSize: ext.effectSize,
        pValue: ext.pValue,
        weight: ext.weight,
      },
      extractedData: {
        ...enriched.extractedData,
        s1_study_id: ext.studyIdLabel,
        s1_country: ext.country,
        s1_design: ext.studyDesign,
        s1_setting: ext.studySetting,
        s1_objective: ext.studyObjective,
        s1_population: ext.population,
        s1_recruitment: ext.recruitmentMethod,
        s1_total_n: ext.totalSampleSize,
        s1_int_n: ext.sampleSizeIntervention,
        s1_ctrl_n: ext.sampleSizeControl,
        s1_mean_age: ext.meanAge,
        s1_age_range: ext.ageRange,
        s1_gender: ext.genderSexDistribution,
        s1_char: ext.participantCharacteristics,
        s1_inc_crit: ext.inclusionCriteria,
        s1_exc_crit: ext.exclusionCriteria,
        s1_int_details: ext.interventionDetails,
        s1_int_dur: ext.interventionDuration,
        s1_int_freq: ext.interventionFrequency,
        s1_int_prov: ext.interventionProvider,
        s1_comp_details: ext.comparatorDetails,
        s1_ctrl_details: ext.controlGroupDetails,
        s1_followup: ext.followUpDuration,
        s1_attrition: ext.attrition,
        s1_outcome: ext.outcome,
        s1_out_def: ext.outcomeDefinition,
        s1_out_inst: ext.outcomeInstrument,
        s1_inst_val: ext.instrumentValidityReliability,
        s1_timepoint: ext.measurementTimePoint,
        s1_res_base: ext.baselineResults,
        s1_res_post: ext.postInterventionResults,
        s1_res_int: ext.interventionGroupResults,
        s1_res_ctrl: ext.controlGroupResults,
        s1_eff_size: ext.effectSize,
        s1_eff_type: ext.effectSizeType,
        s1_ci95: ext.confidenceInterval95,
        s1_pvalue: ext.pValue,
        s1_weight: ext.weight,
        s1_adj: ext.adjustedUnadjusted,
        s1_confound: ext.confoundingFactors,
        s1_findings: ext.mainFindings,
        s1_process: ext.processInterventionDelivery,
        s1_conclusion: ext.authorsConclusion,
        s1_funding: ext.fundingSource,
        s1_coi: ext.conflictOfInterest,
        s1_reg: ext.studyRegistrationProtocol,
        s1_auth_lim: ext.authorsLimitations,
        s1_rev_lim: ext.reviewerIdentifiedLimitations,
        s1_location: ext.extractionLocation,
        s1_notes: ext.reviewerNotes,
      },
      riskOfBiasAssessment: res.riskOfBiasAssessment,
      limitationsSynthesis: res.limitationsSynthesis,
    };
  }, []);

  // Run 8-Step Expert Extraction (AI + Deterministic Rules) across included studies
  const handleExtractFromPdfs = async () => {
    setIsExtractingAll(true);
    try {
      const targetSet = new Set(includedStudies.map((s) => s.id));
      const updatedMap = new Map<string, Study>();

      for (const s of includedStudies) {
        const extractedStudy = await runExpertExtractionForStudy(s, project.title);
        updatedMap.set(s.id, extractedStudy);
      }

      const nextStudies = project.studies.map((s) => (targetSet.has(s.id) && updatedMap.has(s.id) ? updatedMap.get(s.id)! : s));
      const newExtMap = new Map<string, ExtractedStudyData>();
      updatedMap.forEach((st, id) => {
        const src = st.fullTextContent && st.fullTextContent.trim().length > 40 ? st.fullTextContent : st.abstract || '';
        newExtMap.set(id, extractStudyDataFromText(src, st.title, st.year, st.authors, st.journal, st.doi));
      });
      const updatedGrade = buildDefaultGradeSummaryRows(Array.from(updatedMap.values()), newExtMap);

      onUpdateProject({
        ...project,
        studies: nextStudies,
        gradeSummaryRows: updatedGrade,
        updatedAt: new Date().toISOString(),
      });
      onUpdateStudies(nextStudies);
      triggerToast(`8-Step Expert Extraction completed across ${updatedMap.size} included studies (4 sheets updated)!`);
    } catch (err: any) {
      triggerToast(`Extraction note: ${err?.message || 'Fallback extraction applied'}`);
    } finally {
      setIsExtractingAll(false);
    }
  };

  // --- Bulk PDF Helpers ---
  const studyHasPdf = useCallback((s: Study) => {
    return (
      Boolean(s.fullTextContent && s.fullTextContent.trim().length > 40) ||
      Boolean(s.fullTextPdfUrl) ||
      Boolean(s.fullTextFileName) ||
      Boolean(getStudyPdfBytes(s.id))
    );
  }, []);

  const attachedPdfCount = useMemo(
    () => includedStudies.filter((s) => studyHasPdf(s)).length,
    [includedStudies, studyHasPdf]
  );

  const missingPdfStudies = useMemo(
    () => includedStudies.filter((s) => !studyHasPdf(s)),
    [includedStudies, studyHasPdf]
  );

  const matchPdfFileToStudy = useCallback(
    (fileName: string): { studyId: string; hint: string } => {
      const cleanName = fileName.replace(/\.(pdf|txt)$/i, '').toLowerCase();
      const normName = cleanName.replace(/[^a-z0-9]+/g, ' ').trim();
      const nameTokens = new Set(normName.split(/\s+/).filter((t) => t.length >= 3));

      // 1. DOI match in filename
      for (const s of includedStudies) {
        if (s.doi) {
          const doiNorm = s.doi.toLowerCase().replace(/^https?:\/\/doi\.org\//, '');
          const doiSlug = doiNorm.replace(/[^a-z0-9]+/g, ' ').trim();
          if (cleanName.includes(doiNorm) || (doiSlug.length > 6 && normName.includes(doiSlug))) {
            return { studyId: s.id, hint: 'Matched by DOI' };
          }
        }
      }

      // 2. First author surname + publication year match
      for (const s of includedStudies) {
        const firstAuthor = (s.authors || '').split(/[,;]/)[0]?.trim().split(/\s+/)[0]?.toLowerCase() || '';
        const yearStr = s.year ? String(s.year) : '';
        if (firstAuthor.length >= 3 && normName.includes(firstAuthor) && (!yearStr || normName.includes(yearStr))) {
          return { studyId: s.id, hint: `Matched by Author (${firstAuthor}) & Year` };
        }
      }

      // 3. Title token overlap
      let bestScore = 0;
      let bestId = '';
      for (const s of includedStudies) {
        const titleTokens = (s.title || '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 4);
        if (titleTokens.length === 0) continue;
        let hits = 0;
        titleTokens.forEach((t) => {
          if (nameTokens.has(t)) hits++;
        });
        const score = hits / Math.min(titleTokens.length, 8);
        if (hits >= 2 && score > bestScore) {
          bestScore = score;
          bestId = s.id;
        }
      }

      if (bestId) {
        return { studyId: bestId, hint: 'Matched by Title keywords' };
      }

      return { studyId: '', hint: 'Select target study manually' };
    },
    [includedStudies]
  );

  const handleOpenBulkPdfModal = (initialTab: 'upload' | 'fetch' | 'export' = 'upload', preselectedStudyId?: string) => {
    setBulkPdfTab(initialTab);
    if (selectedExportStudyIds.size === 0 && includedStudies.length > 0) {
      setSelectedExportStudyIds(new Set(includedStudies.map((s) => s.id)));
    }
    if (preselectedStudyId && bulkUploadQueue.length > 0) {
      setBulkUploadQueue((prev) =>
        prev.map((q) => (!q.matchedStudyId ? { ...q, matchedStudyId: preselectedStudyId, matchHint: 'Selected from row' } : q))
      );
    }
    setIsBulkPdfModalOpen(true);
  };

  const handleQueueBulkPdfFiles = (files: FileList | File[]) => {
    const incoming = Array.from(files).filter((f) => /\.(pdf|txt)$/i.test(f.name));
    if (incoming.length === 0) {
      triggerToast('Please select .pdf or .txt manuscript files.');
      return;
    }
    const items = incoming.map((file, idx) => {
      const match = matchPdfFileToStudy(file.name);
      return {
        id: `q-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        matchedStudyId: match.studyId,
        matchHint: match.hint,
        status: 'pending' as const,
      };
    });
    setBulkUploadQueue((prev) => [...prev, ...items]);
  };

  const handleProcessBulkPdfUploads = async () => {
    const matchedItems = bulkUploadQueue.filter((item) => item.matchedStudyId && item.status !== 'done');
    if (matchedItems.length === 0) {
      triggerToast('Assign at least one uploaded PDF to an included study first.');
      return;
    }

    setIsBulkUploading(true);
    setBulkUploadProgress({ current: 0, total: matchedItems.length });
    const updatedStudiesMap = new Map<string, Study>();
    const studyById = new Map<string, Study>(project.studies.map((s) => [s.id, s]));

    try {
      let processed = 0;
      for (const item of matchedItems) {
        setBulkUploadQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'processing' } : q)));
        try {
          const targetStudy = updatedStudiesMap.get(item.matchedStudyId) || studyById.get(item.matchedStudyId);
          if (!targetStudy) throw new Error('Study not found');

          const arrayBuf = await item.file.arrayBuffer();
          const isPdf = item.file.name.toLowerCase().endsWith('.pdf');
          let blobUrl = targetStudy.fullTextPdfUrl;

          if (isPdf && arrayBuf.byteLength > 0) {
            const bytes = new Uint8Array(arrayBuf);
            setStudyPdfBytes(targetStudy.id, bytes);
            blobUrl = URL.createObjectURL(new Blob([bytes.slice()], { type: 'application/pdf' }));
          }

          let rawText = '';
          let numPages = 1;
          if (isPdf) {
            const parsed = await extractTextFromPdf(item.file);
            rawText = parsed.text || '';
            numPages = parsed.numPages || 1;
          } else {
            rawText = await item.file.text();
            numPages = Math.max(1, Math.ceil(rawText.length / 2600));
          }

          const cleanText = sanitizeManuscriptText(rawText);
          const wasUnavailable =
            targetStudy.fullTextExclusionCode === 'FT09' ||
            targetStudy.fullTextSourceType === 'unavailable' ||
            /full\s*text.*(unavailable|not available|missing|cannot retrieve)/i.test(
              targetStudy.fullTextExclusionReason || ''
            );
          const withPdf: Study = {
            ...targetStudy,
            fullTextFileName: item.file.name,
            fullTextContent: cleanText,
            fullTextPdfUrl: blobUrl,
            fullTextPageCount: numPages,
            fullTextSourceType: 'manual_upload',
            fullTextFetchNote: `Manually uploaded file: ${item.file.name}`,
            fullTextStatus: 'READY_FOR_EXTRACTION',
            fullTextExclusionCode: wasUnavailable ? undefined : targetStudy.fullTextExclusionCode,
            fullTextExclusionReason: wasUnavailable ? undefined : targetStudy.fullTextExclusionReason,
          };

          const extractedStudy = await runExpertExtractionForStudy(withPdf, project.title);
          updatedStudiesMap.set(extractedStudy.id, extractedStudy);
          setBulkUploadQueue((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, status: 'done', matchHint: `Extracted (${numPages} pp.)` } : q))
          );
        } catch (err: any) {
          setBulkUploadQueue((prev) =>
            prev.map((q) => (q.id === item.id ? { ...q, status: 'error', errorMsg: err?.message || 'Upload failed' } : q))
          );
        } finally {
          processed += 1;
          setBulkUploadProgress({ current: processed, total: matchedItems.length });
        }
      }

      if (updatedStudiesMap.size > 0) {
        const nextStudies = project.studies.map((s) => updatedStudiesMap.get(s.id) || s);
        const nextIncluded = nextStudies.filter(
          (s) => s.screeningStatus === 'INCLUDED' && s.fullTextStatus !== 'EXCLUDED_FULLTEXT' && s.fullTextExclusionCode !== 'FT09'
        );
        const extMap = new Map<string, ExtractedStudyData>();
        nextIncluded.forEach((st) => {
          const src = st.fullTextContent && st.fullTextContent.trim().length > 40 ? st.fullTextContent : st.abstract || '';
          extMap.set(st.id, extractStudyDataFromText(src, st.title, st.year, st.authors, st.journal, st.doi));
        });
        const updatedGrade = buildDefaultGradeSummaryRows(nextIncluded, extMap);

        onUpdateProject({
          ...project,
          studies: nextStudies,
          gradeSummaryRows: updatedGrade,
          updatedAt: new Date().toISOString(),
        });
        onUpdateStudies(nextStudies);
        triggerToast(`Attached & extracted ${updatedStudiesMap.size} PDF manuscript(s) across Sheets 1–4!`);
      }
    } finally {
      setIsBulkUploading(false);
    }
  };

  const handleBulkAutoFetchViaDoi = async () => {
    const targets = missingPdfStudies;
    if (targets.length === 0) {
      triggerToast('All included studies already have full-text PDFs attached.');
      return;
    }

    setIsBulkFetching(true);
    setBulkFetchProgress({ current: 0, total: targets.length, succeeded: 0, failed: 0 });
    const updatedMap = new Map<string, Study>();
    const logs: Record<string, { status: 'fetched' | 'failed'; message: string }> = { ...bulkFetchLog };
    let completed = 0;
    let succeeded = 0;
    let failed = 0;

    let cursor = 0;
    const worker = async () => {
      while (cursor < targets.length) {
        const idx = cursor++;
        const s = targets[idx];
        try {
          const res = await autoFetchPdf(s);
          const resolvedDoi = res.doi || s.doi;
          if (res.success) {
            const wasUnavailable =
              s.fullTextExclusionCode === 'FT09' ||
              s.fullTextSourceType === 'unavailable' ||
              /full\s*text.*(unavailable|not available|missing|cannot retrieve)/i.test(
                s.fullTextExclusionReason || ''
              );
            const withPdf: Study = {
              ...s,
              doi: resolvedDoi,
              fullTextFileName: res.fileName,
              fullTextContent: sanitizeManuscriptText(res.fullTextContent || ''),
              fullTextPdfUrl: res.pdfBlobUrl,
              fullTextPageCount: res.numPages || 1,
              fullTextAutoRetrieved: true,
              fullTextSourceType: 'journal_pdf',
              fullTextSourceUrl: res.pdfSourceUrl,
              fullTextLandingUrl: res.landingUrl || res.doiUrl,
              fullTextFetchNote: res.message,
              fullTextStatus: 'READY_FOR_EXTRACTION',
              fullTextExclusionCode: wasUnavailable ? undefined : s.fullTextExclusionCode,
              fullTextExclusionReason: wasUnavailable ? undefined : s.fullTextExclusionReason,
            };
            const extracted = await runExpertExtractionForStudy(withPdf, project.title);
            updatedMap.set(s.id, extracted);
            logs[s.id] = { status: 'fetched', message: res.message };
            succeeded += 1;
          } else {
            if (resolvedDoi && resolvedDoi !== s.doi) {
              updatedMap.set(s.id, { ...s, doi: resolvedDoi, fullTextFetchNote: res.message });
            }
            logs[s.id] = { status: 'failed', message: res.message };
            failed += 1;
          }
        } catch (err: any) {
          logs[s.id] = { status: 'failed', message: err?.message || 'Fetch error' };
          failed += 1;
        } finally {
          completed += 1;
          setBulkFetchProgress({ current: completed, total: targets.length, succeeded, failed });
          setBulkFetchLog({ ...logs });
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: Math.min(3, targets.length) }, () => worker()));
      if (updatedMap.size > 0) {
        const nextStudies = project.studies.map((s) => updatedMap.get(s.id) || s);
        const nextIncluded = nextStudies.filter(
          (s) => s.screeningStatus === 'INCLUDED' && s.fullTextStatus !== 'EXCLUDED_FULLTEXT' && s.fullTextExclusionCode !== 'FT09'
        );
        const extMap = new Map<string, ExtractedStudyData>();
        nextIncluded.forEach((st) => {
          const src = st.fullTextContent && st.fullTextContent.trim().length > 40 ? st.fullTextContent : st.abstract || '';
          extMap.set(st.id, extractStudyDataFromText(src, st.title, st.year, st.authors, st.journal, st.doi));
        });
        const updatedGrade = buildDefaultGradeSummaryRows(nextIncluded, extMap);

        onUpdateProject({
          ...project,
          studies: nextStudies,
          gradeSummaryRows: updatedGrade,
          updatedAt: new Date().toISOString(),
        });
        onUpdateStudies(nextStudies);
      }
      triggerToast(`Bulk DOI Fetch complete: ${succeeded} fetched & extracted, ${failed} unavailable.`);
    } finally {
      setIsBulkFetching(false);
    }
  };

  const handleExportCombinedDossierPdf = () => {
    if (includedStudies.length === 0) {
      triggerToast('Include at least one study before exporting the synthesis dossier PDF.');
      return;
    }

    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 36;
    const usableW = pageW - margin * 2;
    let y = 44;

    const addFooter = () => {
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(`${project.title || 'Systematic Review'} • 4-Sheet Evidence Dossier`, margin, pageH - 20);
        doc.text(`Page ${i} of ${pageCount}`, pageW - margin, pageH - 20, { align: 'right' });
      }
    };

    const ensureSpace = (neededH: number) => {
      if (y + neededH > pageH - 40) {
        doc.addPage();
        y = 44;
      }
    };

    // Cover / Summary Header
    doc.setFillColor(15, 118, 110);
    doc.rect(margin, y, usableW, 56, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(doc.splitTextToSize(project.title || 'Systematic Review Synthesis Dossier', usableW - 24)[0], margin + 14, y + 23);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `Included Studies: ${includedStudies.length}   •   PDFs Attached: ${attachedPdfCount}   •   GRADE Outcomes: ${gradeRows.length}   •   Generated: ${new Date().toLocaleDateString()}`,
      margin + 14,
      y + 42
    );
    y += 74;

    const renderSectionTable = (
      sectionTitle: string,
      headers: string[],
      colWidths: number[],
      rowsData: string[][]
    ) => {
      ensureSpace(64);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11.5);
      doc.setTextColor(15, 23, 42);
      doc.text(sectionTitle, margin, y);
      y += 12;

      const drawHeader = () => {
        doc.setFillColor(30, 41, 59);
        doc.rect(margin, y, usableW, 20, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        let x = margin + 4;
        headers.forEach((h, i) => {
          doc.text(h, x, y + 13);
          x += colWidths[i];
        });
        y += 20;
      };

      drawHeader();

      rowsData.forEach((cells, rIdx) => {
        const wrappedCols = cells.map((cell, cIdx) =>
          doc.splitTextToSize(String(cell || 'NR').slice(0, 260), Math.max(30, colWidths[cIdx] - 8))
        );
        const maxLines = Math.min(6, Math.max(1, ...wrappedCols.map((arr) => arr.length)));
        const rowH = maxLines * 10.5 + 8;

        if (y + rowH > pageH - 40) {
          doc.addPage();
          y = 44;
          drawHeader();
        }

        if (rIdx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(margin, y, usableW, rowH, 'F');
        }
        doc.setDrawColor(226, 232, 240);
        doc.rect(margin, y, usableW, rowH, 'S');

        doc.setTextColor(30, 41, 59);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        let x = margin + 4;
        wrappedCols.forEach((lines, cIdx) => {
          doc.text(lines.slice(0, 6), x, y + 11);
          x += colWidths[cIdx];
        });
        y += rowH;
      });

      y += 18;
    };

    // Sheet 1 summary
    const s1Col = (id: string) => SHEET1_COLUMNS.find((c) => c.id === id)!;
    renderSectionTable(
      'Sheet 1: Study Characteristics & Primary Findings',
      ['Study ID', 'Design', 'Country / Setting', 'Sample (N)', 'Primary Outcome', 'Main Findings'],
      [95, 105, 115, 75, 145, usableW - 535],
      includedStudies.map((s) => [
        getStudyCellData(s, s1Col('s1_study_id')),
        getStudyCellData(s, s1Col('s1_design')),
        `${getStudyCellData(s, s1Col('s1_country'))} / ${getStudyCellData(s, s1Col('s1_setting'))}`,
        getStudyCellData(s, s1Col('s1_total_n')),
        getStudyCellData(s, s1Col('s1_outcome')),
        getStudyCellData(s, s1Col('s1_findings')),
      ])
    );

    // Sheet 2 RoB summary
    const s2Col = (id: string) => SHEET2_COLUMNS.find((c) => c.id === id)!;
    renderSectionTable(
      'Sheet 2: Risk of Bias Assessment',
      ['Study ID', 'Tool', 'D1', 'D2', 'D3', 'D4', 'D5', 'Overall RoB'],
      [95, 95, 90, 90, 90, 90, 90, usableW - 640],
      includedStudies.map((s) => [
        getStudyCellData(s, s2Col('s2_study_id')),
        getStudyCellData(s, s2Col('s2_tool')),
        getStudyCellData(s, s2Col('s2_d1_judg')),
        getStudyCellData(s, s2Col('s2_d2_judg')),
        getStudyCellData(s, s2Col('s2_d3_judg')),
        getStudyCellData(s, s2Col('s2_d4_judg')),
        getStudyCellData(s, s2Col('s2_d5_judg')),
        getStudyCellData(s, s2Col('s2_overall')),
      ])
    );

    // Sheet 3 GRADE Summary of Findings
    renderSectionTable(
      'Sheet 3: GRADE Summary of Findings',
      ['Outcome ID', 'Outcome Name', 'Studies', 'Participants', 'Overall Certainty', 'Summary of Findings'],
      [70, 145, 55, 75, 115, usableW - 460],
      gradeRows.map((r) => [
        r.outcomeId,
        r.outcomeName,
        r.numberOfStudies,
        r.totalParticipants,
        r.overallCertainty,
        r.summaryOfFindings,
      ])
    );

    // Sheet 4 Limitations & Synthesis
    const s4Col = (id: string) => SHEET4_COLUMNS.find((c) => c.id === id)!;
    renderSectionTable(
      'Sheet 4: Reviewer Notes & Limitations Synthesis',
      ['Study ID', "Authors' Limitations", 'Reviewer Limitations', 'Meta-Analysis', 'Reviewer Synthesis'],
      [95, 165, 165, 75, usableW - 500],
      includedStudies.map((s) => [
        getStudyCellData(s, s4Col('s4_study_id')),
        getStudyCellData(s, s4Col('s4_auth_lim')),
        getStudyCellData(s, s4Col('s4_rev_lim')),
        getStudyCellData(s, s4Col('s4_meta_inc')),
        getStudyCellData(s, s4Col('s4_synth')),
      ])
    );

    addFooter();
    const cleanTitle = (project.title || 'Systematic_Review').slice(0, 32).replace(/[^a-zA-Z0-9]/g, '_');
    doc.save(`${cleanTitle}_4Sheet_Evidence_Dossier.pdf`);
    triggerToast('Combined 4-Sheet Evidence Dossier PDF downloaded!');
  };

  const handleBulkExportIndividualStudyPdfs = async () => {
    const selected = includedStudies.filter((s) => selectedExportStudyIds.has(s.id));
    if (selected.length === 0) {
      triggerToast('Select at least one study to export PDFs.');
      return;
    }

    setIsBulkExportingPdf(true);
    setBulkExportProgress({ current: 0, total: selected.length });
    try {
      const result = await downloadStudiesPdfZip(
        selected,
        `${project.title || 'Systematic_Review'}_Included_PDFs`,
        (current, total) => setBulkExportProgress({ current, total })
      );
      triggerToast(
        `Downloaded ${result.count} study PDF(s) bundled in ${result.zipFileName}.`
      );
    } catch (err) {
      triggerToast(
        `Failed to bundle PDFs into ZIP: ${err instanceof Error ? err.message : 'Unexpected error'}`
      );
    } finally {
      setIsBulkExportingPdf(false);
    }
  };

  const isGradeSheet = activeTable?.sheetKind === 'grade';
  const totalPages = Math.max(1, Math.ceil(filteredStudies.length / 50));
  const safePage = Math.min(tablePage, totalPages);
  const pagedStudies = filteredStudies.slice((safePage - 1) * 50, safePage * 50);

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-50 overflow-hidden relative">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-2xl text-xs font-semibold flex items-center space-x-2 border border-slate-700 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Master Workbook Tabs & Primary Actions */}
      <div className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center space-x-1.5 overflow-x-auto text-xs py-1 max-w-4xl">
          {tablesList.map((tbl) => {
            const isActive = tbl.id === activeTableId;
            return (
              <div
                key={tbl.id}
                onClick={() => {
                  setActiveTableId(tbl.id);
                  setEditingCell(null);
                  setTablePage(1);
                }}
                className={`group inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer shrink-0 ${
                  isActive ? 'bg-teal-700 text-white shadow-xs' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
                title={tbl.description}
              >
                <TableIcon className="w-3.5 h-3.5 opacity-80 shrink-0" />
                <span className="truncate max-w-[230px]">{tbl.name}</span>
                {tbl.sheetKind === 'custom' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setTablePendingDelete(tbl);
                      setIsDeleteTableModalOpen(true);
                    }}
                    className={`ml-1 p-0.5 rounded transition-colors cursor-pointer ${
                      isActive ? 'text-teal-200 hover:text-white hover:bg-teal-800' : 'text-slate-400 hover:text-rose-600 hover:bg-slate-200'
                    }`}
                    title={`Delete table "${tbl.name}"`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setNewTableName('');
              setNewTableDescription('');
              setNewTableSelectedCols(['s1_study_id', 's1_author', 's1_year', 's1_design', 's1_total_n', 's1_findings']);
              setIsAddTableModalOpen(true);
            }}
            className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg font-bold bg-teal-50 text-teal-800 border border-teal-300 hover:bg-teal-100 transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-teal-700" />
            <span>Add Table</span>
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => handleOpenBulkPdfModal('upload')}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-teal-50 text-teal-900 border border-teal-300 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
            title="Bulk upload local PDFs, bulk auto-fetch via DOI, or export combined/individual PDFs"
          >
            <FileUp className="w-3.5 h-3.5 text-teal-700" />
            <span>
              Bulk PDFs ({attachedPdfCount}/{includedStudies.length})
            </span>
          </button>

          <button
            onClick={handleExtractFromPdfs}
            disabled={isExtractingAll}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-300 rounded-lg font-bold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            title="Run 8-step systematic review extraction across PDFs (strict NR / NA, RoB tool matching, GRADE SoF)"
          >
            <Sparkles className={`w-3.5 h-3.5 text-teal-700 ${isExtractingAll ? 'animate-spin' : ''}`} />
            <span>{isExtractingAll ? 'Extracting 4 Sheets...' : 'Extract All from PDFs'}</span>
          </button>

          {!isGradeSheet && (
            <button
              onClick={() => setIsCreateColumnModalOpen(true)}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-bold border border-slate-300 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-teal-700" />
              <span>Add / Paste Columns</span>
            </button>
          )}

          {isGradeSheet && (
            <>
              <button
                onClick={handleRebuildGradeFromStudies}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-bold border border-slate-300 transition-colors cursor-pointer"
                title="Re-aggregate GRADE rows automatically by extracted outcome"
              >
                <RefreshCw className="w-3.5 h-3.5 text-teal-700" />
                <span>Sync Outcomes</span>
              </button>
              <button
                onClick={handleAddGradeOutcomeRow}
                className="flex items-center space-x-1.5 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-bold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Outcome Row</span>
              </button>
            </>
          )}

          <button
            onClick={handleExportActiveCsv}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg font-bold transition-colors cursor-pointer"
            title="Export active sheet to CSV with column headers"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            <span>Sheet CSV</span>
          </button>

          <button
            onClick={handleExportMasterWorkbookXlsx}
            disabled={isExportingXlsx}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            title="Export all 4 structured sheets to a formatted Excel Workbook (.xlsx) with dropdown validations"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-400" />
            <span>{isExportingXlsx ? 'Building .xlsx...' : 'Export 4-Sheet Excel (.xlsx)'}</span>
          </button>
        </div>
      </div>

      {/* Expert Rule Context Bar + Column Toggles / Search */}
      <div className="bg-slate-100/90 border-b border-slate-200 px-6 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center space-x-2 overflow-x-auto text-xs py-0.5 max-w-4xl">
          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-teal-900 text-white text-[10px] font-bold shrink-0">
            <ShieldCheck className="w-3 h-3 text-teal-300" />
            <span>NR = Not reported • NA = Not applicable</span>
          </span>
          {isGradeSheet ? (
            <span className="text-[11px] font-semibold text-slate-700">
              Outcome-level GRADE Summary of Findings ({filteredGradeRows.length} outcome row(s)) — Click any cell or dropdown to edit certainty
            </span>
          ) : (
            <>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 shrink-0 ml-1">
                Columns ({visibleStudyColumns.length}):
              </span>
              {visibleStudyColumns.slice(0, 12).map((col) => (
                <div
                  key={col.id}
                  className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-semibold border bg-teal-50 border-teal-300 text-teal-900 shrink-0"
                >
                  <span className="truncate max-w-[140px]">{col.title}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveColumnFromActiveTable(col.id, col.title)}
                    className="p-0.5 hover:text-rose-600 text-slate-400 cursor-pointer"
                    title="Hide column from this sheet"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
              {visibleStudyColumns.length > 12 && (
                <span className="text-[11px] font-mono font-bold text-teal-800 shrink-0">
                  +{visibleStudyColumns.length - 12} more → scroll right
                </span>
              )}
            </>
          )}
        </div>

        {/* Stage 4 PDF Filter + Search */}
        <div className="flex items-center space-x-2">
          {!isGradeSheet && (
            <div className="flex items-center space-x-1 bg-white p-0.5 rounded-lg border border-slate-200 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setStageFilter('ALL');
                  setTablePage(1);
                }}
                className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                  stageFilter === 'ALL' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                All ({includedStudies.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setStageFilter('FT_VERIFIED');
                  setTablePage(1);
                }}
                className={`px-2 py-0.5 rounded font-bold cursor-pointer ${
                  stageFilter === 'FT_VERIFIED' ? 'bg-emerald-700 text-white' : 'text-emerald-800 hover:bg-emerald-50'
                }`}
                title="Show only studies that completed Stage 4 Whole-PDF AI Screening"
              >
                PDF Screened ({verifiedFullTextCount})
              </button>
            </div>
          )}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-400" />
            <input
              type="text"
              placeholder={isGradeSheet ? 'Filter outcomes...' : 'Search study rows...'}
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              className="text-xs pl-8 pr-3 py-1 bg-white border border-slate-200 rounded-lg w-48 focus:outline-none focus:ring-1 focus:ring-teal-700"
            />
          </div>
        </div>
      </div>

      {/* Permanent Top Horizontal Column Scroll Bar */}
      <div className="bg-white border-b border-slate-200 px-6 py-1.5 flex items-center space-x-2 shrink-0 text-[11px]">
        <span className="font-bold text-slate-600 uppercase tracking-wider text-[10px] shrink-0">
          Columns Scroll:
        </span>
        <button
          type="button"
          onClick={() => tableScrollRef.current?.scrollTo({ left: 0, behavior: 'smooth' })}
          className="p-1 rounded bg-slate-100 hover:bg-teal-50 text-slate-700 border border-slate-200 cursor-pointer"
          title="Scroll to first column"
        >
          <ChevronsLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => tableScrollRef.current?.scrollBy({ left: -320, behavior: 'smooth' })}
          className="p-1 rounded bg-slate-100 hover:bg-teal-50 text-slate-700 border border-slate-200 cursor-pointer"
          title="Scroll columns left"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <div
          ref={hTrackRef}
          onClick={(e) => {
            const el = tableScrollRef.current;
            const track = hTrackRef.current;
            if (!el || !track || el.scrollWidth <= el.clientWidth) return;
            const rect = track.getBoundingClientRect();
            const clickX = e.clientX - rect.left;
            const availableTrack = Math.max(1, track.clientWidth - hMetrics.thumbWidth);
            const targetLeft = Math.max(0, Math.min(availableTrack, clickX - hMetrics.thumbWidth / 2));
            const ratio = targetLeft / availableTrack;
            el.scrollTo({ left: ratio * (el.scrollWidth - el.clientWidth), behavior: 'smooth' });
          }}
          className="flex-1 h-4 bg-slate-200/90 rounded-full relative cursor-pointer border border-slate-300"
          title="Drag or click to scroll horizontally across columns"
        >
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDraggingH(true);
              setDragStartX(e.clientX);
              setDragStartScrollLeft(tableScrollRef.current?.scrollLeft || 0);
            }}
            style={{ left: `${hMetrics.thumbLeft}px`, width: `${hMetrics.thumbWidth}px` }}
            className={`absolute top-0 bottom-0 rounded-full cursor-grab active:cursor-grabbing flex items-center justify-center ${
              isDraggingH ? 'bg-teal-800 ring-2 ring-teal-400' : 'bg-[#0f766e] hover:bg-teal-800'
            }`}
          >
            <div className="flex space-x-0.5">
              <span className="w-0.5 h-2 bg-white/70 rounded-full" />
              <span className="w-0.5 h-2 bg-white/70 rounded-full" />
              <span className="w-0.5 h-2 bg-white/70 rounded-full" />
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => tableScrollRef.current?.scrollBy({ left: 320, behavior: 'smooth' })}
          className="p-1 rounded bg-slate-100 hover:bg-teal-50 text-slate-700 border border-slate-200 cursor-pointer"
          title="Scroll columns right"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            if (tableScrollRef.current) {
              tableScrollRef.current.scrollTo({ left: tableScrollRef.current.scrollWidth, behavior: 'smooth' });
            }
          }}
          className="p-1 rounded bg-slate-100 hover:bg-teal-50 text-slate-700 border border-slate-200 cursor-pointer"
          title="Scroll to last column"
        >
          <ChevronsRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Main Grid Area + Permanent Side Scroll Rail */}
      <div className="flex-1 flex flex-col overflow-hidden min-h-0 p-4 space-y-2">
        <div className="flex-1 flex overflow-hidden min-h-0 bg-white rounded-xl border border-slate-200 shadow-xs">
          <div ref={tableScrollRef} className="flex-1 table-scroll-viewport min-h-0">
            {isGradeSheet ? (
              /* SHEET 3: Outcome-Level GRADE & Summary of Findings Table */
              <table className="w-full min-w-max text-left text-xs border-collapse">
                <thead className="bg-slate-900 text-white font-bold sticky top-0 z-20 shadow-xs">
                  <tr>
                    <th className="p-3 border-r border-slate-800 w-12 text-center text-[10px] uppercase tracking-wider sticky left-0 bg-slate-900 z-30">
                      #
                    </th>
                    {SHEET3_COLUMNS.map((col, cIdx) => (
                      <th
                        key={String(col.id)}
                        className={`p-3 border-r border-slate-800 text-[11px] font-bold tracking-tight whitespace-nowrap ${
                          cIdx === 0 ? 'sticky left-12 bg-slate-900 z-30' : ''
                        }`}
                      >
                        {col.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {filteredGradeRows.length === 0 ? (
                    <tr>
                      <td colSpan={SHEET3_COLUMNS.length + 1} className="p-8 text-center text-slate-400 text-xs">
                        No GRADE outcome rows yet. Include studies and click "Sync Outcomes" or "Add Outcome Row".
                      </td>
                    </tr>
                  ) : (
                    filteredGradeRows.map((row, idx) => (
                      <tr key={row.outcomeId} className="hover:bg-teal-50/40 transition-colors">
                        <td className="p-3 text-center text-slate-500 font-mono text-[10px] border-r border-slate-100 bg-slate-50 font-bold sticky left-0 z-10">
                          {idx + 1}
                        </td>
                        {SHEET3_COLUMNS.map((col, cIdx) => {
                          const val = String(row[col.id] ?? 'NR');
                          const isEditingThis =
                            editingCell?.rowKey === row.outcomeId && editingCell?.colId === String(col.id);
                          const stickyCls = cIdx === 0 ? 'sticky left-12 bg-white z-10 font-mono font-bold text-teal-900' : '';

                          if (col.isDropdown && col.isDropdown.length > 0) {
                            const pillCls = col.isCertainty
                              ? getGradeBadgeClasses(val)
                              : 'bg-slate-50 text-slate-800 border-slate-300 font-semibold';
                            return (
                              <td key={String(col.id)} className={`p-2 border-r border-slate-100 align-top min-w-[175px] ${stickyCls}`}>
                                <select
                                  value={col.isDropdown.includes(val) ? val : col.isDropdown[0]}
                                  onChange={(e) => handleSaveGradeCell(row.outcomeId, col.id, e.target.value)}
                                  className={`w-full text-[11px] px-2 py-1.5 rounded-lg border outline-none cursor-pointer ${pillCls}`}
                                >
                                  {!col.isDropdown.includes(val) && <option value={val}>{val}</option>}
                                  {col.isDropdown.map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={String(col.id)}
                              onClick={() => {
                                if (!isEditingThis) {
                                  setEditingCell({ rowKey: row.outcomeId, colId: String(col.id), value: val });
                                }
                              }}
                              className={`p-2.5 border-r border-slate-100 text-slate-800 align-top max-w-xs min-w-[155px] cursor-text ${stickyCls}`}
                              title="Click cell to edit"
                            >
                              {isEditingThis ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingCell.value}
                                  onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                  onBlur={() => {
                                    handleSaveGradeCell(row.outcomeId, col.id, editingCell.value);
                                    setEditingCell(null);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      handleSaveGradeCell(row.outcomeId, col.id, editingCell.value);
                                      setEditingCell(null);
                                    } else if (e.key === 'Escape') {
                                      setEditingCell(null);
                                    }
                                  }}
                                  className="w-full text-xs p-1.5 bg-white border-2 border-teal-600 rounded outline-none"
                                />
                              ) : val === 'NR' || val === 'NA' ? (
                                <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-500">
                                  {val}
                                </span>
                              ) : (
                                <span className="leading-relaxed line-clamp-3 hover:line-clamp-none">
                                  <HighlightedText
                                    text={val}
                                    inclusionKeywords={booleanHighlight.inclusion}
                                    exclusionKeywords={booleanHighlight.exclusion}
                                    searchQuery={tableSearch}
                                    enabled={true}
                                  />
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              /* SHEETS 1, 2, 4 & CUSTOM: Study-Row Evidence Tables */
              <table className="w-full min-w-max text-left text-xs border-collapse">
                <thead className="bg-slate-900 text-white font-bold sticky top-0 z-20 shadow-xs">
                  <tr>
                    <th className="p-3 border-r border-slate-800 w-12 text-center text-[10px] uppercase tracking-wider sticky left-0 bg-slate-900 z-30">
                      #
                    </th>
                    {visibleStudyColumns.map((col, cIdx) => (
                      <th
                        key={col.id}
                        className={`p-3 border-r border-slate-800 text-[11px] font-bold tracking-tight whitespace-nowrap group ${
                          cIdx === 0 ? 'sticky left-12 bg-slate-900 z-30' : ''
                        }`}
                        title={col.description}
                      >
                        <div className="flex items-center justify-between space-x-2">
                          <span>{col.title}</span>
                          <div className="flex items-center space-x-1 opacity-60 group-hover:opacity-100">
                            <button
                              onClick={() => setEditingColumn(col)}
                              className="p-0.5 hover:text-teal-400 text-slate-400 cursor-pointer"
                              title="Edit column"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => handleRemoveColumnFromActiveTable(col.id, col.title)}
                              className="p-0.5 hover:text-rose-400 text-slate-400 cursor-pointer"
                              title="Hide column"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </th>
                    ))}
                    <th
                      onClick={() => setIsCreateColumnModalOpen(true)}
                      className="p-3 border-r border-slate-800 text-[11px] font-bold text-teal-300 hover:text-white hover:bg-slate-800 cursor-pointer w-28 text-center shrink-0 transition-colors"
                    >
                      <div className="flex items-center justify-center space-x-1">
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Col</span>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-sans">
                  {pagedStudies.length === 0 ? (
                    <tr>
                      <td colSpan={visibleStudyColumns.length + 2} className="p-8 text-center text-slate-400 text-xs">
                        No included studies found in review. Screen and include studies in Stage 3 & Stage 4 to populate extraction tables.
                      </td>
                    </tr>
                  ) : (
                    pagedStudies.map((study, idx) => {
                      const globalRowIdx = (safePage - 1) * 50 + idx;
                      const isFtVerified =
                        study.fullTextStatus === 'EXTRACTED' || study.fullTextAiScreening?.recommendation === 'INCLUDE';
                      const hasPdfAttached = studyHasPdf(study);
                      return (
                        <tr key={study.id} className="hover:bg-teal-50/40 transition-colors">
                          <td className="p-2.5 text-center text-slate-500 font-mono text-[10px] border-r border-slate-100 bg-slate-50 font-bold sticky left-0 z-10 tabular-nums">
                            <div>{globalRowIdx + 1}</div>
                            {hasPdfAttached || isFtVerified ? (
                              <button
                                type="button"
                                onClick={() => handleOpenBulkPdfModal('export', study.id)}
                                className="inline-block mt-1 px-1 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[9px] font-bold cursor-pointer"
                                title={study.fullTextFileName ? `Attached: ${study.fullTextFileName}` : 'Full-Text PDF attached'}
                              >
                                PDF✓
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenBulkPdfModal('upload', study.id)}
                                className="inline-block mt-1 px-1 py-0.5 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[9px] font-bold cursor-pointer"
                                title="Attach PDF for this study via Bulk PDF Manager"
                              >
                                + PDF
                              </button>
                            )}
                          </td>
                          {visibleStudyColumns.map((col, cIdx) => {
                            const cellVal = getStudyCellData(study, col);
                            const isMissingTag = cellVal === 'NR' || cellVal === 'NA' || cellVal === 'Not reported';
                            const isRobJudgment = col.id.endsWith('_judg') || col.id === 's2_overall';
                            const isMetaIncluded = col.id === 's4_meta_inc';
                            const isEditingThis =
                              editingCell?.rowKey === study.id && editingCell?.colId === col.id;
                            const stickyCls = cIdx === 0 ? 'sticky left-12 bg-white z-10 font-mono font-bold text-teal-900 min-w-[140px]' : '';

                            if (isRobJudgment) {
                              return (
                                <td key={col.id} className={`p-2 border-r border-slate-100 align-top min-w-[175px] ${stickyCls}`}>
                                  <select
                                    value={ROB_JUDGMENT_OPTIONS.includes(cellVal as RiskOfBiasJudgment) ? cellVal : 'Requires Full-Text PDF (NR)'}
                                    onChange={(e) => handleSaveStudyCell(study, col.id, e.target.value)}
                                    className={`w-full text-[11px] px-2 py-1.5 rounded-lg border outline-none cursor-pointer ${getRobBadgeClasses(cellVal)}`}
                                  >
                                    {!ROB_JUDGMENT_OPTIONS.includes(cellVal as RiskOfBiasJudgment) && (
                                      <option value={cellVal}>{cellVal}</option>
                                    )}
                                    {ROB_JUDGMENT_OPTIONS.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              );
                            }

                            if (isMetaIncluded) {
                              return (
                                <td key={col.id} className={`p-2 border-r border-slate-100 align-top min-w-[130px] ${stickyCls}`}>
                                  <select
                                    value={META_INCLUDED_OPTIONS.includes(cellVal as any) ? cellVal : 'No'}
                                    onChange={(e) => handleSaveStudyCell(study, col.id, e.target.value)}
                                    className={`w-full text-[11px] px-2 py-1.5 rounded-lg border outline-none cursor-pointer font-bold ${
                                      cellVal === 'Yes'
                                        ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                        : cellVal === 'No'
                                        ? 'bg-slate-100 text-slate-700 border-slate-300'
                                        : 'bg-amber-100 text-amber-900 border-amber-300'
                                    }`}
                                  >
                                    {META_INCLUDED_OPTIONS.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                              );
                            }

                            return (
                              <td
                                key={col.id}
                                onClick={() => {
                                  if (!isEditingThis) {
                                    setEditingCell({ rowKey: study.id, colId: col.id, value: cellVal });
                                  }
                                }}
                                className={`p-2.5 border-r border-slate-100 text-slate-800 align-top max-w-xs min-w-[155px] cursor-text ${stickyCls}`}
                                title="Click cell to edit"
                              >
                                {isEditingThis ? (
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingCell.value}
                                    onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                    onBlur={() => {
                                      handleSaveStudyCell(study, col.id, editingCell.value);
                                      setEditingCell(null);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        handleSaveStudyCell(study, col.id, editingCell.value);
                                        setEditingCell(null);
                                      } else if (e.key === 'Escape') {
                                        setEditingCell(null);
                                      }
                                    }}
                                    className="w-full text-xs p-1.5 bg-white border-2 border-teal-600 rounded outline-none"
                                  />
                                ) : isMissingTag ? (
                                  <span
                                    className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                                      cellVal === 'NA'
                                        ? 'bg-slate-100 text-slate-500 border border-slate-200'
                                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                                    }`}
                                  >
                                    {cellVal}
                                  </span>
                                ) : (
                                  <span className="leading-relaxed line-clamp-3 hover:line-clamp-none transition-all">
                                    <HighlightedText
                                      text={cellVal}
                                      inclusionKeywords={booleanHighlight.inclusion}
                                      exclusionKeywords={booleanHighlight.exclusion}
                                      searchQuery={tableSearch}
                                      enabled={true}
                                    />
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="p-3 border-r border-slate-100 bg-slate-50/20 text-center">
                            <button
                              onClick={() => setIsCreateColumnModalOpen(true)}
                              className="p-1 text-slate-300 hover:text-teal-700 transition-colors cursor-pointer"
                              title="Add column"
                            >
                              <Plus className="w-3 h-3 mx-auto" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>

          <SideScrollRail
            containerRef={tableScrollRef}
            totalItems={isGradeSheet ? filteredGradeRows.length : pagedStudies.length}
            label="Rows"
          />
        </div>

        {!isGradeSheet && filteredStudies.length > 50 && (
          <div className="px-4 py-2 bg-white rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 shrink-0">
            <span className="font-mono text-[11px]">
              Showing {(safePage - 1) * 50 + 1}–{Math.min(safePage * 50, filteredStudies.length)} of {filteredStudies.length} studies
            </span>
            <div className="flex items-center space-x-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
              >
                Previous
              </button>
              <span className="px-2 font-mono font-bold text-slate-800">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setTablePage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}

        {/* Stage Progression Footer */}
        <div className="px-4 py-3 bg-white rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
          <button
            onClick={() => onNavigateStage && onNavigateStage('fulltext')}
            className="flex items-center space-x-1.5 px-4 py-2 bg-slate-50 hover:bg-slate-200 border border-slate-200 text-slate-800 font-bold rounded-xl shadow-2xs transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-teal-700" />
            <span>Previous Stage: 4. Full-Text PDF</span>
          </button>

          <span className="text-[11px] text-slate-500 font-semibold">
            Stage 5 of 7 • 4-Sheet Master Systematic Review Workbook (Characteristics, RoB, GRADE SoF, Limitations)
          </span>

          <button
            onClick={() => onNavigateStage && onNavigateStage('visualization')}
            className="flex items-center space-x-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
          >
            <span>Next Stage: 6. Meta-Analysis &amp; Trends</span>
            <ArrowRight className="w-4 h-4 text-teal-200" />
          </button>
        </div>
      </div>

      {/* Modal: Add / Paste Custom Columns */}
      {isCreateColumnModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <TableIcon className="w-5 h-5 text-teal-700" />
                <h3 className="font-bold text-base text-slate-900">Add Custom Extraction Columns</h3>
              </div>
              <button onClick={() => setIsCreateColumnModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePastedColumns} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">
                  Column Names (comma, semicolon, or newline separated):
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Subgroup Analysis, Fidelity Score, Sensitivity Results"
                  value={pastedColumnNames}
                  onChange={(e) => setPastedColumnNames(e.target.value)}
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:ring-2 focus:ring-teal-700 font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">Extraction Hint / Description:</label>
                <textarea
                  rows={2}
                  placeholder="Record 'NR' when unreported and 'NA' when not applicable."
                  value={newColumnDescription}
                  onChange={(e) => setNewColumnDescription(e.target.value)}
                  className="w-full text-xs p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsCreateColumnModalOpen(false)} className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer">
                  Add Columns
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Custom Structured Table */}
      {isAddTableModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-800 flex items-center justify-center">
                  <TableIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Create Custom Evidence Table</h3>
                  <p className="text-[11px] text-slate-500">Add a custom synthesis view alongside the 4 Master Sheets</p>
                </div>
              </div>
              <button onClick={() => setIsAddTableModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateNewTable} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">Table Name:</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 5. Subgroup Sensitivity Table"
                  value={newTableName}
                  onChange={(e) => setNewTableName(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 outline-none focus:ring-2 focus:ring-teal-700"
                  autoFocus
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">Description:</label>
                <input
                  type="text"
                  placeholder="Focused comparison subset"
                  value={newTableDescription}
                  onChange={(e) => setNewTableDescription(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-800 outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-800 block mb-1">Select Columns:</label>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl p-2.5 space-y-1 bg-slate-50 titles-side-scrollbar">
                  {allAvailableColumns.map((col) => {
                    const isChecked = newTableSelectedCols.includes(col.id);
                    return (
                      <label key={col.id} className="flex items-center space-x-2 p-1 rounded hover:bg-white text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            setNewTableSelectedCols((prev) =>
                              prev.includes(col.id) ? prev.filter((id) => id !== col.id) : [...prev, col.id]
                            )
                          }
                          className="rounded text-teal-700 focus:ring-0 w-3.5 h-3.5"
                        />
                        <span className="font-semibold text-slate-800 truncate">{col.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setIsAddTableModalOpen(false)} className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl cursor-pointer">
                  Create Table
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Delete Custom Table */}
      {isDeleteTableModalOpen && tablePendingDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="font-bold text-sm text-slate-900">Delete Custom Table</h3>
            <p className="text-xs text-slate-600">
              Remove tab <strong>"{tablePendingDelete.name}"</strong>? Underlying extracted study records remain saved.
            </p>
            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100 text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsDeleteTableModalOpen(false);
                  setTablePendingDelete(null);
                }}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 font-bold rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteTable}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Column */}
      {editingColumn && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-sm text-slate-900">Edit Column Metadata</h3>
              <button onClick={() => setEditingColumn(null)} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditColumn} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Column Title:</label>
                <input
                  type="text"
                  required
                  value={editingColumn.title}
                  onChange={(e) => setEditingColumn({ ...editingColumn, title: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">Description / Hint:</label>
                <textarea
                  rows={3}
                  value={editingColumn.description}
                  onChange={(e) => setEditingColumn({ ...editingColumn, description: e.target.value })}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
                <button type="button" onClick={() => setEditingColumn(null)} className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl cursor-pointer">
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Bulk PDF Manager (Upload, DOI Auto-Fetch, Bulk Export) */}
      {isBulkPdfModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Bulk PDF Manager — Structured Evidence Tables</h3>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {attachedPdfCount} of {includedStudies.length} included studies have attached full-text PDFs
                    {missingPdfStudies.length > 0 ? ` · ${missingPdfStudies.length} missing` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkPdfModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 3-Tab Switcher */}
            <div className="px-6 pt-3 pb-2 border-b border-slate-200 flex flex-wrap items-center gap-2 bg-white shrink-0 text-xs">
              <button
                type="button"
                onClick={() => setBulkPdfTab('upload')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  bulkPdfTab === 'upload' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>1. Bulk Upload PDFs</span>
              </button>
              <button
                type="button"
                onClick={() => setBulkPdfTab('fetch')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  bulkPdfTab === 'fetch' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>2. Bulk Auto-Fetch via DOI ({missingPdfStudies.length} missing)</span>
              </button>
              <button
                type="button"
                onClick={() => setBulkPdfTab('export')}
                className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  bulkPdfTab === 'export' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>3. Bulk Export PDF</span>
              </button>
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 titles-side-scrollbar text-xs">
              {bulkPdfTab === 'upload' && (
                <>
                  <input
                    ref={bulkFileInputRef}
                    type="file"
                    accept=".pdf,.txt"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) handleQueueBulkPdfFiles(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDraggingFiles(true);
                    }}
                    onDragLeave={() => setIsDraggingFiles(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDraggingFiles(false);
                      if (e.dataTransfer.files) handleQueueBulkPdfFiles(e.dataTransfer.files);
                    }}
                    onClick={() => bulkFileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                      isDraggingFiles
                        ? 'border-teal-600 bg-teal-50/70'
                        : 'border-slate-300 bg-slate-50 hover:border-teal-500 hover:bg-teal-50/30'
                    }`}
                  >
                    <UploadCloud className="w-8 h-8 text-teal-700 mx-auto mb-2" />
                    <p className="font-bold text-slate-800">Drop multiple PDF or TXT manuscripts here, or click to browse</p>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Files auto-match by DOI, first author + year, or title keywords. Reassign any row manually below before extraction.
                    </p>
                  </div>

                  {bulkUploadQueue.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-700 tabular-nums">
                          Queued Files ({bulkUploadQueue.length}) ·{' '}
                          {bulkUploadQueue.filter((q) => q.matchedStudyId).length} matched
                        </span>
                        <button
                          type="button"
                          onClick={() => setBulkUploadQueue([])}
                          className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          Clear Queue
                        </button>
                      </div>

                      <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-72 overflow-y-auto titles-side-scrollbar">
                        {bulkUploadQueue.map((item) => (
                          <div key={item.id} className="p-3 flex flex-wrap items-center justify-between gap-2 bg-white">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center space-x-2">
                                <span className="font-bold text-slate-900 truncate">{item.file.name}</span>
                                <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                                  {(item.file.size / 1024).toFixed(0)} KB
                                </span>
                                {item.status === 'done' && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                                    Extracted ✓
                                  </span>
                                )}
                                {item.status === 'processing' && (
                                  <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[10px] font-bold shrink-0">
                                    Extracting...
                                  </span>
                                )}
                                {item.status === 'error' && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold shrink-0">
                                    {item.errorMsg || 'Error'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{item.matchHint}</div>
                            </div>

                            <div className="flex items-center space-x-2 shrink-0">
                              <select
                                value={item.matchedStudyId}
                                disabled={isBulkUploading}
                                onChange={(e) => {
                                  const sid = e.target.value;
                                  setBulkUploadQueue((prev) =>
                                    prev.map((q) =>
                                      q.id === item.id
                                        ? { ...q, matchedStudyId: sid, matchHint: sid ? 'Manually assigned' : 'Unmatched' }
                                        : q
                                    )
                                  );
                                }}
                                className="text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 max-w-[290px] outline-none focus:ring-1 focus:ring-teal-700"
                              >
                                <option value="">-- Assign to included study --</option>
                                {includedStudies.map((st, sIdx) => (
                                  <option key={st.id} value={st.id}>
                                    #{sIdx + 1} {(st.authors || 'Author').split(/[,;]/)[0]} ({st.year || 'NR'}) —{' '}
                                    {(st.title || '').slice(0, 48)}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={isBulkUploading}
                                onClick={() => setBulkUploadQueue((prev) => prev.filter((q) => q.id !== item.id))}
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Remove from queue"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {isBulkUploading
                            ? `Extracting PDF ${bulkUploadProgress.current} of ${bulkUploadProgress.total} across 4 structured sheets...`
                            : 'Attached PDFs immediately update Sheets 1–4 & GRADE Summary of Findings.'}
                        </span>
                        <button
                          type="button"
                          disabled={isBulkUploading || bulkUploadQueue.filter((q) => q.matchedStudyId && q.status !== 'done').length === 0}
                          onClick={handleProcessBulkPdfUploads}
                          className="flex items-center space-x-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {isBulkUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                          <span>
                            {isBulkUploading
                              ? `Processing (${bulkUploadProgress.current}/${bulkUploadProgress.total})`
                              : `Attach & Extract Matched (${bulkUploadQueue.filter((q) => q.matchedStudyId && q.status !== 'done').length})`}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {bulkPdfTab === 'fetch' && (
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900">DOI Check &amp; Auto-Retrieval for Studies Missing Full-Text PDFs</div>
                      <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                        {missingPdfStudies.length} included studies missing PDFs ·{' '}
                        {missingPdfStudies.filter((s) => Boolean((s.doi || '').trim())).length} have an existing DOI (missing DOIs will be checked via PMID &amp; title)
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isBulkFetching || missingPdfStudies.length === 0}
                      onClick={handleBulkAutoFetchViaDoi}
                      className="flex items-center space-x-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isBulkFetching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                      <span>
                        {isBulkFetching
                          ? `Checking DOIs & Fetching ${bulkFetchProgress.current}/${bulkFetchProgress.total}...`
                          : `Check DOIs & Fetch Missing PDFs (${missingPdfStudies.length})`}
                      </span>
                    </button>
                  </div>

                  {isBulkFetching && (
                    <div className="px-3 py-2 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-semibold tabular-nums">
                      Running DOI lookup &amp; 8-step extraction: {bulkFetchProgress.current} / {bulkFetchProgress.total} processed (
                      {bulkFetchProgress.succeeded} fetched · {bulkFetchProgress.failed} unavailable)
                    </div>
                  )}

                  {missingPdfStudies.length === 0 ? (
                    <div className="p-8 text-center text-emerald-700 font-semibold bg-emerald-50 rounded-xl border border-emerald-200">
                      All {includedStudies.length} included studies already have full-text PDFs attached.
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-72 overflow-y-auto titles-side-scrollbar">
                      {missingPdfStudies.map((st, idx) => {
                        const log = bulkFetchLog[st.id];
                        return (
                          <div key={st.id} className="p-3 flex items-center justify-between gap-3 bg-white">
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-slate-900 truncate">
                                #{idx + 1}{' '}
                                <HighlightedText
                                  text={st.title}
                                  inclusionKeywords={booleanHighlight.inclusion}
                                  exclusionKeywords={booleanHighlight.exclusion}
                                  searchQuery={tableSearch}
                                  enabled={true}
                                />
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                <HighlightedText
                                  text={st.authors}
                                  inclusionKeywords={booleanHighlight.inclusion}
                                  exclusionKeywords={booleanHighlight.exclusion}
                                  searchQuery={tableSearch}
                                  enabled={true}
                                />{' '}
                                · {st.year || 'NR'} ·{' '}
                                {st.doi ? <span className="font-mono text-teal-800">DOI: {st.doi}</span> : 'No DOI recorded'}
                              </div>
                              {log && (
                                <div
                                  className={`text-[11px] mt-1 font-medium ${
                                    log.status === 'fetched' ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {log.message}
                                </div>
                              )}
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                log?.status === 'fetched'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : log?.status === 'failed'
                                  ? 'bg-amber-100 text-amber-800'
                                  : st.doi
                                  ? 'bg-slate-100 text-slate-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {log?.status === 'fetched'
                                ? 'Fetched'
                                : log?.status === 'failed'
                                ? 'Unavailable'
                                : st.doi
                                ? 'DOI Ready'
                                : 'No DOI'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {bulkPdfTab === 'export' && (
                <div className="space-y-4">
                  {/* Option A: Combined 4-Sheet Dossier PDF */}
                  <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-slate-900">Combined 4-Sheet Synthesis Dossier (.pdf)</div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        Exports Study Characteristics, Risk of Bias, GRADE Summary of Findings, and Limitations into one landscape PDF report.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportCombinedDossierPdf}
                      className="flex items-center space-x-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3.5 h-3.5 text-teal-400" />
                      <span>Download Dossier PDF</span>
                    </button>
                  </div>

                  {/* Option B: Individual Study PDFs */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900">Individual Study PDFs (.zip Archive)</span>
                        <span className="text-[11px] text-slate-500 ml-2 tabular-nums">
                          {selectedExportStudyIds.size} of {includedStudies.length} selected (packaged into a single .zip file)
                        </span>
                      </div>
                      <div className="flex items-center space-x-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setSelectedExportStudyIds(new Set(includedStudies.map((s) => s.id)))}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700 cursor-pointer"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedExportStudyIds(new Set(includedStudies.filter((s) => studyHasPdf(s)).map((s) => s.id)))
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700 cursor-pointer"
                        >
                          Attached Only ({attachedPdfCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedExportStudyIds(new Set())}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-semibold text-slate-700 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-60 overflow-y-auto titles-side-scrollbar">
                      {includedStudies.map((st, idx) => {
                        const checked = selectedExportStudyIds.has(st.id);
                        const hasAttached = studyHasPdf(st);
                        return (
                          <label key={st.id} className="p-2.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer">
                            <div className="flex items-center space-x-2.5 min-w-0 flex-1">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setSelectedExportStudyIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(st.id)) next.delete(st.id);
                                    else next.add(st.id);
                                    return next;
                                  });
                                }}
                                className="rounded text-teal-700 focus:ring-0 w-3.5 h-3.5 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 truncate">
                                  #{idx + 1}{' '}
                                  <HighlightedText
                                    text={st.title}
                                    inclusionKeywords={booleanHighlight.inclusion}
                                    exclusionKeywords={booleanHighlight.exclusion}
                                    searchQuery={tableSearch}
                                    enabled={true}
                                  />
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  <HighlightedText
                                    text={st.authors}
                                    inclusionKeywords={booleanHighlight.inclusion}
                                    exclusionKeywords={booleanHighlight.exclusion}
                                    searchQuery={tableSearch}
                                    enabled={true}
                                  />{' '}
                                  · {st.year || 'NR'} · {st.fullTextFileName || 'Generated Study Dossier PDF'}
                                </div>
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                hasAttached ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {hasAttached ? 'PDF Attached' : 'Synthesize PDF'}
                            </span>
                          </label>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-end pt-1">
                      <button
                        type="button"
                        disabled={isBulkExportingPdf || selectedExportStudyIds.size === 0}
                        onClick={handleBulkExportIndividualStudyPdfs}
                        className="flex items-center space-x-1.5 px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white font-bold rounded-xl cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                      >
                        {isBulkExportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        <span>
                          {isBulkExportingPdf
                            ? `Creating ZIP (${bulkExportProgress.current}/${bulkExportProgress.total})...`
                            : `Download Selected PDFs (.zip) (${selectedExportStudyIds.size})`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsBulkPdfModalOpen(false)}
                className="px-4 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
