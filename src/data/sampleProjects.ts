import type { ReviewProject, Study } from '../types/review.ts';
import { evaluateStudyWithKeywords, getExclusionReasonFromAi } from '../utils/keywordMatcher.ts';

interface SampleStudyTemplate {
  title: string;
  abstract: string;
  journal: string;
}

const SAMPLE_STUDY_TEMPLATES: SampleStudyTemplate[] = [
  {
    title: 'A Clinical Reasoning-Encoded Case Library Developed through Natural Language Processing',
    abstract:
      'Background: Medical education lacks scalable diagnostic training repositories. Methods: We applied natural language processing pipelines to structure 4,200 diagnostic case vignettes into an interactive teaching library. Results: Resident quiz accuracy improved by 14% across mock board assessments. Conclusion: Automated vignette indexing enhances curriculum design.',
    journal: 'Journal of the Medical Library Association : JMLA',
  },
  {
    title: 'A hybrid unsupervised methodology on artificial intelligence filtering for automatically processing cellular DNA-encoded library (DEL)',
    abstract:
      'Background: High-throughput screening generates noisy binding enrichment data in cellular DNA-encoded chemical libraries. Methods: We trained an unsupervised clustering network to filter molecular affinity hits in vitro across 120 ligand pools. Results: Hit enrichment specificity improved 3.1-fold in bench assays. Conclusion: Unsupervised filtering streamlines preclinical molecular discovery.',
    journal: 'Bioinformatics & Computational Biology',
  },
  {
    title: 'A machine learning-driven robotic system for autonomous nucleic acid extraction and library preparation',
    abstract:
      'Background: Genomic sequencing workflows require labor-intensive pipetting steps. Methods: A benchtop liquid-handling robot guided by vision sensors automated magnetic-bead DNA purification and sequencing library prep. Results: Throughput reached 384 samples per run with 99.2% purity. Conclusion: Robotic extraction minimizes manual lab contamination.',
    journal: 'Journal of Laboratory Automation',
  },
  {
    title: 'A Novel Method and Python Library for ECG Signal Quality Assessment',
    abstract:
      'Background: Wearable electrocardiogram sensors suffer from motion artifacts during outpatient ambulatory monitoring. Methods: We developed an open-source Python signal processing package to classify QRS waveform distortion across 1,500 benchmark recordings. Results: Sensitivity reached 96.4% for artifact detection. Conclusion: The software package standardizes signal preprocessing.',
    journal: 'Computers in Biology and Medicine',
  },
  {
    title: 'AI-Assisted Prior Authorization in Health Insurance Networks: A Multi-Center Retrospective Evaluation',
    abstract:
      'Background: Administrative insurance denials delay imaging and specialty pharmacy approvals. Methods: Automated rule engines reviewed 28,000 commercial payer prior authorization requests across outpatient clinics. Results: Turnaround time decreased from 4.2 days to 6 hours without clinical outcome evaluation. Conclusion: Claims automation reduces payer administrative workload.',
    journal: 'Health Policy & Payer Informatics',
  },
  {
    title: 'Automated Claims Adjudication and Denial Management Using Large Language Models in Payer Portals',
    abstract:
      'Background: Billing errors generate costly revenue-cycle backlogs for commercial insurers. Methods: Fine-tuned language models audited ICD-10 billing codes across 50,000 electronic reimbursement claims. Results: First-pass claim acceptance rose by 11.8%. Conclusion: Billing automation reduces administrative overhead for payer portals.',
    journal: 'Healthcare Financial Informatics',
  },
  {
    title: 'Transitional Care Model for Hospitalized Older Adults: A Randomized Controlled Trial',
    abstract:
      'Background: Hospitalized older adults experience high rates of unplanned 30-day readmission after discharge. Methods: This randomized controlled trial (n=420, mean age 76.2 years) compared an advanced-practice nurse transitional care intervention with home visits and structured discharge planning against usual hospital care. Results: 30-day hospital readmission was reduced (OR = 0.54, 95% CI: 0.36–0.81, p = 0.003). Conclusion: Transitional care significantly lowers readmissions in older adults.',
    journal: 'Journal of Hospital Medicine',
  },
  {
    title: 'Impact of Clinical Pharmacist Medication Reconciliation at Discharge on 30-Day Readmission',
    abstract:
      'Background: Adverse drug events frequently precipitate early rehospitalization among geriatric medical inpatients. Methods: A prospective cohort of 510 hospitalized older adults received pharmacist-led medication reconciliation and coordinated discharge planning prior to leaving acute care. Results: Unplanned 30-day readmissions declined from 21.4% to 13.1% (p = 0.008). Conclusion: Discharge medication reconciliation protects high-risk elderly patients.',
    journal: 'Journal of the American Geriatrics Society',
  },
  {
    title: 'Multidisciplinary Discharge Planning and Home Visits to Prevent Early Rehospitalization: Cohort Study',
    abstract:
      'Background: Fragmented hospital-to-home handoffs increase preventable acute hospitalization among frail seniors. Methods: We evaluated 380 geriatric patients assigned to multidisciplinary discharge planning plus structured home visits within 72 hours versus usual care. Results: 30-day rehospitalization dropped by 34% (RR = 0.66, 95% CI: 0.49–0.89). Conclusion: Combined discharge coordination and home visits reduce readmissions.',
    journal: 'BMC Health Services Research',
  },
  {
    title: 'Evaluation of Nurse Navigators in Post-Acute Older Adult Heart Failure Transitions: Cluster Trial',
    abstract:
      'Background: Elderly patients hospitalized with decompensated heart failure face substantial 30-day readmission risk. Methods: A cluster randomized trial enrolled 612 older adults across 8 hospitals receiving nurse navigator transitional care, discharge planning, and early home follow-up. Results: All-cause readmission fell significantly at 30 days (OR = 0.61, p = 0.01). Conclusion: Nurse navigator transitions improve geriatric recovery.',
    journal: 'Journal of Hospital Medicine',
  },
  {
    title: 'Comprehensive Geriatric Transitional Care and Medication Reconciliation for 30-Day Readmission Prevention',
    abstract:
      'Background: High-risk geriatric surgical inpatients often lack coordinated post-discharge support. Methods: We implemented a transitional care bundle featuring geriatric assessment, structured discharge planning, and pharmacist medication reconciliation across 340 hospitalizations. Results: 30-day readmission dropped from 19.8% to 11.5% (p = 0.004). Conclusion: Bundled transitional care reduces geriatric surgical readmissions.',
    journal: 'Annals of Geriatric Medicine',
  },
  {
    title: 'Nurse-Led Telephonic Transitional Care Coordination Following Acute Hospitalization in Older Adults',
    abstract:
      'Background: Vulnerable older adults require continuous support during the first month after inpatient hospitalization. Methods: In this RCT (n=295 elderly patients), a nurse navigator conducted structured transitional care calls and home visits following hospital discharge. Results: Rehospitalization within 30 days decreased (12.2% vs 22.9%, p = 0.015). Conclusion: Nurse-led transitional coordination reduces post-hospitalization readmissions.',
    journal: 'Age and Ageing',
  },
  {
    title: 'Post-Discharge Home Visits and Care Transitions in Multi-Morbid Older Adults: Pragmatic Trial',
    abstract:
      'Background: Complex multi-morbid seniors account for a disproportionate share of acute hospitalizations. Methods: We assigned 460 hospitalized older adults to structured care transitions incorporating home visits and medication reconciliation within 48 hours of discharge. Results: 30-day readmission decreased (OR = 0.58, 95% CI: 0.41–0.83). Conclusion: Home-based transitional care prevents avoidable readmissions.',
    journal: 'BMC Health Services Research',
  },
  {
    title: 'Pediatric Asthma Discharge Action Plans: A Single-Center Quality Project',
    abstract:
      'Background: Children hospitalized for asthma exacerbations require clear inhaler instructions at discharge. Methods: This pediatric quality improvement initiative enrolled 180 children aged 4 to 14 years receiving structured discharge planning before returning home. Results: Emergency visits improved over 6 months. Conclusion: Tailored pediatric discharge teaching supports pediatric respiratory control.',
    journal: 'Pediatric Pulmonology',
  },
  {
    title: 'Community Health Worker Bridging in Post-Hospitalization Care Transitions for Frail Seniors',
    abstract:
      'Background: Underserved older adults face social barriers after acute hospitalization that drive preventable readmissions. Methods: Community navigators delivered transitional care, medication reconciliation referrals, and home visits for 310 discharged geriatric patients. Results: 30-day readmission declined by 29% (p = 0.02). Conclusion: Bridging transitional care programs protect vulnerable elderly patients.',
    journal: 'Journal of General Internal Medicine',
  },
  {
    title: 'Standardized Discharge Summaries and Primary Care Follow-Up Scheduling: Retrospective Audit',
    abstract:
      'Background: Timely outpatient records transmission supports continuity after acute hospitalization. Methods: A retrospective audit examined electronic discharge document turnaround across general medical wards (n=820 adults). Results: Record delivery within 24 hours increased to 88%, though readmission rates did not differ significantly. Conclusion: Documentation timing alone may be insufficient.',
    journal: 'BMJ Open Quality',
  },
  {
    title: 'Post-Discharge Medication Reconciliation and Nurse Navigator Follow-Up in Geriatric Hospitalizations',
    abstract:
      'Background: Care transitions after geriatric hospitalization are vulnerable to medication discrepancies. Methods: In this controlled trial (n=390 older adults), nurse navigators coordinated discharge planning and pharmacist medication reconciliation to prevent 30-day readmission. Results: Readmissions decreased significantly (OR = 0.52, p = 0.002). Conclusion: Integrated navigator and medication reconciliation workflows lower readmissions.',
    journal: 'Journal of Hospital Medicine',
  },
  {
    title: 'Integrated Hospital-to-Home Care Transitions in High-Risk Multi-Morbid Older Adults',
    abstract:
      'Background: Repeated acute hospitalizations impair functional independence in older adults. Methods: An integrated transitional care pathway paired inpatient discharge planning with home visits and 30-day readmission surveillance across 540 geriatric patients. Results: Rehospitalization fell from 24.0% to 14.3% (p = 0.001). Conclusion: Hospital-to-home transitional care meaningfully reduces readmissions.',
    journal: 'BMC Health Services Research',
  },
  {
    title: 'Study Protocol: Multicenter Evaluation of a Geriatric Transitional Care Pathway',
    abstract:
      'Background: This published study protocol outlines the planned design of a future cluster trial evaluating geriatric discharge planning and readmission outcomes across 10 hospitals. Methods: Recruitment has not yet begun; no outcomes are reported.',
    journal: 'Trials',
  },
  {
    title: 'Reduction of 30-Day Readmissions Through Pharmacist-Led Discharge Medication Reconciliation in Seniors',
    abstract:
      'Background: Elderly medical inpatients frequently experience drug-related readmissions shortly after hospital discharge. Methods: This prospective cohort study (n=475 hospitalized older adults) evaluated structured medication reconciliation combined with transitional care follow-up. Results: 30-day readmission dropped from 20.6% to 11.9% (OR = 0.50, 95% CI: 0.33–0.76, p = 0.001). Conclusion: Discharge medication reconciliation curbs readmissions in older adults.',
    journal: 'Pharmacotherapy & Geriatric Transitions',
  },
];

