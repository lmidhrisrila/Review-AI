/**
 * Comprehensive Academic Review Article Types & Question Frameworks Taxonomy
 * Grounded in JBI, Cochrane, Campbell, PRISMA-P, and University Guidelines (UCL, Dundee, UCD, Monash)
 */

export interface FrameworkComponent {
  key: string;
  letter: string;
  label: string;
  description: string;
  placeholder: string;
  example: string;
}

export interface QuestionFrameworkDef {
  id: string;
  label: string;
  fullForm: string;
  components: FrameworkComponent[];
  bestSuitedFor: string;
  guidelineSource: string;
  questionTemplate: string;
  example: {
    inputs: Record<string, string>;
    question: string;
  };
}

export interface ReviewArticleTypeDef {
  id: string;
  label: string;
  category: 'Intervention & Quantitative' | 'Scoping & Mapping' | 'Qualitative & Synthesis' | 'Etiology & Prognosis' | 'Specialized & Methodological';
  recommendedFramework: string;
  availableFrameworks: string[];
  fullForm: string;
  objective: string;
  description: string;
  keyFeatures: string[];
  referenceStandard: string;
}

export const QUESTION_FRAMEWORKS: Record<string, QuestionFrameworkDef> = {
  PICO: {
    id: 'PICO',
    label: 'PICO',
    fullForm: 'Population, Intervention, Comparison, Outcome',
    bestSuitedFor: 'Intervention effectiveness and clinical randomized trials',
    guidelineSource: 'Cochrane Handbook for Systematic Reviews of Interventions',
    questionTemplate: 'Does [I] compared with [C] improve/reduce [O] among [P]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population / Patient', description: 'Patient demographic, disease state, or clinical setting', placeholder: 'e.g. Patients with hypertension', example: 'Patients with hypertension' },
      { key: 'I', letter: 'I', label: 'Intervention', description: 'Treatment, therapy, clinical regimen, or active strategy', placeholder: 'e.g. Exercise intervention', example: 'Exercise intervention' },
      { key: 'C', letter: 'C', label: 'Comparison / Control', description: 'Placebo, standard care, or alternative comparator', placeholder: 'e.g. Usual care / standard medication', example: 'Usual care' },
      { key: 'O', letter: 'O', label: 'Outcome', description: 'Primary quantitative clinical endpoint or measurement', placeholder: 'e.g. Blood pressure reduction', example: 'Blood pressure reduction' },
    ],
    example: {
      inputs: { P: 'patients with hypertension', I: 'exercise intervention', C: 'usual care', O: 'blood pressure reduction' },
      question: 'Does exercise intervention compared with usual care reduce blood pressure among patients with hypertension?',
    },
  },
  PICOS: {
    id: 'PICOS',
    label: 'PICOS',
    fullForm: 'Population, Intervention, Comparison, Outcome, Study Design',
    bestSuitedFor: 'Systematic reviews with pre-specified methodological designs (e.g., RCTs only)',
    guidelineSource: 'Cochrane & PRISMA-P Statement',
    questionTemplate: 'In [S] of [P], how does [I] compared to [C] affect [O]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population', description: 'Target clinical or community demographic', placeholder: 'e.g. Adults aged >= 65 years', example: 'Adults aged >= 65 years' },
      { key: 'I', letter: 'I', label: 'Intervention', description: 'Active procedure, technology, or program', placeholder: 'e.g. Multicomponent transitional care', example: 'Multicomponent transitional care' },
      { key: 'C', letter: 'C', label: 'Comparison', description: 'Routine or standard comparator', placeholder: 'e.g. Routine hospital discharge', example: 'Routine hospital discharge' },
      { key: 'O', letter: 'O', label: 'Outcome', description: 'Primary clinical outcome', placeholder: 'e.g. 30-day readmissions', example: '30-day readmissions' },
      { key: 'S', letter: 'S', label: 'Study Design', description: 'Mandatory study design filter', placeholder: 'e.g. Randomized controlled trials', example: 'Randomized controlled trials' },
    ],
    example: {
      inputs: { P: 'older adults after discharge', I: 'nurse home visits', C: 'standard discharge', O: 'hospital readmissions', S: 'RCTs' },
      question: 'In randomized controlled trials of older adults after discharge, does nurse home visits compared to standard discharge reduce hospital readmissions?',
    },
  },
  PICOT: {
    id: 'PICOT',
    label: 'PICOT',
    fullForm: 'Population, Intervention, Comparison, Outcome, Timeframe',
    bestSuitedFor: 'Clinical trials with defined longitudinal surveillance or follow-up duration',
    guidelineSource: 'Evidence-Based Practice (Melnyk & Fineout-Overholt)',
    questionTemplate: 'In [P], what is the effect of [I] compared to [C] on [O] over [T]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population', description: 'Target population', placeholder: 'e.g. Post-stroke patients', example: 'Post-stroke patients' },
      { key: 'I', letter: 'I', label: 'Intervention', description: 'Therapeutic intervention', placeholder: 'e.g. Robot-assisted physical therapy', example: 'Robot-assisted physical therapy' },
      { key: 'C', letter: 'C', label: 'Comparison', description: 'Conventional therapy', placeholder: 'e.g. Traditional physiotherapy', example: 'Traditional physiotherapy' },
      { key: 'O', letter: 'O', label: 'Outcome', description: 'Functional motor score recovery', placeholder: 'e.g. Motor recovery score', example: 'Motor recovery score' },
      { key: 'T', letter: 'T', label: 'Timeframe', description: 'Surveillance duration', placeholder: 'e.g. 12 months post-discharge', example: '12 months post-discharge' },
    ],
    example: {
      inputs: { P: 'post-stroke patients', I: 'robot-assisted therapy', C: 'traditional physiotherapy', O: 'motor recovery score', T: '12 months' },
      question: 'In post-stroke patients, what is the effect of robot-assisted therapy compared to traditional physiotherapy on motor recovery score over 12 months?',
    },
  },
  PICo: {
    id: 'PICo',
    label: 'PICo',
    fullForm: 'Population, Phenomenon of Interest, Context',
    bestSuitedFor: 'Qualitative systematic reviews, lived experiences, and perceptions',
    guidelineSource: 'JBI Manual for Evidence Synthesis (Qualitative Reviews)',
    questionTemplate: 'What are the experiences and perceptions of [P] regarding [I] in [Co]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population', description: 'Group of people studied', placeholder: 'e.g. Academic library users / ICU nurses', example: 'Academic library users' },
      { key: 'I', letter: 'I', label: 'Phenomenon of Interest', description: 'Experience, behavior, perception, or event', placeholder: 'e.g. Experiences and perceptions of AI services', example: 'Experiences and perceptions of AI services' },
      { key: 'Co', letter: 'Co', label: 'Context', description: 'Setting, culture, organizational or geographic environment', placeholder: 'e.g. Academic libraries / higher education', example: 'Academic libraries' },
    ],
    example: {
      inputs: { P: 'academic library users', I: 'experiences and perceptions of AI', Co: 'academic libraries' },
      question: 'What are the experiences and perceptions of academic library users regarding artificial intelligence services in academic libraries?',
    },
  },
  PCC: {
    id: 'PCC',
    label: 'PCC',
    fullForm: 'Population, Concept, Context',
    bestSuitedFor: 'Scoping reviews, systematic maps, and evidence mapping',
    guidelineSource: 'JBI Manual for Evidence Synthesis (Scoping Reviews)',
    questionTemplate: 'What is known about [C] in [Co] among [P]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population', description: 'Participants or subjects evaluated', placeholder: 'e.g. Academic librarians / Healthcare workers', example: 'Academic librarians' },
      { key: 'C', letter: 'C', label: 'Concept', description: 'Core idea, framework, intervention, or technology mapped', placeholder: 'e.g. Applications of artificial intelligence', example: 'Applications of artificial intelligence' },
      { key: 'Co', letter: 'Co', label: 'Context', description: 'Geographic, cultural, organizational, or operational setting', placeholder: 'e.g. Academic libraries and research institutions', example: 'Academic libraries' },
    ],
    example: {
      inputs: { P: 'academic librarians', C: 'artificial intelligence', Co: 'academic libraries' },
      question: 'What is known about the applications of artificial intelligence in academic libraries among academic librarians?',
    },
  },
  PECO: {
    id: 'PECO',
    label: 'PECO',
    fullForm: 'Population, Exposure, Comparator, Outcome',
    bestSuitedFor: 'Etiology, environmental, lifestyle, and epidemiological risk factor reviews',
    guidelineSource: 'Navigation Guide & Cochrane Environmental Evidence',
    questionTemplate: 'Is [E] associated with [O] among [P] compared with [C]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population', description: 'Cohort or group exposed', placeholder: 'e.g. University students', example: 'University students' },
      { key: 'E', letter: 'E', label: 'Exposure', description: 'Environmental agent, behavior, or risk exposure', placeholder: 'e.g. High social media use (>4 hrs/day)', example: 'Social media use' },
      { key: 'C', letter: 'C', label: 'Comparator', description: 'Unexposed or lower exposure baseline group', placeholder: 'e.g. Low or no social media use', example: 'Low or no social media use' },
      { key: 'O', letter: 'O', label: 'Outcome', description: 'Health consequence, disease, or psychological state', placeholder: 'e.g. Anxiety and depressive symptoms', example: 'Anxiety' },
    ],
    example: {
      inputs: { P: 'university students', E: 'social media use', C: 'low or no social media use', O: 'anxiety' },
      question: 'Is social media use associated with anxiety among university students compared with low or no social media use?',
    },
  },
  PEO: {
    id: 'PEO',
    label: 'PEO',
    fullForm: 'Population, Exposure, Outcome',
    bestSuitedFor: 'Observational etiology and qualitative exposure experiences',
    guidelineSource: 'Bettany-Saltikov Systematic Review Guide',
    questionTemplate: 'Among [P], how does exposure to [E] affect [O]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population', description: 'Target population', placeholder: 'e.g. Night shift workers', example: 'Night shift workers' },
      { key: 'E', letter: 'E', label: 'Exposure', description: 'Occupational or environmental exposure', placeholder: 'e.g. Circadian rhythm disruption', example: 'Circadian rhythm disruption' },
      { key: 'O', letter: 'O', label: 'Outcome', description: 'Health risk or outcome', placeholder: 'e.g. Cardiovascular disease incidence', example: 'Cardiovascular disease incidence' },
    ],
    example: {
      inputs: { P: 'night shift workers', E: 'circadian rhythm disruption', O: 'cardiovascular disease risk' },
      question: 'Among night shift workers, how does exposure to circadian rhythm disruption affect cardiovascular disease risk?',
    },
  },
  SPIDER: {
    id: 'SPIDER',
    label: 'SPIDER',
    fullForm: 'Sample, Phenomenon of Interest, Design, Evaluation, Research Type',
    bestSuitedFor: 'Qualitative evidence synthesis and mixed-methods systematic reviews',
    guidelineSource: 'Cooke, Smith & Booth (Qualitative Health Research)',
    questionTemplate: 'What are the [E] of [S] regarding [PI] based on [D] in [R]?',
    components: [
      { key: 'S', letter: 'S', label: 'Sample', description: 'Subset of population being evaluated', placeholder: 'e.g. Academic library users', example: 'Academic library users' },
      { key: 'PI', letter: 'PI', label: 'Phenomenon of Interest', description: 'Concept, policy, or innovation evaluated', placeholder: 'e.g. AI adoption and algorithmic discovery', example: 'AI adoption' },
      { key: 'D', letter: 'D', label: 'Design', description: 'Qualitative study design or data collection method', placeholder: 'e.g. Interviews, focus groups, observations', example: 'Interviews and focus groups' },
      { key: 'E', letter: 'E', label: 'Evaluation', description: 'Outcomes measured (experiences, attitudes, views)', placeholder: 'e.g. Perceptions and subjective user experiences', example: 'Perceptions and experiences' },
      { key: 'R', letter: 'R', label: 'Research Type', description: 'Qualitative, quantitative, or mixed methods', placeholder: 'e.g. Qualitative studies', example: 'Qualitative studies' },
    ],
    example: {
      inputs: { S: 'academic library users', PI: 'AI adoption', D: 'interviews and focus groups', E: 'perceptions and experiences', R: 'qualitative studies' },
      question: 'What are the perceptions and experiences of academic library users regarding AI adoption based on interviews and focus groups in qualitative studies?',
    },
  },
  CoCoPop: {
    id: 'CoCoPop',
    label: 'CoCoPop',
    fullForm: 'Condition, Context, Population',
    bestSuitedFor: 'Prevalence, incidence, and epidemiology reviews',
    guidelineSource: 'JBI Manual for Evidence Synthesis (Prevalence Reviews)',
    questionTemplate: 'What is the prevalence/incidence of [Co] in [Context] among [Pop]?',
    components: [
      { key: 'Co', letter: 'Co', label: 'Condition', description: 'Health condition, diagnostic indicator, or competency status', placeholder: 'e.g. AI literacy / Type 2 diabetes', example: 'AI literacy' },
      { key: 'Context', letter: 'Context', label: 'Context', description: 'Geographic, social, institutional, or healthcare environment', placeholder: 'e.g. Higher education institutions', example: 'Higher education' },
      { key: 'Pop', letter: 'Pop', label: 'Population', description: 'Target demographic group being surveyed', placeholder: 'e.g. University undergraduate students', example: 'University students' },
    ],
    example: {
      inputs: { Co: 'AI literacy', Context: 'higher education', Pop: 'university students' },
      question: 'What is the prevalence of AI literacy in higher education among university students?',
    },
  },
  CIMO: {
    id: 'CIMO',
    label: 'CIMO',
    fullForm: 'Context, Intervention, Mechanism, Outcome',
    bestSuitedFor: 'Realist reviews, complex interventions, and implementation science',
    guidelineSource: 'Pawson & Tilley / Denyer et al. (Realist Synthesis)',
    questionTemplate: 'How and why does [I] trigger [M] to produce [O] within [C], and under what circumstances?',
    components: [
      { key: 'C', letter: 'C', label: 'Context', description: 'Setting, system, institutional culture, or baseline conditions', placeholder: 'e.g. Academic libraries', example: 'Academic libraries' },
      { key: 'I', letter: 'I', label: 'Intervention', description: 'Policy change, practice innovation, or program', placeholder: 'e.g. AI-based recommendation services', example: 'AI-based services' },
      { key: 'M', letter: 'M', label: 'Mechanism', description: 'Underlying psychological, social, or organizational causal mechanism', placeholder: 'e.g. Improved information discovery and personalization', example: 'Improved information discovery' },
      { key: 'O', letter: 'O', label: 'Outcome', description: 'System performance, user satisfaction, or unintended effects', placeholder: 'e.g. User satisfaction and service effectiveness', example: 'User satisfaction' },
    ],
    example: {
      inputs: { C: 'academic libraries', I: 'AI-based services', M: 'improved information discovery and personalization', O: 'user satisfaction and service effectiveness' },
      question: 'How and why do AI-based services improve user satisfaction and service effectiveness in academic libraries, and under what circumstances?',
    },
  },
  PIRD: {
    id: 'PIRD',
    label: 'PIRD',
    fullForm: 'Population, Index Test, Reference Standard, Diagnosis of Interest',
    bestSuitedFor: 'Diagnostic test accuracy (DTA) systematic reviews',
    guidelineSource: 'Cochrane Handbook for Diagnostic Test Accuracy Reviews',
    questionTemplate: 'In [P], what is the diagnostic accuracy of [I] compared with [R] for detecting [D]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population', description: 'Patients with suspected target condition', placeholder: 'e.g. Patients presenting with acute chest pain', example: 'Patients with acute chest pain' },
      { key: 'I', letter: 'I', label: 'Index Test', description: 'New test, biomarker, or diagnostic algorithm evaluated', placeholder: 'e.g. High-sensitivity cardiac troponin T', example: 'High-sensitivity troponin' },
      { key: 'R', letter: 'R', label: 'Reference Standard', description: 'Gold standard diagnostic method for confirmation', placeholder: 'e.g. Coronary angiography and clinical follow-up', example: 'Coronary angiography' },
      { key: 'D', letter: 'D', label: 'Diagnosis of Interest', description: 'Target clinical disease or pathology', placeholder: 'e.g. Acute myocardial infarction', example: 'Acute myocardial infarction' },
    ],
    example: {
      inputs: { P: 'patients with acute chest pain', I: 'high-sensitivity troponin', R: 'coronary angiography', D: 'acute myocardial infarction' },
      question: 'In patients with acute chest pain, what is the diagnostic accuracy of high-sensitivity troponin compared with coronary angiography for detecting acute myocardial infarction?',
    },
  },
  PFO: {
    id: 'PFO',
    label: 'PFO',
    fullForm: 'Population, Prognostic Factor, Outcome',
    bestSuitedFor: 'Prognostic reviews and predictive biomarker evaluations',
    guidelineSource: 'PROGRESS Group & Cochrane Prognosis Methods',
    questionTemplate: 'In [P], is [F] an independent prognostic factor for [O]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population', description: 'Patients with diagnosed disease at specific clinical milestone', placeholder: 'e.g. Patients with early-stage breast cancer', example: 'Early-stage breast cancer' },
      { key: 'F', letter: 'F', label: 'Prognostic Factor', description: 'Biological marker, clinical score, or demographic trait', placeholder: 'e.g. Circulating tumor DNA (ctDNA) presence', example: 'Circulating tumor DNA' },
      { key: 'O', letter: 'O', label: 'Outcome', description: 'Subsequent endpoint (recurrence, progression, survival)', placeholder: 'e.g. 5-year disease-free survival', example: '5-year recurrence' },
    ],
    example: {
      inputs: { P: 'patients with early-stage breast cancer', F: 'circulating tumor DNA', O: '5-year disease recurrence' },
      question: 'In patients with early-stage breast cancer, is circulating tumor DNA an independent prognostic factor for 5-year disease recurrence?',
    },
  },
  SPICE: {
    id: 'SPICE',
    label: 'SPICE',
    fullForm: 'Setting, Perspective, Intervention, Comparison, Evaluation',
    bestSuitedFor: 'Healthcare service evaluation, policy, and user satisfaction audits',
    guidelineSource: 'Booth (Health Information and Libraries Journal)',
    questionTemplate: 'From the perspective of [P], does [I] compared with [C] improve [E] in [S]?',
    components: [
      { key: 'S', letter: 'S', label: 'Setting', description: 'Clinical or community environment', placeholder: 'e.g. Outpatient rehabilitation clinic', example: 'Outpatient clinic' },
      { key: 'P', letter: 'P', label: 'Perspective', description: 'Stakeholder viewpoint (patient, carer, provider)', placeholder: 'e.g. Informal family caregivers', example: 'Family caregivers' },
      { key: 'I', letter: 'I', label: 'Intervention', description: 'Service program or policy', placeholder: 'e.g. Digital respite care coordination', example: 'Digital respite platform' },
      { key: 'C', letter: 'C', label: 'Comparison', description: 'Current standard practice', placeholder: 'e.g. Paper-based referral', example: 'Paper referral' },
      { key: 'E', letter: 'E', label: 'Evaluation', description: 'Measured satisfaction, cost, or workflow efficiency', placeholder: 'e.g. Caregiver burden scores', example: 'Caregiver burden scores' },
    ],
    example: {
      inputs: { S: 'outpatient clinics', P: 'family caregivers', I: 'digital respite coordination', C: 'paper referral', E: 'caregiver burden scores' },
      question: 'From the perspective of family caregivers, does digital respite coordination compared with paper referral reduce caregiver burden scores in outpatient clinics?',
    },
  },
  ECLIPSE: {
    id: 'ECLIPSE',
    label: 'ECLIPSE',
    fullForm: 'Expectation, Client group, Location, Impact, Professionals, Service',
    bestSuitedFor: 'Health service management, health policy, and administrative audits',
    guidelineSource: 'Wildridge & Bell (Health Information & Libraries Journal)',
    questionTemplate: 'How does [S] delivered by [P] in [L] impact [I] for [C], meeting [E]?',
    components: [
      { key: 'E', letter: 'E', label: 'Expectation', description: 'Desired change or improvement', placeholder: 'e.g. Reduced wait times and enhanced satisfaction', example: 'Reduced wait times' },
      { key: 'C', letter: 'C', label: 'Client Group', description: 'Service recipients', placeholder: 'e.g. Rural geriatric patients', example: 'Rural geriatric patients' },
      { key: 'L', letter: 'L', label: 'Location', description: 'Physical or geographical boundary', placeholder: 'e.g. Primary health networks', example: 'Primary health networks' },
      { key: 'I', letter: 'I', label: 'Impact', description: 'Measured system outcome', placeholder: 'e.g. Unplanned emergency admissions', example: 'Emergency admissions' },
      { key: 'P', letter: 'P', label: 'Professionals', description: 'Staff delivering service', placeholder: 'e.g. Community nurse practitioners', example: 'Nurse practitioners' },
      { key: 'S', letter: 'S', label: 'Service', description: 'Service delivery model', placeholder: 'e.g. Rapid response telemedicine consults', example: 'Telemedicine consults' },
    ],
    example: {
      inputs: { E: 'reduced wait times', C: 'rural elderly', L: 'remote regions', I: 'emergency admissions', P: 'nurse practitioners', S: 'telemedicine consults' },
      question: 'How does telemedicine consults delivered by nurse practitioners in remote regions impact emergency admissions for rural elderly, meeting the expectation of reduced wait times?',
    },
  },
  PICOC: {
    id: 'PICOC',
    label: 'PICOC',
    fullForm: 'Population, Intervention, Comparison, Outcome, Context',
    bestSuitedFor: 'Software engineering, organizational science, and context-sensitive reviews',
    guidelineSource: 'Kitchenham & Charters (Evidence-Based Software Engineering)',
    questionTemplate: 'In [C], does [I] compared with [C_comp] improve [O] for [P]?',
    components: [
      { key: 'P', letter: 'P', label: 'Population', description: 'Target user, practitioner, or system', placeholder: 'e.g. Software development teams', example: 'Software engineers' },
      { key: 'I', letter: 'I', label: 'Intervention', description: 'Technique, tooling, or methodology', placeholder: 'e.g. Automated test generation with LLMs', example: 'LLM test generation' },
      { key: 'C_comp', letter: 'C', label: 'Comparison', description: 'Manual baseline or alternative tooling', placeholder: 'e.g. Manual unit testing', example: 'Manual testing' },
      { key: 'O', letter: 'O', label: 'Outcome', description: 'Defect density, code quality, or velocity', placeholder: 'e.g. Code coverage and defect discovery rate', example: 'Defect discovery rate' },
      { key: 'Context', letter: 'Context', label: 'Context', description: 'Organizational culture, codebase scale, or domain', placeholder: 'e.g. Enterprise microservices architecture', example: 'Enterprise microservices' },
    ],
    example: {
      inputs: { P: 'software engineers', I: 'LLM test generation', C_comp: 'manual testing', O: 'defect discovery rate', Context: 'enterprise microservices' },
      question: 'In enterprise microservices, does LLM test generation compared with manual testing improve defect discovery rate for software engineers?',
    },
  },
  BeHEMoTh: {
    id: 'BeHEMoTh',
    label: 'BeHEMoTh',
    fullForm: 'Behaviour of interest, Health context, Exclusions, Models or Theories',
    bestSuitedFor: 'Systematic reviews seeking theoretical frameworks and behavioral models',
    guidelineSource: 'Booth & Carroll (Implementation Science)',
    questionTemplate: 'What [M] explain [B] in [H], excluding [E]?',
    components: [
      { key: 'B', letter: 'B', label: 'Behaviour', description: 'Target behavioral phenomenon', placeholder: 'e.g. Adherence to chronic medication regimens', example: 'Medication adherence' },
      { key: 'H', letter: 'H', label: 'Health Context', description: 'Disease or health discipline', placeholder: 'e.g. Ambulatory cardiovascular care', example: 'Cardiovascular care' },
      { key: 'E', letter: 'E', label: 'Exclusions', description: 'Out-of-scope behaviors or theoretical traditions', placeholder: 'e.g. Acute inpatient psychiatric regimens', example: 'Acute inpatient care' },
      { key: 'M', letter: 'M', label: 'Models / Theories', description: 'Candidate theoretical frameworks', placeholder: 'e.g. Health belief model and self-determination theory', example: 'Behavior change theories' },
    ],
    example: {
      inputs: { B: 'medication adherence', H: 'cardiovascular care', E: 'acute psychiatric regimens', M: 'behavior change theories' },
      question: 'What behavior change theories explain medication adherence in cardiovascular care, excluding acute psychiatric regimens?',
    },
  },
  PerSPEcTiF: {
    id: 'PerSPEcTiF',
    label: 'PerSPEcTiF',
    fullForm: 'Perspective, Setting, Phenomenon, Environment, Comparison, Timing, Findings',
    bestSuitedFor: 'Complex qualitative evidence syntheses with rich contextual layering',
    guidelineSource: 'Booth et al. (Qualitative Health Research)',
    questionTemplate: 'From the [Perspective] in [Setting], what are the [Findings] of [Phenomenon] in [Environment] over [Timing] compared to [Comparison]?',
    components: [
      { key: 'Perspective', letter: 'P', label: 'Perspective', description: 'Stakeholder lens', placeholder: 'e.g. Palliative care patients', example: 'Palliative patients' },
      { key: 'Setting', letter: 'S', label: 'Setting', description: 'Care delivery setting', placeholder: 'e.g. Home-based hospice care', example: 'Home hospice' },
      { key: 'Phenomenon', letter: 'P', label: 'Phenomenon of interest', description: 'Core experience', placeholder: 'e.g. Tele-palliative consultations', example: 'Tele-palliative consults' },
      { key: 'Environment', letter: 'E', label: 'Environment', description: 'Broader societal/policy context', placeholder: 'e.g. Rural underserved areas', example: 'Rural areas' },
      { key: 'Comparison', letter: 'C', label: 'Comparison', description: 'Alternative experience', placeholder: 'e.g. In-person home visits', example: 'In-person visits' },
      { key: 'Timing', letter: 'T', label: 'Timing', description: 'End-of-life trajectory stage', placeholder: 'e.g. Final 3 months of life', example: 'Final 3 months' },
      { key: 'Findings', letter: 'F', label: 'Findings', description: 'Qualitative themes', placeholder: 'e.g. Dignity, autonomy, and comfort', example: 'Dignity and comfort' },
    ],
    example: {
      inputs: { Perspective: 'palliative patients', Setting: 'home hospice', Phenomenon: 'tele-palliative consults', Environment: 'rural areas', Comparison: 'in-person visits', Timing: 'final 3 months', Findings: 'dignity and comfort' },
      question: 'From the perspective of palliative patients in home hospice, what are the findings regarding dignity and comfort during tele-palliative consults in rural areas over the final 3 months compared to in-person visits?',
    },
  },
};

