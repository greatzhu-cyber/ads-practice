const downloadableVerdicts = new Set(['AC', 'WA', 'TLE', 'MLE', 'RE', 'OLE', 'SYSTEM_ERROR']);

export function canDownloadCase(verdict: string) {
  return downloadableVerdicts.has(verdict);
}
