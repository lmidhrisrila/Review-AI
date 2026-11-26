export interface Study {
  id: string;
  title: string;
  authors: string;
  year: number;
  journal: string;
  abstract: string;
  doi?: string;
  databaseSource?: string;
  screeningStatus: 'UNSCREENED' | 'INCLUDED' | 'EXCLUDED' | 'MAYBE';
  screeningReason?: string;
  screeningNotes?: string;
  fullTextStatus: 'NOT_RETRIEVED' | 'PENDING_UPLOAD' | 'READY_FOR_EXTRACTION' | 'EXTRACTED' | 'EXCLUDED_FULLTEXT';
  fullTextFileName?: string;
  fullTextContent?: string;
  fullTextPageCount?: number;
  fullTextPdfUrl?: string;
  fullTextPdfDataUri?: string;
  fullTextAutoRetrieved?: boolean;
  fullTextSourceUrl?: string;
  fullTextLandingUrl?: string;
  fullTextSourceType?: 'journal_pdf' | 'manual_upload' | 'unavailable';
  fullTextFetchNote?: string;
  fullTextExclusionReason?: string;
  fullTextExclusionCode?: string;
  inclusionReason?: string;
  fullTextInclusionReason?: string;
  fullTextChecklist?: FullTextChecklistItem[];
  isDuplicate?: boolean;
  duplicateOfId?: string;
  aiScreening?: AiScreeningResult;
  fullTextAiScreening?: AiScreeningResult;
  extractedData?: Record<string, string>;
  qualityScore?: number;
  studyCharacteristics?: {
    studyId?: string;
    authors?: string;
    year?: string;
    country?: string;
    title?: string;
    objective?: string;
    design?: string;
    population?: string;
    sampleSize?: string;
    setting?: string;
    mainFindings?: string;
    limitations?: string;
    followUpTime?: string;
    outcome?: string;
  };
  effectivenessData?: {
    interventionGroup?: string;
    controlGroup?: string;
    outcomeMeasure?: string;
    effectSize?: string;
    pValue?: string;
    weight?: string;
    heterogeneity?: string;
  };
  gradeFindings?: {
    outcome?: string;
    numStudies?: string;
    numParticipants?: string;
    riskOfBias?: string;
    inconsistency?: string;
    indirectness?: string;
    imprecision?: string;
    publicationBias?: string;
    overallCertainty?: string;
    summary?: string;
  };
  riskOfBiasAssessment?: StudyRiskOfBiasAssessment;
  limitationsSynthesis?: StudyLimitationsSynthesis;
  pmid?: string;
  aiFullTextExtraction?: any;
  systematicReviewData?: any;
}

export type RiskOfBiasJudgment =
  | 'Low risk of bias'
  | 'Some concerns'
  | 'High risk of bias'
  | 'Requires Full-Text PDF (NR)'
  | 'Not assessed'
  | 'NA';

export interface StudyRiskOfBiasDomain {
  domainName: string;
  judgment: RiskOfBiasJudgment;
  justification: string;
}

export interface StudyRiskOfBiasAssessment {
  studyIdLabel: string;
  studyDesign: string;
  tool: string;
  domains: [
    StudyRiskOfBiasDomain,
    StudyRiskOfBiasDomain,
    StudyRiskOfBiasDomain,
    StudyRiskOfBiasDomain,
    StudyRiskOfBiasDomain
  ];
  overallRiskOfBias: RiskOfBiasJudgment;
  supportingPageParagraph: string;
  reviewerNotes: string;
}

export type GradeCertaintyLevel = 'High' | 'Moderate' | 'Low' | 'Very Low' | 'Pending GRADE appraisal';

export interface GradeOutcomeRow {
  outcomeId: string;
  outcomeName: string;
  measurementInstrument: string;
  timePoint: string;
  numberOfStudies: string;
  totalParticipants: string;
  interventionGroupResults: string;
  controlGroupResults: string;
  effectMeasure: string;
  pooledEffectEstimate: string;
  confidenceInterval95: string;
  pValue: string;
  heterogeneityI2: string;
  heterogeneityTau2: string;
  heterogeneityChi2: string;
  riskOfBiasRating: string;
  riskOfBiasDowngrade: string;
  inconsistencyRating: string;
  inconsistencyDowngrade: string;
  indirectnessRating: string;
  indirectnessDowngrade: string;
  imprecisionRating: string;
  imprecisionDowngrade: string;
  publicationBiasRating: string;
  publicationBiasDowngrade: string;
  otherUpgradeFactors: string;
  overallCertainty: GradeCertaintyLevel;
  certaintyJustification: string;
  summaryOfFindings: string;
  absoluteEffect: string;
  plainLanguageInterpretation: string;
}

export interface StudyLimitationsSynthesis {
  authorsReportedLimitations: string;
  reviewerIdentifiedLimitations: string;
  potentialBias: string;
  generalizability: string;
  strengthsOfStudy: string;
  evidenceGaps: string;
  reviewerInterpretation: string;
  reviewerSynthesis: string;
  contributionToReviewQuestion: string;
  includedInMetaAnalysis: 'Yes' | 'No' | 'Pending';
  reasonNotIncludedInMetaAnalysis: string;
  contributionToNarrativeSynthesis: string;
  finalReviewerNotes: string;
}

export interface FullTextChecklistItem {
  id: string;
  criterion: string;
  status: 'PASS' | 'FAIL' | 'UNCLEAR';
  evidence: string;
  codeOnFail?: string;
  applicable?: boolean;
}

