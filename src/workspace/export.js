// Export is deliberately limited to temporary preview rows, never official records.
export function csvCell(value) {
  let text = String(value ?? '');
  // Prevent spreadsheet applications interpreting user-entered cells as formulas.
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text) || /^[\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function previewCsv(headers, rows) {
  const data = [['PREVIEW ONLY — NOT AN OFFICIAL RECORD', ...headers], ...rows.map(row => ['Temporary data', ...row])];
  return '\ufeff' + data.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
