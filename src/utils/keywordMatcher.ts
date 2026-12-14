import type {
  AiScreeningResult,
  EligibilityCriteriaConfig,
  FullTextChecklistItem,
  Study,
} from '../types/review.ts';

export interface ExclusionCodeDef {
  code: string;
  reason: string;
  definition: string;
}

export interface KeywordsInput {
  inclusion?: string[];
  exclusion?: string[];
  inclusionGroupA?: string[];
  inclusionGroupB?: string[];
  booleanOperator?: 'AND' | 'OR';
}

export function mergeInclusionKeywordGroups(
  groupA?: string[],
  groupB?: string[],
  legacyFlat?: string[]
): string[] {
  const combined = [...(groupA || []), ...(groupB || [])]
    .map((k) => k.trim())
    .filter(Boolean);
  if (combined.length > 0) {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const k of combined) {
      if (!seen.has(k.toLowerCase())) {
        seen.add(k.toLowerCase());
        out.push(k);
      }
    }
    return out;
  }
  return (legacyFlat || []).map((k) => k.trim()).filter(Boolean);
}

export function resolveBooleanKeywordGroups(input: {
  inclusion?: string[];
  inclusionKeywords?: string[];
  inclusionGroupA?: string[];
  inclusionKeywordGroupA?: string[];
  inclusionGroupB?: string[];
  inclusionKeywordGroupB?: string[];
  booleanOperator?: 'AND' | 'OR';
  inclusionBooleanOperator?: 'AND' | 'OR';
  exclusion?: string[];
  exclusionKeywords?: string[];
}) {
  const rawGroupA = input.inclusionGroupA ?? input.inclusionKeywordGroupA;
  const rawGroupB = input.inclusionGroupB ?? input.inclusionKeywordGroupB;
  const flatLegacy = (input.inclusion ?? input.inclusionKeywords ?? [])
    .map((k) => k.trim())
    .filter(Boolean);

  const hasExplicitGroups = rawGroupA !== undefined || rawGroupB !== undefined;
  const groupA = hasExplicitGroups
    ? (rawGroupA || []).map((k) => k.trim()).filter(Boolean)
    : flatLegacy;
  const groupB = hasExplicitGroups
    ? (rawGroupB || []).map((k) => k.trim()).filter(Boolean)
    : [];

  const operator: 'AND' | 'OR' =
    input.booleanOperator ?? input.inclusionBooleanOperator ?? 'AND';
  const exclusion = (input.exclusion ?? input.exclusionKeywords ?? [])
    .map((k) => k.trim())
    .filter(Boolean);

  return { groupA, groupB, operator, flatLegacy, exclusion };
}

export const STAGE1_EXCLUSION_CODES: ExclusionCodeDef[] = [
  { code: 'TA01', reason: 'Wrong topic / concept', definition: 'Title or abstract clearly falls outside the review topic or concept' },
  { code: 'TA02', reason: 'Wrong population / subject', definition: 'Population or organism clearly ineligible (e.g., animal, pediatric, unrelated group)' },
  { code: 'TA03', reason: 'Wrong study design', definition: 'Ineligible design explicitly stated (e.g., editorial, commentary, protocol only)' },
  { code: 'TA04', reason: 'Wrong publication type / language', definition: 'Ineligible document type or non-permitted language' },
  { code: 'TA05', reason: 'Outside date range / duplicate', definition: 'Outside eligible publication window or missed duplicate' },
];

export const STAGE2_EXCLUSION_CODES: ExclusionCodeDef[] = [
  { code: 'FT01', reason: 'Wrong population/subject', definition: 'Population or subject outside the review scope' },
  { code: 'FT02', reason: 'Wrong concept', definition: 'Does not address the main phenomenon or intervention' },
  { code: 'FT03', reason: 'Wrong context', definition: 'Setting or geography outside eligible context' },
  { code: 'FT04', reason: 'Wrong study design', definition: 'Study design not permitted by protocol' },
  { code: 'FT05', reason: 'Wrong publication type', definition: 'Excluded document type (editorial, letter, conference abstract, retracted)' },
  { code: 'FT06', reason: 'Wrong outcome/information', definition: 'Does not provide the required evidence or outcome information' },
  { code: 'FT07', reason: 'Outside date range', definition: 'Publication date outside permitted range' },
  { code: 'FT08', reason: 'Wrong language', definition: 'Outside permitted language(s)' },
  { code: 'FT09', reason: 'Full text unavailable', definition: 'Full text cannot be retrieved (track retrieval attempts separately)' },
  { code: 'FT10', reason: 'Duplicate publication', definition: 'Duplicate report or overlapping cohort publication' },
  { code: 'FT11', reason: 'Other protocol reason', definition: 'Specific additional protocol-defined exclusion condition' },
];

export const DEFAULT_INCLUSION_REASONS: string[] = [
  'Meets all mandatory PICO / protocol eligibility criteria',
  'Directly addresses target population & primary intervention/concept',
  'Reports primary or secondary outcomes of interest',
  'Eligible empirical study design within review context',
  'Matches protocol inclusion keywords across full-text sections',
  'Within eligible publication type, date range, and language',
];

const SYNONYM_GROUPS: string[][] = [
  ['elderly', 'older adults', 'older adult', 'geriatric', 'geriatrics', 'aged 65', 'senior', 'seniors'],
  ['readmission', 'readmissions', 'rehospitalization', 'rehospitalizations', 're admission', 'hospital readmission', 'unplanned readmission'],
  ['transitional care', 'care transition', 'care transitions', 'discharge planning', 'discharge coordination', 'post discharge', 'hospital to home'],
  ['hospitalization', 'hospitalizations', 'hospitalized', 'inpatient'],
  ['mortality', 'all cause mortality'],
  ['medication reconciliation', 'medication review'],
  ['randomized controlled trial', 'rct', 'rcts', 'randomised controlled trial'],
  ['artificial intelligence', 'ai', 'generative ai'],
  ['large language model', 'large language models', 'llm', 'llms'],
  ['natural language processing', 'nlp'],
  ['machine learning', 'ml'],
  ['telehealth', 'telemedicine', 'telemonitoring', 'remote monitoring'],
  ['murine', 'mice', 'mouse', 'rat', 'rats', 'rodent', 'rodents'],
  ['in vitro', 'cell line', 'cell culture'],
  ['pediatric', 'paediatric', 'children', 'child', 'infant', 'neonatal', 'adolescent'],
  ['library', 'libraries', 'librarian', 'librarians'],
  ['misinformation', 'disinformation', 'fake news'],
];

const STOP_WORDS = new Set([
  'with', 'from', 'that', 'this', 'systematic', 'review', 'meta', 'analysis',
  'outcomes', 'outcome', 'scoping', 'study', 'studies', 'evaluation', 'and',
  'for', 'the', 'into', 'over', 'among', 'clinical', 'protocol', 'effect',
  'about', 'using', 'based', 'between', 'across', 'during', 'after', 'before',
]);

