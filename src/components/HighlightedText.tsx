import React, { useMemo } from 'react';
import { getKeywordHighlightVariants } from '../utils/keywordMatcher';

interface HighlightedTextProps {
  text: string;
  inclusionKeywords?: string[];
  exclusionKeywords?: string[];
  highlightKeywords?: string[];
  searchQuery?: string;
  enabled?: boolean;
}

const SEARCH_STOP_WORDS = new Set([
  'and', 'or', 'not', 'the', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'in', 'of', 'on', 'to', 'a', 'an',
]);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function expandHighlightTerms(keywords: string[] = []): string[] {
  const out: string[] = [];
  for (const raw of keywords) {
    const cleaned = (raw || '').replace(/[()]/g, ' ').trim();
    if (!cleaned) continue;
    const segments = /\s+(?:AND|OR|NOT)\s+|^NOT\s+/i.test(cleaned)
      ? cleaned.split(/\s+(?:AND|OR|NOT)\s+|^NOT\s+/i)
      : [cleaned];
    for (const seg of segments) {
      const t = seg.replace(/^["']+|["']+$/g, '').trim();
      if (!t) continue;
      for (const variant of getKeywordHighlightVariants(t)) {
        if (variant.trim()) out.push(variant.trim());
      }
    }
  }
  return Array.from(new Set(out));
}

function buildWordCorePattern(word: string): string {
  const clean = word.trim();
  if (!clean) return '';

  if (clean.endsWith('*') && clean.length >= 3) {
    const stem = escapeRegExp(clean.slice(0, -1).trim());
    return stem ? `${stem}[a-z0-9-]*` : '';
  }

  const escaped = escapeRegExp(clean);
  if (clean.length < 4 || !/[a-z]$/i.test(clean)) {
    return escaped;
  }

  const lower = clean.toLowerCase();
  if (lower.endsWith('ies') && clean.length >= 5) {
    const stem = escapeRegExp(clean.slice(0, -3));
    return `${stem}(?:y|ies|ied)`;
  }
  if (lower.endsWith('y') && clean.length >= 4 && !/[aeiou]y$/i.test(lower)) {
    const stem = escapeRegExp(clean.slice(0, -1));
    return `${stem}(?:y|ies|ied)`;
  }
  if (lower.endsWith('e') && clean.length >= 4) {
    const stem = escapeRegExp(clean.slice(0, -1));
    return `${stem}(?:e|es|ed|ing)`;
  }
  if (lower.endsWith('s') && clean.length >= 4 && !/(ss|us|is)$/i.test(lower)) {
    const singular = escapeRegExp(clean.slice(0, -1));
    return `${singular}(?:s|es|ed|ing)?`;
  }
  return `${escaped}(?:s|es|ed|ing|ization|isation)?`;
}

function wrapWithSafeBoundaries(pattern: string, rawTerm: string): string {
  const trimmed = rawTerm.trim();
  const left = /^[a-z0-9]/i.test(trimmed) ? '\\b' : '';
  const right = /[a-z0-9]$/i.test(trimmed) ? '\\b' : '';
  return `${left}${pattern}${right}`;
}

function buildKeywordPattern(rawKeyword: string): string | null {
  const kw = (rawKeyword || '').replace(/^["']+|["']+$/g, '').trim();
  if (!kw) return null;

  if (kw.endsWith('*') && kw.length >= 3 && !/[\s\-_/]/.test(kw)) {
    const stem = escapeRegExp(kw.slice(0, -1).trim());
    return stem ? `\\b${stem}[a-z0-9-]*\\b` : null;
  }

  // Split on spaces, hyphens, underscores, or slashes so "post-discharge" & "post discharge" both highlight
  if (/[\s\-_/]+/.test(kw)) {
    const parts = kw
      .split(/[\s\-_/]+/)
      .filter(Boolean)
      .map((p) => buildWordCorePattern(p))
      .filter(Boolean);
    if (parts.length === 0) return null;
    return wrapWithSafeBoundaries(parts.join('[\\s\\-_/]+'), kw);
  }

  const core = buildWordCorePattern(kw);
  return core ? wrapWithSafeBoundaries(core, kw) : null;
}

function buildUserSearchPattern(rawTerm: string): string | null {
  const clean = (rawTerm || '').replace(/^["']+|["']+$/g, '').trim();
  if (!clean) return null;
  if (clean.endsWith('*') && clean.length >= 3) {
    const stem = escapeRegExp(clean.slice(0, -1).trim());
    return stem ? `${stem}[a-z0-9-]*` : null;
  }
  if (/[\s\-_/]+/.test(clean)) {
    const parts = clean
      .split(/[\s\-_/]+/)
      .filter(Boolean)
      .map((p) => (p.length >= 4 && /^[a-z]+$/i.test(p) ? buildWordCorePattern(p) : escapeRegExp(p)))
      .filter(Boolean);
    if (parts.length === 0) return null;
    return parts.join('[\\s\\-_/]+');
  }
  if (clean.length >= 4 && /^[a-z]+$/i.test(clean)) {
    return buildWordCorePattern(clean);
  }
  return escapeRegExp(clean);
}

export function parseSearchTerms(searchQuery: string = ''): string[] {
  const trimmed = searchQuery.trim();
  if (!trimmed) return [];

  const rawChunks = trimmed
    .replace(/[()]/g, ' ')
    .split(/[,;\n]+/)
    .flatMap((chunk) =>
      /\s+(?:AND|OR|NOT)\s+|^NOT\s+/i.test(chunk)
        ? chunk.split(/\s+(?:AND|OR|NOT)\s+|^NOT\s+/i)
        : [chunk]
    )
    .map((s) => s.replace(/^["']+|["']+$/g, '').trim())
    .filter((s) => s.length >= 1);

  const terms = new Set<string>();
  for (const chunk of rawChunks) {
    terms.add(chunk);
    // Also support highlighting individual non-stop words if user typed space-separated terms without commas
    if (/\s+/.test(chunk)) {
      for (const tok of chunk.split(/\s+/)) {
        const cleanTok = tok.trim();
        if (cleanTok.length >= 2 && !SEARCH_STOP_WORDS.has(cleanTok.toLowerCase())) {
          terms.add(cleanTok);
        }
      }
    }
  }

  return Array.from(terms);
}

export interface KeywordMatcherResult {
  regex: RegExp | null;
  classifyMatch: (segment: string) => 'inclusion' | 'exclusion' | 'search' | 'none';
}

export function buildKeywordMatcher(
  inclusionKeywords: string[] = [],
  exclusionKeywords: string[] = [],
  searchQuery: string = '',
  enabled: boolean = true,
  highlightKeywords: string[] = []
): KeywordMatcherResult {
  const combinedSearchRaw = Array.from(
    new Set([
      ...parseSearchTerms(searchQuery),
      ...expandHighlightTerms(highlightKeywords),
    ])
  );

  const searchEntries = combinedSearchRaw
    .map((term) => ({
      raw: term,
      pattern: buildUserSearchPattern(term),
      type: 'search' as const,
    }))
    .filter((e): e is { raw: string; pattern: string; type: 'search' } => Boolean(e.pattern));

  const incEntries = enabled
    ? expandHighlightTerms(inclusionKeywords)
        .map((k) => ({ raw: k, pattern: buildKeywordPattern(k), type: 'inclusion' as const }))
        .filter((e): e is { raw: string; pattern: string; type: 'inclusion' } => Boolean(e.pattern))
    : [];

  const excEntries = enabled
    ? expandHighlightTerms(exclusionKeywords)
        .map((k) => ({ raw: k, pattern: buildKeywordPattern(k), type: 'exclusion' as const }))
        .filter((e): e is { raw: string; pattern: string; type: 'exclusion' } => Boolean(e.pattern))
    : [];

  // Sort longest raw term first so multi-word phrases & explicit text searches match cleanly
  const allEntries = [...searchEntries, ...excEntries, ...incEntries].sort(
    (a, b) => b.raw.length - a.raw.length
  );

  if (allEntries.length === 0) {
    return { regex: null, classifyMatch: () => 'none' };
  }

  const combinedPattern = `(${allEntries.map((e) => e.pattern).join('|')})`;
  let compiled: RegExp | null = null;
  try {
    compiled = new RegExp(combinedPattern, 'gi');
  } catch {
    return { regex: null, classifyMatch: () => 'none' };
  }

  const compiledMatchers = allEntries.map((e) => ({
    type: e.type,
    re: new RegExp(`^${e.pattern}$`, 'i'),
  }));

  const classify = (segment: string): 'inclusion' | 'exclusion' | 'search' | 'none' => {
    for (let i = 0; i < compiledMatchers.length; i++) {
      if (compiledMatchers[i].re.test(segment)) {
        return compiledMatchers[i].type;
      }
    }
    return 'none';
  };

  return { regex: compiled, classifyMatch: classify };
}

export function countTextSearchMatches(text: string, searchQuery: string): number {
  if (!text || !searchQuery.trim()) return 0;
  const terms = parseSearchTerms(searchQuery);
  if (terms.length === 0) return 0;
  const sorted = [...terms].sort((a, b) => b.length - a.length);
  try {
    const patterns = sorted
      .map((t) => buildUserSearchPattern(t))
      .filter((p): p is string => Boolean(p));
    if (patterns.length === 0) return 0;
    const rx = new RegExp(`(${patterns.join('|')})`, 'gi');
    const matches = text.match(rx);
    return matches ? matches.length : 0;
  } catch {
    return 0;
  }
}

export function countAllKeywordMatches(
  text: string,
  inclusionKeywords: string[] = [],
  exclusionKeywords: string[] = [],
  searchQuery: string = '',
  enabled: boolean = true
): number {
  if (!text) return 0;
  const { regex } = buildKeywordMatcher(inclusionKeywords, exclusionKeywords, searchQuery, enabled);
  if (!regex) return 0;
  const matches = text.match(regex);
  return matches ? matches.length : 0;
}

export const HighlightedText: React.FC<HighlightedTextProps> = ({
  text,
  inclusionKeywords = [],
  exclusionKeywords = [],
  highlightKeywords = [],
  searchQuery = '',
  enabled = true,
}) => {
  const { regex, classifyMatch } = useMemo(
    () => buildKeywordMatcher(inclusionKeywords, exclusionKeywords, searchQuery, enabled, highlightKeywords),
    [inclusionKeywords, exclusionKeywords, searchQuery, enabled, highlightKeywords]
  );

  if (!text) return null;
  if (!regex) return <>{text}</>;

  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        const kind = idx % 2 === 1 ? classifyMatch(part) : 'none';
        if (kind === 'search') {
          return (
            <mark
              key={idx}
              className="bg-yellow-300 text-slate-950 font-semibold px-0.5 rounded-sm ring-1 ring-yellow-400/80"
              title="Search Keyword Highlight"
            >
              {part}
            </mark>
          );
        }
        if (kind === 'inclusion') {
          return (
            <mark
              key={idx}
              className="bg-yellow-300 text-slate-950 font-semibold px-0.5 rounded-sm"
              title="Matched Protocol Inclusion Keyword"
            >
              {part}
            </mark>
          );
        }
        if (kind === 'exclusion') {
          return (
            <mark
              key={idx}
              className="bg-yellow-200 text-rose-950 font-semibold px-0.5 rounded-sm underline decoration-rose-500 decoration-2"
              title="Matched Protocol Exclusion Keyword"
            >
              {part}
            </mark>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};
