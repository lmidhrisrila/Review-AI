import { ReviewProject, Study } from '../types/review';

export interface DuplicatePair {
  id: string;
  original: Study;
  duplicate: Study;
  similarity: number;
  matchBasis: 'DOI Match' | 'PMID Match' | 'Title Similarity';
  sharedFields: string[];
}

export interface ProjectDedupStats {
  detectedPairs: DuplicatePair[];
  detectedDuplicateCount: number;
  removedDuplicateCount: number;
  totalDeduplicationCount: number;
  uniqueCount: number;
  preDedupTotal: number;
  uniqueStudies: Study[];
  duplicateIdSet: Set<string>;
}

interface PrecomputedStudy {
  study: Study;
  cleanTitle: string;
  doiLower: string;
  pmidTrim: string;
  journalLower: string;
  firstAuthorLower: string;
  tokens: string[];
  tokenSet: Set<string>;
}

const pairCache = new WeakMap<Study[], Map<number, DuplicatePair[]>>();

function extractTokens(rawTitle: string): string[] {
  const words = rawTitle
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/);
  const seen = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.length >= 3 || /^\d+$/.test(w)) {
      seen.add(w);
    }
  }
  return Array.from(seen);
}

function precomputeStudy(study: Study): PrecomputedStudy {
  const rawTitle = (study.title || '').toLowerCase().trim();
  const cleanTitle = rawTitle.replace(/[^a-z0-9]/g, '');
  const tokens = rawTitle ? extractTokens(rawTitle) : [];
  const tokenSet = new Set(tokens);
  const authors = study.authors || '';
  const commaIdx = authors.indexOf(',');
  const firstAuthorLower = (commaIdx >= 0 ? authors.slice(0, commaIdx) : authors).trim().toLowerCase();

  return {
    study,
    cleanTitle,
    doiLower: (study.doi || '').trim().toLowerCase(),
    pmidTrim: (study.pmid || '').trim(),
    journalLower: (study.journal || '').trim().toLowerCase(),
    firstAuthorLower,
    tokens,
    tokenSet,
  };
}

function computeFastSimilarity(a: PrecomputedStudy, b: PrecomputedStudy): number {
  if (!a.cleanTitle || !b.cleanTitle) return 0;
  if (a.cleanTitle === b.cleanTitle) return 100;
  if (
    a.cleanTitle.length > 15 &&
    b.cleanTitle.length > 15 &&
    (a.cleanTitle.includes(b.cleanTitle) || b.cleanTitle.includes(a.cleanTitle))
  ) {
    return 92;
  }

  const sizeA = a.tokenSet.size;
  const sizeB = b.tokenSet.size;
  if (sizeA === 0 || sizeB === 0) return 0;

  let intersection = 0;
  if (sizeA <= sizeB) {
    a.tokenSet.forEach((t) => {
      if (b.tokenSet.has(t)) intersection++;
    });
  } else {
    b.tokenSet.forEach((t) => {
      if (a.tokenSet.has(t)) intersection++;
    });
  }

  const union = sizeA + sizeB - intersection;
  return union === 0 ? 0 : Math.round((intersection / union) * 100);
}

function buildSharedFields(a: PrecomputedStudy, b: PrecomputedStudy, primaryLabel: string): string[] {
  const sharedFields: string[] = [primaryLabel];
  if (a.study.year && b.study.year && a.study.year === b.study.year) {
    sharedFields.push('Year');
  }
  if (a.journalLower && b.journalLower && a.journalLower === b.journalLower) {
    sharedFields.push('Journal');
  }
  if (a.firstAuthorLower && b.firstAuthorLower && a.firstAuthorLower === b.firstAuthorLower) {
    sharedFields.push('First Author');
  }
  return sharedFields;
}

export function getTitleSimilarity(s1: string, s2: string): number {
  const raw1 = (s1 || '').toLowerCase().trim();
  const raw2 = (s2 || '').toLowerCase().trim();
  if (!raw1 || !raw2) return 0;

  const clean1 = raw1.replace(/[^a-z0-9]/g, '');
  const clean2 = raw2.replace(/[^a-z0-9]/g, '');
  if (!clean1 || !clean2) return 0;
  if (clean1 === clean2) return 100;
  if (clean1.length > 15 && clean2.length > 15 && (clean1.includes(clean2) || clean2.includes(clean1))) {
    return 92;
  }

  const tokens1 = new Set(extractTokens(raw1));
  const tokens2 = new Set(extractTokens(raw2));
  if (tokens1.size === 0 || tokens2.size === 0) return 0;

  let intersection = 0;
  tokens1.forEach((t) => {
    if (tokens2.has(t)) intersection++;
  });
  const union = tokens1.size + tokens2.size - intersection;
  return union === 0 ? 0 : Math.round((intersection / union) * 100);
}