export const REVIEW_ARTICLE_TYPES: Record<string, ReviewArticleTypeDef> = {
  systematic_intervention: {
    id: 'systematic_intervention',
    label: 'Systematic Review (Intervention)',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICO',
    availableFrameworks: ['PICO', 'PICOS', 'PICOT'],
    fullForm: 'Population, Intervention, Comparison, Outcome',
    objective: 'To determine whether an intervention works',
    description: 'Gold-standard comprehensive synthesis answering specific clinical questions using pre-defined eligibility criteria, comprehensive searching, and risk of bias appraisal.',
    keyFeatures: ['Prespecified protocol', 'Dual independent screening', 'Methodological quality appraisal (RoB 2)', 'Quantitative synthesis or meta-analysis'],
    referenceStandard: 'Cochrane Handbook / PRISMA 2020',
  },
  systematic_qualitative: {
    id: 'systematic_qualitative',
    label: 'Systematic Review (Qualitative)',
    category: 'Qualitative & Synthesis',
    recommendedFramework: 'PICo',
    availableFrameworks: ['PICo', 'SPIDER', 'PerSPEcTiF'],
    fullForm: 'Population, Phenomenon of Interest, Context',
    objective: 'To understand people’s experiences and perceptions',
    description: 'Aggregates, interprets, or integrates qualitative empirical studies to explore meanings, subjective attitudes, social processes, and barriers.',
    keyFeatures: ['Thematic synthesis', 'GRADE-CERQual confidence assessment', 'Phenomenological or grounded theory grounding'],
    referenceStandard: 'JBI Qualitative Guidelines / ENTREQ',
  },
  scoping: {
    id: 'scoping',
    label: 'Scoping Review',
    category: 'Scoping & Mapping',
    recommendedFramework: 'PCC',
    availableFrameworks: ['PCC'],
    fullForm: 'Population, Concept, Context',
    objective: 'To explore a broad research topic and map the literature',
    description: 'Systematically identifies and maps the available evidence, clarifies key definitions, examines how research was conducted, and reveals knowledge gaps.',
    keyFeatures: ['Broad research question', 'Iterative searching', 'Comprehensive charting tables', 'PRISMA-ScR reporting'],
    referenceStandard: 'JBI Scoping Review Manual / PRISMA-ScR',
  },
  rapid: {
    id: 'rapid',
    label: 'Rapid Review',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICO',
    availableFrameworks: ['PICO', 'PICo', 'PCC'],
    fullForm: 'PICO / PICo / PCC (Depends on question)',
    objective: 'To provide timely evidence for urgent health policy or decision-making',
    description: 'Accelerates the systematic review process by streamlining or omitting specific steps (e.g., date restrictions, single screener with verification).',
    keyFeatures: ['Abbreviated timeline (weeks vs months)', 'Pragmatic literature caps', 'Focused scope'],
    referenceStandard: 'Cochrane Rapid Reviews Methods Group',
  },
  umbrella: {
    id: 'umbrella',
    label: 'Umbrella Review (Overview of Reviews)',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICO',
    availableFrameworks: ['PICO', 'PCC'],
    fullForm: 'Population, Intervention, Comparison, Outcome',
    objective: 'To summarize and contrast findings across existing systematic reviews',
    description: 'Higher-level evidence synthesis that includes only existing systematic reviews or meta-analyses on a clinical condition.',
    keyFeatures: ['Unit of analysis is reviews, not primary studies', 'ROBIS / AMSTAR 2 quality appraisal', 'Citation matrix for primary trial overlap'],
    referenceStandard: 'JBI Methodology for Umbrella Reviews',
  },
  meta_analysis: {
    id: 'meta_analysis',
    label: 'Meta-analysis',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICO',
    availableFrameworks: ['PICO', 'PICOS', 'PICOT'],
    fullForm: 'Population, Intervention, Comparison, Outcome',
    objective: 'To combine findings from multiple quantitative studies statistically',
    description: 'Quantitative statistical synthesis calculating pooled effect estimates (Odds Ratio, Risk Ratio, Mean Difference, Hazard Ratio) with heterogeneity metrics.',
    keyFeatures: ['Forest plot generation', 'I² and Tau² heterogeneity tests', 'Publication bias funnel plots', 'Fixed or random-effects modeling'],
    referenceStandard: 'PRISMA 2020 / Cochrane Statistical Guidelines',
  },
  integrative: {
    id: 'integrative',
    label: 'Integrative Review',
    category: 'Qualitative & Synthesis',
    recommendedFramework: 'PICO',
    availableFrameworks: ['PICO', 'PICo', 'PCC'],
    fullForm: 'PICO / PICo (Depends on study types)',
    objective: 'To integrate both experimental and non-experimental evidence holistically',
    description: 'Broad review method that allows simultaneous inclusion of diverse empirical methodologies (experimental, observational, and qualitative).',
    keyFeatures: ['Combined qualitative and quantitative evidence', 'Whittemore & Knafl 5-stage framework', 'Comprehensive concept definition'],
    referenceStandard: 'Whittemore & Knafl Methodology',
  },
  narrative: {
    id: 'narrative',
    label: 'Narrative Review',
    category: 'Specialized & Methodological',
    recommendedFramework: 'CUSTOM',
    availableFrameworks: ['CUSTOM', 'PCC'],
    fullForm: 'No fixed model (Broad, descriptive question)',
    objective: 'To provide a broad descriptive overview and commentary on a topic',
    description: 'Scholarly overview synthesizing literature on a topic without requiring exhaustive systematic search protocols or meta-analytic pooling.',
    keyFeatures: ['Expert perspective and interpretation', 'Historical narrative progression', 'Broad conceptual scope'],
    referenceStandard: 'SANRA Scale for Narrative Reviews',
  },
  literature_review: {
    id: 'literature_review',
    label: 'Literature Review',
    category: 'Specialized & Methodological',
    recommendedFramework: 'CUSTOM',
    availableFrameworks: ['CUSTOM', 'PCC'],
    fullForm: 'No fixed model (Broad topic-based question)',
    objective: 'To summarize the existing knowledge base for thesis, grant, or foundational chapter',
    description: 'Foundational scholarly synthesis providing context, theoretical background, and establishing existing findings and contradictions.',
    keyFeatures: ['Foundational scoping', 'Thematic organization', 'Identifies historical research evolution'],
    referenceStandard: 'Academic Dissertation Standards',
  },
  realist: {
    id: 'realist',
    label: 'Realist Review',
    category: 'Specialized & Methodological',
    recommendedFramework: 'CIMO',
    availableFrameworks: ['CIMO', 'BeHEMoTh'],
    fullForm: 'Context, Mechanism, Outcome / CIMO',
    objective: 'To understand why, how, and under what circumstances an intervention works',
    description: 'Theory-driven qualitative and explanatory review testing context-mechanism-outcome configurations (CMOCs) for complex social/health interventions.',
    keyFeatures: ['Explanatory vs purely evaluative', 'Iterative theory testing', 'Context-Mechanism-Outcome configurations'],
    referenceStandard: 'RAMESES Publication Standards',
  },
  mixed_methods: {
    id: 'mixed_methods',
    label: 'Mixed Methods Systematic Review',
    category: 'Qualitative & Synthesis',
    recommendedFramework: 'SPIDER',
    availableFrameworks: ['SPIDER', 'PICo', 'PICO'],
    fullForm: 'PICO / PICo / SPIDER',
    objective: 'To combine quantitative and qualitative evidence symbiotically',
    description: 'Synthesizes both quantitative outcome data and qualitative experience data using convergent, sequential, or segregated synthesis designs.',
    keyFeatures: ['MMAT (Mixed Methods Appraisal Tool)', 'Convergent or segregated synthesis matrices', 'Addresses both efficacy and acceptability'],
    referenceStandard: 'JBI Mixed Methods Synthesis Manual',
  },
  qualitative_synthesis: {
    id: 'qualitative_synthesis',
    label: 'Qualitative Evidence Synthesis (QES)',
    category: 'Qualitative & Synthesis',
    recommendedFramework: 'SPIDER',
    availableFrameworks: ['SPIDER', 'PICo', 'PerSPEcTiF'],
    fullForm: 'PICo / SPIDER',
    objective: 'To understand stakeholder values, experiences, and feasibility',
    description: 'Synthesizes qualitative data to inform healthcare guidelines, exploring reasons behind intervention uptake, burden, and equity.',
    keyFeatures: ['Meta-ethnography or thematic synthesis', 'GRADE-CERQual assessment', 'Rich contextual descriptions'],
    referenceStandard: 'Cochrane Qualitative and Implementation Methods Group',
  },
  diagnostic_test_accuracy: {
    id: 'diagnostic_test_accuracy',
    label: 'Diagnostic Test Accuracy Review (DTA)',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PIRD',
    availableFrameworks: ['PIRD'],
    fullForm: 'Population, Index Test, Reference Standard, Diagnosis',
    objective: 'To assess the sensitivity and specificity of a diagnostic test',
    description: 'Evaluates how well a diagnostic test, screening assay, or imaging tool classifies disease presence compared to an established reference standard.',
    keyFeatures: ['Bivariate or HSROC meta-analysis', 'Sensitivity and Specificity paired pooling', 'QUADAS-2 quality appraisal'],
    referenceStandard: 'Cochrane DTA Handbook / STARD',
  },
  prognostic: {
    id: 'prognostic',
    label: 'Prognostic Review',
    category: 'Etiology & Prognosis',
    recommendedFramework: 'PFO',
    availableFrameworks: ['PFO', 'PICOT'],
    fullForm: 'Population, Prognostic Factor, Outcome / PICOTS',
    objective: 'To evaluate prognostic factors and risk prediction models',
    description: 'Systematically assesses factors that predict future clinical outcomes, survival probabilities, or recurrence in patients with diagnosed disease.',
    keyFeatures: ['QUIPS risk of bias tool', 'Time-to-event Hazard Ratios', 'Distinguishes prognostic vs predictive factors'],
    referenceStandard: 'PROGRESS Group Framework / CHARMS',
  },
  etiology_risk_factor: {
    id: 'etiology_risk_factor',
    label: 'Etiology / Risk Factor Review',
    category: 'Etiology & Prognosis',
    recommendedFramework: 'PECO',
    availableFrameworks: ['PECO', 'PEO'],
    fullForm: 'Population, Exposure, Comparator, Outcome',
    objective: 'To identify environmental, lifestyle, or genetic risk factors for disease',
    description: 'Investigates causal associations between harmful exposures (toxins, behaviors, genetics) and subsequent health outcomes or mortality.',
    keyFeatures: ['ROBINS-I / Navigation Guide tool', 'Odds Ratios / Relative Risks for exposure cohorts', 'Dose-response evaluations'],
    referenceStandard: 'Navigation Guide Systematic Review Methodology',
  },
  prevalence_incidence: {
    id: 'prevalence_incidence',
    label: 'Prevalence / Incidence Review',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'CoCoPop',
    availableFrameworks: ['CoCoPop'],
    fullForm: 'Condition, Context, Population',
    objective: 'To estimate how common a condition or disease is in a population',
    description: 'Determines the epidemiological burden of a health condition by pooling proportions or incidence rates from cross-sectional or cohort studies.',
    keyFeatures: ['Proportion meta-analysis with Freeman-Tukey transformation', 'JBI Critical Appraisal for Prevalence Studies', 'Population representativeness focus'],
    referenceStandard: 'JBI Manual for Prevalence and Incidence Reviews',
  },
  economic_evaluation: {
    id: 'economic_evaluation',
    label: 'Economic Evaluation Review',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICOC',
    availableFrameworks: ['PICOC', 'PICO', 'SPICE'],
    fullForm: 'Population, Intervention, Comparator, Outcome / Context',
    objective: 'To determine cost-effectiveness, cost-utility, or budget impact',
    description: 'Synthesizes economic evaluations (CEA, CUA, CBA) comparing health gains against resource consumption and monetary cost.',
    keyFeatures: ['CHEC / Drummond checklist appraisal', 'Incremental Cost-Effectiveness Ratios (ICERs)', 'Discounting and sensitivity analysis tracking'],
    referenceStandard: 'JBI Methodology for Economic Reviews',
  },
  methodological: {
    id: 'methodological',
    label: 'Methodological Review',
    category: 'Specialized & Methodological',
    recommendedFramework: 'CUSTOM',
    availableFrameworks: ['CUSTOM', 'PCC'],
    fullForm: 'Tailored framework (Methods, designs, characteristics)',
    objective: 'To investigate how research is conducted, reported, or analyzed',
    description: 'Examines research design practices, statistical approaches, reporting standards, or trial registry adherence across published studies.',
    keyFeatures: ['Unit of analysis is methodological practice', 'Examines compliance with guidelines (e.g. CONSORT, STROBE)', 'Informs guideline development'],
    referenceStandard: 'EQUATOR Network Methodological Review Standards',
  },
  concept_analysis: {
    id: 'concept_analysis',
    label: 'Concept Analysis Review',
    category: 'Specialized & Methodological',
    recommendedFramework: 'CUSTOM',
    availableFrameworks: ['CUSTOM', 'PCC'],
    fullForm: 'Rodgers / Walker and Avant',
    objective: 'To clarify, define, and delineate ambiguous concepts in literature',
    description: 'Formal conceptual exploration identifying defining attributes, antecedents, consequences, and empirical referents of a complex idea.',
    keyFeatures: ['Rodgers evolutionary method or Walker & Avant 8-step framework', 'Model, borderline, and contrary cases', 'Clarifies scientific terminology'],
    referenceStandard: 'Rodgers Evolutionary Concept Analysis Framework',
  },
  critical: {
    id: 'critical',
    label: 'Critical Review',
    category: 'Specialized & Methodological',
    recommendedFramework: 'CUSTOM',
    availableFrameworks: ['CUSTOM'],
    fullForm: 'Critical, analytical research question',
    objective: 'To provide critical evaluation and intellectual critique of a literature body',
    description: 'Goes beyond descriptive compilation to evaluate the intellectual validity, epistemological foundations, and hidden assumptions of a research field.',
    keyFeatures: ['Conceptual critique', 'Evaluates methodological paradigms', 'Produces new conceptual models or hypotheses'],
    referenceStandard: 'Grant & Booth Typology of Reviews',
  },
  state_of_the_art: {
    id: 'state_of_the_art',
    label: 'State-of-the-Art Review',
    category: 'Specialized & Methodological',
    recommendedFramework: 'CUSTOM',
    availableFrameworks: ['CUSTOM', 'PCC'],
    fullForm: 'Current developments and emerging directions',
    objective: 'To describe the current leading-edge developments and emerging frontiers',
    description: 'Focuses on recent advances, novel technologies, contemporary paradigms, and upcoming priorities in a fast-moving domain.',
    keyFeatures: ['Focuses on latest 2-5 years of progress', 'Identifies emerging breakthroughs', 'Highlights future roadmap'],
    referenceStandard: 'Grant & Booth Typology of Reviews',
  },
  mapping: {
    id: 'mapping',
    label: 'Mapping Review',
    category: 'Scoping & Mapping',
    recommendedFramework: 'PCC',
    availableFrameworks: ['PCC'],
    fullForm: 'Population, Concept, Context',
    objective: 'To map the distribution and characteristics of existing literature',
    description: 'Charts literature into categorical matrices, visual bubbles, or geographical distributions to visualize where research is dense vs sparse.',
    keyFeatures: ['Visual bubble / heatmaps', 'Categorization matrices', 'Identifies clusters and evidence deserts'],
    referenceStandard: 'Grant & Booth / JBI Evidence Mapping',
  },
  bibliometric: {
    id: 'bibliometric',
    label: 'Bibliometric Review',
    category: 'Specialized & Methodological',
    recommendedFramework: 'CUSTOM',
    availableFrameworks: ['CUSTOM'],
    fullForm: 'Research trends, authorship, citations, collaboration',
    objective: 'To examine quantitative publication trends, citation networks, and collaboration',
    description: 'Applies statistical and network science algorithms to analyze co-authorship networks, citation counts, keyword co-occurrence, and institutional productivity.',
    keyFeatures: ['VOSviewer / Bibliometrix network graphs', 'Lotka, Bradford, and Zipf bibliometric laws', 'Co-citation cluster analysis'],
    referenceStandard: 'Donthu et al. (Journal of Business Research)',
  },
  systematic_map: {
    id: 'systematic_map',
    label: 'Systematic Map / Evidence Map',
    category: 'Scoping & Mapping',
    recommendedFramework: 'PCC',
    availableFrameworks: ['PCC'],
    fullForm: 'Population, Concept, Context',
    objective: 'To identify, categorize, and map available evidence systematically',
    description: 'Rigorous systematic inventory cataloging all research answering broad environmental, social, or medical policy questions into a searchable database.',
    keyFeatures: ['Searchable open-access evidence matrix', 'Adheres to CEE systematic mapping guidelines', 'Informs commissioning of future full systematic reviews'],
    referenceStandard: 'Collaboration for Environmental Evidence (CEE) Guidelines',
  },
  living_systematic: {
    id: 'living_systematic',
    label: 'Living Systematic Review (LSR)',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICO',
    availableFrameworks: ['PICO', 'PICOS', 'PICOT'],
    fullForm: 'Population, Intervention, Comparison, Outcome',
    objective: 'To continually update systematic evidence as new clinical trials emerge',
    description: 'A systematic review that is continuously updated via scheduled monthly or quarterly surveillance searches as new primary trial data is published.',
    keyFeatures: ['Continual database surveillance', 'Version-controlled living meta-analysis', 'Real-time certainty updates (GRADE)'],
    referenceStandard: 'Cochrane Living Evidence Network / BMJ',
  },
  network_meta_analysis: {
    id: 'network_meta_analysis',
    label: 'Network Meta-Analysis (NMA)',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICO',
    availableFrameworks: ['PICO', 'PICOS', 'PICOT'],
    fullForm: 'Population, Intervention, Comparison, Outcome',
    objective: 'To simultaneously compare 3+ competing interventions using direct and indirect evidence',
    description: 'Extends pairwise meta-analysis by combining direct head-to-head trial comparisons and indirect network comparisons to rank competing treatments.',
    keyFeatures: ['SUCRA treatment hierarchy ranking', 'Transitivity & consistency geometry checks', 'PRISMA-NMA reporting compliance'],
    referenceStandard: 'PRISMA-NMA Extension / Cochrane Comparing Multiple Interventions',
  },
  health_technology_assessment: {
    id: 'health_technology_assessment',
    label: 'Health Technology Assessment (HTA)',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICOS',
    availableFrameworks: ['PICOS', 'PICO', 'PICOC'],
    fullForm: 'Population, Intervention, Comparison, Outcome, Study Design',
    objective: 'To evaluate clinical effectiveness, safety, cost-effectiveness, and ethical/organizational impact',
    description: 'Comprehensive multidisciplinary policy evaluation synthesizing clinical trials alongside health economic modeling for national reimbursement decisions.',
    keyFeatures: ['Clinical + cost-utility integration', 'Budget impact & equity assessment', 'NICE / CADTH / EUnetHTA methodology'],
    referenceStandard: 'INAHTA / EUnetHTA Core Model',
  },
  comparative_effectiveness: {
    id: 'comparative_effectiveness',
    label: 'Comparative Effectiveness Review (CER)',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICOT',
    availableFrameworks: ['PICO', 'PICOS', 'PICOT'],
    fullForm: 'Population, Intervention, Comparator, Outcome, Timing, Setting',
    objective: 'To compare real-world benefits and harms across active clinical alternatives',
    description: 'Evaluates head-to-head real-world and trial effectiveness across competing clinical options to guide clinician and patient choice.',
    keyFeatures: ['Active comparator focus', 'Evaluates both RCTs and observational cohorts', 'Subgroup heterogeneity analysis'],
    referenceStandard: 'AHRQ Methods Guide for Effectiveness Reviews',
  },
  rapid_scoping: {
    id: 'rapid_scoping',
    label: 'Rapid Scoping Review',
    category: 'Scoping & Mapping',
    recommendedFramework: 'PCC',
    availableFrameworks: ['PCC'],
    fullForm: 'Population, Concept, Context',
    objective: 'To rapidly chart emerging literature and evidence volume on urgent topics',
    description: 'Combines scoping review mapping breadth with accelerated rapid review workflows for time-sensitive policy and research commissioning.',
    keyFeatures: ['Accelerated 4-8 week charting', 'Streamlined search & dual verification', 'PRISMA-ScR aligned output'],
    referenceStandard: 'JBI Rapid Scoping Guidance',
  },
  evidence_gap_map: {
    id: 'evidence_gap_map',
    label: 'Evidence & Gap Map (EGM)',
    category: 'Scoping & Mapping',
    recommendedFramework: 'PCC',
    availableFrameworks: ['PCC', 'PICO'],
    fullForm: 'Population, Concept / Intervention, Outcome / Context',
    objective: 'To visualize what evidence exists and where critical primary or synthesis gaps remain',
    description: 'Thematic matrix mapping both primary studies and systematic reviews across intervention domains and outcome categories to guide funding priorities.',
    keyFeatures: ['Intervention-by-Outcome visual matrix', 'Bubbles sized by study volume and quality', 'Identifies white-space research gaps'],
    referenceStandard: 'Campbell Collaboration EGM Standards',
  },
  clinical_guideline_review: {
    id: 'clinical_guideline_review',
    label: 'Clinical Practice Guideline Evidence Review',
    category: 'Intervention & Quantitative',
    recommendedFramework: 'PICO',
    availableFrameworks: ['PICO', 'PICOS', 'PECO'],
    fullForm: 'Population, Intervention, Comparison, Outcome',
    objective: 'To synthesize graded evidence supporting formal clinical practice recommendations',
    description: 'Targeted PICO evidence syntheses paired with GRADE Evidence-to-Decision (EtD) frameworks to formulate strong or conditional guideline statements.',
    keyFeatures: ['GRADE Evidence Profiles', 'Evidence-to-Decision (EtD) balance of benefits/harms', 'AGREE II & RIGHT compliance'],
    referenceStandard: 'GRADE Working Group / WHO Guideline Handbook',
  },
  psychometric_measurement: {
    id: 'psychometric_measurement',
    label: 'Systematic Review of Measurement Properties (COSMIN)',
    category: 'Specialized & Methodological',
    recommendedFramework: 'CUSTOM',
    availableFrameworks: ['CUSTOM', 'CoCoPop', 'PIRD'],
    fullForm: 'Construct, Population, Instrument Type, Measurement Properties',
    objective: 'To evaluate reliability, validity, responsiveness, and interpretability of outcome instruments',
    description: 'Appraises patient-reported outcome measures (PROMs) and clinical scales against consensus psychometric quality standards.',
    keyFeatures: ['COSMIN Risk of Bias checklist', 'Structural validity & internal consistency pooling', 'Terwee psychometric rating criteria'],
    referenceStandard: 'COSMIN Methodology Guidelines',
  },
};