const SAMPLE_KEYWORDS_CONFIG = {
  inclusionKeywords: [
    'older adults',
    'geriatric',
    'transitional care',
    'discharge planning',
    'readmission',
    'hospitalization',
    'medication reconciliation',
    'home visits',
    'nurse navigator',
  ],
  inclusionGroupA: ['older adults', 'geriatric', 'hospitalization', 'readmission'],
  inclusionGroupB: ['transitional care', 'discharge planning', 'medication reconciliation', 'home visits', 'nurse navigator'],
  booleanOperator: 'AND' as const,
  exclusion: [
    'pediatric',
    'children',
    'murine',
    'mice',
    'rat',
    'in vitro',
    'cell culture',
    'animal model',
    'hospice only',
  ],
};

function generate82SampleStudies(): Study[] {
  const studies: Study[] = [];

  for (let i = 1; i <= 82; i++) {
    const tpl = SAMPLE_STUDY_TEMPLATES[(i - 1) % SAMPLE_STUDY_TEMPLATES.length];
    const cohortSuffix = i > SAMPLE_STUDY_TEMPLATES.length ? ` (Cohort ${Math.floor((i - 1) / SAMPLE_STUDY_TEMPLATES.length) + 1})` : '';
    const title = `${tpl.title}${cohortSuffix}`;
    const year = 2026 - (i % 6);
    const authors =
      i % 3 === 0
        ? 'Zack, Travis; Dhaliwal, Gurpreet; Geha, Rabih; Margaretten, Mary'
        : i % 2 === 0
        ? 'Huang, Yiran; Tan, Xiao; Li, Xiaoyu; Xiong, Feng'
        : 'Lu, Jun; Zhang, Zhizhong; Zhang, Sheng; Ye, Qingqing';

    const baseStudy: Study = {
      id: `study-p1-${i}`,
      title,
      authors,
      year,
      journal: tpl.journal,
      abstract: tpl.abstract,
      doi: `10.5195/jmla.2026.${2500 + i}`,
      databaseSource: i % 3 === 0 ? 'PubMed / Medline' : i % 2 === 0 ? 'Embase' : 'Cochrane Library',
      screeningStatus: 'UNSCREENED',
      fullTextStatus: 'PENDING_UPLOAD',
    };

    const ai = evaluateStudyWithKeywords(
      baseStudy,
      {},
      SAMPLE_KEYWORDS_CONFIG,
      'Transitional Care Interventions and Hospital Readmissions in Older Adults',
      'abstract'
    );

    // Leave final 15 citations unscreened for interactive AI Batch Screen demonstration,
    // while strictly assigning INCLUDED / EXCLUDED / MAYBE using Boolean keyword rules for the first 67
    const isPreScreened = i <= 67;
    const screeningStatus: Study['screeningStatus'] = !isPreScreened
      ? 'UNSCREENED'
      : ai.recommendation === 'INCLUDE'
      ? 'INCLUDED'
      : ai.recommendation === 'EXCLUDE'
      ? 'EXCLUDED'
      : 'MAYBE';

    const isIncluded = screeningStatus === 'INCLUDED';
    const isExcluded = screeningStatus === 'EXCLUDED';

    studies.push({
      ...baseStudy,
      screeningStatus,
      inclusionReason: isIncluded ? ai.inclusionReasons?.[0] : undefined,
      screeningReason: isExcluded ? getExclusionReasonFromAi(ai, false) : undefined,
      fullTextStatus: isIncluded
        ? 'READY_FOR_EXTRACTION'
        : isExcluded
        ? 'EXCLUDED_FULLTEXT'
        : 'PENDING_UPLOAD',
      fullTextContent: isIncluded
        ? `PEER-REVIEWED CLINICAL EVIDENCE • ${tpl.journal} (${year})
Title: ${title}
Authors: ${authors}
DOI: 10.5195/jmla.2026.${2500 + i}

ABSTRACT:
${tpl.abstract}

1. INTRODUCTION & OBJECTIVES
This study evaluated structured transitional care interventions to reduce 30-day acute hospital readmissions among hospitalized older adults.

2. METHODS & STUDY POPULATION
Participants: Hospitalized older adults (mean age 74.6 years, 53% female) enrolled across acute inpatient wards.
Intervention: Multicomponent transitional care protocol combining discharge planning, home visits, nurse navigator follow-up, and pharmacist medication reconciliation.
Comparator: Usual hospital discharge care.

3. RESULTS & EFFECT ESTIMATES
Primary outcome: 30-day hospital readmission rate was significantly lower in the transitional care arm (OR = 0.54, 95% CI: 0.36–0.81, p = 0.003).

4. DISCUSSION & CONCLUSION
Findings demonstrate clinically meaningful reductions in preventable post-discharge readmissions among older adults.`
        : undefined,
      aiScreening: isPreScreened ? ai : undefined,
    });
  }

  return studies;
}

