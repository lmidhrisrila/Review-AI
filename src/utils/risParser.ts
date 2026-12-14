import * as XLSX from 'xlsx';
import { Study } from '../types/review';

export function isMedlineNbibContent(content: string): boolean {
  const sample = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .slice(0, 16000);

  // RIS files use TY  - and/or ER  - record delimiters; never misroute RIS to NBIB
  if (/^TY\s*-/m.test(sample) || /^ER\s*-/m.test(sample)) {
    return false;
  }

  return /^PMID\s*[-:]/m.test(sample) || /^(?:FAU|OWN|STAT|DCOM|LR)\s*-/m.test(sample);
}

function cleanExtractedDoi(raw?: string): string {
  if (!raw) return '';
  let clean = raw.trim();
  clean = clean
    .replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '')
    .replace(/[\s.,;>)\]]+$/, '')
    .trim();
  const match = clean.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/i);
  return match ? match[1].replace(/[.,;>)\]]+$/, '') : '';
}

export function parseRisFormat(content: string, defaultSource: string = 'RIS Import'): Study[] {
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const hasErMarkers = /^\s*ER\s*-/m.test(normalized);
  const rawBlocks = hasErMarkers
    ? normalized.split(/^\s*ER\s*-[^\n]*(?:\n|$)/m)
    : normalized.split(/(?=^\s*TY\s*-)/m);

  // Safeguard: if any chunk still contains multiple TY  - headers (e.g., missing ER  -), split on TY  -
  const records: string[] = [];
  for (let i = 0; i < rawBlocks.length; i++) {
    const block = rawBlocks[i].trim();
    if (!block) continue;
    const tyMatches = block.match(/^\s*TY\s*-/gm);
    if (tyMatches && tyMatches.length > 1) {
      const subBlocks = block.split(/(?=^\s*TY\s*-)/m);
      for (let j = 0; j < subBlocks.length; j++) {
        const sub = subBlocks[j].trim();
        if (sub) records.push(sub);
      }
    } else {
      records.push(block);
    }
  }

  const studies: Study[] = [];
  const baseTs = Date.now();
  const isGenericDefault = /^(RIS Citation|Imported Citation|RIS Import)$/i.test(defaultSource.trim());

  for (let idx = 0; idx < records.length; idx++) {
    const rec = records[idx];
    let ti = '';
    let t1 = '';
    let st = '';
    let bt = '';
    const authors: string[] = [];
    let pyYear: number | null = null;
    let y1Year: number | null = null;
    let jf = '';
    let jo = '';
    let t2 = '';
    let ja = '';
    let j2 = '';
    let ab = '';
    let n2 = '';
    let doi = '';
    let pmid = '';
    let dbTag = '';
    let ur = '';
    let n1 = '';
    let currentTag = '';

    const lines = rec.split('\n');
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      // Standard RIS tag line: 2 uppercase alphanumeric chars, whitespace, hyphen, optional value
      // (Also supports known zero-space tags like TY- JOUR while never matching hyphenated words like "30-day")
      const match =
        line.match(/^\s*([A-Z0-9]{2})(?:\s{2,}-\s*(.*)|\s+-(?:\s+(.*)|\s*))$/) ||
        line.match(
          /^\s*(TY|TI|T1|ST|BT|AU|A1|PY|Y1|DA|JF|JO|JA|J2|T2|AB|N2|DO|DB|DP|UR|N1|PM|L3|M3|KW|SN|VL|IS|SP|EP)-\s*(.*)$/
        );
      if (match) {
        const tag = match[1];
        const val = (match[2] ?? match[3] ?? '').trim();
        currentTag = tag;

        if (tag === 'TI') {
          ti = ti ? `${ti} ${val}` : val;
        } else if (tag === 'T1') {
          t1 = t1 ? `${t1} ${val}` : val;
        } else if (tag === 'ST') {
          st = st ? `${st} ${val}` : val;
        } else if (tag === 'BT') {
          bt = bt ? `${bt} ${val}` : val;
        } else if (tag === 'AU' || tag === 'A1') {
          if (val) authors.push(val);
        } else if (tag === 'PY') {
          const yMatch = val.match(/\b(18\d{2}|19\d{2}|20\d{2}|2100)\b/);
          if (yMatch) pyYear = parseInt(yMatch[1], 10);
        } else if ((tag === 'Y1' || tag === 'DA') && y1Year === null) {
          const yMatch = val.match(/\b(18\d{2}|19\d{2}|20\d{2}|2100)\b/);
          if (yMatch) y1Year = parseInt(yMatch[1], 10);
        } else if (tag === 'JF') {
          jf = jf ? `${jf} ${val}` : val;
        } else if (tag === 'JO') {
          jo = jo ? `${jo} ${val}` : val;
        } else if (tag === 'T2') {
          t2 = t2 ? `${t2} ${val}` : val;
        } else if (tag === 'JA') {
          ja = ja ? `${ja} ${val}` : val;
        } else if (tag === 'J2') {
          j2 = j2 ? `${j2} ${val}` : val;
        } else if (tag === 'AB') {
          ab = ab ? `${ab} ${val}` : val;
        } else if (tag === 'N2') {
          n2 = n2 ? `${n2} ${val}` : val;
        } else if (tag === 'DO') {
          if (!doi && val) {
            doi = cleanExtractedDoi(val) || val;
          }
        } else if (tag === 'PM') {
          const pmMatch = val.match(/\b(\d{4,12})\b/);
          if (pmMatch) pmid = pmMatch[1];
        } else if ((tag === 'DB' || tag === 'DP') && val && !dbTag) {
          dbTag = val;
        } else if (tag === 'UR' && val) {
          ur = ur ? `${ur} ${val}` : val;
          if (!doi && /doi\.org|10\.\d{4,9}\//i.test(val)) {
            doi = cleanExtractedDoi(val);
          }
        } else if ((tag === 'L3' || tag === 'M3') && val && !doi) {
          doi = cleanExtractedDoi(val);
        } else if (tag === 'N1' && val) {
          n1 = n1 ? `${n1} ${val}` : val;
          if (!pmid) {
            const pmNote = val.match(/PubMed\s*ID\s*:\s*(\d{4,12})/i);
            if (pmNote) pmid = pmNote[1];
          }
          if (!doi) {
            const doiNote = val.match(/\bdoi\s*:\s*(10\.\d{4,9}\/[^\s;]+)/i);
            if (doiNote) doi = cleanExtractedDoi(doiNote[1]);
          }
        }
      } else if (currentTag) {
        const continuation = line.trim();
        if (!continuation) continue;
        if (currentTag === 'TI') ti = `${ti} ${continuation}`.trim();
        else if (currentTag === 'T1') t1 = `${t1} ${continuation}`.trim();
        else if (currentTag === 'ST') st = `${st} ${continuation}`.trim();
        else if (currentTag === 'BT') bt = `${bt} ${continuation}`.trim();
        else if (currentTag === 'AB') ab = `${ab} ${continuation}`.trim();
        else if (currentTag === 'N2') n2 = `${n2} ${continuation}`.trim();
        else if (currentTag === 'JF') jf = `${jf} ${continuation}`.trim();
        else if (currentTag === 'JO') jo = `${jo} ${continuation}`.trim();
        else if (currentTag === 'T2') t2 = `${t2} ${continuation}`.trim();
        else if (currentTag === 'JA') ja = `${ja} ${continuation}`.trim();
        else if (currentTag === 'J2') j2 = `${j2} ${continuation}`.trim();
        else if (currentTag === 'N1') {
          n1 = `${n1} ${continuation}`.trim();
          if (!pmid) {
            const pmNote = continuation.match(/PubMed\s*ID\s*:\s*(\d{4,12})/i);
            if (pmNote) pmid = pmNote[1];
          }
        }
      }
    }

    const title = (ti || t1 || st || bt).trim();
    const abstract = (ab || n2).trim();
    const journal = (jf || jo || t2 || ja || j2).trim();
    const year = pyYear || y1Year || 2024;

    if (!dbTag && isGenericDefault) {
      if (
        /scopus\.com/i.test(ur) ||
        /\bSource:\s*Scopus\b/i.test(n1) ||
        (/\bExport Date:/i.test(n1) && /\bCited By:/i.test(n1))
      ) {
        dbTag = 'Scopus';
      }
    }

    if (title || abstract || doi) {
      studies.push({
        id: `study-${baseTs}-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`,
        title: title || `Untitled Study #${idx + 1}`,
        authors: authors.length > 0 ? authors.join(', ') : 'Not reported',
        year,
        journal: journal || 'Imported Journal',
        abstract: abstract || 'No abstract available for this record.',
        doi: doi || undefined,
        pmid: pmid || undefined,
        databaseSource: dbTag || defaultSource,
        screeningStatus: 'UNSCREENED',
        fullTextStatus: 'PENDING_UPLOAD',
      });
    }
  }

  return studies;
}

