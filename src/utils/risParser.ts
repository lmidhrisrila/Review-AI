import * as XLSX from 'xlsx';
import { Study } from '../types/review';

export function parseRisFormat(content: string, defaultSource: string = 'RIS Import'): Study[] {
  const records = content.split(/(?:^|\n)ER\s*-/m).map((r) => r.trim()).filter(Boolean);
  const studies: Study[] = [];

  records.forEach((rec, idx) => {
    let title = '';
    const authors: string[] = [];
    let year = 2024;
    let journal = '';
    let abstract = '';
    let doi = '';
    let dbTag = '';

    const lines = rec.split('\n');
    for (const line of lines) {
      const match = line.match(/^([A-Z0-9]{2})\s*-\s*(.*)$/);
      if (match) {
        const tag = match[1];
        const val = match[2].trim();
        if (tag === 'TI' || tag === 'T1') title = val;
        else if (tag === 'AU' || tag === 'A1') authors.push(val);
        else if (tag === 'PY' || tag === 'Y1') {
          const y = parseInt(val.slice(0, 4), 10);
          if (!isNaN(y)) year = y;
        } else if (tag === 'JO' || tag === 'JF' || tag === 'JA' || tag === 'T2') journal = val;
        else if (tag === 'AB' || tag === 'N2') abstract = val;
        else if (tag === 'DO') doi = val;
        else if (tag === 'DB' && val) dbTag = val;
      }
    }

    if (title || abstract) {
      studies.push({
        id: `study-${Date.now()}-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`,
        title: title || `Untitled Study #${idx + 1}`,
        authors: authors.length > 0 ? authors.join(', ') : 'Not reported',
        year,
        journal: journal || 'Journal of Hospital Medicine',
        abstract: abstract || 'No abstract available for this record.',
        doi: doi || undefined,
        databaseSource: dbTag || defaultSource,
        screeningStatus: 'UNSCREENED',
        fullTextStatus: 'PENDING_UPLOAD',
      });
    }
  });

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