export interface WorkflowStepOption {
  condition: string;
  recommendedType: string;
  framework: string;
  rationale: string;
}

export interface SelectionWorkflowStepDef {
  step: number;
  title: string;
  question: string;
  description: string;
  options: WorkflowStepOption[];
}

export const SELECTION_WORKFLOW_STEPS: SelectionWorkflowStepDef[] = [
  {
    step: 1,
    title: 'Identify Your Research Objective: Broad vs Specific',
    question: 'What do you want to investigate, and how broad is your research scope?',
    description: 'Determine whether you are evaluating an intervention, exploring a broad domain, understanding subjective human experiences, identifying etiology/risk factors, estimating prevalence, or auditing a diagnostic test.',
    options: [
      {
        condition: 'Evaluating Intervention Effectiveness',
        recommendedType: 'Systematic Review (Intervention)',
        framework: 'PICO',
        rationale: 'Quantify clinical efficacy against comparators or usual care with high certainty of evidence.'
      },
      {
        condition: 'Mapping Broad Concepts & Evidence Gaps',
        recommendedType: 'Scoping Review',
        framework: 'PCC',
        rationale: 'Clarify definitions, explore evidence extent, and identify research priorities across heterogeneous literature.'
      },
      {
        condition: 'Understanding Subjective Experiences & Beliefs',
        recommendedType: 'Systematic Review (Qualitative)',
        framework: 'PICo',
        rationale: 'Synthesize lived experiences, cultural attitudes, and healthcare perceptions.'
      }
    ]
  },
  {
    step: 2,
    title: 'Select the Review Methodology: Evidence Design',
    question: 'Which study designs and evidence types will answer your question?',
    description: 'Choose from Systematic Review (Intervention), Scoping Review, Qualitative Synthesis, Realist Review, Diagnostic Accuracy, Umbrella Review, etc.',
    options: [
      {
        condition: 'Quantitative RCTs and Controlled Trials',
        recommendedType: 'Meta-analysis / Systematic Review',
        framework: 'PICO / PICOS',
        rationale: 'Statistical pooling of effect sizes, relative risk, and Cochrane RoB 2 risk of bias.'
      },
      {
        condition: 'Broad Heterogeneous Literature (All Designs)',
        recommendedType: 'Scoping Review',
        framework: 'PCC',
        rationale: 'Catalogue diverse study designs, theoretical models, grey literature, and gaps.'
      },
      {
        condition: 'Mixed Empirical Evidence (Qualitative + Quantitative)',
        recommendedType: 'Mixed Methods Systematic Review',
        framework: 'PICO / SPIDER',
        rationale: 'Combined convergent or sequential evidence synthesis answering multi-faceted questions.'
      }
    ]
  },
  {
    step: 3,
    title: 'Select the Question Framework: Domain Specifics',
    question: 'Which framework structures your core research components?',
    description: 'Select the framework designed for your methodology: PICO for interventions, PCC for scoping, PICo/SPIDER for qualitative, PECO for etiology, CoCoPop for prevalence, CIMO for realist, or PIRD for diagnostics.',
    options: [
      {
        condition: 'Diagnostic Accuracy of Tests or Screening Tools',
        recommendedType: 'Diagnostic Test Accuracy Review',
        framework: 'PIRD',
        rationale: 'Evaluate sensitivity, specificity, PPV, and NPV against reference gold standards.'
      },
      {
        condition: 'Epidemiological Prevalence or Incidence',
        recommendedType: 'Prevalence / Incidence Review',
        framework: 'CoCoPop',
        rationale: 'Condition, Context, and Population model for public health disease burden.'
      },
      {
        condition: 'How and Why Complex Programs Work (Mechanisms)',
        recommendedType: 'Realist Review',
        framework: 'CIMO',
        rationale: 'Context, Intervention, Mechanism, and Outcome configurations under varying conditions.'
      },
      {
        condition: 'Prognostic Factors & Disease Trajectory',
        recommendedType: 'Prognostic Review',
        framework: 'PFO',
        rationale: 'Population, Prognostic Factor, and Outcome longitudinal analysis.'
      }
    ]
  },
  {
    step: 4,
    title: 'Resource & Time Constraints: Rapid vs Comprehensive',
    question: 'What are your project timelines and decision urgency?',
    description: 'Balance speed against exhaustive depth depending on whether you are informing urgent clinical policy or publishing a benchmark systematic review.',
    options: [
      {
        condition: 'Urgent Clinical or Policy Decision (<3 months)',
        recommendedType: 'Rapid Review',
        framework: 'PICO / PCC',
        rationale: 'Streamlined screening and extraction with transparent methodological concessions.'
      },
      {
        condition: 'Comprehensive Gold-Standard Synthesis (6-18 months)',
        recommendedType: 'Systematic Review (Intervention)',
        framework: 'PICO / PRISMA',
        rationale: 'Dual independent screening, grey literature search, and exhaustive meta-analytic pooling.'
      }
    ]
  },
  {
    step: 5,
    title: 'Level of Synthesis: Umbrella vs Primary Synthesis',
    question: 'Are you synthesizing primary empirical studies or existing systematic reviews?',
    description: 'Determine whether you are synthesizing primary empirical papers or conducting an overview of existing reviews to resolve conflicting evidence.',
    options: [
      {
        condition: 'Synthesizing Multiple Existing Systematic Reviews',
        recommendedType: 'Umbrella Review',
        framework: 'PICO',
        rationale: 'Synthesize published Cochrane and Campbell systematic reviews to summarize total body of evidence.'
      },
      {
        condition: 'Synthesizing Primary Empirical Studies',
        recommendedType: 'Systematic Review / Scoping',
        framework: 'PICO / PCC',
        rationale: 'Direct extraction of individual study cohorts, sample sizes, and empirical endpoints.'
      }
    ]
  },
  {
    step: 6,
    title: 'Specialized Methodological Dimensions: Theory & Metrics',
    question: 'Does your review focus on concept evolution, critique, or bibliometrics?',
    description: 'Apply specialized review frameworks for theory building, conceptual critique, historical state-of-the-art assessments, or bibliometric mapping.',
    options: [
      {
        condition: 'Analyzing Evolutionary Meaning of Concepts',
        recommendedType: 'Concept Analysis Review',
        framework: 'Evolutionary Concept Model',
        rationale: 'Examine definitions, attributes, antecedents, and consequences of academic constructs.'
      },
      {
        condition: 'State-of-the-Art Comprehensive Update',
        recommendedType: 'State-of-the-Art Review',
        framework: 'Broad Synthesis Model',
        rationale: 'Contemporary perspective on recent breakthroughs, technical advances, and priorities.'
      },
      {
        condition: 'Critical Appraisal of Literature Contradictions',
        recommendedType: 'Critical Review',
        framework: 'Conceptual Synthesis',
        rationale: 'Extensive conceptual critique resolving conflicting paradigms or hypotheses.'
      },
      {
        condition: 'Bibliometric Citation & Co-authorship Networks',
        recommendedType: 'Bibliometric Review',
        framework: 'Citation Matrix',
        rationale: 'Map publication growth, influential authors, citation bursts, and co-occurrence networks.'
      }
    ]
  }
];

