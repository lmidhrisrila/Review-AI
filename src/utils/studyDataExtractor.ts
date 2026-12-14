import type {
  Study,
  StudyRiskOfBiasAssessment,
  StudyRiskOfBiasDomain,
  RiskOfBiasJudgment,
  StudyLimitationsSynthesis,
  GradeOutcomeRow,
  GradeCertaintyLevel,
} from '../types/review.ts';

/**
 * Super-Expert Systematic Reviewer Extraction Engine
 * Strictly follows PRISMA / Cochrane / JBI / GRADE rules:
 * - Never invent or guess data: writes 'NR' (Not reported) if missing.
 * - Records 'NA' (Not applicable) when a field does not apply to the study design (e.g. non-intervention studies).
 * - Never calculates or guesses Mean Age from an age range or category ('NR' instead).
 * - Separates Main Findings, Process / Intervention Delivery, and Reviewer Synthesis.
 * - Separates Authors' Reported Limitations vs Reviewer-Identified Limitations.
 * - Matches Risk of Bias tool & domains to study design; refuses final RoB judgment from abstract alone.
 */

export interface ExtractedStudyData {
  // Bibliographic & Identifiers
  studyIdLabel: string; // Author-Year
  author: string;
  publicationYear: string;
  title: string;
  journal: string;
  doi: string;
  country: string;
  countrySetting: string;

  // Study Methods & Design
  studyDesign: string;
  isInterventionStudy: boolean;
  studySetting: string;
  studyObjective: string;
  objective: string;

  // Population & Sampling
  population: string;
  recruitmentMethod: string;
  totalSampleSize: string;
  participantsTotalN: string;
  sampleSizeIntervention: string;
  sampleSizeControl: string;
  totalNIntervention: string;
  totalNControl: string;
  meanAge: string;
  ageRange: string;
  genderSexDistribution: string;
  percentFemale: string;
  participantCharacteristics: string;
  inclusionCriteria: string;
  exclusionCriteria: string;

  // Intervention & Comparator
  interventionDetails: string;
  interventionDuration: string;
  interventionFrequency: string;
  interventionProvider: string;
  comparatorDetails: string;
  controlGroupDetails: string;
  followUpDuration: string;
  followUpTime: string;
  attrition: string;

  // Outcomes & Results
  outcome: string;
  outcomeMeasure: string;
  outcomeDefinition: string;
  outcomeInstrument: string;
  instrumentValidityReliability: string;
  measurementTimePoint: string;
  baselineResults: string;
  postInterventionResults: string;
  interventionGroupResults: string;
  controlGroupResults: string;
  readmissionEventsIntervention: string;
  readmissionEventsControl: string;
  effectSize: string;
  effectEstimate: string;
  effectSizeType: string;
  confidenceInterval95: string;
  pValue: string;
  weight: string;
  adjustedUnadjusted: string;
  confoundingFactors: string;

  // Synthesis, Conclusions & Transparency
  mainFindings: string;
  processInterventionDelivery: string;
  reviewerSynthesis: string;
  authorsConclusion: string;
  fundingSource: string;
  conflictOfInterest: string;
  studyRegistrationProtocol: string;
  authorsLimitations: string;
  reviewerIdentifiedLimitations: string;
  limitations: string;
  extractionLocation: string;
  reviewerNotes: string;

  // Appraisal & Meta Links
  riskOfBias: string;
  riskOfBiasTool: string;
  hasFullText: boolean;
}

export function formatAuthorYearId(authors: string = '', year?: number | string): string {
  const firstAuthor = (authors || 'Unknown')
    .split(/[;,]/)[0]
    .trim();
  const tokens = firstAuthor.split(/\s+/).filter(Boolean);
  // Handle "Smith J" vs "John Smith"
  const surname =
    tokens.length === 0
      ? 'Study'
      : tokens[0].length > 2 && tokens.length >= 2 && /^[A-Z]\.?$/.test(tokens[1])
      ? tokens[0]
      : tokens[0].includes(',')
      ? tokens[0].replace(/,/g, '')
      : tokens.length === 1
      ? tokens[0]
      : /^[A-Z]{1,3}$/.test(tokens[tokens.length - 1])
      ? tokens[0]
      : tokens[tokens.length - 1];
  const cleanSurname = surname.replace(/[^a-zA-Z0-9-]/g, '') || 'Study';
  const y = year && String(year).trim() ? String(year).trim() : 'NR';
  return `${cleanSurname}-${y}`;
}

export function isGenuineReadableEnglishText(str: string): boolean {
  if (!str || str.trim().length < 25) return false;
  const lower = str.toLowerCase();

  if (
    lower.includes('endobj') ||
    lower.includes('startxref') ||
    lower.includes('endstream') ||
    lower.includes('%pdf-') ||
    /\b\d+\s+(?:\d+\s+)?obj\b/i.test(str) ||
    /00000000\d{2}\s+00000/i.test(str) ||
    /\bstream\b[\s\S]*?\bendstream\b/i.test(str)
  ) {
    return false;
  }

  const sample = str.slice(0, 4000);
  const alphaCount = (sample.match(/[a-zA-Z]/g) || []).length;
  const controlCount = (sample.match(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFD]/g) || []).length;
  if (alphaCount < 20) return false;
  if (controlCount / Math.max(1, sample.length) > 0.05) return false;

  return true;
}