function normalizeText(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[-_/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeWords(input: string): string[] {
  return normalizeText(input)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function stemWord(word: string): string {
  if (word.length <= 4) return word;
  return word
    .replace(/izations?$/, 'iz')
    .replace(/ations?$/, '')
    .replace(/ments?$/, '')
    .replace(/ities$/, 'ity')
    .replace(/ies$/, 'y')
    .replace(/ings?$/, '')
    .replace(/ed$/, '')
    .replace(/es$/, '')
    .replace(/s$/, '');
}

function escapeRegExpMatcher(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildInflectedWordPattern(token: string): string {
  const clean = normalizeText(token);
  if (!clean) return '';
  const escaped = escapeRegExpMatcher(clean);

  // Short tokens / acronyms (ai, ml, llm, nlp, rct, icu, rat): strict token match
  if (clean.length < 4 || !/[a-z]$/i.test(clean)) {
    return escaped;
  }

  const lower = clean.toLowerCase();
  if (lower.endsWith('ies') && clean.length >= 5) {
    const base = escapeRegExpMatcher(clean.slice(0, -3));
    return `${base}(?:y|ies|ied)`;
  }
  if (lower.endsWith('y') && clean.length >= 4 && !/[aeiou]y$/i.test(lower)) {
    const base = escapeRegExpMatcher(clean.slice(0, -1));
    return `${base}(?:y|ies|ied)`;
  }
  if (lower.endsWith('e') && clean.length >= 4) {
    const base = escapeRegExpMatcher(clean.slice(0, -1));
    return `${base}(?:e|es|ed|ing)`;
  }
  if (lower.endsWith('s') && clean.length >= 4 && !/(ss|us|is)$/i.test(lower)) {
    const singular = escapeRegExpMatcher(clean.slice(0, -1));
    return `${singular}(?:s|es|ed|ing)?`;
  }
  return `${escaped}(?:s|es|ed|ing|ization|isation)?`;
}

function expandKeywordVariants(keyword: string): string[] {
  const norm = normalizeText(keyword);
  const variants = new Set<string>([norm]);

  for (const group of SYNONYM_GROUPS) {
    if (group.some((term) => normalizeText(term) === norm)) {
      for (const term of group) {
        variants.add(normalizeText(term));
      }
    }
  }

  return Array.from(variants);
}

export function getKeywordHighlightVariants(rawKeyword: string): string[] {
  const cleaned = (rawKeyword || '').replace(/^["']+|["']+$/g, '').trim();
  if (!cleaned) return [];
  const norm = normalizeText(cleaned);
  const out = new Set<string>([cleaned]);

  for (const group of SYNONYM_GROUPS) {
    if (group.some((term) => normalizeText(term) === norm)) {
      for (const term of group) {
        out.add(term);
      }
    }
  }

  return Array.from(out);
}

function doesAtomMatchKeyword(normalizedText: string, textStems: Set<string>, rawAtom: string): boolean {
  const cleaned = rawAtom.replace(/^["']+|["']+$/g, '').trim();
  if (!cleaned) return false;

  // Support trailing wildcard e.g. librar* or telemed*
  if (cleaned.endsWith('*') && cleaned.length >= 3) {
    const stemNorm = normalizeText(cleaned.slice(0, -1));
    if (!stemNorm) return false;
    const escapedStem = escapeRegExpMatcher(stemNorm);
    const rx = new RegExp(`\\b${escapedStem}[a-z0-9\\s-]*?\\b`, 'i');
    return rx.test(normalizedText);
  }

  const cleanKw = normalizeText(cleaned);
  if (!cleanKw) return false;

  const variants = expandKeywordVariants(cleanKw);

  for (const variant of variants) {
    if (variant.includes(' ')) {
      const words = variant.split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      const pattern = words.map(buildInflectedWordPattern).filter(Boolean).join('\\s+');
      if (pattern) {
        const prefixBoundary = /^[a-z0-9]/i.test(words[0]) ? '\\b' : '';
        const suffixBoundary = /[a-z0-9]$/i.test(words[words.length - 1]) ? '\\b' : '';
        const rx = new RegExp(`${prefixBoundary}${pattern}${suffixBoundary}`, 'i');
        if (rx.test(normalizedText)) return true;
      }
    } else {
      const wordPattern = buildInflectedWordPattern(variant);
      if (wordPattern) {
        const prefixBoundary = /^[a-z0-9]/i.test(variant) ? '\\b' : '';
        const suffixBoundary = /[a-z0-9]$/i.test(variant) ? '\\b' : '';
        const regex = new RegExp(`${prefixBoundary}${wordPattern}${suffixBoundary}`, 'i');
        if (regex.test(normalizedText)) return true;
      }
      if (variant.length >= 5 && textStems.has(stemWord(variant))) return true;
    }
  }

  return false;
}

function splitTopLevelBoolean(expr: string, operator: 'OR' | 'AND'): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inQuote = false;
  let lastIdx = 0;
  const opLen = operator.length;

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '"') inQuote = !inQuote;
    else if (!inQuote) {
      if (ch === '(') depth++;
      else if (ch === ')' && depth > 0) depth--;
      else if (depth === 0) {
        // Match standalone operator surrounded by whitespace or parens
        const slice = expr.slice(i, i + opLen);
        if (slice.toUpperCase() === operator) {
          const prevChar = i > 0 ? expr[i - 1] : '';
          const nextChar = i + opLen < expr.length ? expr[i + opLen] : '';
          if ((prevChar === ' ' || prevChar === ')') && (nextChar === ' ' || nextChar === '(')) {
            parts.push(expr.slice(lastIdx, i).trim());
            lastIdx = i + opLen;
            i += opLen - 1;
          }
        }
      }
    }
  }
  parts.push(expr.slice(lastIdx).trim());
  return parts.filter(Boolean);
}

function stripOuterParens(expr: string): string {
  let s = expr.trim();
  while (s.startsWith('(') && s.endsWith(')')) {
    let depth = 0;
    let wrapsEntire = true;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '(') depth++;
      else if (s[i] === ')') depth--;
      if (depth === 0 && i < s.length - 1) {
        wrapsEntire = false;
        break;
      }
    }
    if (!wrapsEntire) break;
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function doesTextMatchKeyword(normalizedText: string, textStems: Set<string>, keyword: string): boolean {
  const raw = stripOuterParens(keyword || '');
  if (!raw) return false;

  // Check if explicit inline Boolean operators (OR / AND / NOT) exist
  const hasInlineBool = /\s+(?:AND|OR|NOT)\s+|^NOT\s+/i.test(raw);
  if (!hasInlineBool) {
    return doesAtomMatchKeyword(normalizedText, textStems, raw);
  }

  // Handle "A NOT B" shorthand -> A AND (NOT B)
  const orParts = splitTopLevelBoolean(raw, 'OR');
  if (orParts.length > 1) {
    return orParts.some((p) => doesTextMatchKeyword(normalizedText, textStems, p));
  }

  const notInlineParts = raw.split(/\s+NOT\s+/i);
  if (notInlineParts.length > 1 && !/\(/.test(raw)) {
    const [positivePart, ...negParts] = notInlineParts;
    const posMatch = positivePart.trim() ? doesTextMatchKeyword(normalizedText, textStems, positivePart) : true;
    const negMatch = negParts.some((np) => np.trim() && doesTextMatchKeyword(normalizedText, textStems, np));
    return posMatch && !negMatch;
  }

  const andParts = splitTopLevelBoolean(raw, 'AND');
  if (andParts.length > 1) {
    return andParts.every((p) => doesTextMatchKeyword(normalizedText, textStems, p));
  }

  if (/^NOT\s+/i.test(raw)) {
    return !doesTextMatchKeyword(normalizedText, textStems, raw.replace(/^NOT\s+/i, '').trim());
  }

  return doesAtomMatchKeyword(normalizedText, textStems, raw);
}

export interface BooleanMatchSummary {
  groupA: string[];
  groupB: string[];
  exclusion: string[];
  operator: 'AND' | 'OR';
  matchedGroupA: string[];
  matchedGroupB: string[];
  matchedAllInclusion: string[];
  matchedExclusion: string[];
  metBothAreas: boolean;
  metTwoPlusKeywords: boolean;
  metPartialOneArea: boolean;
  passedBooleanRule: boolean;
  exclusionBlocked: boolean;
}

export function analyzeStudyBooleanMatch(
  study: Pick<Study, 'title' | 'abstract' | 'fullTextContent'>,
  keywords: KeywordsInput,
  stage: 'abstract' | 'fulltext' = 'abstract'
): BooleanMatchSummary {
  const {
    groupA,
    groupB,
    operator,
    exclusion,
  } = resolveBooleanKeywordGroups(keywords || {});

  const cleanInclusionKeywords = mergeInclusionKeywordGroups(groupA, groupB, keywords?.inclusion);
  const rawText =
    stage === 'fulltext'
      ? `${study.title || ''} ${study.abstract || ''} ${study.fullTextContent || ''}`
      : `${study.title || ''} ${study.abstract || ''}`;

  const normalizedText = normalizeText(rawText);
  const textStems = new Set(tokenizeWords(rawText).map(stemWord));

  const matchedGroupA = groupA.filter((kw) => doesTextMatchKeyword(normalizedText, textStems, kw));
  const matchedGroupB = groupB.filter((kw) => doesTextMatchKeyword(normalizedText, textStems, kw));
  const matchedAllInclusion = mergeInclusionKeywordGroups(
    matchedGroupA,
    matchedGroupB,
    cleanInclusionKeywords.filter((kw) => doesTextMatchKeyword(normalizedText, textStems, kw))
  );
  const matchedExclusion = exclusion.filter((kw) => doesTextMatchKeyword(normalizedText, textStems, kw));

  const hasBothGroups = groupA.length > 0 && groupB.length > 0;
  const metBothAreas = hasBothGroups && matchedGroupA.length > 0 && matchedGroupB.length > 0;
  const metTwoPlusKeywords = metBothAreas || matchedAllInclusion.length >= 2;
  const metPartialOneArea = hasBothGroups && (matchedGroupA.length > 0) !== (matchedGroupB.length > 0);
  const exclusionBlocked = matchedExclusion.length > 0;

  let inclusionRuleMet = false;
  if (hasBothGroups) {
    inclusionRuleMet =
      operator === 'AND'
        ? matchedGroupA.length > 0 && matchedGroupB.length > 0
        : matchedGroupA.length > 0 || matchedGroupB.length > 0;
  } else if (groupA.length > 0) {
    inclusionRuleMet = matchedGroupA.length > 0;
  } else if (groupB.length > 0) {
    inclusionRuleMet = matchedGroupB.length > 0;
  } else if (cleanInclusionKeywords.length > 0) {
    inclusionRuleMet = matchedAllInclusion.length > 0;
  }

  return {
    groupA,
    groupB,
    exclusion,
    operator,
    matchedGroupA,
    matchedGroupB,
    matchedAllInclusion,
    matchedExclusion,
    metBothAreas,
    metTwoPlusKeywords,
    metPartialOneArea,
    passedBooleanRule: inclusionRuleMet && !exclusionBlocked,
    exclusionBlocked,
  };
}

function extractMeaningfulTerms(text: string): string[] {
  return tokenizeWords(text).filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
}

function hasFieldMatch(normalizedText: string, textStems: Set<string>, fieldText?: string): boolean {
  if (!fieldText || !fieldText.trim()) return true;
  const phrases = fieldText
    .split(/[,;/\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const phrase of phrases) {
    if (doesTextMatchKeyword(normalizedText, textStems, phrase)) return true;
    const terms = extractMeaningfulTerms(phrase);
    if (terms.some((t) => normalizedText.includes(t) || textStems.has(stemWord(t)))) {
      return true;
    }
  }
  return false;
}

function detectPublicationTypeIssues(text: string, permittedTypes?: string[]): { isExcludedPubType: boolean; detectedLabel?: string } {
  const lower = text.toLowerCase();
  const excludedSignals: { pattern: RegExp; label: string }[] = [
    { pattern: /\b(editorial|commentary|letter to the editor|correspondence|erratum|corrigendum|retracted|retraction notice)\b/i, label: 'Editorial / Commentary / Letter / Retracted' },
    { pattern: /\b(study protocol|protocol only|published protocol)\b/i, label: 'Protocol only' },
    { pattern: /\b(conference abstract|poster presentation|meeting abstract)\b/i, label: 'Conference abstract' },
  ];

  const permittedLower = (permittedTypes || []).map((t) => t.toLowerCase()).join(' ');
  for (const sig of excludedSignals) {
    if (sig.pattern.test(lower)) {
      if (sig.label.includes('Conference') && permittedLower.includes('conference')) continue;
      if (sig.label.includes('Protocol') && permittedLower.includes('protocol')) continue;
      return { isExcludedPubType: true, detectedLabel: sig.label };
    }
  }
  return { isExcludedPubType: false };
}

function detectLanguageMismatch(text: string, requiredLanguage?: string): boolean {
  if (!requiredLanguage || !requiredLanguage.trim()) return false;
  const req = requiredLanguage.toLowerCase();
  if (!req.includes('english')) return false;
  return /\b(article in french|article in spanish|article in german|article in chinese|non-english|published in mandarin|published in spanish|published in german)\b/i.test(text);
}

export function evaluateStudyWithKeywords(
  study: Pick<Study, 'title' | 'abstract' | 'fullTextContent' | 'year' | 'journal' | 'isDuplicate'>,
  criteria: { inclusion?: string[]; exclusion?: string[] },
  keywords: KeywordsInput,
  projectTitle?: string,
  stage: 'abstract' | 'fulltext' = 'abstract',
  eligibilityConfig?: EligibilityCriteriaConfig
): AiScreeningResult {
  const {
    groupA,
    groupB,
    operator: booleanOperator,
    exclusion: cleanExclusionKeywords,
  } = resolveBooleanKeywordGroups(keywords || {});

  const cleanInclusionKeywords = mergeInclusionKeywordGroups(groupA, groupB, keywords?.inclusion);

  const rawText =
    stage === 'fulltext'
      ? `${study.title || ''} ${study.abstract || ''} ${study.fullTextContent || ''}`
      : `${study.title || ''} ${study.abstract || ''}`;

  const normalizedText = normalizeText(rawText);
  const textStems = new Set(tokenizeWords(rawText).map(stemWord));

  const matchedGroupA = groupA.filter((kw) => doesTextMatchKeyword(normalizedText, textStems, kw));
  const matchedGroupB = groupB.filter((kw) => doesTextMatchKeyword(normalizedText, textStems, kw));
  const matchedInclusion = mergeInclusionKeywordGroups(
    matchedGroupA,
    matchedGroupB,
    cleanInclusionKeywords.filter((kw) => doesTextMatchKeyword(normalizedText, textStems, kw))
  );
  const matchedExclusion = cleanExclusionKeywords.filter((kw) =>
    doesTextMatchKeyword(normalizedText, textStems, kw)
  );

  const hasBothGroups = groupA.length > 0 && groupB.length > 0;
  const hasAnyInclusionKeywords = cleanInclusionKeywords.length > 0;

  let booleanInclusionMet = false;
  let partialBooleanOnly = false;
  if (hasBothGroups) {
    if (booleanOperator === 'AND') {
      booleanInclusionMet = matchedGroupA.length > 0 && matchedGroupB.length > 0;
      partialBooleanOnly = (matchedGroupA.length > 0) !== (matchedGroupB.length > 0);
    } else {
      booleanInclusionMet = matchedGroupA.length > 0 || matchedGroupB.length > 0;
    }
  } else if (groupA.length > 0) {
    booleanInclusionMet = matchedGroupA.length > 0;
  } else if (groupB.length > 0) {
    booleanInclusionMet = matchedGroupB.length > 0;
  } else if (hasAnyInclusionKeywords) {
    booleanInclusionMet = matchedInclusion.length > 0;
  }

  const titleWords = extractMeaningfulTerms(projectTitle || '');
  const titleMatchedWords = titleWords.filter((w) => normalizedText.includes(w) || textStems.has(stemWord(w)));
  const isTitleTopicRelated = titleWords.length === 0 || titleMatchedWords.length > 0;

  // Date range check
  const dateRange = eligibilityConfig?.dateRange;
  const studyYear = study.year;
  const isOutsideDateRange = Boolean(
    studyYear &&
      ((dateRange?.startYear && studyYear < dateRange.startYear) ||
        (dateRange?.endYear && studyYear > dateRange.endYear))
  );

  const pubTypeIssue = detectPublicationTypeIssues(
    stage === 'fulltext' ? `${study.title || ''} ${study.abstract || ''} ${study.fullTextContent?.slice(0, 600) || ''}` : `${study.title || ''} ${study.abstract || ''}`,
    eligibilityConfig?.publicationTypes
  );
  const isLanguageMismatch = detectLanguageMismatch(rawText, eligibilityConfig?.language);

  // =========================================================================
  // STAGE 1: TITLE & ABSTRACT SCREENING — BOOLEAN OPERATORS + LIBERAL/EXCLUSION
  // =========================================================================
  if (stage === 'abstract') {
    if (study.isDuplicate) {
      return {
        recommendation: 'EXCLUDE',
        decisionLabel: 'EXCLUDE',
        stage: 'abstract',
        exclusionCode: 'TA05',
        confidence: 98,
        rationale: 'Stage 1 (Title & Abstract): Flagged as a missed duplicate record.',
        satisfiedCriteria: [],
        unmetCriteria: ['Missed duplicate record'],
        matchedInclusionKeywords: matchedInclusion,
        matchedExclusionKeywords: matchedExclusion,
        matchedGroupAKeywords: matchedGroupA,
        matchedGroupBKeywords: matchedGroupB,
        booleanOperatorUsed: booleanOperator,
        booleanConditionMet: false,
      };
    }

    if (matchedExclusion.length > 0) {
      const isPopExclusion = matchedExclusion.some((k) =>
        /pediatric|paediatric|child|infant|murine|mice|rat|animal|in vitro/i.test(k)
      );
      const code = isPopExclusion ? 'TA02' : 'TA01';
      return {
        recommendation: 'EXCLUDE',
        decisionLabel: 'EXCLUDE',
        stage: 'abstract',
        exclusionCode: code,
        confidence: Math.min(99, 92 + matchedExclusion.length * 2),
        rationale: `Stage 1 (Exclusion Operator NOT): Excluded — triggered protocol exclusion keyword(s): ${matchedExclusion.join(', ')}.`,
        satisfiedCriteria: matchedInclusion.length > 0 ? [`Matched inclusion keyword(s): ${matchedInclusion.join(', ')}`] : [],
        unmetCriteria: [`Matched exclusion keyword(s): ${matchedExclusion.join(', ')}`],
        matchedInclusionKeywords: matchedInclusion,
        matchedExclusionKeywords: matchedExclusion,
        matchedGroupAKeywords: matchedGroupA,
        matchedGroupBKeywords: matchedGroupB,
        booleanOperatorUsed: booleanOperator,
        booleanConditionMet: booleanInclusionMet,
      };
    }

    if (pubTypeIssue.isExcludedPubType) {
      const code = pubTypeIssue.detectedLabel?.includes('Protocol') ? 'TA03' : 'TA04';
      return {
        recommendation: 'EXCLUDE',
        decisionLabel: 'EXCLUDE',
        stage: 'abstract',
        exclusionCode: code,
        confidence: 94,
        rationale: `Stage 1 (Liberal Screen): Excluded — title/abstract clearly indicates ineligible publication type or design (${pubTypeIssue.detectedLabel}).`,
        satisfiedCriteria: [],
        unmetCriteria: [`Ineligible publication type/design (${pubTypeIssue.detectedLabel})`],
        matchedInclusionKeywords: matchedInclusion,
        matchedExclusionKeywords: [],
      };
    }

    if (isOutsideDateRange) {
      return {
        recommendation: 'EXCLUDE',
        decisionLabel: 'EXCLUDE',
        stage: 'abstract',
        exclusionCode: 'TA05',
        confidence: 97,
        rationale: `Stage 1 (Liberal Screen): Excluded — publication year (${studyYear}) is outside protocol date range (${dateRange?.startYear || 'any'}–${dateRange?.endYear || 'any'}).`,
        satisfiedCriteria: [],
        unmetCriteria: [`Publication year ${studyYear} outside date range`],
        matchedInclusionKeywords: matchedInclusion,
        matchedExclusionKeywords: [],
      };
    }

    if (isLanguageMismatch) {
      return {
        recommendation: 'EXCLUDE',
        decisionLabel: 'EXCLUDE',
        stage: 'abstract',
        exclusionCode: 'TA04',
        confidence: 95,
        rationale: `Stage 1 (Liberal Screen): Excluded — publication language outside protocol restriction (${eligibilityConfig?.language || 'English'}).`,
        satisfiedCriteria: [],
        unmetCriteria: [`Non-eligible publication language`],
        matchedInclusionKeywords: matchedInclusion,
        matchedExclusionKeywords: [],
      };
    }

    const abstractWordCount = tokenizeWords(study.abstract || '').length;
    const hasPopField = Boolean(eligibilityConfig?.population?.trim());
    const hasConceptField = Boolean(eligibilityConfig?.interventionConcept?.trim());
    const popMatch = hasPopField
      ? hasFieldMatch(normalizedText, textStems, eligibilityConfig?.population)
      : false;
    const conceptMatch = hasConceptField
      ? hasFieldMatch(normalizedText, textStems, eligibilityConfig?.interventionConcept)
      : false;

    // Clear positive Boolean match (or explicit PICO eligibility match when no keywords configured) -> INCLUDE
    if (
      (hasAnyInclusionKeywords && booleanInclusionMet) ||
      (!hasAnyInclusionKeywords && isTitleTopicRelated && (hasPopField || hasConceptField) && (popMatch || conceptMatch))
    ) {
      const booleanDesc = hasBothGroups
        ? `Satisfied Boolean rule (Area 1 [${matchedGroupA.join(', ')}] ${booleanOperator} Area 2 [${matchedGroupB.join(', ')}])`
        : matchedInclusion.length > 0
        ? `Matches inclusion keyword(s): ${matchedInclusion.join(', ')}`
        : 'Aligned with review protocol topic';
      const reasons = [booleanDesc];
      return {
        recommendation: 'INCLUDE',
        decisionLabel: 'INCLUDE',
        stage: 'abstract',
        confidence: hasBothGroups && booleanOperator === 'AND' ? 96 : matchedInclusion.length > 0 ? Math.min(98, 86 + matchedInclusion.length * 4) : 85,
        rationale: `Stage 1 (Inclusion Process): Included — ${booleanDesc}. Advances to Stage 2 Full-Text assessment.`,
        satisfiedCriteria: reasons,
        unmetCriteria: [],
        matchedInclusionKeywords: matchedInclusion,
        matchedExclusionKeywords: [],
        matchedGroupAKeywords: matchedGroupA,
        matchedGroupBKeywords: matchedGroupB,
        booleanOperatorUsed: booleanOperator,
        booleanConditionMet: true,
        inclusionReasons: reasons,
      };
    }

    // Brief / missing abstract: hold as MAYBE so human or full-text PDF can verify
    if (abstractWordCount < 25) {
      return {
        recommendation: 'MAYBE',
        decisionLabel: 'MAYBE',
        stage: 'abstract',
        confidence: 65,
        rationale: `Stage 1 (Liberal Screen): Recommended MAYBE — abstract is missing or brief (${abstractWordCount} words).${
          partialBooleanOnly
            ? ` Only matched one Boolean area (${matchedGroupA.length > 0 ? `Area 1: ${matchedGroupA.join(', ')}` : `Area 2: ${matchedGroupB.join(', ')}`}); verify second area in Full-Text.`
            : ''
        }`,
        satisfiedCriteria: ['Retained due to brief/missing abstract detail'],
        unmetCriteria: [],
        matchedInclusionKeywords: matchedInclusion,
        matchedExclusionKeywords: [],
        matchedGroupAKeywords: matchedGroupA,
        matchedGroupBKeywords: matchedGroupB,
        booleanOperatorUsed: booleanOperator,
        booleanConditionMet: false,
      };
    }

    // When Boolean Inclusion keywords ARE configured & full abstract (>=25 words) fails the Boolean operator
    if (hasAnyInclusionKeywords && !booleanInclusionMet) {
      const unmetMsg = hasBothGroups && booleanOperator === 'AND'
        ? matchedGroupA.length > 0 && matchedGroupB.length === 0
          ? `Matched Area 1 (${matchedGroupA.join(', ')}) ONLY — missing required Boolean Area 2 (${groupB.slice(0, 4).join(', ')})`
          : matchedGroupB.length > 0 && matchedGroupA.length === 0
          ? `Matched Area 2 (${matchedGroupB.join(', ')}) ONLY — missing required Boolean Area 1 (${groupA.slice(0, 4).join(', ')})`
          : `Matched neither Boolean Area 1 (${groupA.slice(0, 3).join(', ')}) nor Area 2 (${groupB.slice(0, 3).join(', ')})`
        : `Failed Boolean inclusion condition (${cleanInclusionKeywords.slice(0, 4).join(', ')})`;

      return {
        recommendation: 'EXCLUDE',
        decisionLabel: 'EXCLUDE',
        stage: 'abstract',
        exclusionCode: 'TA01',
        confidence: partialBooleanOnly ? 91 : 94,
        rationale: `Stage 1 (Boolean Exclusion): Excluded — ${unmetMsg}.`,
        satisfiedCriteria: matchedInclusion.length > 0 ? [`Partial match: ${matchedInclusion.join(', ')}`] : [],
        unmetCriteria: [unmetMsg],
        matchedInclusionKeywords: matchedInclusion,
        matchedExclusionKeywords: [],
        matchedGroupAKeywords: matchedGroupA,
        matchedGroupBKeywords: matchedGroupB,
        booleanOperatorUsed: booleanOperator,
        booleanConditionMet: false,
      };
    }

    // Check if clearly off-topic when no explicit keywords were configured
    if (!isTitleTopicRelated && (!popMatch || !conceptMatch)) {
      const code = !popMatch && eligibilityConfig?.population ? 'TA02' : 'TA01';
      return {
        recommendation: 'EXCLUDE',
        decisionLabel: 'EXCLUDE',
        stage: 'abstract',
        exclusionCode: code,
        confidence: 90,
        rationale: `Stage 1 (Liberal Screen): Excluded — full title & abstract clearly show off-topic domain/population.`,
        satisfiedCriteria: [],
        unmetCriteria: ['Clearly outside protocol topic or population'],
        matchedInclusionKeywords: [],
        matchedExclusionKeywords: [],
        matchedGroupAKeywords: [],
        matchedGroupBKeywords: [],
        booleanOperatorUsed: booleanOperator,
        booleanConditionMet: false,
      };
    }

    return {
      recommendation: 'MAYBE',
      decisionLabel: 'MAYBE',
      stage: 'abstract',
      confidence: 72,
      rationale: `Stage 1 (Liberal Screen): Recommended MAYBE — title/abstract shows partial topic alignment. Verify eligibility details.`,
      satisfiedCriteria: ['Partial topic relevance; retained for review'],
      unmetCriteria: [],
      matchedInclusionKeywords: matchedInclusion,
      matchedExclusionKeywords: [],
      matchedGroupAKeywords: matchedGroupA,
      matchedGroupBKeywords: matchedGroupB,
      booleanOperatorUsed: booleanOperator,
      booleanConditionMet: false,
    };
  }

  // =========================================================================
  // STAGE 2: WHOLE-PDF FULL-TEXT SCREENING — 8 CORE RULES
  // Checks Topic, Population/Participants, Concept/Phenomenon, Context/Setting,
  // Study type, Outcome/Findings, Publication type, Date/Language across the
  // ENTIRE PDF text, enforcing ONLY the criteria relevant to this review.
  // =========================================================================
  const fullPdfText = (study.fullTextContent || '').trim();
  const ftLen = fullPdfText.length;
  if (ftLen < 60) {
    const missingChecklist: FullTextChecklistItem[] = [
      {
        id: 'ft_availability',
        criterion: 'Full-text PDF document availability',
        status: 'FAIL',
        evidence: 'Full-text PDF has not been downloaded or uploaded yet.',
        codeOnFail: 'FT09',
        applicable: true,
      },
    ];
    return {
      recommendation: 'MAYBE',
      decisionLabel: 'AWAITING_INFO',
      stage: 'fulltext',
      exclusionCode: 'FT09',
      confidence: 95,
      rationale: 'Stage 2 (Full-Text): Unresolved / Awaiting Information (FT09) — Full-text PDF unavailable. Download via DOI or upload PDF before screening.',
      satisfiedCriteria: [],
      unmetCriteria: ['FT09: Full-text PDF unavailable / awaiting retrieval'],
      matchedInclusionKeywords: matchedInclusion,
      matchedExclusionKeywords: matchedExclusion,
      checklist: missingChecklist,
    };
  }

  // Evaluate across the entire PDF text (not only abstract/header)
  const pdfHeadText = `${study.title || ''} ${study.abstract || ''} ${fullPdfText.slice(0, 1800)}`;
  const checklist: FullTextChecklistItem[] = [];

  // 1. Topic — Does it directly address your review topic & Boolean keyword groups?
  const criteriaTerms = (criteria?.inclusion || [])
    .flatMap((c) => extractMeaningfulTerms(c))
    .slice(0, 20);
  const criteriaTermHits = criteriaTerms.filter(
    (t) => normalizedText.includes(t) || textStems.has(stemWord(t))
  );
  const topicPass = hasAnyInclusionKeywords
    ? booleanInclusionMet
    : isTitleTopicRelated || criteriaTermHits.length >= 2 || titleWords.length === 0;

  const booleanEvidencePass = hasBothGroups
    ? `Whole PDF (${fullPdfText.length.toLocaleString()} chars) satisfied Boolean (${booleanOperator}): Area 1 [${matchedGroupA.join(', ')}] & Area 2 [${matchedGroupB.join(', ')}]`
    : matchedInclusion.length > 0
    ? `Whole PDF (${fullPdfText.length.toLocaleString()} chars) addresses review topic via keyword(s): ${matchedInclusion.slice(0, 5).join(', ')}`
    : `Subject aligns with review research topic (${titleMatchedWords.slice(0, 4).join(', ') || 'protocol scope'})`;

  const booleanEvidenceFail = hasBothGroups && booleanOperator === 'AND'
    ? matchedGroupA.length > 0 && matchedGroupB.length === 0
      ? `Whole PDF matched Boolean Area 1 [${matchedGroupA.join(', ')}] but missed required Area 2 [${groupB.slice(0, 4).join(', ')}]`
      : matchedGroupB.length > 0 && matchedGroupA.length === 0
      ? `Whole PDF matched Boolean Area 2 [${matchedGroupB.join(', ')}] but missed required Area 1 [${groupA.slice(0, 4).join(', ')}]`
      : `Whole PDF matched neither Boolean Area 1 [${groupA.slice(0, 3).join(', ')}] nor Area 2 [${groupB.slice(0, 3).join(', ')}]`
    : `Whole PDF subject does not match inclusion keywords (${cleanInclusionKeywords.slice(0, 3).join(', ')})`;

  checklist.push({
    id: 'topic',
    criterion: hasBothGroups
      ? `1. Topic & Boolean Operators (Area 1 ${booleanOperator} Area 2)`
      : '1. Topic — Directly addresses review topic & research question',
    status: topicPass ? 'PASS' : 'FAIL',
    applicable: true,
    evidence: topicPass ? booleanEvidencePass : booleanEvidenceFail,
    codeOnFail: 'FT02',
  });

  // 2. Population / Participants — Who or what is studied? (Only enforced if specified/applicable)
  const popConfigured = Boolean(eligibilityConfig?.population?.trim());
  const popExclusionHit = matchedExclusion.find((k) =>
    /pediatric|paediatric|child|infant|neonat|murine|mice|mouse|rat|animal|in vitro|preclinical|cell line/i.test(k)
  );
  const popPass = popExclusionHit
    ? false
    : popConfigured
    ? hasFieldMatch(normalizedText, textStems, eligibilityConfig?.population)
    : true;

  checklist.push({
    id: 'population',
    criterion: '2. Population / Participants — Target participants (if applicable)',
    status: popPass ? 'PASS' : 'FAIL',
    applicable: popConfigured || Boolean(popExclusionHit),
    evidence: popExclusionHit
      ? `Excluded population term detected in full PDF: "${popExclusionHit}"`
      : !popConfigured
      ? 'Not restricted in review protocol (criterion optional for this review)'
      : popPass
      ? `Target population confirmed in full PDF (${eligibilityConfig?.population})`
      : `Full PDF does not match target population (${eligibilityConfig?.population})`,
    codeOnFail: 'FT01',
  });

  // 3. Concept / Phenomenon — Core concept, issue, intervention, experience, or factor
  const conceptConfigured = Boolean(
    eligibilityConfig?.interventionConcept?.trim() || hasAnyInclusionKeywords
  );
  const conceptPass = !conceptConfigured
    ? true
    : hasAnyInclusionKeywords
    ? booleanInclusionMet
    : hasFieldMatch(normalizedText, textStems, eligibilityConfig?.interventionConcept);

  checklist.push({
    id: 'concept',
    criterion: '3. Concept / Phenomenon — Intervention, issue, experience, or factor of interest',
    status: conceptPass ? 'PASS' : 'FAIL',
    applicable: conceptConfigured,
    evidence: !conceptConfigured
      ? 'No specific concept restriction defined; covered by Topic check'
      : conceptPass
      ? matchedInclusion.length > 0
        ? `Whole PDF covers Boolean concept terms (Area 1: ${matchedGroupA.join(', ') || '—'}; Area 2: ${matchedGroupB.join(', ') || '—'})`
        : `Whole PDF covers protocol concept (${eligibilityConfig?.interventionConcept})`
      : booleanEvidenceFail,
    codeOnFail: 'FT02',
  });

  // 4. Context / Setting — Where is the study conducted? (Only enforced if specified)
  const contextConfigured = Boolean(eligibilityConfig?.geographySetting?.trim());
  const contextPass = !contextConfigured
    ? true
    : hasFieldMatch(normalizedText, textStems, eligibilityConfig?.geographySetting);

  checklist.push({
    id: 'context',
    criterion: '4. Context / Setting — Study setting or geography (if specified)',
    status: contextPass ? 'PASS' : 'FAIL',
    applicable: contextConfigured,
    evidence: !contextConfigured
      ? 'No specific context/setting restriction specified in protocol'
      : contextPass
      ? `Eligible context/setting verified in full PDF (${eligibilityConfig?.geographySetting})`
      : `Full PDF setting falls outside protocol context (${eligibilityConfig?.geographySetting})`,
    codeOnFail: 'FT03',
  });

  // 5. Study Type — Original research, qualitative study, survey, experiment, etc.
  const designExcludedSignal = /\b(editorial|commentary|letter to the editor|study protocol|protocol only|opinion piece|retraction notice)\b/i.test(
    pdfHeadText
  );
  const allowedDesigns = (eligibilityConfig?.studyDesigns || []).filter(Boolean);
  const designsConfigured = allowedDesigns.length > 0;
  const designSynonymMatch = (d: string): boolean => {
    const dl = d.toLowerCase();
    if (doesTextMatchKeyword(normalizedText, textStems, d)) return true;
    if (/rct|randomized/i.test(dl) && /\b(randomi[sz]ed|rct|random allocation)\b/i.test(normalizedText)) return true;
    if (/cohort|longitudinal/i.test(dl) && /\b(cohort|longitudinal|prospective|retrospective|follow[- ]up)\b/i.test(normalizedText)) return true;
    if (/cross[- ]sectional|observational|survey/i.test(dl) && /\b(cross[- ]sectional|survey|questionnaire|observational)\b/i.test(normalizedText)) return true;
    if (/qualitative|mixed/i.test(dl) && /\b(qualitative|interview|focus group|thematic|mixed[- ]methods|ethnograph)\b/i.test(normalizedText)) return true;
    if (/quasi|experimental/i.test(dl) && /\b(quasi[- ]experimental|experiment|pre[- ]post|before[- ]and[- ]after|intervention study)\b/i.test(normalizedText)) return true;
    if (/case/i.test(dl) && /\b(case study|case series|case report)\b/i.test(normalizedText)) return true;
    if (/review/i.test(dl) && /\b(systematic review|scoping review|literature review|meta[- ]analysis)\b/i.test(normalizedText)) return true;
    return false;
  };
  const generalResearchCue =
    /\b(method|methods|methodology|participant|sample|survey|experiment|trial|cohort|qualitative|interview|observational|evaluation|analysis|study|empirical|data|results)\b/i.test(
      normalizedText
    );
  const designPass =
    !designExcludedSignal &&
    (!designsConfigured
      ? generalResearchCue
      : allowedDesigns.some(designSynonymMatch) || generalResearchCue);

  checklist.push({
    id: 'design',
    criterion: '5. Study Type — Eligible study design per protocol',
    status: designPass ? 'PASS' : 'FAIL',
    applicable: designsConfigured || designExcludedSignal,
    evidence: designExcludedSignal
      ? 'Header/abstract indicates non-eligible editorial, commentary, letter, or protocol-only report'
      : designPass
      ? designsConfigured
        ? `Study design in full PDF aligns with protocol (${allowedDesigns.slice(0, 3).join(', ')})`
        : 'Empirical / original study methodology verified across full PDF'
      : `Full PDF study design does not meet permitted designs (${allowedDesigns.join(', ')})`,
    codeOnFail: 'FT04',
  });

  // 6. Outcome / Findings — What results or information are reported?
  const outcomesConfigured = Boolean(eligibilityConfig?.outcomes?.trim());
  const hasEmpiricalFindings =
    /\b(results|findings|outcomes|conclusion|conclusions|discussion|effect|significant|score|rate|themes|analysis|data|percent|%)\b/i.test(
      normalizedText
    );
  const outcomePass = outcomesConfigured
    ? hasFieldMatch(normalizedText, textStems, eligibilityConfig?.outcomes) || hasEmpiricalFindings
    : hasEmpiricalFindings;

  checklist.push({
    id: 'outcomes',
    criterion: '6. Outcome / Findings — Results & information relevant to review objectives',
    status: outcomePass ? 'PASS' : 'FAIL',
    applicable: outcomesConfigured || !hasEmpiricalFindings,
    evidence: outcomePass
      ? outcomesConfigured
        ? `Full PDF reports findings relevant to target outcomes (${eligibilityConfig?.outcomes})`
        : 'Full PDF reports clear results/findings and conclusions relevant to review objectives'
      : `Full PDF lacks required outcome findings (${eligibilityConfig?.outcomes || 'no empirical results reported'})`,
    codeOnFail: 'FT06',
  });

  // 7. Publication Type — Research article, conference paper, review, editorial, etc.
  const pubTypesConfigured = Boolean(eligibilityConfig?.publicationTypes?.length);
  const pubIssueStrict = detectPublicationTypeIssues(pdfHeadText, eligibilityConfig?.publicationTypes);
  const pubPass = !pubIssueStrict.isExcludedPubType;

  checklist.push({
    id: 'pubtype',
    criterion: '7. Publication Type — Meets eligible publication type criteria',
    status: pubPass ? 'PASS' : 'FAIL',
    applicable: pubTypesConfigured || !pubPass,
    evidence: pubPass
      ? pubTypesConfigured
        ? `Publication type complies with protocol (${eligibilityConfig?.publicationTypes?.join(', ')})`
        : 'Eligible research publication format confirmed'
      : `Excluded publication type detected (${pubIssueStrict.detectedLabel})`,
    codeOnFail: 'FT05',
  });

  // 8. Date / Language — Publication year and language within specified limits
  const dateConfigured = Boolean(dateRange?.startYear || dateRange?.endYear);
  const langConfigured = Boolean(eligibilityConfig?.language?.trim());
  const dateLangPass = !isOutsideDateRange && !isLanguageMismatch;
  const dateLangCode = isOutsideDateRange ? 'FT07' : 'FT08';

  checklist.push({
    id: 'date_language',
    criterion: '8. Date / Language — Publication year and language within limits',
    status: dateLangPass ? 'PASS' : 'FAIL',
    applicable: dateConfigured || langConfigured,
    evidence: isOutsideDateRange
      ? `Publication year ${studyYear} falls outside protocol range (${dateRange?.startYear || 'any'}–${dateRange?.endYear || 'any'})`
      : isLanguageMismatch
      ? `Publication language falls outside permitted limit (${eligibilityConfig?.language})`
      : !dateConfigured && !langConfigured
      ? 'No date or language restriction specified in protocol'
      : `Year (${studyYear || 'N/A'}) and language comply with protocol limits`,
    codeOnFail: dateLangCode,
  });

  // 9. Explicit Protocol Exclusion Keywords / Duplicate Safeguard (FT10 / FT11)
  const nonPopExclusions = matchedExclusion.filter((k) => k !== popExclusionHit);
  if (study.isDuplicate || nonPopExclusions.length > 0) {
    checklist.push({
      id: 'exclusions',
      criterion: 'Protocol Exclusion Terms / Duplicate Check',
      status: 'FAIL',
      applicable: true,
      evidence: study.isDuplicate
        ? 'Duplicate publication / overlapping report'
        : `Whole PDF triggered protocol exclusion keyword(s): ${nonPopExclusions.join(', ')}`,
      codeOnFail: study.isDuplicate ? 'FT10' : 'FT11',
    });
  }

  // Apply fixed priority order: FT01 -> FT02 -> FT03 -> FT04 -> FT05 -> FT06 -> FT07 -> FT08 -> FT10 -> FT11
  const priorityOrder = ['FT01', 'FT02', 'FT03', 'FT04', 'FT05', 'FT06', 'FT07', 'FT08', 'FT10', 'FT11'];
  const failedItems = checklist.filter((c) => c.status === 'FAIL');

  if (failedItems.length > 0) {
    failedItems.sort(
      (a, b) =>
        priorityOrder.indexOf(a.codeOnFail || 'FT11') - priorityOrder.indexOf(b.codeOnFail || 'FT11')
    );
    const primaryFail = failedItems[0];
    const primaryCode = primaryFail.codeOnFail || 'FT11';
    const codeDef = STAGE2_EXCLUSION_CODES.find((c) => c.code === primaryCode);

    return {
      recommendation: 'EXCLUDE',
      decisionLabel: 'EXCLUDE',
      stage: 'fulltext',
      exclusionCode: primaryCode,
      confidence: 94,
      rationale: `Stage 2 (Whole-PDF Screen): Excluded (${primaryCode}: ${codeDef?.reason || 'Protocol criterion failed'}) — ${primaryFail.evidence}.`,
      satisfiedCriteria: checklist.filter((c) => c.status === 'PASS').map((c) => c.criterion),
      unmetCriteria: failedItems.map((f) => `${f.codeOnFail}: ${f.evidence}`),
      matchedInclusionKeywords: matchedInclusion,
      matchedExclusionKeywords: matchedExclusion,
      matchedGroupAKeywords: matchedGroupA,
      matchedGroupBKeywords: matchedGroupB,
      booleanOperatorUsed: booleanOperator,
      booleanConditionMet: booleanInclusionMet,
      checklist,
    };
  }

  const activePassedCount = checklist.filter((c) => c.applicable !== false && c.status === 'PASS').length;
  const inclusionReasons = [
    ...(hasBothGroups
      ? [`Satisfied Boolean Operators (Area 1: ${matchedGroupA.join(', ')} ${booleanOperator} Area 2: ${matchedGroupB.join(', ')})`]
      : matchedInclusion.length > 0
      ? [`Whole PDF matches inclusion keyword(s): ${matchedInclusion.join(', ')}`]
      : []),
    `Passed all ${activePassedCount} applicable full-text eligibility rules (ready for Structured Tables)`,
  ];

  return {
    recommendation: 'INCLUDE',
    decisionLabel: 'INCLUDE',
    stage: 'fulltext',
    confidence: matchedInclusion.length > 0 ? Math.min(99, 90 + matchedInclusion.length * 3) : 90,
    rationale: `Stage 2 (Whole-PDF Screen): Included — Screened full manuscript (${fullPdfText.length.toLocaleString()} chars); passed all ${activePassedCount} applicable protocol criteria. Ready for Structured Tables.`,
    satisfiedCriteria: checklist.filter((c) => c.status === 'PASS').map((c) => c.criterion),
    unmetCriteria: [],
    matchedInclusionKeywords: matchedInclusion,
    matchedExclusionKeywords: [],
    matchedGroupAKeywords: matchedGroupA,
    matchedGroupBKeywords: matchedGroupB,
    booleanOperatorUsed: booleanOperator,
    booleanConditionMet: hasAnyInclusionKeywords ? booleanInclusionMet : true,
    inclusionReasons,
    checklist,
  };
}

export function getExclusionReasonFromAi(ai: AiScreeningResult, isFullText: boolean = false): string {
  const prefix = isFullText && ai.exclusionCode ? `[${ai.exclusionCode}] ` : '';
  if (ai.exclusionCode) {
    const list = isFullText ? STAGE2_EXCLUSION_CODES : STAGE1_EXCLUSION_CODES;
    const def = list.find((item) => item.code === ai.exclusionCode);
    if (def) {
      const detail = ai.unmetCriteria?.[0]?.replace(new RegExp(`^${ai.exclusionCode}:\\s*`, 'i'), '');
      return detail ? `${prefix}${def.reason} — ${detail}` : `${prefix}${def.reason}`;
    }
  }
  if (ai.matchedExclusionKeywords && ai.matchedExclusionKeywords.length > 0) {
    return `${prefix}Matched exclusion keyword(s): ${ai.matchedExclusionKeywords.join(', ')}`;
  }
  if (ai.unmetCriteria && ai.unmetCriteria.length > 0) {
    return `${prefix}${ai.unmetCriteria[0].replace(/^\[?TA0[1-5]\]?[:\s-]*/i, '')}`;
  }
  return isFullText
    ? `${prefix}Full-text PDF failed mandatory eligibility criteria`
    : `${prefix}Title & abstract outside protocol inclusion scope`;
}

export function getBooleanHighlightKeywords(input: {
  inclusionKeywords?: string[];
  inclusionKeywordGroupA?: string[];
  inclusionKeywordGroupB?: string[];
  exclusionKeywords?: string[];
}): { inclusion: string[]; exclusion: string[] } {
  const { groupA, groupB, exclusion } = resolveBooleanKeywordGroups(input || {});
  return {
    inclusion: mergeInclusionKeywordGroups(groupA, groupB, input?.inclusionKeywords),
    exclusion,
  };
}