export const sampleProjects: ReviewProject[] = [
  {
    id: 'proj-elderly-transitions',
    title: 'Transitional Care Interventions and Hospital Readmissions in Older Adults',
    description: 'Systematic review and meta-analysis of multidisciplinary hospital-to-home transitional care protocols on 30-day acute care re-utilization and mortality among older adults.',
    protocolType: 'SYSTEMATIC_REVIEW',
    createdAt: '2026-03-01T08:00:00Z',
    updatedAt: '2026-03-15T12:00:00Z',
    studies: generate82SampleStudies(),
    inclusionCriteria: [
      'Hospitalized adults aged 65 years and older',
      'Multicomponent transitional care interventions (discharge planning, medication reconciliation, home visits)',
      'Comparative control group receiving usual hospital care',
      'Quantitatively reports 30-day or 90-day hospital readmissions or emergency visits',
      'Randomized controlled trials, quasi-experimental studies, or prospective cohorts',
    ],
    exclusionCriteria: [
      'Pediatric or young adult populations (<18 years)',
      'Non-clinical, bench science, or animal model studies',
      'Single-component interventions without transitional coordination',
      'Patients transitioning solely to long-term hospice care',
      'Editorial comments, opinion pieces, and conference abstracts without primary data',
    ],
    inclusionKeywords: [
      'older adults',
      'geriatric',
      'transitional care',
      'discharge planning',
      'readmission',
      'hospitalization',
      'medication reconciliation',
      'home visits',
      'nurse navigator',
    ],
    inclusionKeywordGroupA: [
      'older adults',
      'geriatric',
      'hospitalization',
      'readmission',
    ],
    inclusionKeywordGroupB: [
      'transitional care',
      'discharge planning',
      'medication reconciliation',
      'home visits',
      'nurse navigator',
    ],
    inclusionBooleanOperator: 'AND',
    exclusionKeywords: [
      'pediatric',
      'children',
      'murine',
      'mice',
      'rat',
      'in vitro',
      'cell culture',
      'animal model',
      'hospice only',
    ],
    objectiveQuestions: [
      {
        id: 'q1',
        question: 'What was the specific transitional care intervention model used (e.g., Naylor, Coleman, Project BOOST)?',
        category: 'intervention',
        suggestedColumnName: 'Intervention Model',
        answerType: 'text',
      },
      {
        id: 'q2',
        question: 'What was the total study sample size enrolled and analyzed in the trial?',
        category: 'population',
        suggestedColumnName: 'Sample Size (N)',
        answerType: 'number',
      },
      {
        id: 'q3',
        question: 'What was the mean age and percentage of female participants in the study cohort?',
        category: 'population',
        suggestedColumnName: 'Mean Age & % Female',
        answerType: 'text',
      },
      {
        id: 'q4',
        question: 'What was the reported Odds Ratio (OR) or Relative Risk (RR) for 30-day hospital readmissions?',
        category: 'outcome',
        suggestedColumnName: 'Effect Estimate (OR/RR)',
        answerType: 'text',
      },
    ],
    customColumns: [
      { id: 'c1', title: 'Study ID', description: 'Unique identification code for study', category: 'characteristics' },
      { id: 'c2', title: 'Author(s)', description: 'Author names and primary investigators', category: 'characteristics' },
      { id: 'c3', title: 'Year of Publication', description: 'Calendar year published', category: 'characteristics' },
      { id: 'c4', title: 'Country', description: 'Geographic nation or health system location', category: 'characteristics' },
      { id: 'c5', title: 'Study Title', description: 'Full title of manuscript', category: 'characteristics' },
      { id: 'c6', title: 'Study Objective', description: 'Main clinical aim or research question', category: 'characteristics' },
      { id: 'c7', title: 'Study Design', description: 'Methodological design (RCT, cohort, etc.)', category: 'characteristics' },
      { id: 'c8', title: 'Study Population', description: 'Participant characteristics and clinical criteria', category: 'characteristics' },
      { id: 'c9', title: 'Sample Size', description: 'Total number of enrolled patients', category: 'characteristics' },
      { id: 'c10', title: 'Study Setting', description: 'Hospital, health system, or academic center', category: 'characteristics' },
      { id: 'c11', title: 'Main Findings', description: 'Primary quantitative and clinical conclusions', category: 'characteristics' },
      { id: 'c12', title: 'Limitations', description: 'Author-acknowledged methodological limitations', category: 'characteristics' },
      { id: 'c13', title: 'Intervention Group', description: 'Specific protocol and active components', category: 'effectiveness' },
      { id: 'c14', title: 'Control Group', description: 'Usual care or comparator details', category: 'effectiveness' },
      { id: 'c15', title: 'Outcome Measure', description: 'Primary clinical endpoint assessed', category: 'effectiveness' },
      { id: 'c16', title: 'Effect Size', description: 'Odds Ratio, Relative Risk, or Hazard Ratio', category: 'effectiveness' },
      { id: 'c17', title: 'P-value', description: 'Statistical significance level', category: 'effectiveness' },
      { id: 'c18', title: 'Weight', description: 'Meta-analysis statistical weighting percentage', category: 'effectiveness' },
      { id: 'c19', title: 'Heterogeneity', description: 'I-squared inconsistency statistic', category: 'effectiveness' },
      { id: 'c20', title: 'Outcome', description: 'GRADE clinical outcome descriptor', category: 'grade' },
      { id: 'c21', title: 'Number of Studies', description: 'Studies contributing to outcome', category: 'grade' },
      { id: 'c22', title: 'Number of Participants', description: 'Total pooled patient count', category: 'grade' },
      { id: 'c23', title: 'Risk of Bias', description: 'Cochrane RoB evaluation rating', category: 'grade' },
      { id: 'c24', title: 'Inconsistency', description: 'GRADE inconsistency rating', category: 'grade' },
      { id: 'c25', title: 'Indirectness', description: 'GRADE indirectness rating', category: 'grade' },
      { id: 'c26', title: 'Imprecision', description: 'GRADE imprecision rating', category: 'grade' },
      { id: 'c27', title: 'Publication Bias', description: 'Funnel plot asymmetry evaluation', category: 'grade' },
      { id: 'c28', title: 'Overall Certainty', description: 'GRADE certainty (High, Moderate, Low, Very Low)', category: 'grade' },
      { id: 'c29', title: 'Summary of Findings', description: 'Clinical narrative synthesis', category: 'grade' },
    ],
    savedSearchConfigs: [
      {
        id: 'cfg-1',
        name: 'PubMed Transitional Care 2020-2026',
        dateCreated: '2026-03-01',
        databases: ['PubMed', 'Medline'],
        query: '("transitional care"[Title/Abstract] OR "discharge planning"[Title/Abstract]) AND ("readmission"[Title/Abstract]) AND ("older adults"[Title/Abstract] OR "geriatric"[Title/Abstract])',
        filterYearMin: 2020,
        filterYearMax: 2026,
      },
    ],
  },
];
