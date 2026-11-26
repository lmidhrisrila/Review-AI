/**
 * In-memory cache storing genuine PDF binary buffers (ArrayBuffer / Uint8Array) keyed by study ID.
 * Kept out of localStorage to avoid exceeding the ~5MB browser storage quota.
 */
const pdfBinaryMap = new Map<string, Uint8Array>();

export function setStudyPdfBytes(studyId: string, bytes: Uint8Array): void {
  if (!studyId || !bytes || bytes.byteLength === 0) return;
  // Store a clean copy so external transfers do not detach our cached buffer
  pdfBinaryMap.set(studyId, new Uint8Array(bytes));
}

export function getStudyPdfBytes(studyId: string): Uint8Array | undefined {
  return pdfBinaryMap.get(studyId);
}

export function hasStudyPdfBytes(studyId: string): boolean {
  return pdfBinaryMap.has(studyId);
}

export function clearStudyPdfBytes(studyId: string): void {
  pdfBinaryMap.delete(studyId);
}
