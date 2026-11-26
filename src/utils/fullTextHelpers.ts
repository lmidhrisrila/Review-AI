import { Study } from '../types/review';
import { hasStudyPdfBytes } from './pdfBinaryCache';

/**
 * Determines whether a study actually has full-text PDF binary or retrieved manuscript text.
 */
export function hasStudyFullText(study: Study): boolean {
  if (hasStudyPdfBytes(study.id)) return true;
  if (study.fullTextPdfUrl && !study.fullTextPdfUrl.startsWith('blob:')) return true;
  if (
    (study.fullTextSourceType === 'manual_upload' || study.fullTextSourceType === 'journal_pdf') &&
    Boolean(study.fullTextFileName)
  ) {
    return true;
  }
  if (
    study.fullTextSourceType !== 'unavailable' &&
    study.fullTextContent &&
    study.fullTextContent.trim().length >= 60
  ) {
    return true;
  }
  return false;
}

export interface FullTextClassification {
  category: 'INCLUDED' | 'EXCLUDED_EXPLICIT' | 'EXCLUDED_UNAVAILABLE';
  reason: string;
}

/**
 * Classifies a Stage-1 INCLUDED study for Full-Text & PRISMA reconciliation:
 * - Explicitly excluded in Stage 2 -> EXCLUDED_EXPLICIT (counts in PRISMA "Excluded by full text")
 * - Full text not available / no PDF / FT09 / PENDING_UPLOAD -> EXCLUDED_UNAVAILABLE (counts in PRISMA "Excluded by full text" as "Full text not available")
 * - Full text available (uploaded/fetched/extracted) or explicitly included -> INCLUDED (counts in PRISMA "Studies included")
 */
export function classifyFullTextStudy(study: Study): FullTextClassification {
  if (study.fullTextStatus === 'EXCLUDED_FULLTEXT') {
    const rawReason =
      study.fullTextExclusionReason || study.fullTextExclusionCode || 'Protocol criterion failed';
    const isUnavailable =
      study.fullTextExclusionCode === 'FT09' ||
      /full\s*text.*(unavailable|not available|missing|cannot retrieve)/i.test(rawReason);
    return {
      category: isUnavailable ? 'EXCLUDED_UNAVAILABLE' : 'EXCLUDED_EXPLICIT',
      reason: isUnavailable ? 'Full text not available' : rawReason,
    };
  }

  const hasPdfOrText = hasStudyFullText(study);

  if (
    study.fullTextExclusionCode === 'FT09' ||
    study.fullTextAiScreening?.decisionLabel === 'AWAITING_INFO' ||
    study.fullTextSourceType === 'unavailable' ||
    (!hasPdfOrText && !study.fullTextInclusionReason && study.fullTextStatus !== 'EXTRACTED')
  ) {
    return {
      category: 'EXCLUDED_UNAVAILABLE',
      reason: 'Full text not available',
    };
  }

  if (
    study.fullTextStatus === 'READY_FOR_EXTRACTION' ||
    study.fullTextStatus === 'EXTRACTED' ||
    hasPdfOrText
  ) {
    return {
      category: 'INCLUDED',
      reason: study.fullTextInclusionReason || 'Included in synthesis',
    };
  }

  return {
    category: 'EXCLUDED_UNAVAILABLE',
    reason: 'Full text not available',
  };
}

/**
 * Extracts the first author's first (given) name from common academic citation strings.
 * Examples:
 * - "Zack, Travis; Dhaliwal, Gurpreet" -> "Travis"
 * - "Huang, Yiran; Tan, Xiao" -> "Yiran"
 * - "Travis Zack, Gurpreet Dhaliwal" -> "Travis"
 * - "John Smith" -> "John"
 */
export function extractAuthorFirstName(authors?: string): string {
  const raw = (authors || '').trim();
  if (!raw) return 'Author';

  // Isolate first author when separated by semicolon or " and " / "&"
  const firstSegment = raw
    .split(/;|\s+and\s+|\s*&\s*/i)[0]
    .replace(/\bet\s+al\.?/gi, '')
    .trim();

  if (!firstSegment) return 'Author';

  const cleanToken = (token: string) =>
    token.replace(/[^a-zA-Z0-9-]/g, '').trim();

  if (firstSegment.includes(',')) {
    const commaParts = firstSegment
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);

    if (commaParts.length >= 2) {
      const firstPartWords = commaParts[0].split(/\s+/).filter(Boolean);
      const secondPartWords = commaParts[1].split(/\s+/).filter(Boolean);

      // "Last, First" (e.g. "Zack, Travis" or "Van Der Berg, Anna")
      if (firstPartWords.length === 1 || secondPartWords.length === 1) {
        const candidate = cleanToken(secondPartWords[0] || '');
        if (candidate) return candidate;
      }

      // If second part starts with a given name followed by initials (e.g. "Zack, Travis A.")
      if (
        secondPartWords.length === 2 &&
        /^[A-Za-z]\.?$/.test(secondPartWords[1])
      ) {
        const candidate = cleanToken(secondPartWords[0] || '');
        if (candidate) return candidate;
      }

      // Otherwise comma separates multiple "First Last, First2 Last2" authors
      const candidate = cleanToken(firstPartWords[0] || '');
      if (candidate) return candidate;
    }
  }

  // Space-separated "First Last" (or fallback single token)
  const words = firstSegment.split(/\s+/).filter(Boolean);
  const candidate = cleanToken(words[0] || '');
  return candidate || 'Author';
}

/**
 * Formats a PDF filename using the first three words of the title and the author's first name.
 * Example: "Transitional_Care_Model_Travis.pdf"
 */
export function formatStudyPdfFilename(study: Study, usedNames?: Set<string>): string {
  const titleWords = (study.title || 'Untitled_Study')
    .replace(/['’`]/g, '')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    .filter(Boolean);

  const firstThreeWords = titleWords.length > 0 ? titleWords.join('_') : 'Untitled_Study';
  const authorFirst = extractAuthorFirstName(study.authors);

  const rawBase = `${firstThreeWords}_${authorFirst}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');

  const base = rawBase || 'Study_Author';

  if (!usedNames) {
    return `${base}.pdf`;
  }

  let candidate = `${base}.pdf`;
  let counter = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${base}_${counter}.pdf`;
    counter += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}
