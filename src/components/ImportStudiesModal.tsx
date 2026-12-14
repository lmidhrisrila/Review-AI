import React, { useState } from 'react';
import { UploadCloud, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { Study } from '../types/review';
import { parseRisFormat, parseBibTeXFormat, parseCsvFormat, parseExcelFormat, parseNbibFormat, isMedlineNbibContent } from '../utils/risParser';

interface ImportStudiesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportStudies: (studies: Study[]) => void;
}

export const ImportStudiesModal: React.FC<ImportStudiesModalProps> = ({
  isOpen,
  onClose,
  onImportStudies,
}) => {
  const [sourceName, setSourceName] = useState('PubMed');
  const [parsedPreview, setParsedPreview] = useState<Study[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileUpload = async (files: FileList | null) => {
    const fileArray = files ? Array.from(files) : [];
    if (fileArray.length === 0) return;
    setError(null);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const accumulated: Study[] = [];
    const errors: string[] = [];

    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      const lower = file.name.toLowerCase();
      if (i > 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }

      try {
        let studies: Study[] = [];
        if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
          const ab = await file.arrayBuffer();
          studies = parseExcelFormat(ab, sourceName);
        } else if (lower.endsWith('.csv')) {
          const txt = await file.text();
          studies = parseCsvFormat(txt, sourceName);
        } else if (lower.endsWith('.nbib') || lower.endsWith('.fcgi')) {
          const txt = await file.text();
          studies = parseNbibFormat(txt, sourceName);
        } else if (lower.endsWith('.bib')) {
          const txt = await file.text();
          studies = parseBibTeXFormat(txt, sourceName);
        } else {
          const txt = await file.text();
          if (isMedlineNbibContent(txt)) {
            studies = parseNbibFormat(txt, sourceName);
          } else {
            studies = parseRisFormat(txt, sourceName);
          }
        }

        if (studies.length > 0) {
          accumulated.push(...studies);
        } else {
          errors.push(`"${file.name}": No valid records found.`);
        }
      } catch (e: any) {
        errors.push(`"${file.name}": ${e.message || 'Error parsing file'}`);
      }
    }

    if (accumulated.length === 0 && errors.length > 0) {
      setError(errors.join(' | '));
      setParsedPreview([]);
    } else {
      setParsedPreview(accumulated);
      if (errors.length > 0) {
        setError(`Warning: ${errors.join(', ')}`);
      }
    }
  };

  const handleConfirm = () => {
    if (parsedPreview.length > 0) {
      onImportStudies(parsedPreview);
      setParsedPreview([]);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <UploadCloud className="w-5 h-5 text-teal-700" />
            <h3 className="font-bold text-base text-slate-900">Import Citations</h3>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Database Source:</label>
            <select
              value={sourceName}
              onChange={(e) => setSourceName(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none font-semibold cursor-pointer"
            >
              <option value="PubMed">PubMed / MEDLINE</option>
              <option value="Embase">Embase</option>
              <option value="Cochrane">Cochrane Library</option>
              <option value="Scopus">Scopus</option>
              <option value="Web of Science">Web of Science</option>
            </select>
          </div>

          <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center cursor-pointer bg-slate-50">
            <input
              type="file"
              multiple
              accept=".ris,.nbib,.fcgi,.csv,.xlsx,.xls,.bib,.txt"
              onChange={(e) => {
                handleFileUpload(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
              id="modal-citation-file"
            />
            <label htmlFor="modal-citation-file" className="cursor-pointer space-y-1 block">
              <UploadCloud className="w-8 h-8 text-teal-700 mx-auto" />
              <div className="font-bold text-slate-800">Select citation export file(s)</div>
              <div className="text-[11px] text-slate-400">Multiple files supported: RIS, NBIB (.nbib, .fcgi), Excel, CSV, BibTeX</div>
            </label>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {parsedPreview.length > 0 && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Found {parsedPreview.length} studies ready to import!</span>
            </div>
          )}

          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100">
            <button
              onClick={onClose}
              className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              disabled={parsedPreview.length === 0}
              className="px-5 py-2 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 text-white font-bold rounded-xl shadow-xs cursor-pointer"
            >
              Add to Review
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
