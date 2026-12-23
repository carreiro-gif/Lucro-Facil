// Planilha (.xlsx/.xls/.csv) virando texto para reaproveitar a prévia
// editável que já existe em Despesas/Insumos. Nada é salvo aqui:
// quem decide é a prévia, linha por linha, como na importação por texto.
// A biblioteca de planilha só é carregada quando o arquivo é escolhido.

export function rowsToImportText(rows: unknown[][]): string {
  return rows
    .map((row) => (row || []).map((cell) => String(cell ?? '').trim()).filter(Boolean).join(' '))
    .filter((line) => line.length > 0)
    .join('\n');
}

export async function spreadsheetFileToText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    return rowsToImportText((await file.text()).split(/\r?\n/).map((l) => l.split(/[;,\t]/)));
  }
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    const XLSX = await import('xlsx');
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new Error('A planilha parece vazia.');
    const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false }) as unknown[][];
    return rowsToImportText(rows);
  }
  throw new Error('Formato não aceito. Use planilha .xlsx, .xls ou .csv — ou cole o texto na caixa.');
}