export function parseNbibFormat(content: string, defaultSource: string = 'PubMed NBIB'): Study[] {
  // Normalize line endings and strip UTF-8 BOM
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  
  // Split records by PMID- or double newlines before tag
  const rawChunks = normalized.split(/(?:^|\n)(?=PMID\s*[-:])/m).filter((c) => c.trim().length > 0);
  const studies: Study[] = [];

  rawChunks.forEach((chunk, idx) => {
    let title = '';
    const authors: string[] = [];
    let year = 2024;
    let journal = '';
    let abstract = '';
    let doi = '';
    let pmid = '';

    const lines = chunk.split('\n');
    let currentTag = '';

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      // Match 2-4 character field tag with hyphen or colon
      const tagMatch = line.match(/^([A-Z0-9]{2,4})\s*[-:]\s*(.*)$/);
      
      if (tagMatch) {
        currentTag = tagMatch[1].trim();
        const val = tagMatch[2].trim();

        if (currentTag === 'PMID') {
          pmid = val;
        } else if (currentTag === 'TI' || currentTag === 'BTI') {
          title = val;
        } else if (currentTag === 'FAU') {
          authors.push(val);
        } else if (currentTag === 'AU' && authors.length === 0) {
          authors.push(val);
        } else if (currentTag === 'DP') {
          const yMatch = val.match(/\b(19\d{2}|20\d{2})\b/);
          if (yMatch) year = parseInt(yMatch[1], 10);
        } else if (currentTag === 'JT') {
          journal = val;
        } else if (currentTag === 'TA' && !journal) {
          journal = val;
        } else if (currentTag === 'AB') {
          abstract = val;
        } else if (currentTag === 'LID' || currentTag === 'AID') {
          if (val.toLowerCase().includes('[doi]')) {
            doi = val.replace(/\[doi\]/i, '').trim();
          } else if (val.startsWith('10.')) {
            doi = val.split(' ')[0].trim();
          }
        }
      } else if (currentTag && /^\s{1,12}(.*)$/.test(line)) {
        // Line continuation with leading indentation
        const continuation = line.trim();
        if (currentTag === 'TI' || currentTag === 'BTI') {
          title = (title ? title + ' ' : '') + continuation;
        } else if (currentTag === 'AB') {
          abstract = (abstract ? abstract + ' ' : '') + continuation;
        } else if (currentTag === 'FAU' || currentTag === 'AU') {
          if (authors.length > 0) {
            authors[authors.length - 1] += ' ' + continuation;
          }
        } else if (currentTag === 'JT' || currentTag === 'TA') {
          journal = (journal ? journal + ' ' : '') + continuation;
        }
      }
    }

    // Clean up DOI if still empty
    if (!doi) {
      const doiMatch = chunk.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
      if (doiMatch) doi = doiMatch[1];
    }

    if (title || abstract || pmid) {
      studies.push({
        id: `study-nbib-${Date.now()}-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.replace(/\.$/, '').trim() || (pmid ? `PubMed Record (PMID: ${pmid})` : `Imported Study #${idx + 1}`),
        authors: authors.length > 0 ? authors.join(', ') : 'Not reported',
        year: year || 2024,
        journal: journal || 'PubMed MEDLINE',
        abstract: abstract || 'No abstract text available in PubMed citation export.',
        doi: doi || undefined,
        pmid: pmid || undefined,
        databaseSource: defaultSource,
        screeningStatus: 'UNSCREENED',
        fullTextStatus: 'PENDING_UPLOAD',
      });
    }
  });

  return studies;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvFormat(content: string, defaultSource: string = 'CSV Import'): Study[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((h) => h.replace(/^["']|["']$/g, '').trim().toLowerCase());
  const titleIdx = headers.findIndex((h) => h.includes('title'));
  const authorsIdx = headers.findIndex((h) => h.includes('author'));
  const yearIdx = headers.findIndex((h) => h.includes('year') || h.includes('date'));
  const journalIdx = headers.findIndex((h) => h.includes('journal') || h.includes('source'));
  const abstractIdx = headers.findIndex((h) => h.includes('abstract'));
  const doiIdx = headers.findIndex((h) => h.includes('doi'));
  const pmidIdx = headers.findIndex((h) => h.includes('pmid'));
  const dbIdx = headers.findIndex((h) => /^database$|^db$|database.?source|source.?database/.test(h));

  const studies: Study[] = [];
  const baseTs = Date.now();

  for (let i = 1; i < lines.length; i++) {
    const cleanRow = splitCsvLine(lines[i]).map((c) => c.replace(/^["']|["']$/g, '').trim());
    const title = titleIdx !== -1 ? cleanRow[titleIdx] : cleanRow[0] || '';
    if (!title) continue;

    studies.push({
      id: `study-csv-${baseTs}-${i}`,
      title,
      authors: authorsIdx !== -1 ? cleanRow[authorsIdx] || 'Not reported' : 'Not reported',
      year: yearIdx !== -1 ? parseInt(cleanRow[yearIdx], 10) || 2024 : 2024,
      journal: journalIdx !== -1 ? cleanRow[journalIdx] || 'Imported Journal' : 'Imported Journal',
      abstract: abstractIdx !== -1 ? cleanRow[abstractIdx] || 'No abstract provided' : 'No abstract provided',
      doi: doiIdx !== -1 && cleanRow[doiIdx] ? cleanRow[doiIdx] : undefined,
      pmid: pmidIdx !== -1 && cleanRow[pmidIdx] ? cleanRow[pmidIdx] : undefined,
      databaseSource: (dbIdx !== -1 && cleanRow[dbIdx]) || defaultSource,
      screeningStatus: 'UNSCREENED',
      fullTextStatus: 'PENDING_UPLOAD',
    });
  }

  return studies;
}

export function parseExcelFormat(arrayBuffer: ArrayBuffer, defaultSource: string = 'Excel Import'): Study[] {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const json: any[] = XLSX.utils.sheet_to_json(sheet);

  return json.map((row, idx) => {
    const keys = Object.keys(row);
    const titleKey = keys.find((k) => /title/i.test(k)) || keys[0];
    const authorsKey = keys.find((k) => /author/i.test(k));
    const yearKey = keys.find((k) => /year|date/i.test(k));
    const journalKey = keys.find((k) => /journal|source/i.test(k));
    const abstractKey = keys.find((k) => /abstract/i.test(k));
    const doiKey = keys.find((k) => /doi/i.test(k));
    const dbKey = keys.find((k) => /^database$|^db$|database.?source|source.?database/i.test(k));

    return {
      id: `study-excel-${Date.now()}-${idx + 1}`,
      title: String(row[titleKey] || `Excel Study #${idx + 1}`),
      authors: authorsKey ? String(row[authorsKey]) : 'Not reported',
      year: yearKey ? parseInt(String(row[yearKey]), 10) || 2024 : 2024,
      journal: journalKey ? String(row[journalKey]) : 'Clinical Journal',
      abstract: abstractKey ? String(row[abstractKey]) : 'No abstract provided.',
      doi: doiKey ? String(row[doiKey]) : undefined,
      databaseSource: (dbKey && row[dbKey] ? String(row[dbKey]).trim() : '') || defaultSource,
      screeningStatus: 'UNSCREENED',
      fullTextStatus: 'PENDING_UPLOAD',
    };
  });
}

export function parseBibTeXFormat(content: string, defaultSource: string = 'BibTeX Import'): Study[] {
  const entries = content.split(/@\w+\s*\{/).slice(1);
  return entries.map((entry, idx) => {
    const titleMatch = entry.match(/title\s*=\s*[\{"]([^"\}]+)[\}"]/i);
    const authorMatch = entry.match(/author\s*=\s*[\{"]([^"\}]+)[\}"]/i);
    const yearMatch = entry.match(/year\s*=\s*[\{"]?(\d{4})[\}"]?/i);
    const journalMatch = entry.match(/journal\s*=\s*[\{"]([^"\}]+)[\}"]/i);
    const abstractMatch = entry.match(/abstract\s*=\s*[\{"]([^"\}]+)[\}"]/i);
    const doiMatch = entry.match(/doi\s*=\s*[\{"]([^"\}]+)[\}"]/i);

    return {
      id: `study-bib-${Date.now()}-${idx + 1}`,
      title: titleMatch ? titleMatch[1].trim() : `BibTeX Entry #${idx + 1}`,
      authors: authorMatch ? authorMatch[1].trim() : 'Not reported',
      year: yearMatch ? parseInt(yearMatch[1], 10) : 2024,
      journal: journalMatch ? journalMatch[1].trim() : 'Academic Journal',
      abstract: abstractMatch ? abstractMatch[1].trim() : 'No abstract available.',
      doi: doiMatch ? doiMatch[1].trim() : undefined,
      databaseSource: defaultSource,
      screeningStatus: 'UNSCREENED',
      fullTextStatus: 'PENDING_UPLOAD',
    };
  });
}
