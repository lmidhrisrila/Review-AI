import JSZip from 'jszip';
import { Study } from '../types/review';
import { formatStudyPdfFilename } from './fullTextHelpers';
import { getStudyPdfBytes, setStudyPdfBytes } from './pdfBinaryCache';
import { generateManuscriptPdf } from './pdfGenerator';

export interface BulkZipDownloadResult {
  count: number;
  zipFileName: string;
  fileNames: string[];
}

/**
 * Resolves a real PDF byte buffer for a study (from local binary cache, open-access URL, or generated manuscript PDF).
 */
export async function resolveStudyPdfBytes(study: Study): Promise<Uint8Array> {
  const cachedBytes = getStudyPdfBytes(study.id);
  if (cachedBytes && cachedBytes.byteLength > 0) {
    return cachedBytes.slice();
  }

  if (study.fullTextPdfUrl && !study.fullTextPdfUrl.startsWith('blob:')) {
    try {
      const resp = await fetch(study.fullTextPdfUrl);
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        if (buf.byteLength > 0) {
          const bytes = new Uint8Array(buf);
          const contentType = (resp.headers.get('content-type') || '').toLowerCase();
          const magicHeader = new TextDecoder().decode(bytes.slice(0, 5));
          if (contentType.includes('pdf') || magicHeader === '%PDF-') {
            setStudyPdfBytes(study.id, bytes);
            return bytes;
          }
        }
      }
    } catch {
      // Fall back to synthesized manuscript PDF if direct cross-origin fetch is blocked
    }
  }

  const generated = generateManuscriptPdf(study);
  if (generated.blobUrl) {
    URL.revokeObjectURL(generated.blobUrl);
  }
  return new Uint8Array(generated.arrayBuffer);
}

/**
 * Packages studies' PDFs into a compressed .zip archive (each named "<FirstThreeTitleWords>_<AuthorFirstName>.pdf")
 * and triggers a single browser download.
 */
export async function buildStudiesPdfZipBlob(
  studies: Study[],
  onProgress?: (current: number, total: number) => void
): Promise<{ blob: Blob; fileNames: string[] }> {
  const zip = new JSZip();
  const usedNames = new Set<string>();
  const fileNames: string[] = [];

  for (let i = 0; i < studies.length; i++) {
    const study = studies[i];
    const pdfName = formatStudyPdfFilename(study, usedNames);
    const pdfBytes = await resolveStudyPdfBytes(study);
    zip.file(pdfName, pdfBytes);
    fileNames.push(pdfName);

    onProgress?.(i + 1, studies.length);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  return { blob, fileNames };
}

export async function downloadStudiesPdfZip(
  studies: Study[],
  zipNameBase: string,
  onProgress?: (current: number, total: number) => void
): Promise<BulkZipDownloadResult> {
  const cleanBase = (zipNameBase || 'Included_Studies_PDFs')
    .trim()
    .slice(0, 50)
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  const zipFileName = `${cleanBase || 'Included_Studies_PDFs'}.zip`;

  const { blob, fileNames } = await buildStudiesPdfZipBlob(studies, onProgress);

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = zipFileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 5000);

  return {
    count: studies.length,
    zipFileName,
    fileNames,
  };
}