function cleanSentence(s?: string, maxLen = 260): string {
  if (!s) return '';
  return s.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function detectStudyDesign(combined: string): { design: string; isIntervention: boolean } {
  if (/\b(?:systematic\s+review|scoping\s+review|umbrella\s+review|meta-?analysis)\b/i.test(combined)) {
    return { design: 'Systematic Review / Meta-Analysis', isIntervention: false };
  }
  if (/\b(?:randomi[sz]ed\s+controlled\s+trial|\brct\b|cluster\s+randomi[sz]ed|randomly\s+assigned)\b/i.test(combined)) {
    return { design: 'Randomized Controlled Trial (RCT)', isIntervention: true };
  }
  if (/\b(?:quasi-?experimental|non-?randomi[sz]ed\s+(?:controlled\s+)?trial|pre-?post\s+intervention|before-?and-?after\s+study)\b/i.test(combined)) {
    return { design: 'Quasi-Experimental / Non-Randomized Intervention', isIntervention: true };
  }
  if (/\b(?:diagnostic\s+accuracy|sensitivity\s+and\s+specificity|roc\s+curve|auc)\b/i.test(combined)) {
    return { design: 'Diagnostic Accuracy Study', isIntervention: false };
  }
  if (/\b(?:prospective\s+cohort|retrospective\s+cohort|cohort\s+study|longitudinal\s+cohort)\b/i.test(combined)) {
    const hasProg = /\b(?:intervention\s+group|treatment\s+group|program\s+vs\.?|exposed\s+vs\.?\s+unexposed)\b/i.test(combined);
    return { design: /retrospective/i.test(combined) ? 'Retrospective Cohort Study' : 'Prospective Cohort Study', isIntervention: hasProg };
  }
  if (/\bcase-?control\b/i.test(combined)) {
    return { design: 'Case-Control Study', isIntervention: false };
  }
  if (/\b(?:qualitative\s+study|thematic\s+analysis|focus\s+group|semi-?structured\s+interview|phenomenolog|grounded\s+theory)\b/i.test(combined)) {
    return { design: 'Qualitative Study', isIntervention: false };
  }
  if (/\bmixed-?methods\b/i.test(combined)) {
    const hasInt = /\b(?:intervention|training|program|trial)\b/i.test(combined);
    return { design: 'Mixed-Methods Study', isIntervention: hasInt };
  }
  if (/\b(?:prevalence\s+study|epidemiological\s+survey)\b/i.test(combined)) {
    return { design: 'Prevalence Study', isIntervention: false };
  }
  if (/\b(?:cross-?sectional|survey|questionnaire\s+study|descriptive\s+study)\b/i.test(combined)) {
    return { design: 'Cross-Sectional Study', isIntervention: false };
  }
  if (/\b(?:pilot\s+study|feasibility\s+trial|pre-?post)\b/i.test(combined)) {
    return { design: 'Pilot / Feasibility Study', isIntervention: true };
  }
  return { design: 'NR', isIntervention: /\b(?:intervention\s+group|control\s+group|randomized|placebo)\b/i.test(combined) };
}

export function selectRiskOfBiasToolAndDomains(studyDesign: string): {
  tool: string;
  domains: [string, string, string, string, string];
} {
  const d = studyDesign.toLowerCase();
  if (d.includes('rct') || d.includes('randomized controlled')) {
    return {
      tool: 'Cochrane RoB 2',
      domains: [
        '1. Randomization process',
        '2. Deviations from intended interventions',
        '3. Missing outcome data',
        '4. Measurement of the outcome',
        '5. Selection of the reported result',
      ],
    };
  }
  if (d.includes('quasi') || d.includes('non-randomized') || d.includes('pilot')) {
    return {
      tool: 'ROBINS-I',
      domains: [
        '1. Bias due to confounding',
        '2. Selection of participants & classification of interventions',
        '3. Deviations from intended interventions',
        '4. Missing outcome data',
        '5. Measurement of outcomes & selective reporting',
      ],
    };
  }
  if (d.includes('cohort')) {
    return {
      tool: 'JBI Cohort Checklist',
      domains: [
        '1. Group similarity & recruitment source',
        '2. Valid & reliable exposure measurement',
        '3. Confounding factors identified & controlled',
        '4. Valid outcome measurement & sufficient follow-up',
        '5. Follow-up completeness & appropriate statistics',
      ],
    };
  }
  if (d.includes('case-control')) {
    return {
      tool: 'JBI Case-Control Checklist',
      domains: [
        '1. Comparable groups & source population matching',
        '2. Standard & reliable case/control identification',
        '3. Valid & standard exposure measurement',
        '4. Confounding factors identified & adjusted',
        '5. Sufficient exposure duration & statistical analysis',
      ],
    };
  }
  if (d.includes('qualitative')) {
    return {
      tool: 'JBI Qualitative Checklist',
      domains: [
        '1. Philosophical congruity with methodology',
        '2. Congruity between methodology, question & data collection',
        '3. Congruity with data analysis & interpretation',
        '4. Researcher reflexivity & cultural/theoretical location',
        '5. Participant voice representation & ethical approval',
      ],
    };
  }
  if (d.includes('prevalence')) {
    return {
      tool: 'JBI Prevalence Checklist',
      domains: [
        '1. Appropriate sample frame & sampling method',
        '2. Adequate sample size & detailed subject description',
        '3. Sufficient coverage & valid condition identification',
        '4. Standard & reliable measurement across participants',
        '5. Appropriate statistical analysis & adequate response rate',
      ],
    };
  }
  if (d.includes('diagnostic')) {
    return {
      tool: 'QUADAS-2',
      domains: [
        '1. Patient selection',
        '2. Index test conduct & interpretation',
        '3. Reference standard accuracy & blinding',
        '4. Flow and timing',
        '5. Applicability concerns across clinical setting',
      ],
    };
  }
  if (d.includes('systematic review') || d.includes('meta-analysis')) {
    return {
      tool: 'AMSTAR 2',
      domains: [
        '1. Protocol registration & PICO clarity',
        '2. Comprehensive literature search & duplicate selection',
        '3. Risk of bias appraisal of included studies',
        '4. Appropriateness of synthesis / meta-analysis methods',
        '5. Publication bias & conflicts of interest investigation',
      ],
    };
  }
  return {
    tool: 'JBI Analytical Cross-Sectional Checklist',
    domains: [
      '1. Clearly defined sample inclusion criteria',
      '2. Study subjects & setting described in detail',
      '3. Valid & reliable exposure / condition measurement',
      '4. Confounding factors identified & strategies stated',
      '5. Valid & reliable outcome measurement & statistical analysis',
    ],
  };
}

export function buildDefaultRiskOfBiasAssessment(
  study: Partial<Study>,
  extracted: ExtractedStudyData
): StudyRiskOfBiasAssessment {
  const { tool, domains } = selectRiskOfBiasToolAndDomains(extracted.studyDesign);
  const fullText = (study.fullTextContent || '').trim();
  const hasFullText = fullText.length >= 120;
  const lower = fullText.toLowerCase();

  if (!hasFullText) {
    const nrDomains = domains.map((domainName) => ({
      domainName,
      judgment: 'Requires Full-Text PDF (NR)' as RiskOfBiasJudgment,
      justification: 'Abstract only — full Methods, randomization/sampling, and Results PDF required before assigning Risk of Bias.',
    })) as StudyRiskOfBiasAssessment['domains'];

    return {
      studyIdLabel: extracted.studyIdLabel,
      studyDesign: extracted.studyDesign,
      tool,
      domains: nrDomains,
      overallRiskOfBias: 'Requires Full-Text PDF (NR)',
      supportingPageParagraph: 'Abstract only (full-text PDF pending)',
      reviewerNotes: 'Rule: Cannot assign final Risk of Bias judgment based only on title/abstract.',
    };
  }

  // Inspect genuine full-text signals without inventing missing details
  const domainEvaluations: StudyRiskOfBiasDomain[] = domains.map((domainName, idx) => {
    let judgment: RiskOfBiasJudgment = 'Some concerns';
    let justification = 'Inspect Methods/Results text carefully to verify signaling criteria.';

    if (idx === 0) {
      if (tool === 'Cochrane RoB 2') {
        const hasSeq = /\b(?:computer-generated|random number table|block randomi[sz]ation|allocation concealment|sealed opaque envelopes|central randomi[sz]ation)\b/i.test(lower);
        const hasBaselineDiff = /\bbaseline imbalance|groups differed significantly at baseline\b/i.test(lower);
        if (hasSeq && !hasBaselineDiff) {
          judgment = 'Low risk of bias';
          justification = 'Random sequence / allocation concealment procedure explicitly described in Methods.';
        } else if (/\balternat(?:ion|ing)\b|predictable allocation|quasi-random/i.test(lower)) {
          judgment = 'High risk of bias';
          justification = 'Predictable/non-concealed allocation method noted in Methods.';
        } else {
          judgment = 'Some concerns';
          justification = 'Randomization/allocation concealment mechanism not sufficiently detailed in extracted text.';
        }
      } else {
        const hasClearCriteria = /\b(?:inclusion criteria|exclusion criteria|eligibility criteria|consecutive|random sampling|stratified)\b/i.test(lower);
        const hasConvenience = /\bconvenience sampl|single[- ]center|snowball\b/i.test(lower);
        if (hasClearCriteria && !hasConvenience) {
          judgment = 'Low risk of bias';
          justification = 'Participant inclusion criteria and recruitment strategy clearly stated.';
        } else if (hasConvenience) {
          judgment = 'Some concerns';
          justification = 'Single-site or convenience sampling noted in Methods; potential selection bias.';
        }
      }
    } else if (idx === 1) {
      const hasDoubleBlind = /\bdouble-?blind|sham|placebo-controlled\b/i.test(lower);
      const hasUnblinded = /\bunblinded|open-?label|participants were aware\b/i.test(lower);
      if (hasDoubleBlind) {
        judgment = 'Low risk of bias';
        justification = 'Blinding/protocol fidelity procedures reported in Methods.';
      } else if (hasUnblinded) {
        judgment = 'Some concerns';
        justification = 'Participants or personnel aware of group assignment; evaluate protocol adherence.';
      } else if (extracted.studySetting !== 'NR') {
        judgment = 'Low risk of bias';
        justification = 'Study setting and delivery procedures described in Methods.';
      }
    } else if (idx === 2) {
      if (extracted.attrition !== 'NR') {
        const pctMatch = extracted.attrition.match(/(\d+(?:\.\d+)?)\s*%/);
        const pct = pctMatch ? parseFloat(pctMatch[1]) : 0;
        if (pct >= 25) {
          judgment = 'High risk of bias';
          justification = `Substantial missing data / attrition reported (${extracted.attrition}).`;
        } else if (pct > 10) {
          judgment = 'Some concerns';
          justification = `Moderate attrition reported (${extracted.attrition}); verify sensitivity/ITT analysis.`;
        } else {
          judgment = 'Low risk of bias';
          justification = `Low attrition or complete-case/ITT reporting documented (${extracted.attrition}).`;
        }
      } else if (/\bintention-to-treat|\bitt\b/i.test(lower)) {
        judgment = 'Low risk of bias';
        justification = 'Intention-to-treat analysis stated in statistical methods.';
      } else if (extracted.adjustedUnadjusted.toLowerCase().includes('adjusted') && !tool.includes('RoB 2')) {
        judgment = 'Low risk of bias';
        justification = `Confounders controlled (${extracted.confoundingFactors !== 'NR' ? extracted.confoundingFactors : 'multivariable model'}).`;
      } else if (extracted.adjustedUnadjusted === 'Unadjusted' && !tool.includes('RoB 2')) {
        judgment = 'High risk of bias';
        justification = 'Unadjusted analysis without multivariable confounder control detected.';
      }
    } else if (idx === 3) {
      if (extracted.instrumentValidityReliability !== 'NR') {
        judgment = 'Low risk of bias';
        justification = `Validated/reliable measurement instrument reported (${extracted.instrumentValidityReliability}).`;
      } else if (/\bself-?report/i.test(lower)) {
        judgment = 'Some concerns';
        justification = 'Self-reported outcome without explicit blinding of assessors or formal psychometric citation.';
      }
    } else {
      const hasReg = extracted.studyRegistrationProtocol !== 'NR';
      if (hasReg && extracted.confidenceInterval95 !== 'NR') {
        judgment = 'Low risk of bias';
        justification = `Protocol/registration (${extracted.studyRegistrationProtocol}) and full CIs/effect estimates reported.`;
      } else if (!hasReg) {
        judgment = 'Some concerns';
        justification = 'No trial registration or pre-specified protocol cited for selective-reporting verification.';
      }
    }

    return { domainName, judgment, justification };
  });

  const judgments = domainEvaluations.map((d) => d.judgment);
  const highCount = judgments.filter((j) => j === 'High risk of bias').length;
  const concernsCount = judgments.filter((j) => j === 'Some concerns').length;
  const overallRiskOfBias: RiskOfBiasJudgment =
    highCount >= 1
      ? 'High risk of bias'
      : concernsCount >= 2
      ? 'Some concerns'
      : concernsCount === 1
      ? 'Some concerns'
      : 'Low risk of bias';

  return {
    studyIdLabel: extracted.studyIdLabel,
    studyDesign: extracted.studyDesign,
    tool,
    domains: domainEvaluations as StudyRiskOfBiasAssessment['domains'],
    overallRiskOfBias,
    supportingPageParagraph: extracted.extractionLocation !== 'NR' ? extracted.extractionLocation : 'Methods & Results sections (PDF)',
    reviewerNotes: `Auto-drafted using ${tool} signals; verify against signaling questions.`,
  };
}

export function buildDefaultLimitationsSynthesis(
  study: Partial<Study>,
  extracted: ExtractedStudyData
): StudyLimitationsSynthesis {
  const combined = `${study.title || ''}\n${study.fullTextContent || study.abstract || ''}`;
  const lower = combined.toLowerCase();

  // Reviewer-identified limitations (distinct from Authors' reported limitations)
  const reviewerConcerns: string[] = [];
  const totalNum = parseInt(extracted.totalSampleSize.replace(/\D/g, ''), 10);
  if (!Number.isNaN(totalNum) && totalNum > 0 && totalNum < 50) {
    reviewerConcerns.push(`Small sample size (N = ${totalNum}) limiting statistical power`);
  }
  if (/\bsingle[- ]center|one (?:hospital|university|clinic)|convenience sampl/i.test(lower)) {
    reviewerConcerns.push('Selection bias (single-center or convenience sampling)');
  }
  if (/\bself-?report|self-administered questionnaire/i.test(lower)) {
    reviewerConcerns.push('Measurement / social desirability / recall bias (self-reported measures)');
  }
  if (!extracted.isInterventionStudy && /\bno control|single-?arm|without (?:a )?control/i.test(lower)) {
    reviewerConcerns.push('Absence of concurrent control group');
  }
  if (extracted.studyDesign === 'Cross-Sectional Study') {
    reviewerConcerns.push('Cross-sectional design precludes causal inference');
  }
  if (extracted.adjustedUnadjusted === 'Unadjusted') {
    reviewerConcerns.push('Potential residual confounding (no multivariable adjustment reported)');
  }
  if (extracted.instrumentValidityReliability === 'NR' && extracted.outcomeInstrument !== 'NR') {
    reviewerConcerns.push('Instrument psychometric validity/reliability not explicitly reported');
  }
  if (extracted.followUpDuration !== 'NR' && /\b(?:immediate|post-test only|1[- ]week|14[- ]day)\b/i.test(extracted.followUpDuration)) {
    reviewerConcerns.push('Short follow-up duration; long-term sustainability unknown');
  }

  const reviewerIdentifiedLimitations =
    reviewerConcerns.length > 0 ? reviewerConcerns.join('; ') : 'NR (Verify full text for unstated methodological limitations)';

  const potentialBias =
    reviewerConcerns.length > 0
      ? reviewerConcerns.filter((c) => /bias|confound|power|control/i.test(c)).join('; ') || 'Refer to Sheet 2 Risk of Bias appraisal'
      : 'Refer to Sheet 2 Risk of Bias appraisal';

  const generalizability =
    /\bsingle[- ]center|one (?:hospital|university|clinic)/i.test(lower)
      ? `Limited external validity; conducted in single setting (${extracted.country !== 'NR' ? extracted.country : 'location NR'})`
      : extracted.country !== 'NR'
      ? `Applicable to ${extracted.studySetting !== 'NR' ? extracted.studySetting : 'similar populations'} in ${extracted.country}`
      : 'NR';

  const strengths: string[] = [];
  if (extracted.isInterventionStudy && extracted.studyDesign.includes('RCT')) strengths.push('Randomized controlled design');
  if (!Number.isNaN(totalNum) && totalNum >= 200) strengths.push(`Adequate sample size (N = ${totalNum})`);
  if (extracted.instrumentValidityReliability !== 'NR') strengths.push('Validated outcome instrument');
  if (extracted.adjustedUnadjusted.toLowerCase().includes('adjusted')) strengths.push('Adjusted for key confounders');
  if (extracted.studyRegistrationProtocol !== 'NR') strengths.push('Pre-registered protocol');

  const gaps: string[] = [];
  if (extracted.followUpDuration === 'NR') gaps.push('Long-term follow-up durability unreported');
  if (extracted.effectSize === 'NR' || extracted.confidenceInterval95 === 'NR') gaps.push('Incomplete effect size / 95% CI reporting');
  if (extracted.fundingSource === 'NR') gaps.push('Funding transparency NR');

  const canPool =
    extracted.effectSize !== 'NR' &&
    extracted.confidenceInterval95 !== 'NR' &&
    extracted.isInterventionStudy;

  return {
    authorsReportedLimitations: extracted.authorsLimitations,
    reviewerIdentifiedLimitations,
    potentialBias,
    generalizability,
    strengthsOfStudy: strengths.length > 0 ? strengths.join('; ') : 'NR',
    evidenceGaps: gaps.length > 0 ? gaps.join('; ') : 'NR',
    reviewerInterpretation: extracted.reviewerSynthesis !== 'NR' ? extracted.reviewerSynthesis : extracted.mainFindings,
    reviewerSynthesis: extracted.reviewerSynthesis,
    contributionToReviewQuestion:
      extracted.outcome !== 'NR'
        ? `Provides ${extracted.studyDesign !== 'NR' ? extracted.studyDesign : 'empirical'} evidence on ${extracted.outcome}`
        : 'Provides evidence relevant to review question',
    includedInMetaAnalysis: canPool ? 'Yes' : 'No',
    reasonNotIncludedInMetaAnalysis: canPool
      ? 'NA'
      : !extracted.isInterventionStudy
      ? 'Observational / non-intervention design or heterogeneous outcome structure (narrative synthesis)'
      : 'Insufficient standardized effect estimate / 95% CI reported for statistical pooling',
    contributionToNarrativeSynthesis:
      extracted.mainFindings !== 'NR' ? extracted.mainFindings : 'Contributes descriptive study evidence',
    finalReviewerNotes: study.screeningNotes || 'NR',
  };
}

export function extractStudyDataFromText(
  text: string,
  title: string = '',
  year?: number | string,
  authors: string = '',
  journal: string = '',
  doi: string = ''
): ExtractedStudyData {
  const safeText = (text || '').trim();
  const hasFullText = safeText.length > 1500;
  const combined = `${title}\n${safeText}`;
  const lower = combined.toLowerCase();

  const studyIdLabel = formatAuthorYearId(authors, year);
  const { design: studyDesign, isIntervention: isInterventionStudy } = detectStudyDesign(combined);

  // Country
  let country = 'NR';
  const countryRules: Array<[RegExp, string]> = [
    [/\b(?:saudi arabia|riyadh|jeddah)\b/i, 'Saudi Arabia'],
    [/\b(?:united states|usa|\bu\.s\.a?\.)\b/i, 'United States'],
    [/\b(?:united kingdom|\buk\b|\bnhs\b|england|scotland|wales)\b/i, 'United Kingdom'],
    [/\bcanada\b/i, 'Canada'],
    [/\baustralia\b/i, 'Australia'],
    [/\bchina\b/i, 'China'],
    [/\bindia\b/i, 'India'],
    [/\bgermany\b/i, 'Germany'],
    [/\bfrance\b/i, 'France'],
    [/\bjapan\b/i, 'Japan'],
    [/\bsouth korea|korea\b/i, 'South Korea'],
    [/\bbrazil\b/i, 'Brazil'],
    [/\bturkey|türkiye\b/i, 'Turkey'],
    [/\bspain\b/i, 'Spain'],
    [/\bitaly\b/i, 'Italy'],
    [/\bnetherlands\b/i, 'Netherlands'],
    [/\bsweden\b/i, 'Sweden'],
    [/\bsingapore\b/i, 'Singapore'],
    [/\bmalaysia\b/i, 'Malaysia'],
    [/\begypt\b/i, 'Egypt'],
    [/\bjordan\b/i, 'Jordan'],
    [/\biran\b/i, 'Iran'],
    [/\bpakistan\b/i, 'Pakistan'],
    [/\bnigeria\b/i, 'Nigeria'],
  ];
  for (const [rx, label] of countryRules) {
    if (rx.test(combined)) {
      country = label;
      break;
    }
  }

  // Study Setting
  let studySetting = 'NR';
  const settingMatch = combined.match(
    /(?:setting|conducted at|conducted in|study site)\s*(?:was|were|:)?\s*([^.\n]{8,130})/i
  );
  if (settingMatch?.[1]) {
    studySetting = cleanSentence(settingMatch[1], 140);
  } else if (/\buniversity|college|undergraduate|campus\b/i.test(combined)) {
    studySetting = 'University / Academic Institution';
  } else if (/\btertiary\s+hospital|teaching\s+hospital|hospital|inpatient|medical\s+center\b/i.test(combined)) {
    studySetting = 'Hospital / Acute Care Setting';
  } else if (/\bprimary\s+care|outpatient\s+clinic|ambulatory\b/i.test(combined)) {
    studySetting = 'Outpatient / Primary Care Clinic';
  } else if (/\bcommunity|home[- ]based|household\b/i.test(combined)) {
    studySetting = 'Community / Home-Based Setting';
  } else if (/\bonline\s+survey|web[- ]based\b/i.test(combined)) {
    studySetting = 'Online / Web-Based';
  }

  // Study Objective
  const objMatch = combined.match(
    /(?:objective|objectives|aim|aims|purpose)\s*(?:of this study|was|were|is)?\s*[:\-]?\s*([^.\n]{18,260}\.?)/i
  );
  const studyObjective = objMatch?.[1] ? cleanSentence(objMatch[1], 240) : 'NR';

  // Total Sample Size (ONLY extract explicit N, NEVER invent)
  let totalSampleSize = 'NR';
  const nMatches = [
    /(?:total\s+sample\s+size|sample\s+size)\s*(?:of|was|=|:)?\s*(?:n\s*=\s*)?(\d{1,6})\b/i,
    /total\s*of\s*(\d{1,6})\s*(?:participants|patients|older adults|individuals|subjects|students|nurses|physicians|respondents|records|cases)/i,
    /(?:enrolled|recruited|included|randomized|analyzed)\s*(\d{1,6})\s*(?:participants|patients|subjects|students|nurses|respondents)/i,
    /\bN\s*=\s*(\d{1,6})\b/,
    /\bn\s*=\s*(\d{2,6})\b/i,
    /(\d{2,6})\s*(?:patients|participants|older adults|students|respondents|subjects)\s*(?:were\s*(?:included|enrolled|randomized|analyzed|surveyed)|completed)/i,
  ];
  for (const regex of nMatches) {
    const match = combined.match(regex);
    if (match?.[1]) {
      const num = parseInt(match[1], 10);
      if (num >= 5) {
        totalSampleSize = `${num}`;
        break;
      }
    }
  }

  // Per-arm Sample Size (strictly extracted if explicitly reported — NEVER divided by 2! And 'NA' if non-intervention)
  let sampleSizeIntervention = isInterventionStudy ? 'NR' : 'NA';
  let sampleSizeControl = isInterventionStudy ? 'NR' : 'NA';
  if (isInterventionStudy) {
    const intNMatch = combined.match(
      /(?:intervention|experimental|treatment)\s*(?:group|arm)\s*(?:\(|,\s*)?(?:n\s*=\s*|included\s+|of\s+)?(\d{1,5})\b/i
    );
    const ctrlNMatch = combined.match(
      /(?:control|comparison|comparator|usual care|wait-?list)\s*(?:group|arm)\s*(?:\(|,\s*)?(?:n\s*=\s*|included\s+|of\s+)?(\d{1,5})\b/i
    );
    const vsMatch = combined.match(/\b(\d{1,5})\s*(?:vs\.?|versus)\s*(\d{1,5})\s*(?:participants|patients|in control)/i);
    if (intNMatch?.[1]) sampleSizeIntervention = `n = ${intNMatch[1]}`;
    else if (vsMatch?.[1]) sampleSizeIntervention = `n = ${vsMatch[1]}`;
    if (ctrlNMatch?.[1]) sampleSizeControl = `n = ${ctrlNMatch[1]}`;
    else if (vsMatch?.[2]) sampleSizeControl = `n = ${vsMatch[2]}`;
  }

  // Mean Age (STRICT RULE: NEVER calculate/guess from age range or "elderly/older adults" -> 'NR')
  let meanAge = 'NR';
  const explicitMeanAge =
    combined.match(/(?:mean\s*(?:±\s*sd\s*)?age|average\s*age)\s*(?:of|was|:|=)?\s*([0-9]{1,2}(?:\.\d+)?(?:\s*(?:±|\+\/-)\s*[0-9]{1,2}(?:\.\d+)?)?)\s*(?:years|yrs)?/i) ||
    combined.match(/mean\s*age\s*\(sd\)\s*(?:was|:)?\s*([0-9]{1,2}(?:\.\d+)?\s*\([0-9]{1,2}(?:\.\d+)?\))/i);
  if (explicitMeanAge?.[1]) {
    meanAge = `${explicitMeanAge[1].trim()} years`;
  }

  // Age Range
  let ageRange = 'NR';
  const rangeMatch =
    combined.match(/age\s*range\s*(?:of|was|:)?\s*(\d{1,2}\s*[-–to]+\s*\d{1,3})\s*(?:years|yrs)?/i) ||
    combined.match(/aged\s*(\d{1,2}\s*[-–to]+\s*\d{1,3})\s*(?:years|yrs)/i) ||
    combined.match(/(≥\s*\d{2}\s*years|older adults aged\s*≥\s*\d{2})/i);
  if (rangeMatch?.[1]) {
    ageRange = `${rangeMatch[1].trim()} years`.replace(/years\s*years$/i, 'years');
  }

  // Gender / Sex Distribution & % Female
  let percentFemale = 'NR';
  let genderSexDistribution = 'NR';
  const femaleMatch =
    combined.match(/(\d{1,2}(?:\.\d{1,2})?)\s*%\s*(?:female|women)/i) ||
    combined.match(/(?:female|women)\s*(?::|was|n\s*=\s*\d+\s*\(?)?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
  const maleMatch =
    combined.match(/(\d{1,2}(?:\.\d{1,2})?)\s*%\s*(?:male|men)/i) ||
    combined.match(/(?:male|men)\s*(?::|was|n\s*=\s*\d+\s*\(?)?\s*(\d{1,2}(?:\.\d{1,2})?)\s*%/i);
  if (femaleMatch?.[1]) {
    percentFemale = `${femaleMatch[1]}%`;
  }
  if (femaleMatch?.[1] && maleMatch?.[1]) {
    genderSexDistribution = `${femaleMatch[1]}% Female / ${maleMatch[1]}% Male`;
  } else if (femaleMatch?.[1]) {
    genderSexDistribution = `${femaleMatch[1]}% Female`;
  } else if (maleMatch?.[1]) {
    genderSexDistribution = `${maleMatch[1]}% Male`;
  }

  // Population & Participant Characteristics & Recruitment
  const popMatch = combined.match(
    /(?:participants|study population|target population|patients)\s*(?:included|were|consisted of|comprised|:)\s*([^.\n]{12,180})/i
  );
  const population = popMatch?.[1] ? cleanSentence(popMatch[1], 180) : 'NR';

  let recruitmentMethod = 'NR';
  if (/\bconvenience\s+sampl/i.test(combined)) recruitmentMethod = 'Convenience sampling';
  else if (/\bstratified\s+random\s+sampl/i.test(combined)) recruitmentMethod = 'Stratified random sampling';
  else if (/\bsimple\s+random\s+sampl|randomly\s+selected/i.test(combined)) recruitmentMethod = 'Random sampling';
  else if (/\bconsecutive\s+(?:patients|sampling|enrollment)/i.test(combined)) recruitmentMethod = 'Consecutive recruitment';
  else if (/\bpurposive\s+sampl/i.test(combined)) recruitmentMethod = 'Purposive sampling';
  else if (/\bsnowball\s+sampl/i.test(combined)) recruitmentMethod = 'Snowball sampling';
  else if (/\bmultistage\s+(?:cluster\s+)?sampl/i.test(combined)) recruitmentMethod = 'Multistage cluster sampling';

  const charMatch = combined.match(/(?:baseline\s+characteristics|participant\s+characteristics)\s*(?:showed|were|:)?\s*([^.\n]{15,200})/i);
  const participantCharacteristics = charMatch?.[1]
    ? cleanSentence(charMatch[1], 200)
    : population !== 'NR'
    ? population
    : 'NR';

  // Inclusion / Exclusion criteria in manuscript
  const incCritMatch = combined.match(/inclusion\s+criteria\s*(?:were|included|:)\s*([^.\n]{12,220})/i);
  const excCritMatch = combined.match(/exclusion\s+criteria\s*(?:were|included|:)\s*([^.\n]{12,220})/i);
  const inclusionCriteria = incCritMatch?.[1] ? cleanSentence(incCritMatch[1], 220) : 'NR';
  const exclusionCriteria = excCritMatch?.[1] ? cleanSentence(excCritMatch[1], 220) : 'NR';

  // Intervention & Comparator (Rule: 'NA' if non-intervention study!)
  let interventionDetails = isInterventionStudy ? 'NR' : 'NA';
  let interventionDuration = isInterventionStudy ? 'NR' : 'NA';
  let interventionFrequency = isInterventionStudy ? 'NR' : 'NA';
  let interventionProvider = isInterventionStudy ? 'NR' : 'NA';
  let comparatorDetails = isInterventionStudy ? 'NR' : 'NA';
  let controlGroupDetails = isInterventionStudy ? 'NR' : 'NA';

  if (isInterventionStudy) {
    const intSentence = combined.match(
      /(?:the\s+)?intervention\s*(?:consisted of|included|involved|comprised|was|:)\s*([^.\n]{15,200})/i
    );
    if (intSentence?.[1]) {
      interventionDetails = cleanSentence(intSentence[1], 200);
    }

    const durMatch = combined.match(/(?:lasted|duration\s*of|over\s+a\s+period\s+of|for)\s*(\d+\s*(?:hours?|hrs?|minutes?|mins?|days?|weeks?|months?))/i);
    if (durMatch?.[1]) interventionDuration = durMatch[1].trim();

    const freqMatch = combined.match(/(\d+\s*(?:sessions?|modules?|times?\s*(?:per|a)\s*(?:week|day|month)|weekly|daily))/i);
    if (freqMatch?.[1]) interventionFrequency = freqMatch[1].trim();

    const provMatch = combined.match(/(?:delivered\s+by|led\s+by|administered\s+by|facilitated\s+by)\s*([^.,;\n]{5,90})/i);
    if (provMatch?.[1]) interventionProvider = cleanSentence(provMatch[1], 100);

    const compMatch = combined.match(/(?:control\s+group|comparator|usual\s+care|comparison\s+group)\s*(?:received|was|consisted\s+of|:)?\s*([^.\n]{10,160})/i);
    if (compMatch?.[1]) {
      comparatorDetails = cleanSentence(compMatch[1], 160);
      controlGroupDetails = sampleSizeControl !== 'NR' ? `${sampleSizeControl}; ${comparatorDetails}` : comparatorDetails;
    } else if (/usual\s+care|standard\s+care|wait-?list|no\s+intervention|placebo/i.test(combined)) {
      comparatorDetails = /wait-?list/i.test(combined)
        ? 'Wait-list control'
        : /placebo/i.test(combined)
        ? 'Placebo'
        : 'Usual / Standard Care';
      controlGroupDetails = sampleSizeControl !== 'NR' ? `${sampleSizeControl}; ${comparatorDetails}` : comparatorDetails;
    }
  }

  // Follow-up Duration & Attrition
  let followUpDuration = 'NR';
  const fuMatch = combined.match(/follow-?up\s*(?:period|duration|of|at|was|:)?\s*(?:for\s*)?(\d+(?:\s*-\s*\d+)?\s*(?:days?|weeks?|months?|years?))/i);
  if (fuMatch?.[1]) followUpDuration = fuMatch[1].trim();
  else if (/30-?day\s+(?:readmission|follow-?up|mortality)/i.test(combined)) followUpDuration = '30 days';
  else if (/90-?day\s+(?:readmission|follow-?up)/i.test(combined)) followUpDuration = '90 days';
  else if (/6-?month\s+follow-?up/i.test(combined)) followUpDuration = '6 months';
  else if (/12-?month\s+follow-?up/i.test(combined)) followUpDuration = '12 months';

  let attrition = 'NR';
  const attMatch = combined.match(/(?:attrition|dropout|lost\s+to\s+follow-?up|response\s+rate)\s*(?:rate)?\s*(?:was|of|:)?\s*([^.\n]{4,100})/i);
  if (attMatch?.[1]) attrition = cleanSentence(attMatch[1], 100);

  // Outcomes, Instruments, Validity, Time points
  const outMatch = combined.match(/(?:primary\s+outcome|main\s+outcome|outcomes?\s+measured)\s*(?:was|were|:)?\s*([^.\n]{10,160})/i);
  const outcome = outMatch?.[1] ? cleanSentence(outMatch[1], 160) : 'NR';

  const defMatch = combined.match(/(?:outcome\s+was\s+defined\s+as|defined\s+as)\s*([^.\n]{10,160})/i);
  const outcomeDefinition = defMatch?.[1] ? cleanSentence(defMatch[1], 160) : 'NR';

  const instMatch = combined.match(/(?:measured\s+using|assessed\s+using|questionnaire|scale|instrument|inventory)\s*(?:the|was|:)?\s*([A-Z][^.\n]{4,120})/);
  const outcomeInstrument = instMatch?.[1] ? cleanSentence(instMatch[1], 120) : 'NR';

  const valMatch = combined.match(/(?:cronbach['’]?s?\s*alpha|α\s*=|intraclass\s+correlation|validated|internal\s+consistency)\s*(?:was|of|:|=)?\s*([^.\n]{4,100})/i);
  const instrumentValidityReliability = valMatch?.[1] ? cleanSentence(valMatch[0], 100) : 'NR';

  const tpMatch = combined.match(/(?:measured\s+at|assessed\s+at|time\s+points?)\s*[:\-]?\s*([^.\n]{6,120})/i);
  const measurementTimePoint = tpMatch?.[1] ? cleanSentence(tpMatch[1], 120) : 'NR';

  // Group Results (baseline vs post-intervention vs arm results — strictly reported only)
  const baseMatch = combined.match(/baseline\s+(?:score|mean|rate|level)\s*(?:was|were|:)?\s*([^.\n]{8,140})/i);
  const baselineResults = baseMatch?.[1] ? cleanSentence(baseMatch[1], 140) : 'NR';

  const postMatch = combined.match(/post-?(?:intervention|test|training)\s+(?:score|mean|rate|level)\s*(?:was|were|:)?\s*([^.\n]{8,140})/i);
  const postInterventionResults = postMatch?.[1] ? cleanSentence(postMatch[1], 140) : 'NR';

  let interventionGroupResults = isInterventionStudy ? 'NR' : 'NA';
  let controlGroupResults = isInterventionStudy ? 'NR' : 'NA';
  if (isInterventionStudy) {
    const intRes = combined.match(/(?:in the\s+)?intervention\s+group\s*(?:scored|showed|had|achieved|demonstrated)\s*([^.\n]{8,140})/i);
    if (intRes?.[1]) interventionGroupResults = cleanSentence(intRes[1], 140);
    const ctrlRes = combined.match(/(?:in the\s+)?control\s+group\s*(?:scored|showed|had|achieved|demonstrated)\s*([^.\n]{8,140})/i);
    if (ctrlRes?.[1]) controlGroupResults = cleanSentence(ctrlRes[1], 140);
  }

  // Effect Size & Type & 95% CI & P-value & Weight
  let effectSize = 'NR';
  let effectSizeType = 'NR';
  let confidenceInterval95 = 'NR';
  const esMatch = combined.match(
    /\b(SMD|MD|Mean\s+Difference|OR|Odds\s+Ratio|aOR|RR|Risk\s+Ratio|Relative\s+Risk|RD|HR|Hazard\s+Ratio|Cohen['’]?s?\s*d|β|beta|r)\s*(?:=|:)?\s*(-?\d+(?:\.\d+)?)\s*(?:[,;(]\s*95%\s*CI\s*[:=]?\s*([^)\]\n;]{3,35}))?/i
  );
  if (esMatch?.[1] && esMatch?.[2]) {
    effectSizeType = esMatch[1].trim();
    effectSize = `${effectSizeType} = ${esMatch[2].trim()}`;
    if (esMatch[3]) {
      confidenceInterval95 = `95% CI ${esMatch[3].trim()}`;
    }
  }
  if (confidenceInterval95 === 'NR') {
    const ciOnly = combined.match(/95%\s*(?:CI|confidence\s+interval)\s*[:=]?\s*\(?(\d+(?:\.\d+)?\s*[-–,to]+\s*\d+(?:\.\d+)?)\)?/i);
    if (ciOnly?.[1]) confidenceInterval95 = `95% CI ${ciOnly[1].trim()}`;
  }

  let pValue = 'NR';
  const pMatch = combined.match(/\bp\s*([=<>≤≥])\s*(0?\.\d+|<\s*0?\.\d+|NS|non-?significant)/i);
  if (pMatch) {
    pValue = `p ${pMatch[1]} ${pMatch[2]}`.replace(/\s+/g, ' ').trim();
  }

  // Meta-analysis weight: NEVER fabricate 100/N. Only record if explicitly stated, else NA/NR
  let weight = isInterventionStudy ? 'NR (Assigned in meta-analysis)' : 'NA';
  const wMatch = combined.match(/(?:meta-?analysis\s+)?weight\s*[:=]\s*(\d+(?:\.\d+)?\s*%)/i);
  if (wMatch?.[1]) weight = wMatch[1];

  // Adjusted / Unadjusted & Confounding Factors
  let adjustedUnadjusted = 'NR';
  if (/\b(?:adjusted\s+(?:for|or|hr|rr|beta)|multivariable|multivariate|propensity\s+score|controlled\s+for)\b/i.test(combined)) {
    adjustedUnadjusted = 'Adjusted';
  } else if (/\bunadjusted|crude\s+(?:or|rr|analysis)|bivariate\s+only\b/i.test(combined)) {
    adjustedUnadjusted = 'Unadjusted';
  }

  const confMatch = combined.match(/(?:adjusted\s+for|controlled\s+for|confounding\s+(?:factors|variables)\s*(?:included|were|:))\s*([^.\n]{8,160})/i);
  const confoundingFactors = confMatch?.[1] ? cleanSentence(confMatch[1], 160) : 'NR';

  // Split: Main Findings vs Process / Intervention Delivery vs Reviewer Synthesis (Section 8)
  const resMatch = combined.match(/(?:results|main\s+findings|key\s+findings)\s*[:\-]\s*([^.\n]{20,260}\.?)/i);
  const mainFindings = resMatch?.[1] ? cleanSentence(resMatch[1], 240) : 'NR';

  const procParts = [
    interventionDuration !== 'NR' && interventionDuration !== 'NA' ? `Duration: ${interventionDuration}` : '',
    interventionFrequency !== 'NR' && interventionFrequency !== 'NA' ? `Schedule: ${interventionFrequency}` : '',
    interventionProvider !== 'NR' && interventionProvider !== 'NA' ? `Delivered by: ${interventionProvider}` : '',
    recruitmentMethod !== 'NR' ? `Sampling/Delivery: ${recruitmentMethod}` : '',
  ].filter(Boolean);
  const processInterventionDelivery = procParts.length > 0 ? procParts.join('; ') : isInterventionStudy ? 'NR' : 'NA';

  const reviewerSynthesis =
    mainFindings !== 'NR'
      ? `${studyIdLabel} (${studyDesign}): ${mainFindings}`
      : 'Pending full reviewer synthesis across Sheet 4';

  const concMatch = combined.match(/(?:conclusions?|in\s+conclusion)\s*[:\-]?\s*([^.\n]{20,250}\.?)/i);
  const authorsConclusion = concMatch?.[1] ? cleanSentence(concMatch[1], 240) : 'NR';

  // Funding, COI, Registration
  const fundMatch = combined.match(/(?:funding|funded\s+by|supported\s+by|financial\s+support)\s*[:\-]?\s*([^.\n]{8,180})/i);
  const fundingSource = fundMatch?.[1] ? cleanSentence(fundMatch[1], 180) : 'NR';

  const coiMatch = combined.match(/(?:competing\s+interests?|conflicts?\s+of\s+interest|disclosures?)\s*[:\-]?\s*([^.\n]{6,180})/i);
  const conflictOfInterest = coiMatch?.[1]
    ? cleanSentence(coiMatch[1], 180)
    : /no\s+competing\s+interests|declare\s+no\s+conflicts?\s+of\s+interest/i.test(combined)
    ? 'None declared by authors'
    : 'NR';

  const regMatch = combined.match(/\b(PROSPERO\s*CRD\d+|NCT\d{6,}|ISRCTN\d+|ACTRN\d+|ChiCTR\d+)\b/i);
  const studyRegistrationProtocol = regMatch?.[1] ? regMatch[1].trim() : 'NR';

  // Authors' Reported Limitations (STRICTLY separate from Reviewer-Identified Limitations)
  const limMatch = combined.match(/(?:limitations?\s*(?:include|of\s+this\s+study|were|should\s+be\s+noted|:))\s*([^.\n]{15,240}\.?)/i);
  const authorsLimitations = limMatch?.[1] ? cleanSentence(limMatch[1], 240) : 'NR';

  const pageMatch = combined.match(/\b(?:page|p\.|table|fig(?:ure)?\.?)\s*\d+/gi);
  const extractionLocation = pageMatch && pageMatch.length > 0
    ? Array.from(new Set(pageMatch.slice(0, 4))).join(', ')
    : hasFullText
    ? 'Full-Text PDF (Methods & Results)'
    : 'Title/Abstract only (PDF pending)';

  const robDraft = selectRiskOfBiasToolAndDomains(studyDesign);

  const partialResult: ExtractedStudyData = {
    studyIdLabel,
    author: authors || 'NR',
    publicationYear: year ? String(year) : 'NR',
    title: title || 'NR',
    journal: journal || 'NR',
    doi: doi || 'NR',
    country,
    countrySetting: country !== 'NR' ? country : studySetting,
    studyDesign,
    isInterventionStudy,
    studySetting,
    studyObjective,
    objective: studyObjective,
    population,
    recruitmentMethod,
    totalSampleSize,
    participantsTotalN: totalSampleSize !== 'NR' ? `N = ${totalSampleSize}` : 'NR',
    sampleSizeIntervention,
    sampleSizeControl,
    totalNIntervention: sampleSizeIntervention,
    totalNControl: sampleSizeControl,
    meanAge,
    ageRange,
    genderSexDistribution,
    percentFemale,
    participantCharacteristics,
    inclusionCriteria,
    exclusionCriteria,
    interventionDetails,
    interventionDuration,
    interventionFrequency,
    interventionProvider,
    comparatorDetails,
    controlGroupDetails,
    followUpDuration,
    followUpTime: followUpDuration,
    attrition,
    outcome,
    outcomeMeasure: outcomeInstrument !== 'NR' ? outcomeInstrument : outcome,
    outcomeDefinition,
    outcomeInstrument,
    instrumentValidityReliability,
    measurementTimePoint,
    baselineResults,
    postInterventionResults,
    interventionGroupResults,
    controlGroupResults,
    readmissionEventsIntervention: isInterventionStudy ? 'NR' : 'NA',
    readmissionEventsControl: isInterventionStudy ? 'NR' : 'NA',
    effectSize,
    effectEstimate: effectSize,
    effectSizeType,
    confidenceInterval95,
    pValue,
    weight,
    adjustedUnadjusted,
    confoundingFactors,
    mainFindings,
    processInterventionDelivery,
    reviewerSynthesis,
    authorsConclusion,
    fundingSource,
    conflictOfInterest,
    studyRegistrationProtocol,
    authorsLimitations,
    reviewerIdentifiedLimitations: 'NR',
    limitations: authorsLimitations,
    extractionLocation,
    reviewerNotes: hasFullText ? 'Extracted from uploaded manuscript text' : 'Abstract-only record; upload full PDF to complete Methods/RoB extraction',
    riskOfBias: hasFullText ? 'Pending Domain Verification' : 'Requires Full-Text PDF (NR)',
    riskOfBiasTool: robDraft.tool,
    hasFullText,
  };

  // Fill reviewer-identified limitations cleanly without mutating authorsLimitations
  const synth = buildDefaultLimitationsSynthesis({ title, fullTextContent: safeText, abstract: safeText }, partialResult);
  partialResult.reviewerIdentifiedLimitations = synth.reviewerIdentifiedLimitations;

  return partialResult;
}

export function buildDefaultGradeSummaryRows(
  studies: Study[],
  extractedByStudyId: Map<string, ExtractedStudyData>
): GradeOutcomeRow[] {
  if (!studies || studies.length === 0) return [];

  // Group included studies by normalized primary outcome
  const groups = new Map<string, Study[]>();
  studies.forEach((s) => {
    const ext = extractedByStudyId.get(s.id);
    const rawOutcome =
      (s.extractedData?.['Outcome'] && s.extractedData['Outcome'] !== 'NR' && s.extractedData['Outcome'] !== 'Not reported'
        ? s.extractedData['Outcome']
        : null) ||
      (ext?.outcome && ext.outcome !== 'NR' ? ext.outcome : null) ||
      s.studyCharacteristics?.outcome ||
      'Primary Review Outcome (Ungrouped)';

    const normalizedKey = rawOutcome.slice(0, 72).trim();
    if (!groups.has(normalizedKey)) groups.set(normalizedKey, []);
    groups.get(normalizedKey)!.push(s);
  });

  const rows: GradeOutcomeRow[] = [];
  let idx = 1;

  groups.forEach((groupStudies, outcomeName) => {
    const outcomeId = `OUT-${String(idx).padStart(2, '0')}`;
    idx++;

    let totalN = 0;
    let hasAnyNumericN = false;
    const instruments = new Set<string>();
    const timePoints = new Set<string>();
    const effectTypes = new Set<string>();
    let rctCount = 0;
    let obsCount = 0;
    let highRobCount = 0;
    let fullTextMissingCount = 0;

    groupStudies.forEach((s) => {
      const ext = extractedByStudyId.get(s.id);
      if (ext) {
        const parsedN = parseInt((ext.totalSampleSize || '').replace(/\D/g, ''), 10);
        if (!Number.isNaN(parsedN) && parsedN > 0) {
          totalN += parsedN;
          hasAnyNumericN = true;
        }
        if (ext.outcomeInstrument !== 'NR') instruments.add(ext.outcomeInstrument);
        if (ext.measurementTimePoint !== 'NR') timePoints.add(ext.measurementTimePoint);
        if (ext.effectSizeType !== 'NR') effectTypes.add(ext.effectSizeType);
        if (ext.studyDesign.includes('RCT')) rctCount++;
        else obsCount++;
        if (!ext.hasFullText) fullTextMissingCount++;
      }
      const robOverall = s.riskOfBiasAssessment?.overallRiskOfBias;
      if (robOverall === 'High risk of bias') highRobCount++;
    });

    const studyCount = groupStudies.length;
    const isPredominantlyRct = rctCount > 0 && rctCount >= obsCount;

    // GRADE starting certainty: RCT = High, Observational = Low
    const robRating =
      fullTextMissingCount === studyCount
        ? 'Requires Full-Text RoB'
        : highRobCount > 0
        ? 'Serious'
        : 'Not serious';
    const robDowngrade = highRobCount > 0 ? '-1 (High risk of bias in >=1 study)' : '0';

    const imprecisionRating = hasAnyNumericN && totalN < 100 ? 'Serious' : 'Not serious';
    const imprecisionDowngrade = hasAnyNumericN && totalN < 100 ? '-1 (Small total OIS < 100)' : '0';

    const pubBiasRating =
      studyCount < 10
        ? 'Undetected (Funnel plot requires >=10 studies)'
        : 'Undetected';

    let overallCertainty: GradeCertaintyLevel = 'Pending GRADE appraisal';
    if (fullTextMissingCount === studyCount) {
      overallCertainty = 'Pending GRADE appraisal';
    } else if (isPredominantlyRct) {
      const downgrades = (highRobCount > 0 ? 1 : 0) + (hasAnyNumericN && totalN < 100 ? 1 : 0);
      overallCertainty = downgrades === 0 ? 'High' : downgrades === 1 ? 'Moderate' : downgrades === 2 ? 'Low' : 'Very Low';
    } else {
      const downgrades = (highRobCount > 0 ? 1 : 0) + (hasAnyNumericN && totalN < 100 ? 1 : 0);
      overallCertainty = downgrades === 0 ? 'Low' : 'Very Low';
    }

    rows.push({
      outcomeId,
      outcomeName,
      measurementInstrument: instruments.size > 0 ? Array.from(instruments).join('; ') : 'NR',
      timePoint: timePoints.size > 0 ? Array.from(timePoints).join('; ') : 'NR',
      numberOfStudies: `${studyCount} (${rctCount} RCT / ${obsCount} Obs/Other)`,
      totalParticipants: hasAnyNumericN ? `${totalN}` : 'NR',
      interventionGroupResults: 'NR (Narrative / check individual Sheet 1 cells)',
      controlGroupResults: 'NR (Narrative / check individual Sheet 1 cells)',
      effectMeasure: effectTypes.size > 0 ? Array.from(effectTypes).join(' / ') : 'Narrative',
      pooledEffectEstimate: 'NA (Not pooled)',
      confidenceInterval95: 'NA (Not pooled)',
      pValue: 'NA',
      heterogeneityI2: 'NA (Narrative synthesis — no statistical pooling)',
      heterogeneityTau2: 'NA',
      heterogeneityChi2: 'NA',
      riskOfBiasRating: robRating,
      riskOfBiasDowngrade: robDowngrade,
      inconsistencyRating: studyCount <= 1 ? 'Not serious (single study)' : 'Pending cross-study comparison',
      inconsistencyDowngrade: '0',
      indirectnessRating: 'Not serious',
      indirectnessDowngrade: '0',
      imprecisionRating,
      imprecisionDowngrade,
      publicationBiasRating: pubBiasRating,
      publicationBiasDowngrade: '0',
      otherUpgradeFactors: 'None',
      overallCertainty,
      certaintyJustification: `Starts at ${isPredominantlyRct ? 'High (RCT)' : 'Low (Observational)'}; ${robDowngrade !== '0' ? `RoB ${robDowngrade}; ` : ''}${imprecisionDowngrade !== '0' ? `Imprecision ${imprecisionDowngrade}` : 'verify inconsistency & indirectness across included studies.'}`,
      summaryOfFindings: `${studyCount} included study(ies)${hasAnyNumericN ? ` (N=${totalN})` : ''} evaluated ${outcomeName}.`,
      absoluteEffect: 'NA',
      plainLanguageInterpretation:
        overallCertainty === 'Pending GRADE appraisal'
          ? 'Complete full-text Risk of Bias and effect estimates to finalize plain-language certainty interpretation.'
          : `${overallCertainty}-certainty evidence across ${studyCount} study(ies) on ${outcomeName}.`,
    });
  });

  return rows;
}

export function sanitizeManuscriptText(
  raw: string,
  studyMeta?: { title?: string; authors?: string; year?: number | string; journal?: string; abstract?: string; doi?: string }
): string {
  if (!raw) return '';

  const title = studyMeta?.title || 'Research Manuscript';
  const authors = studyMeta?.authors || 'Authors not listed';
  const year = studyMeta?.year || '';
  const journal = studyMeta?.journal || 'Academic Journal';
  const doi = studyMeta?.doi ? `DOI: https://doi.org/${studyMeta.doi}` : '';
  const abstract =
    studyMeta?.abstract ||
    'Text stream could not be extracted from this scanned/encoded PDF. View the Visual PDF Reader tab to inspect the original document.';

  if (!isGenuineReadableEnglishText(raw)) {
    return `RESEARCH MANUSCRIPT
Title: ${title}
Authors: ${authors}
Journal: ${journal}${year ? ` (${year})` : ''}
${doi ? `${doi}\n` : ''}
ABSTRACT:
${abstract}`;
  }

  let cleaned = raw
    .replace(/\b\d+\s+(?:\d+\s+)?obj[\s\S]*?\bendobj\b/gi, ' ')
    .replace(/\bxref[\s\S]*?\btrailer\b/gi, ' ')
    .replace(/\btrailer[\s\S]*?\bstartxref\b/gi, ' ')
    .replace(/\bstartxref[\s\S]*?%%EOF/gi, ' ')
    .replace(/\b\d+\s+obj\b/gi, ' ')
    .replace(/\bendobj\b/gi, ' ')
    .replace(/\bstartxref\b/gi, ' ')
    .replace(/\bendstream\b/gi, ' ')
    .replace(/\bstream[\s\S]*?endstream/gi, ' ')
    .replace(/<<[\s\S]*?>>/g, ' ')
    .replace(/(?:\b\d{5,}\s+\d{5,}\s+[a-z]\s*)+/gi, ' ')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!isGenuineReadableEnglishText(cleaned) || cleaned.length < 50) {
    return sanitizeManuscriptText('', studyMeta);
  }

  return cleaned;
}

export function extractPaperSection(
  content: string,
  sectionKey: 'all' | 'abstract' | 'methods' | 'intervention' | 'results' | 'bias',
  study?: any
): { content: string } {
  if (sectionKey === 'all') return { content };

  const lower = content.toLowerCase();

  if (sectionKey === 'abstract') {
    const absIdx = lower.indexOf('abstract');
    const introIdx = lower.indexOf('1. introduction') !== -1 ? lower.indexOf('1. introduction') : lower.indexOf('introduction');
    if (absIdx !== -1 && introIdx > absIdx) {
      return { content: content.slice(absIdx, introIdx).trim() };
    }
    return { content: study?.abstract || content.slice(0, 800) };
  }

  if (sectionKey === 'methods') {
    const start = lower.indexOf('methods');
    const end = lower.indexOf('results');
    if (start !== -1 && end > start) {
      return { content: content.slice(start, end).trim() };
    }
  }

  if (sectionKey === 'intervention') {
    const start = lower.indexOf('intervention');
    const end = lower.indexOf('results');
    if (start !== -1 && end > start) {
      return { content: content.slice(start, end).trim() };
    }
  }

  if (sectionKey === 'results') {
    const start = lower.indexOf('results');
    const end = lower.indexOf('discussion');
    if (start !== -1 && end > start) {
      return { content: content.slice(start, end).trim() };
    }
  }

  if (sectionKey === 'bias') {
    const start = lower.indexOf('discussion') !== -1 ? lower.indexOf('discussion') : lower.indexOf('limitations');
    if (start !== -1) {
      return { content: content.slice(start).trim() };
    }
  }

  return { content };
}
