import React, { useState, useMemo } from 'react';
import {
  UploadCloud,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ArrowRight,
  Database,
  Trash2,
  Search,
  Filter,
  ExternalLink,
  Table as TableIcon,
  RefreshCw,
  CopyCheck,
} from 'lucide-react';
import { Study, ReviewProject } from '../types/review';
import {
  parseRisFormat,
  parseBibTeXFormat,
  parseCsvFormat,
  parseExcelFormat,
  parseNbibFormat,
  isMedlineNbibContent,
} from '../utils/risParser';
import { getProjectDedupStats } from '../utils/dedupUtils';
import { getBooleanHighlightKeywords } from '../utils/keywordMatcher';
import { HighlightedText } from './HighlightedText';

const TABLE_PAGE_SIZE = 50;

interface UploadStudiesViewProps {
  project: ReviewProject;
  onImportStudies: (studies: Study[]) => void;
  onNavigateToDedup: () => void;
}

export const UploadStudiesView: React.FC<UploadStudiesViewProps> = ({
  project,
  onImportStudies,
  onNavigateToDedup,
}) => {
  const [stagedStudies, setStagedStudies] = useState<Study[]>([]);
  const [processedFileNames, setProcessedFileNames] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [parsingError, setParsingError] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Table search & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [tablePage, setTablePage] = useState(1);
  const booleanHighlight = useMemo(() => getBooleanHighlightKeywords(project), [project]);

  const readCitationFileText = async (file: File): Promise<string> => {
    const ab = await file.arrayBuffer();
    const bytes = new Uint8Array(ab);
    if (bytes.length >= 2) {
      if (bytes[0] === 0xff && bytes[1] === 0xfe) {
        return new TextDecoder('utf-16le').decode(bytes);
      }
      if (bytes[0] === 0xfe && bytes[1] === 0xff) {
        return new TextDecoder('utf-16be').decode(bytes);
      }
    }
    // Check for BOM-less UTF-16 (every second byte is 0x00 in ASCII header)
    let evenZeros = 0;
    let oddZeros = 0;
    const probeLen = Math.min(bytes.length, 200);
    for (let i = 0; i < probeLen; i++) {
      if (bytes[i] === 0) {
        if (i % 2 === 0) evenZeros++;
        else oddZeros++;
      }
    }
    if (oddZeros > probeLen * 0.25 && evenZeros < probeLen * 0.1) {
      return new TextDecoder('utf-16le').decode(bytes);
    }
    if (evenZeros > probeLen * 0.25 && oddZeros < probeLen * 0.1) {
      return new TextDecoder('utf-16be').decode(bytes);
    }
    return new TextDecoder('utf-8').decode(bytes);
  };

  // Handle MULTIPLE files upload
  const handleFilesChange = async (files: FileList | File[] | null) => {
    const fileArray = files ? Array.from(files) : [];
    if (fileArray.length === 0) return;

    setIsProcessing(true);
    setParsingError(null);
    setSuccessToast(null);
    // Yield a frame so the loading state paints before synchronous file parsing
    await new Promise((resolve) => setTimeout(resolve, 0));

    const newStudies: Study[] = [];
    const fileNames: string[] = [];
    const errors: string[] = [];

    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      fileNames.push(file.name);
      const lower = file.name.toLowerCase();
      if (i > 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }

      try {
        let parsed: Study[] = [];
        const inferDatabaseFromFilename = (fallback: string): string => {
          if (/pubmed|medline/i.test(lower) || lower.endsWith('.nbib') || lower.endsWith('.fcgi')) return 'PubMed';
          if (/scopus/i.test(lower)) return 'Scopus';
          if (/web[\s_-]*of[\s_-]*science|wos|savedrecs|clarivate/i.test(lower)) return 'Web of Science';
          if (/embase|ovid/i.test(lower)) return 'Embase';
          if (/cochrane|central/i.test(lower)) return 'Cochrane Library';
          if (/cinahl/i.test(lower)) return 'CINAHL';
          if (/psycinfo/i.test(lower)) return 'PsycINFO';
          if (/ieee/i.test(lower)) return 'IEEE Xplore';
          if (/scholar/i.test(lower)) return 'Google Scholar';
          return fallback;
        };

        if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
          const ab = await file.arrayBuffer();
          parsed = parseExcelFormat(ab, inferDatabaseFromFilename('Excel Import'));
        } else if (lower.endsWith('.csv')) {
          const txt = await readCitationFileText(file);
          parsed = parseCsvFormat(txt, inferDatabaseFromFilename('CSV Import'));
        } else if (lower.endsWith('.nbib') || lower.endsWith('.fcgi')) {
          const txt = await readCitationFileText(file);
          parsed = parseNbibFormat(txt, inferDatabaseFromFilename('PubMed'));
        } else if (lower.endsWith('.ris') || lower.endsWith('.txt')) {
          const txt = await readCitationFileText(file);
          if (isMedlineNbibContent(txt)) {
            parsed = parseNbibFormat(txt, inferDatabaseFromFilename('PubMed'));
          } else {
            parsed = parseRisFormat(txt, inferDatabaseFromFilename('RIS Citation'));
          }
        } else if (lower.endsWith('.bib')) {
          const txt = await readCitationFileText(file);
          parsed = parseBibTeXFormat(txt, inferDatabaseFromFilename('BibTeX Citation'));
        } else {
          const txt = await readCitationFileText(file);
          if (isMedlineNbibContent(txt)) {
            parsed = parseNbibFormat(txt, inferDatabaseFromFilename('PubMed'));
          } else {
            parsed = parseRisFormat(txt, inferDatabaseFromFilename('Imported Citation'));
          }
        }

        if (parsed.length > 0) {
          newStudies.push(...parsed);
        } else {
          errors.push(`"${file.name}": No recognizable citation records found.`);
        }
      } catch (err: any) {
        errors.push(`"${file.name}": ${err.message || 'Error parsing file'}`);
      }
    }

    setIsProcessing(false);
    setProcessedFileNames(fileNames);

    if (errors.length > 0 && newStudies.length === 0) {
      setParsingError(errors.join(' | '));
      setStagedStudies([]);
    } else {
      if (errors.length > 0) {
        setParsingError(`Some files had warnings: ${errors.join('; ')}`);
      }
      setStagedStudies(newStudies);
      setTablePage(1);
      setSuccessToast(`Parsed ${newStudies.length} total studies across ${fileArray.length} file(s)!`);
    }
  };

  // Commit staged studies to project
  const handleCommitImport = () => {
    if (stagedStudies.length === 0) return;
    onImportStudies(stagedStudies);
    setStagedStudies([]);
    setProcessedFileNames([]);
    setTablePage(1);
    setSuccessToast(`Successfully imported into project!`);
  };

  // All studies currently displayed in the table (project studies + any staged preview)
  const allCurrentStudies = useMemo(() => {
    return [...stagedStudies, ...project.studies];
  }, [stagedStudies, project.studies]);

  // Filtered studies for table view
  const filteredStudies = useMemo(() => {
    if (!searchQuery.trim()) return allCurrentStudies;
    const q = searchQuery.toLowerCase();
    return allCurrentStudies.filter((s) => {
      const inTitle = s.title.toLowerCase().includes(q);
      const inAuthors = s.authors.toLowerCase().includes(q);
      const inJournal = (s.journal || '').toLowerCase().includes(q);
      const inPmid = (s.pmid || '').toLowerCase().includes(q);
      const inDoi = (s.doi || '').toLowerCase().includes(q);
      return inTitle || inAuthors || inJournal || inPmid || inDoi;
    });
  }, [allCurrentStudies, searchQuery]);

  const totalTablePages = Math.max(1, Math.ceil(filteredStudies.length / TABLE_PAGE_SIZE));
  const safePage = Math.min(tablePage, totalTablePages);
  const paginatedStudies = useMemo(() => {
    const start = (safePage - 1) * TABLE_PAGE_SIZE;
    return filteredStudies.slice(start, start + TABLE_PAGE_SIZE);
  }, [filteredStudies, safePage]);

  const dedupStats = getProjectDedupStats(project);
  const duplicatesCount = dedupStats.totalDeduplicationCount;
  const totalImportedCount = dedupStats.preDedupTotal;

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 bg-slate-50 titles-side-scrollbar">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Header Banner */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-teal-800">
              <UploadCloud className="w-4 h-4 text-teal-700" />
              <span>PRISMA 2020 Phase 1: Search &amp; Identification</span>
            </div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              Import Literature Search Citations
            </h1>
            <p className="text-xs text-slate-600 font-sans max-w-2xl">
              Upload citations from PubMed (.nbib), Embase, Cochrane, Scopus, Web of Science, or CINAHL. Select multiple files at once to combine databases.
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={onNavigateToDedup}
              className="flex items-center space-x-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <span>Proceed to 2. Deduplication ({duplicatesCount}) &rarr;</span>
            </button>
          </div>
        </div>

        {/* Numerical Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold uppercase text-slate-400">Total Imported</span>
            <div className="text-2xl font-bold text-slate-900 font-mono">
              {totalImportedCount}
            </div>
            <span className="text-[11px] text-slate-500 block">Identified across citation searches</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold uppercase text-amber-700">Duplicates Detected</span>
            <div className="text-2xl font-bold text-amber-700 font-mono">
              {duplicatesCount}
            </div>
            <span className="text-[11px] text-slate-500 block">Flagged for removal in Phase 2</span>
          </div>

          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-1">
            <span className="text-[10px] font-bold uppercase text-emerald-700">Unique Studies</span>
            <div className="text-2xl font-bold text-emerald-700 font-mono">
              {dedupStats.uniqueCount}
            </div>
            <span className="text-[11px] text-slate-500 block">Active in review project</span>
          </div>
        </div>

        {/* Multiple File Upload Dropzone */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold text-slate-700">
              Upload Citation Export Files (.nbib, .ris, .csv, .xlsx, .bib)
            </span>
            <span className="text-[11px] text-slate-400">
              Multiple selection enabled: Hold Ctrl/Cmd to select several files at once
            </span>
          </div>

          {/* Drag & Drop Area with Multiple File Support */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesChange(e.dataTransfer.files);
            }}
            className="border-2 border-dashed border-slate-300 hover:border-teal-700 rounded-2xl p-8 text-center transition-all cursor-pointer bg-slate-50/60 hover:bg-teal-50/20 group"
          >
            <input
              type="file"
              multiple
              accept=".nbib,.fcgi,.ris,.txt,.csv,.xlsx,.xls,.bib"
              onChange={(e) => {
                handleFilesChange(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
              id="multi-literature-upload"
            />
            <label htmlFor="multi-literature-upload" className="cursor-pointer space-y-2 block">
              <div className="w-12 h-12 bg-teal-100 group-hover:bg-teal-200 text-teal-800 rounded-2xl flex items-center justify-center mx-auto transition-colors">
                <UploadCloud className={`w-6 h-6 ${isProcessing ? 'animate-bounce' : ''}`} />
              </div>
              <div className="font-bold text-sm text-slate-800">
                {isProcessing
                  ? 'Parsing Multiple Citation Files...'
                  : 'Click to select or drop multiple citation files'}
              </div>
              <div className="text-xs text-slate-500 max-w-md mx-auto">
                Select 1 or more files: PubMed (.nbib, .fcgi), RIS (.ris, .txt), Excel (.xlsx), CSV (.csv), BibTeX (.bib)
              </div>
            </label>
          </div>

          {/* Feedback Toasts */}
          {parsingError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{parsingError}</span>
            </div>
          )}

          {successToast && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successToast}</span>
            </div>
          )}

          {/* Staged Multiple Upload Preview & Confirmation Banner */}
          {stagedStudies.length > 0 && (
            <div className="p-4 bg-teal-50 border border-teal-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <span className="font-bold text-teal-900 block text-sm">
                  ✓ {stagedStudies.length} New Studies Parsed from {processedFileNames.length} File(s)
                </span>
                <span className="text-teal-700 text-[11px]">
                  Files: {processedFileNames.join(', ')}
                </span>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setStagedStudies([])}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-600 rounded-lg font-bold border border-slate-200 cursor-pointer"
                >
                  Discard
                </button>
                <button
                  onClick={handleCommitImport}
                  className="px-4 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-bold shadow-xs cursor-pointer flex items-center space-x-1"
                >
                  <span>Add {stagedStudies.length} Studies to Project</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ALL IMPORTS IN STRUCTURED TABLE FORMAT */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center space-x-2">
              <TableIcon className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-bold text-slate-900">
                All Imported Studies in Table Format ({filteredStudies.length} of {allCurrentStudies.length})
              </h2>
            </div>

            {/* Table Controls */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search title, authors, DOI..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setTablePage(1);
                  }}
                  className="pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg w-56 text-xs text-slate-800 outline-none focus:ring-1 focus:ring-teal-700"
                />
              </div>

              <button
                onClick={onNavigateToDedup}
                className="flex items-center space-x-1 px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-lg shadow-2xs transition-colors cursor-pointer"
              >
                <CopyCheck className="w-3.5 h-3.5" />
                <span>Next: Deduplication &rarr;</span>
              </button>
            </div>
          </div>

          {/* Interactive Structured Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                <tr>
                  <th className="p-3 w-12 text-center">#</th>
                  <th className="p-3 min-w-[300px]">Study Title</th>
                  <th className="p-3 min-w-[200px]">Author(s)</th>
                  <th className="p-3 w-16 text-center">Year</th>
                  <th className="p-3 min-w-[200px]">Journal</th>
                  <th className="p-3 w-28">Identifier</th>
                  <th className="p-3 w-28 text-center">Screening Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-sans">
                {paginatedStudies.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-400">
                      No study records found matching your filter.
                    </td>
                  </tr>
                ) : (
                  paginatedStudies.map((study, idx) => (
                    <tr key={study.id || idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3 text-center font-mono font-bold text-slate-400 text-[11px]">
                        #{(safePage - 1) * TABLE_PAGE_SIZE + idx + 1}
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900 leading-snug">
                          <HighlightedText
                            text={study.title}
                            inclusionKeywords={booleanHighlight.inclusion}
                            exclusionKeywords={booleanHighlight.exclusion}
                            searchQuery={searchQuery}
                            enabled={true}
                          />
                        </div>
                        {study.abstract && (
                          <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                            <HighlightedText
                              text={study.abstract}
                              inclusionKeywords={booleanHighlight.inclusion}
                              exclusionKeywords={booleanHighlight.exclusion}
                              searchQuery={searchQuery}
                              enabled={true}
                            />
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-slate-600 truncate max-w-xs">
                        <HighlightedText
                          text={study.authors}
                          inclusionKeywords={booleanHighlight.inclusion}
                          exclusionKeywords={booleanHighlight.exclusion}
                          searchQuery={searchQuery}
                          enabled={true}
                        />
                      </td>
                      <td className="p-3 text-center font-mono font-semibold text-slate-700">
                        {study.year || 2024}
                      </td>
                      <td className="p-3 text-slate-600 truncate max-w-xs">
                        <HighlightedText
                          text={study.journal}
                          inclusionKeywords={booleanHighlight.inclusion}
                          exclusionKeywords={booleanHighlight.exclusion}
                          searchQuery={searchQuery}
                          enabled={true}
                        />
                      </td>
                      <td className="p-3 font-mono text-[10px]">
                        {study.pmid && (
                          <a
                            href={`https://pubmed.ncbi.nlm.nih.gov/${study.pmid}/`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-teal-700 hover:underline block"
                          >
                            PMID: {study.pmid}
                          </a>
                        )}
                        {study.doi ? (
                          <a
                            href={`https://doi.org/${study.doi}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-teal-700 hover:underline block truncate"
                          >
                            DOI: {study.doi}
                          </a>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                            study.screeningStatus === 'INCLUDED'
                              ? 'bg-emerald-100 text-emerald-800'
                              : study.screeningStatus === 'EXCLUDED'
                              ? 'bg-rose-100 text-rose-800'
                              : study.screeningStatus === 'MAYBE'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {study.screeningStatus}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {filteredStudies.length > TABLE_PAGE_SIZE && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-600">
              <span className="font-mono text-[11px]">
                Showing {(safePage - 1) * TABLE_PAGE_SIZE + 1}–{Math.min(safePage * TABLE_PAGE_SIZE, filteredStudies.length)} of {filteredStudies.length} citations
              </span>
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  Previous
                </button>
                <span className="px-2 font-mono font-bold text-slate-800">
                  Page {safePage} / {totalTablePages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalTablePages}
                  onClick={() => setTablePage((p) => Math.min(totalTablePages, p + 1))}
                  className="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
