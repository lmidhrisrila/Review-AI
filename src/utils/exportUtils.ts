import { Study, ObjectiveQuestion } from '../types/review';
import { classifyFullTextStudy, hasStudyFullText } from './fullTextHelpers';

export function exportToCsv(studies: Study[], objectiveQuestions: ObjectiveQuestion[], filename: string = 'evidenceflow_extraction_summary.csv') {
  const escapeCsv = (str: any) => {
    if (str === null || str === undefined) return '""';
    const s = String(str).replace(/"/g, '""');
    return `"${s}"`;
  };

  // Build CSV headers
  const headers = [
    'Study ID',
    'Title',
    'Authors',
    'Year',
    'Journal',
    'DOI',
    'Screening Status',
    'Full-Text Status',
    'Study Design',
    'Sample Size',
    'Setting / Country',
    'Primary Outcome',
    'Risk of Bias',
  ];

  objectiveQuestions.forEach((q) => {
    headers.push(`[Q] ${q.label}`);
    headers.push(`[Evidence] ${q.label} Quote`);
  });

  const rows: string[] = [headers.map(escapeCsv).join(',')];

  studies.forEach((s) => {
    const ext = s.extractedData || s.aiFullTextExtraction;
    const row: any[] = [
      s.id,
      s.title,
      s.authors,
      s.year,
      s.journal,
      s.doi || '',
      s.screeningStatus,
      s.fullTextStatus,
      ext?.studyDesign || 'Unassigned',
      ext?.sampleSize || 'Not reported',
      (ext as any)?.countrySetting || 'Not reported',
      (ext as any)?.primaryOutcome || 'Not reported',
      ext?.riskOfBias || 'UNCLEAR',
    ];

    objectiveQuestions.forEach((q) => {
      const ansObj = ext?.answers?.[q.id];
      if (ansObj) {
        row.push(typeof ansObj === 'string' ? ansObj : ansObj.value || '');
        row.push((ansObj as any)?.evidenceQuote || '');
      } else {
        row.push('Not reported');
        row.push('');
      }
    });

    rows.push(row.map(escapeCsv).join(','));
  });

  downloadBlob(rows.join('\r\n'), 'text/csv;charset=utf-8;', filename);
}

/**
 * Exports a structured evidence table to CSV with:
 * 1. Table Title and Purpose metadata at the top
 * 2. Clean headers: Study Title, Authors, Year, Journal, DOI, and the custom column labels
 * 3. Exact extracted findings or 'Not reported' for each cell
 */
export function exportStructuredTableCsv(
  tableTitle: string,
  tablePurpose: string | undefined,
  columns: ObjectiveQuestion[],
  studies: Study[],
  filename: string
) {
  const escapeCsv = (str: any) => {
    if (str === null || str === undefined) return '""';
    const s = String(str).replace(/"/g, '""');
    return `"${s}"`;
  };

  const lines: string[] = [];

  // 1. Table Title & Metadata headers
  lines.push(`"# Table: ${tableTitle}"`);
  if (tablePurpose) {
    lines.push(`"# Purpose / Description: ${tablePurpose}"`);
  }
  lines.push(`"# Total Included Studies: ${studies.length}"`);
  lines.push(`"# Generated Date: ${new Date().toLocaleDateString()}"`);
  lines.push(''); // Blank separator line

  // 2. Column Headers with prominent "Study Title"
  const headerCols = ['Study Title', 'Authors', 'Year', 'Journal', 'DOI'];
  columns.forEach((col) => {
    headerCols.push(col.label);
  });
  lines.push(headerCols.map(escapeCsv).join(','));

  // 3. Data rows per study
  studies.forEach((s) => {
    const ext = s.extractedData || s.aiFullTextExtraction;
    const sys = s.systematicReviewData;

    const row: any[] = [
      s.title,
      s.authors || 'Not reported',
      s.year || 'Not reported',
      s.journal || 'Not reported',
      s.doi || 'Not reported',
    ];

    columns.forEach((col) => {
      const ansObj: any = ext?.answers?.[col.id];
      if (ansObj && typeof ansObj === 'object' && ansObj.value) {
        row.push(ansObj.value);
      } else if (typeof ansObj === 'string' && (ansObj as string).trim()) {
        row.push(ansObj);
      } else {
        // Fallback to systematic review data if matching standard field
        const lLower = col.label.toLowerCase();
        if (lLower.includes('author') && lLower.includes('year')) {
          row.push(`${(s.authors || '').split(',')[0] || 'Study'} (${s.year || 2024})`);
        } else if (lLower.includes('design')) {
          row.push(sys?.studyDesign || ext?.studyDesign || 'Not reported');
        } else if (lLower.includes('sample size') || lLower.includes('volume')) {
          row.push(sys?.participantsTotalN || ext?.sampleSize || 'Not reported');
        } else if (lLower.includes('country') || lLower.includes('setting')) {
          row.push(sys?.countrySetting || (ext as any)?.countrySetting || 'Not reported');
        } else if (lLower.includes('outcome')) {
          row.push(sys?.effectEstimate || (ext as any)?.primaryOutcome || 'Not reported');
        } else if (lLower.includes('bias')) {
          row.push(sys?.riskOfBias || ext?.riskOfBias || 'Not reported');
        } else {
          row.push('Not reported');
        }
      }
    });

    lines.push(row.map(escapeCsv).join(','));
  });

  downloadBlob(lines.join('\r\n'), 'text/csv;charset=utf-8;', filename);
}

export function exportToJson(data: any, filename: string = 'evidenceflow_review_project.json') {
  const jsonStr = JSON.stringify(data, null, 2);
  downloadBlob(jsonStr, 'application/json', filename);
}

export function exportToRis(studies: Study[], filename: string = 'evidenceflow_references.ris') {
  exportCitationsToRis(studies, filename);
}

/**
 * Citation Export to CSV format (.csv)
 */
export function exportCitationsToCsv(studies: Study[], filename: string = 'citations.csv') {
  const escapeCsv = (str: any) => {
    if (str === null || str === undefined) return '""';
    const s = String(str).replace(/"/g, '""');
    return `"${s}"`;
  };

  const headers = [
    'Study ID',
    'Title',
    'Authors',
    'Year',
    'Journal',
    'DOI',
    'PMID',
    'Database Source',
    'Screening Status',
    'Exclusion Reason',
    'Full-Text Status',
    'Abstract',
  ];

  const lines: string[] = [headers.map(escapeCsv).join(',')];

  studies.forEach((s) => {
    const row = [
      s.id,
      s.title,
      s.authors || '',
      s.year || '',
      s.journal || '',
      s.doi || '',
      s.pmid || '',
      s.databaseSource || '',
      s.screeningStatus || 'UNSCREENED',
      s.screeningReason || '',
      s.fullTextStatus || '',
      s.abstract || '',
    ];
    lines.push(row.map(escapeCsv).join(','));
  });

  downloadBlob(lines.join('\r\n'), 'text/csv;charset=utf-8;', filename);
}

/**
 * Citation Export to RIS format (.ris) for EndNote, Zotero, Mendeley
 */
export function exportCitationsToRis(studies: Study[], filename: string = 'citations.ris') {
  const risEntries = studies.map((s) => {
    const authorLines = (s.authors || '')
      .split(/[;,]\s*/)
      .map((a) => a.trim())
      .filter(Boolean)
      .map((a) => `AU  - ${a}`)
      .join('\n');

    const cleanAbstract = (s.abstract || '').replace(/\r?\n+/g, ' ').trim();
    const hasPdf = hasStudyFullText(s);
    const classified = classifyFullTextStudy(s);
    const ftDecision =
      classified.category === 'INCLUDED'
        ? 'Included'
        : classified.category === 'EXCLUDED_EXPLICIT'
        ? 'Excluded'
        : 'PDF Not Attached';

    const lines = [
      'TY  - JOUR',
      `TI  - ${(s.title || '').replace(/\r?\n+/g, ' ').trim()}`,
      authorLines || `AU  - ${s.authors || 'Unknown'}`,
      s.year ? `PY  - ${s.year}` : '',
      s.year ? `Y1  - ${s.year}` : '',
      s.journal ? `JF  - ${s.journal}` : '',
      s.journal ? `JO  - ${s.journal}` : '',
      s.doi ? `DO  - ${s.doi}` : '',
      s.pmid ? `PM  - ${s.pmid}` : '',
      s.fullTextLandingUrl ? `UR  - ${s.fullTextLandingUrl}` : s.doi ? `UR  - https://doi.org/${s.doi}` : '',
      s.fullTextSourceUrl ? `L1  - ${s.fullTextSourceUrl}` : '',
      cleanAbstract ? `AB  - ${cleanAbstract}` : '',
      s.databaseSource ? `DB  - ${s.databaseSource}` : '',
      s.screeningStatus ? `C1  - Screening Status: ${s.screeningStatus}` : '',
      s.screeningReason ? `C2  - Screening Reason: ${s.screeningReason}` : '',
      `C3  - Full-Text Decision: ${ftDecision}`,
      `C4  - PDF Attached: ${hasPdf ? 'Yes' : 'No'}${s.fullTextFileName ? ` (${s.fullTextFileName})` : ''}`,
      classified.reason ? `N1  - Full-Text Reason: ${classified.reason.replace(/\r?\n+/g, ' ')}` : '',
      'ER  -',
    ].filter(Boolean);

    return lines.join('\n');
  });

  downloadBlob(risEntries.join('\n\n') + '\n', 'application/x-research-info-systems;charset=utf-8;', filename);
}

/**
 * Citation Export to NBIB format (.nbib) for PubMed / MEDLINE NLM
 */
export function exportCitationsToNbib(studies: Study[], filename: string = 'citations.nbib') {
  const nbibEntries = studies.map((s, idx) => {
    const pmid = s.pmid || `${10000000 + idx + 1}`;
    const authorList = (s.authors || '')
      .split(/[;,]\s*/)
      .map((a) => a.trim())
      .filter(Boolean);

    const authorLines = authorList
      .map((a) => `FAU - ${a}\nAU  - ${a}`)
      .join('\n');

    const lines = [
      `PMID- ${pmid}`,
      'OWN - NLM',
      'STAT- Publisher',
      'LR  - 20260301',
      `TI  - ${s.title}`,
      `BTI - ${s.title}`,
      authorLines || `FAU - ${s.authors || 'Unknown'}\nAU  - ${s.authors || 'Unknown'}`,
      s.year ? `DP  - ${s.year}` : '',
      s.journal ? `JT  - ${s.journal}` : '',
      s.journal ? `TA  - ${s.journal}` : '',
      s.doi ? `AID - ${s.doi} [doi]` : '',
      s.abstract ? `AB  - ${s.abstract}` : '',
      s.doi ? `LID - ${s.doi} [doi]` : '',
      'PT  - Journal Article',
      s.screeningStatus ? `OT  - Status: ${s.screeningStatus}` : '',
      s.screeningReason ? `OT  - Reason: ${s.screeningReason}` : '',
      s.databaseSource ? `COIS- Source: ${s.databaseSource}` : '',
    ].filter(Boolean);

    return lines.join('\n');
  });

  downloadBlob(nbibEntries.join('\n\n') + '\n\n', 'text/plain;charset=utf-8;', filename);
}

/**
 * Citation Export to BibTeX format (.bib) for LaTeX, Overleaf, JabRef
 */
export function exportCitationsToBibTeX(studies: Study[], filename: string = 'citations.bib') {
  const usedKeys = new Set<string>();
  const bibEntries = studies.map((s, idx) => {
    const firstAuthor = (s.authors || 'Study')
      .split(/[;,]/)[0]
      .replace(/[^a-zA-Z]/g, '')
      .toLowerCase() || 'ref';
    let citeKey = `${firstAuthor}${s.year || 2026}_${s.id.replace(/[^a-zA-Z0-9]/g, '_') || idx + 1}`;
    if (usedKeys.has(citeKey)) {
      citeKey = `${citeKey}_${idx + 1}`;
    }
    usedKeys.add(citeKey);

    const bibAuthors = (s.authors || 'Unknown')
      .split(/[;,]\s*/)
      .map((a) => a.trim())
      .filter(Boolean)
      .join(' and ');

    const escapeBib = (str: string) => str.replace(/[{}]/g, '').replace(/\r?\n+/g, ' ').trim();
    const hasPdf = hasStudyFullText(s);
    const classified = classifyFullTextStudy(s);
    const ftDecision =
      classified.category === 'INCLUDED'
        ? 'Included'
        : classified.category === 'EXCLUDED_EXPLICIT'
        ? 'Excluded'
        : 'PDF Not Attached';
    const noteParts = [
      s.databaseSource ? `Source: ${escapeBib(s.databaseSource)}` : '',
      `Full-Text: ${ftDecision}`,
      `PDF Attached: ${hasPdf ? 'Yes' : 'No'}`,
      classified.reason ? `Reason: ${escapeBib(classified.reason)}` : '',
    ].filter(Boolean);

    const resolvedUrl = s.fullTextLandingUrl || (s.doi ? `https://doi.org/${s.doi}` : '');

    const lines = [
      `@article{${citeKey},`,
      `  title = {{${escapeBib(s.title)}}},`,
      `  author = {${escapeBib(bibAuthors)}},`,
      s.journal ? `  journal = {${escapeBib(s.journal)}},` : '',
      s.year ? `  year = {${s.year}},` : '',
      s.doi ? `  doi = {${escapeBib(s.doi)}},` : '',
      s.pmid ? `  pmid = {${escapeBib(s.pmid)}},` : '',
      resolvedUrl ? `  url = {${escapeBib(resolvedUrl)}},` : '',
      s.fullTextFileName ? `  file = {${escapeBib(s.fullTextFileName)}},` : '',
      s.abstract ? `  abstract = {${escapeBib(s.abstract)}},` : '',
      noteParts.length > 0 ? `  note = {${noteParts.join('; ')}},` : '',
      `}`,
    ].filter(Boolean);

    return lines.join('\n');
  });

  downloadBlob(bibEntries.join('\n\n') + '\n', 'application/x-bibtex;charset=utf-8;', filename);
}

/**
 * Unified Citation Export helper
 */
export function exportCitationsByFormat(
  studies: Study[],
  format: 'csv' | 'ris' | 'nbib' | 'bib',
  filenamePrefix: string
) {
  const cleanPrefix = filenamePrefix.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();
  switch (format) {
    case 'csv':
      exportCitationsToCsv(studies, `${cleanPrefix}.csv`);
      break;
    case 'ris':
      exportCitationsToRis(studies, `${cleanPrefix}.ris`);
      break;
    case 'nbib':
      exportCitationsToNbib(studies, `${cleanPrefix}.nbib`);
      break;
    case 'bib':
      exportCitationsToBibTeX(studies, `${cleanPrefix}.bib`);
      break;
  }
}

function downloadBlob(content: string, type: string, filename: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportFullTextScreeningLogCsv(studies: Study[], filename: string = 'fulltext_screening_log.csv') {
  const escapeCsv = (str: any) => {
    if (str === null || str === undefined) return '""';
    const s = String(str).replace(/"/g, '""');
    return `"${s}"`;
  };

  const headers = [
    'Record ID',
    'Article Title',
    'Authors',
    'Year',
    'Stage',
    'Decision',
    'Primary Reason / Code',
    'Explanation',
    'Criteria Status',
    'Reviewer Notes',
  ];

  const lines: string[] = [headers.map(escapeCsv).join(',')];

  studies.forEach((s, idx) => {
    const ftAi = s.fullTextAiScreening;
    const isInc = s.fullTextStatus === 'READY_FOR_EXTRACTION' || s.fullTextStatus === 'EXTRACTED';
    const isExc = s.fullTextStatus === 'EXCLUDED_FULLTEXT';
    const isAwaiting = ftAi?.decisionLabel === 'AWAITING_INFO' || s.fullTextExclusionCode === 'FT09';

    const decision = isInc
      ? 'Include'
      : isExc
      ? 'Exclude'
      : isAwaiting
      ? 'Awaiting information'
      : 'Pending';

    const primaryCode = isInc
      ? s.fullTextInclusionReason || s.inclusionReason || ftAi?.inclusionReasons?.[0] || '—'
      : isExc || isAwaiting
      ? s.fullTextExclusionCode || ftAi?.exclusionCode || s.fullTextExclusionReason || 'FT11'
      : 'Pending assessment';

    const explanation = isInc
      ? s.fullTextInclusionReason || ftAi?.rationale || 'Meets all mandatory eligibility criteria.'
      : s.fullTextExclusionReason || ftAi?.rationale || 'Awaiting full-text review.';

    const checklist = s.fullTextChecklist || ftAi?.checklist || [];
    const passed = checklist.filter((c) => c.status === 'PASS').length;
    const criteriaStatus =
      checklist.length > 0 ? `${passed}/${checklist.length} criteria passed` : isInc ? 'Verified' : 'Not checked';

    lines.push(
      [
        s.id || `REC-${idx + 1}`,
        s.title,
        s.authors || '',
        s.year || '',
        'Full-text',
        decision,
        primaryCode,
        explanation,
        criteriaStatus,
        s.screeningNotes || '',
      ]
        .map(escapeCsv)
        .join(',')
    );
  });

  downloadBlob(lines.join('\r\n'), 'text/csv;charset=utf-8;', filename);
}

export interface WorkbookSheetSpec {
  sheetName: string;
  columns: Array<{ id: string; title: string; dropdownOptions?: string[] }>;
  rows: Array<Record<string, string>>;
}

/**
 * Exports a formatted 4-Sheet Master Systematic Review Excel Workbook (.xlsx)
 * with frozen header rows, wrapped text, custom column widths, color-coded Risk of Bias / GRADE pills,
 * and native Excel Data Validation dropdowns.
 */
export async function exportMasterWorkbookXlsx(
  sheets: WorkbookSheetSpec[],
  filename: string = 'Systematic_Review_Master_Workbook.xlsx'
) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SysEvidence AI';
  workbook.created = new Date();

  const headerFill = {
    type: 'pattern' as const,
    pattern: 'solid' as const,
    fgColor: { argb: 'FF0F766E' }, // Deep Teal-700
  };
  const headerFont = {
    name: 'Calibri',
    size: 11,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };
  const bodyFont = {
    name: 'Calibri',
    size: 10,
    color: { argb: 'FF1E293B' },
  };

  sheets.forEach((sheetSpec) => {
    // Excel sheet names max 31 chars, cannot contain []:*?/\
    const safeName = sheetSpec.sheetName
      .replace(/[[\]:*?/\\]/g, ' ')
      .trim()
      .slice(0, 31);
    const ws = workbook.addWorksheet(safeName || 'Sheet', {
      views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }],
    });

    ws.columns = sheetSpec.columns.map((col) => {
      const tLower = col.title.toLowerCase();
      let width = 24;
      if (tLower === 'study id' || tLower === 'outcome id' || tLower.includes('year') || tLower === 'p-value') {
        width = 16;
      } else if (tLower.includes('title') || tLower.includes('finding') || tLower.includes('limitation') || tLower.includes('justification') || tLower.includes('summary') || tLower.includes('interpretation')) {
        width = 38;
      } else if (tLower.includes('judgment') || tLower.includes('certainty') || tLower.includes('risk of bias tool')) {
        width = 24;
      }
      return {
        header: col.title,
        key: col.id,
        width,
      };
    });

    // Style header row
    const headerRow = ws.getRow(1);
    headerRow.height = 28;
    headerRow.eachCell((cell) => {
      cell.fill = headerFill;
      cell.font = headerFont;
      cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF0D9488' } },
        bottom: { style: 'medium', color: { argb: 'FF115E59' } },
        right: { style: 'thin', color: { argb: 'FF115E59' } },
      };
    });

    // Populate data rows
    sheetSpec.rows.forEach((rowObj, rowIdx) => {
      const excelRow = ws.addRow(rowObj);
      excelRow.height = 36;
      excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        const colSpec = sheetSpec.columns[colNumber - 1];
        const valStr = String(cell.value ?? '');
        cell.font = { ...bodyFont };
        cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
        cell.border = {
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };

        // Subtle zebra striping unless overridden by RoB / GRADE pill colors
        if (rowIdx % 2 === 1) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }

        if (valStr === 'NR' || valStr === 'NA') {
          cell.font = { ...bodyFont, italic: true, color: { argb: 'FF64748B' } };
        } else if (valStr === 'Low risk of bias' || valStr === 'High') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
          cell.font = { ...bodyFont, bold: true, color: { argb: 'FF065F46' } };
        } else if (valStr === 'Some concerns' || valStr === 'Moderate') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
          cell.font = { ...bodyFont, bold: true, color: { argb: 'FF92400E' } };
        } else if (valStr === 'High risk of bias' || valStr === 'Low' || valStr === 'Very Low') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          cell.font = { ...bodyFont, bold: true, color: { argb: 'FF991B1B' } };
        }

        // Attach Excel dropdown data validation if column defines dropdown options
        if (colSpec?.dropdownOptions && colSpec.dropdownOptions.length > 0) {
          cell.dataValidation = {
            type: 'list',
            allowBlank: true,
            formulae: [`"${colSpec.dropdownOptions.join(',')}"`],
            showErrorMessage: false,
          };
        }
      });
    });

    // Pre-attach dropdown validations for extra blank rows too (up to row + 15)
    const startExtra = sheetSpec.rows.length + 2;
    const endExtra = startExtra + 15;
    sheetSpec.columns.forEach((colSpec, colIdx) => {
      if (!colSpec.dropdownOptions || colSpec.dropdownOptions.length === 0) return;
      for (let r = startExtra; r <= endExtra; r++) {
        ws.getCell(r, colIdx + 1).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [`"${colSpec.dropdownOptions.join(',')}"`],
          showErrorMessage: false,
        };
      }
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface FullTextMetadataRow {
  recordId: string;
  title: string;
  authors: string;
  year: string;
  journal: string;
  doi: string;
  pmid: string;
  databaseSource: string;
  stage1Decision: string;
  stage1Reason: string;
  fullTextDecision: string;
  fullTextStatus: string;
  fullTextCode: string;
  fullTextReason: string;
  pdfAttached: string;
  pdfFileName: string;
  pdfPageCount: string;
  pdfSourceType: string;
  pdfSourceUrl: string;
  landingPageUrl: string;
  aiRecommendation: string;
  aiConfidence: string;
  aiRationale: string;
  reviewerNotes: string;
  abstract: string;
}

function buildFullTextMetadataRows(studies: Study[]): FullTextMetadataRow[] {
  return studies.map((s, idx) => {
    const hasPdf = hasStudyFullText(s);
    const classified = classifyFullTextStudy(s);
    const ftAi = s.fullTextAiScreening;

    const fullTextDecision =
      classified.category === 'INCLUDED'
        ? 'Included'
        : classified.category === 'EXCLUDED_EXPLICIT'
        ? 'Excluded'
        : 'PDF Not Attached';

    const fullTextCode =
      classified.category === 'INCLUDED'
        ? 'INCLUDED'
        : classified.category === 'EXCLUDED_EXPLICIT'
        ? s.fullTextExclusionCode || ftAi?.exclusionCode || 'EXCL'
        : s.fullTextExclusionCode || 'NO_PDF';

    return {
      recordId: s.id || `REC-${idx + 1}`,
      title: s.title || '',
      authors: s.authors || '',
      year: s.year ? String(s.year) : '',
      journal: s.journal || '',
      doi: s.doi || '',
      pmid: s.pmid || '',
      databaseSource: s.databaseSource || '',
      stage1Decision: s.screeningStatus || '',
      stage1Reason: s.inclusionReason || s.screeningReason || '',
      fullTextDecision,
      fullTextStatus: s.fullTextStatus || '',
      fullTextCode,
      fullTextReason: classified.reason || s.fullTextInclusionReason || s.fullTextExclusionReason || '',
      pdfAttached: hasPdf ? 'Yes' : 'No',
      pdfFileName: s.fullTextFileName || '',
      pdfPageCount: s.fullTextPageCount ? String(s.fullTextPageCount) : '',
      pdfSourceType: s.fullTextSourceType || '',
      pdfSourceUrl: s.fullTextSourceUrl || '',
      landingPageUrl: s.fullTextLandingUrl || (s.doi ? `https://doi.org/${s.doi}` : ''),
      aiRecommendation: ftAi?.recommendation || ftAi?.decisionLabel || '',
      aiConfidence: typeof ftAi?.confidence === 'number' ? String(ftAi.confidence) : '',
      aiRationale: ftAi?.rationale || '',
      reviewerNotes: s.screeningNotes || '',
      abstract: s.abstract || '',
    };
  });
}

const FULLTEXT_METADATA_COLUMNS: Array<{ key: keyof FullTextMetadataRow; header: string; width: number }> = [
  { key: 'recordId', header: 'Record ID', width: 20 },
  { key: 'title', header: 'Title', width: 42 },
  { key: 'authors', header: 'Authors', width: 30 },
  { key: 'year', header: 'Year', width: 10 },
  { key: 'journal', header: 'Journal', width: 28 },
  { key: 'doi', header: 'DOI', width: 26 },
  { key: 'pmid', header: 'PMID', width: 14 },
  { key: 'databaseSource', header: 'Database Source', width: 18 },
  { key: 'stage1Decision', header: 'Stage 1 Decision', width: 18 },
  { key: 'stage1Reason', header: 'Stage 1 Reason', width: 26 },
  { key: 'fullTextDecision', header: 'Full-Text Decision', width: 18 },
  { key: 'fullTextStatus', header: 'Full-Text Status', width: 22 },
  { key: 'fullTextCode', header: 'Code', width: 14 },
  { key: 'fullTextReason', header: 'Full-Text Reason', width: 32 },
  { key: 'pdfAttached', header: 'PDF Attached', width: 14 },
  { key: 'pdfFileName', header: 'PDF File Name', width: 28 },
  { key: 'pdfPageCount', header: 'PDF Pages', width: 12 },
  { key: 'pdfSourceType', header: 'PDF Source Type', width: 16 },
  { key: 'pdfSourceUrl', header: 'PDF Source URL', width: 32 },
  { key: 'landingPageUrl', header: 'Article Webpage URL', width: 32 },
  { key: 'aiRecommendation', header: 'AI Recommendation', width: 18 },
  { key: 'aiConfidence', header: 'AI Confidence (%)', width: 16 },
  { key: 'aiRationale', header: 'AI Rationale', width: 38 },
  { key: 'reviewerNotes', header: 'Reviewer Notes', width: 28 },
  { key: 'abstract', header: 'Abstract', width: 48 },
];

export function exportFullTextMetadataToCsv(
  studies: Study[],
  filename: string = 'fulltext_pdf_metadata.csv'
) {
  const escapeCsv = (val: string) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const rows = buildFullTextMetadataRows(studies);
  const headerLine = FULLTEXT_METADATA_COLUMNS.map((c) => escapeCsv(c.header)).join(',');
  const dataLines = rows.map((row) =>
    FULLTEXT_METADATA_COLUMNS.map((c) => escapeCsv(row[c.key])).join(',')
  );

  // Prefix UTF-8 BOM so Excel preserves Unicode characters cleanly
  downloadBlob('\uFEFF' + [headerLine, ...dataLines].join('\r\n'), 'text/csv;charset=utf-8;', filename);
}

export async function exportFullTextMetadataToXlsx(
  studies: Study[],
  filename: string = 'fulltext_pdf_metadata.xlsx'
) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SysEvidence AI';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('Full-Text & PDF Metadata', {
    views: [{ state: 'frozen', ySplit: 1, xSplit: 2 }],
  });

  ws.columns = FULLTEXT_METADATA_COLUMNS.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width,
  }));

  const headerRow = ws.getRow(1);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  });

  const rows = buildFullTextMetadataRows(studies);
  rows.forEach((rowObj, idx) => {
    const excelRow = ws.addRow(rowObj);
    excelRow.height = 30;
    excelRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const colKey = FULLTEXT_METADATA_COLUMNS[colNumber - 1]?.key;
      const val = String(cell.value ?? '');
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } };
      cell.alignment = { vertical: 'top', horizontal: 'left', wrapText: true };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      if (idx % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }

      if (colKey === 'fullTextDecision') {
        if (val === 'Included') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF065F46' } };
        } else if (val === 'Excluded') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF991B1B' } };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF92400E' } };
        }
      } else if (colKey === 'pdfAttached') {
        if (val === 'Yes') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCCFBF1' } };
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF115E59' } };
        } else {
          cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFB45309' } };
        }
      }
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function exportFullTextMetadataByFormat(
  studies: Study[],
  format: 'ris' | 'csv' | 'xlsx' | 'bib',
  filenamePrefix: string
): Promise<string> {
  const cleanPrefix =
    filenamePrefix.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'fulltext_metadata';
  const fileName = `${cleanPrefix}.${format}`;

  switch (format) {
    case 'ris':
      exportCitationsToRis(studies, fileName);
      break;
    case 'csv':
      exportFullTextMetadataToCsv(studies, fileName);
      break;
    case 'xlsx':
      await exportFullTextMetadataToXlsx(studies, fileName);
      break;
    case 'bib':
      exportCitationsToBibTeX(studies, fileName);
      break;
  }

  return fileName;
}