export function detectDuplicatePairs(studies: Study[], threshold: number = 85): DuplicatePair[] {
  const list = studies || [];
  if (list.length < 2) return [];

  let byThreshold = pairCache.get(list);
  if (byThreshold) {
    const cached = byThreshold.get(threshold);
    if (cached) return cached;
  } else {
    byThreshold = new Map();
    pairCache.set(list, byThreshold);
  }

  const n = list.length;
  const pre: PrecomputedStudy[] = new Array(n);
  for (let i = 0; i < n; i++) {
    pre[i] = precomputeStudy(list[i]);
  }

  const pairs: DuplicatePair[] = [];
  const isMatchedDup = new Uint8Array(n);

  // Pass 1: O(N) Exact DOI, PMID, and Normalized Title matches
  const firstByDoi = new Map<string, number>();
  const firstByPmid = new Map<string, number>();
  const firstByTitle = new Map<string, number>();

  for (let i = 0; i < n; i++) {
    const item = pre[i];

    if (item.doiLower) {
      const origIdx = firstByDoi.get(item.doiLower);
      if (origIdx !== undefined) {
        isMatchedDup[i] = 1;
        pairs.push({
          id: `${pre[origIdx].study.id}__${item.study.id}`,
          original: pre[origIdx].study,
          duplicate: item.study,
          similarity: 100,
          matchBasis: 'DOI Match',
          sharedFields: buildSharedFields(pre[origIdx], item, 'DOI'),
        });
        continue;
      }
      firstByDoi.set(item.doiLower, i);
    }

    if (item.pmidTrim) {
      const origIdx = firstByPmid.get(item.pmidTrim);
      if (origIdx !== undefined) {
        isMatchedDup[i] = 1;
        pairs.push({
          id: `${pre[origIdx].study.id}__${item.study.id}`,
          original: pre[origIdx].study,
          duplicate: item.study,
          similarity: 100,
          matchBasis: 'PMID Match',
          sharedFields: buildSharedFields(pre[origIdx], item, 'PMID'),
        });
        continue;
      }
      firstByPmid.set(item.pmidTrim, i);
    }

    if (item.cleanTitle) {
      const origIdx = firstByTitle.get(item.cleanTitle);
      if (origIdx !== undefined) {
        isMatchedDup[i] = 1;
        pairs.push({
          id: `${pre[origIdx].study.id}__${item.study.id}`,
          original: pre[origIdx].study,
          duplicate: item.study,
          similarity: 100,
          matchBasis: 'Title Similarity',
          sharedFields: buildSharedFields(pre[origIdx], item, 'Title (100%)'),
        });
        continue;
      }
      firstByTitle.set(item.cleanTitle, i);
    }
  }

  // Pass 2: Inverted Token Index with Prefix Filtering for Fuzzy Title Similarity
  if (threshold < 100) {
    const tRatio = threshold / 100;
    const tokenFreq = new Map<string, number>();

    for (let i = 0; i < n; i++) {
      if (isMatchedDup[i]) continue;
      const tokens = pre[i].tokens;
      for (let k = 0; k < tokens.length; k++) {
        const tok = tokens[k];
        tokenFreq.set(tok, (tokenFreq.get(tok) || 0) + 1);
      }
    }

    // Build posting lists using only the prefix (rarest) tokens + longest token (for substring matches)
    const postings = new Map<string, number[]>();
    const prefixTokensByStudy: string[][] = new Array(n);
    const maxBucketCap = 200; // Guard against ultra-generic single-token spikes on massive imports

    for (let i = 0; i < n; i++) {
      if (isMatchedDup[i]) continue;
      const tokens = pre[i].tokens;
      if (tokens.length === 0) continue;

      const sortedByRarity = [...tokens].sort(
        (a, b) => (tokenFreq.get(a) || 0) - (tokenFreq.get(b) || 0)
      );
      const minRequired = Math.max(1, Math.ceil(tRatio * tokens.length));
      const prefixLen = Math.min(tokens.length, tokens.length - minRequired + 2);

      // Also track longest token so substring containment (`clean1.includes(clean2)`) always shares an anchor
      let longestTok = sortedByRarity[0];
      for (let k = 1; k < tokens.length; k++) {
        if (tokens[k].length > longestTok.length) longestTok = tokens[k];
      }

      const indexTokens = new Set<string>(sortedByRarity.slice(0, prefixLen));
      indexTokens.add(longestTok);
      const prefixList = Array.from(indexTokens);
      prefixTokensByStudy[i] = prefixList;

      for (let pIdx = 0; pIdx < prefixList.length; pIdx++) {
        const tok = prefixList[pIdx];
        let bucket = postings.get(tok);
        if (!bucket) {
          bucket = [i];
          postings.set(tok, bucket);
        } else if (bucket.length < maxBucketCap) {
          bucket.push(i);
        }
      }
    }

    const checkedCandidates = new Set<number>();

    for (let i = 0; i < n; i++) {
      if (isMatchedDup[i]) continue;
      const itemA = pre[i];
      const queryTokens = prefixTokensByStudy[i];
      if (!queryTokens || queryTokens.length === 0) continue;

      checkedCandidates.clear();
      for (let k = 0; k < queryTokens.length; k++) {
        const bucket = postings.get(queryTokens[k]);
        if (!bucket) continue;
        for (let b = 0; b < bucket.length; b++) {
          const j = bucket[b];
          if (j > i && !isMatchedDup[j]) {
            checkedCandidates.add(j);
          }
        }
      }

      if (checkedCandidates.size === 0) continue;

      // Evaluate candidates in ascending index order so earliest primary wins deterministically
      const sortedCandidates = Array.from(checkedCandidates).sort((a, b) => a - b);
      for (let c = 0; c < sortedCandidates.length; c++) {
        const j = sortedCandidates[c];
        if (isMatchedDup[j]) continue;

        const itemB = pre[j];
        const minLen = Math.min(itemA.tokenSet.size, itemB.tokenSet.size);
        const maxLen = Math.max(itemA.tokenSet.size, itemB.tokenSet.size);

        // Fast mathematical upper-bound prune before similarity check
        const canContain =
          itemA.cleanTitle.length > 15 &&
          itemB.cleanTitle.length > 15 &&
          (itemA.cleanTitle.includes(itemB.cleanTitle) || itemB.cleanTitle.includes(itemA.cleanTitle));

        if (!canContain && maxLen > 0 && minLen / maxLen < tRatio) {
          continue;
        }

        const sim = computeFastSimilarity(itemA, itemB);
        if (sim >= threshold) {
          isMatchedDup[j] = 1;
          pairs.push({
            id: `${itemA.study.id}__${itemB.study.id}`,
            original: itemA.study,
            duplicate: itemB.study,
            similarity: sim,
            matchBasis: 'Title Similarity',
            sharedFields: buildSharedFields(itemA, itemB, `Title (${sim}%)`),
          });
        }
      }
    }
  }

  byThreshold.set(threshold, pairs);
  return pairs;
}