export interface EligibilityCriteriaConfig {
  population?: string;
  interventionConcept?: string;
  comparator?: string;
  outcomes?: string;
  studyDesigns?: string[];
  publicationTypes?: string[];
  language?: string;
  dateRange?: {
    startYear?: number;
    endYear?: number;
    justification?: string;
  };
  geographySetting?: string;
  fullTextAvailability?: string;
}

export interface AiScreeningResult {
  recommendation: 'INCLUDE' | 'EXCLUDE' | 'MAYBE';
  decisionLabel?: 'INCLUDE' | 'EXCLUDE' | 'MAYBE' | 'AWAITING_INFO';
  stage?: 'abstract' | 'fulltext';
  exclusionCode?: string;
  confidence: number;
  rationale: string;
  satisfiedCriteria: string[];
  unmetCriteria: string[];
  matchedInclusionKeywords: string[];
  matchedExclusionKeywords: string[];
  matchedGroupAKeywords?: string[];
  matchedGroupBKeywords?: string[];
  booleanOperatorUsed?: 'AND' | 'OR';
  booleanConditionMet?: boolean;
  inclusionReasons?: string[];
  checklist?: FullTextChecklistItem[];
}

export interface ObjectiveQuestion {
  id: string;
  question: string;
  label?: string;
  category: 'population' | 'intervention' | 'comparison' | 'outcome' | 'methodology' | 'custom';
  suggestedColumnName: string;
  answerType: 'text' | 'number' | 'boolean' | 'categorical';
}

export interface CustomTableColumn {
  id: string;
  title: string;
  description: string;
  category: 'characteristics' | 'rob' | 'grade' | 'limitations' | 'effectiveness' | 'scoping' | 'custom';
  sourceHint?: string;
}

export interface SavedSearchConfig {
  id: string;
  name: string;
  dateCreated: string;
  databases: string[];
  query: string;
  filterYearMin?: number;
  filterYearMax?: number;
}

export interface Collaborator {
  id: string;
  userId?: string;
  username?: string;
  name: string;
  email: string;
  initials: string;
  role: 'Owner' | 'Lead Researcher' | 'Reviewer' | 'Extractor' | 'Viewer';
  addedBy?: string;
  addedAt?: string;
}

export interface ProjectProperties {
  reviewersRequiredAbstract: number;
  reviewersRequiredFulltext: number;
  exclusionCriteriaEnabledAbstract: boolean;
  exclusionCriteriaEnabledFulltext: boolean;
  conflictOnCriteria: boolean;
  lockCriteria: boolean;
  onlyAssignees: boolean;
  blindingResolvers: boolean;
  blindingReviewers: boolean;
  blindingExtractors: boolean;
  combineFullTextPhases: boolean;
  phaseAbstractScreening: boolean;
  phaseFullTextScreening: boolean;
  phaseDataExtraction: boolean;
  phaseRiskOfBias: boolean;
}

export interface PrismaBreakdownItem {
  reason: string;
  count: number;
}

export interface PrismaNodeLabels {
  importedTitle: string;
  identifiedTitle: string;
  duplicatesTitle: string;
  afterDedupTitle: string;
  excludedTitleHeader: string;
  afterScreeningTitle: string;
  excludedFullTextHeader: string;
  includedTitle: string;
}

export interface PrismaEditableData {
  diagramTitle?: string;
  headerColor?: string;
  autoCalculateTotals?: boolean;
  importedStudies: number;
  importedDatabaseBreakdown?: PrismaBreakdownItem[];
  recordsIdentified: number;
  duplicatesRemoved: number;
  recordsAfterDeduplication: number;
  excludedByTitle: number;
  titleExclusionBreakdown: PrismaBreakdownItem[];
  recordsAfterScreening: number;
  excludedByFullText: number;
  fullTextExclusionBreakdown: PrismaBreakdownItem[];
  studiesIncluded: number;
  labels: PrismaNodeLabels;
}

export interface ReviewProject {
  id: string;
  title: string;
  description: string;
  protocolType: string;
  createdAt: string;
  updatedAt: string;
  lastUpdated?: string;
  background?: string;
  reviewType?: string;
  reviewTypeLabel?: string;
  framework?: string;
  frameworkLabel?: string;
  dedupRemovedCount?: number;
  purgedDatabaseCounts?: Record<string, number>;
  ignoredDuplicatePairIds?: string[];
  eligibilityCriteria?: EligibilityCriteriaConfig;
  customInclusionReasons?: string[];
  customExclusionReasons?: string[];
  properties?: ProjectProperties;
  ownerUserId?: string;
  collaborators?: Collaborator[];
  studies: Study[];
  inclusionCriteria: string[];
  exclusionCriteria: string[];
  inclusionKeywords: string[];
  inclusionKeywordGroupA?: string[];
  inclusionKeywordGroupB?: string[];
  inclusionBooleanOperator?: 'AND' | 'OR';
  exclusionKeywords: string[];
  highlightKeywords?: string[];
  objectiveQuestions: ObjectiveQuestion[];
  customColumns: CustomTableColumn[];
  savedSearchConfigs: SavedSearchConfig[];
  gradeSummaryRows?: GradeOutcomeRow[];
  prismaConfig?: PrismaEditableData;
}

export type ActiveTab =
  | 'home'
  | 'overview'
  | 'upload'
  | 'dedup'
  | 'screening'
  | 'fulltext'
  | 'extraction'
  | 'visualization'
  | 'prisma';