/**
 * Helper to auto-formulate research questions from framework inputs
 */
export function formulateQuestionFromFramework(frameworkId: string, values: Record<string, string>, reviewType?: string): string {
  const fw = QUESTION_FRAMEWORKS[frameworkId];
  if (!fw) return '';

  switch (frameworkId) {
    case 'PICO':
      return `Does ${values.I || '[Intervention]'} compared with ${values.C || '[Comparison]'} improve or reduce ${values.O || '[Outcome]'} among ${values.P || '[Population]'}?`;
    case 'PICOS':
      return `In ${values.S || '[Study Design]'} of ${values.P || '[Population]'}, what is the effect of ${values.I || '[Intervention]'} compared to ${values.C || '[Comparison]'} on ${values.O || '[Outcome]'}?`;
    case 'PICOT':
      return `In ${values.P || '[Population]'}, what is the effect of ${values.I || '[Intervention]'} compared to ${values.C || '[Comparison]'} on ${values.O || '[Outcome]'} over ${values.T || '[Timeframe]'}?`;
    case 'PICo':
      return `What are the experiences and perceptions of ${values.P || '[Population]'} regarding ${values.I || '[Phenomenon of Interest]'} in ${values.Co || '[Context]'}?`;
    case 'PCC':
      return `What is known about ${values.C || '[Concept]'} in ${values.Co || '[Context]'} among ${values.P || '[Population]'}?`;
    case 'PECO':
      return `Is ${values.E || '[Exposure]'} associated with ${values.O || '[Outcome]'} among ${values.P || '[Population]'} compared with ${values.C || '[Comparator]'}?`;
    case 'PEO':
      return `Among ${values.P || '[Population]'}, how does exposure to ${values.E || '[Exposure]'} affect ${values.O || '[Outcome]'}?`;
    case 'SPIDER':
      return `What are the ${values.E || 'perceptions and experiences'} of ${values.S || '[Sample]'} regarding ${values.PI || '[Phenomenon of Interest]'} based on ${values.D || '[Design]'} in ${values.R || '[Research Type]'}?`;
    case 'CoCoPop':
      return `What is the prevalence of ${values.Co || '[Condition]'} in ${values.Context || '[Context]'} among ${values.Pop || '[Population]'}?`;
    case 'CIMO':
      return `How and why does ${values.I || '[Intervention]'} trigger ${values.M || '[Mechanism]'} to produce ${values.O || '[Outcome]'} within ${values.C || '[Context]'}, and under what circumstances?`;
    case 'PIRD':
      return `In ${values.P || '[Population]'}, what is the diagnostic accuracy of ${values.I || '[Index Test]'} compared with ${values.R || '[Reference Standard]'} for detecting ${values.D || '[Diagnosis]'}?`;
    case 'PFO':
      return `In ${values.P || '[Population]'}, is ${values.F || '[Prognostic Factor]'} an independent prognostic factor for ${values.O || '[Outcome]'}?`;
    case 'SPICE':
      return `From the perspective of ${values.P || '[Perspective]'}, does ${values.I || '[Intervention]'} compared with ${values.C || '[Comparison]'} improve ${values.E || '[Evaluation]'} in ${values.S || '[Setting]'}?`;
    case 'ECLIPSE':
      return `How does ${values.S || '[Service]'} delivered by ${values.P || '[Professionals]'} in ${values.L || '[Location]'} impact ${values.I || '[Impact]'} for ${values.C || '[Client Group]'}, meeting ${values.E || '[Expectation]'}?`;
    case 'PICOC':
      return `In ${values.Context || '[Context]'}, does ${values.I || '[Intervention]'} compared with ${values.C_comp || '[Comparison]'} improve ${values.O || '[Outcome]'} for ${values.P || '[Population]'}?`;
    case 'BeHEMoTh':
      return `What ${values.M || 'theories and models'} explain ${values.B || '[Behaviour]'} in ${values.H || '[Health Context]'}, excluding ${values.E || '[Exclusions]'}?`;
    case 'PerSPEcTiF':
      return `From the perspective of ${values.Perspective || '[Perspective]'} in ${values.Setting || '[Setting]'}, what are the findings regarding ${values.Phenomenon || '[Phenomenon]'} in ${values.Environment || '[Environment]'} over ${values.Timing || '[Timing]'} compared to ${values.Comparison || '[Comparison]'}?`;
    default:
      return '';
  }
}

export function getFrameworkDef(id?: string): QuestionFrameworkDef | undefined {
  if (!id) return undefined;
  if (QUESTION_FRAMEWORKS[id]) return QUESTION_FRAMEWORKS[id];
  const upper = id.toUpperCase();
  if (QUESTION_FRAMEWORKS[upper]) return QUESTION_FRAMEWORKS[upper];
  return Object.values(QUESTION_FRAMEWORKS).find(
    (f) => f.id.toLowerCase() === id.toLowerCase() || f.label.toLowerCase() === id.toLowerCase()
  );
}

export function getReviewTypeDef(id?: string): ReviewArticleTypeDef | undefined {
  if (!id) return undefined;
  if (REVIEW_ARTICLE_TYPES[id]) return REVIEW_ARTICLE_TYPES[id];
  return Object.values(REVIEW_ARTICLE_TYPES).find(
    (t) => t.id.toLowerCase() === id.toLowerCase() || t.label.toLowerCase().includes(id.toLowerCase())
  );
}