export function getProjectDedupStats(project?: ReviewProject | null, threshold: number = 85): ProjectDedupStats {
  const studies = project?.studies || [];
  const rawPairs = detectDuplicatePairs(studies, threshold);
  const ignoredArr = project?.ignoredDuplicatePairIds || [];
  const ignoredSet = ignoredArr.length > 0 ? new Set(ignoredArr) : null;
  const detectedPairs = ignoredSet ? rawPairs.filter((p) => !ignoredSet.has(p.id)) : rawPairs;

  const dupIdSet = new Set<string>();
  for (let i = 0; i < detectedPairs.length; i++) {
    dupIdSet.add(detectedPairs[i].duplicate.id);
  }
  for (let i = 0; i < studies.length; i++) {
    if (studies[i].isDuplicate) {
      dupIdSet.add(studies[i].id);
    }
  }

  const uniqueStudies = dupIdSet.size === 0 ? studies : studies.filter((s) => !dupIdSet.has(s.id));
  const detectedDuplicateCount = dupIdSet.size;
  const removedDuplicateCount = project?.dedupRemovedCount || 0;
  const totalDeduplicationCount = detectedDuplicateCount + removedDuplicateCount;
  const uniqueCount = uniqueStudies.length;
  const preDedupTotal = studies.length + removedDuplicateCount;

  return {
    detectedPairs,
    detectedDuplicateCount,
    removedDuplicateCount,
    totalDeduplicationCount,
    uniqueCount,
    preDedupTotal,
    uniqueStudies,
    duplicateIdSet: dupIdSet,
  };
}

export function getUniqueStudies(project?: ReviewProject | null, threshold: number = 85): Study[] {
  return getProjectDedupStats(project, threshold).uniqueStudies;
}
