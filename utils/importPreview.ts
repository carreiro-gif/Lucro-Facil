import { ParsedImportItem, normalizeName, parseBrazilianNumber } from './importParser';

export type TipoPatrimonio = 'Jurídica' | 'Física';
export type ImportSaveStatus = 'saved' | 'failed';

export interface ImportPreviewRow {
  id: string;
  name: string;
  valueText: string;
  category: string;
  /** Categoria sugerida só vira aceita após confirmação/alteração explícita do usuário. */
  categoryConfirmed: boolean;
  /** Sem padrão silencioso: null até escolha explícita por linha. */
  tipoPatrimonio: TipoPatrimonio | null;
  raw: string;
  duplicate: boolean;
  saveStatus?: ImportSaveStatus;
  saveError?: string;
  /** Identidade congelada na 1ª tentativa: nova tentativa reusa o mesmo importId. */
  importId?: string;
}

export interface ImportConfirmedItem {
  rowId: string;
  importId: string;
  name: string;
  value: number;
  category: string;
  tipo_patrimonio: TipoPatrimonio;
}

export interface ImportSaveResult {
  rowId: string;
  success: boolean;
  error?: string;
}

let rowSeq = 0;

export function buildPreviewRows(items: ParsedImportItem[], defaultCategory: string): ImportPreviewRow[] {
  return items.map((item) => ({
    id: `row-${++rowSeq}`,
    name: item.name,
    valueText: item.value === null ? '' : item.value.toFixed(2).replace('.', ','),
    category: defaultCategory,
    categoryConfirmed: false,
    tipoPatrimonio: null,
    raw: item.raw,
    duplicate: item.duplicate,
  }));
}

/** Re-sinaliza duplicidades (nome igual a despesa existente ou repetido na prévia). Nunca descarta linhas. */
export function markDuplicates(rows: ImportPreviewRow[], existingNames: string[]): ImportPreviewRow[] {
  const existing = new Set(existingNames.map(normalizeName));
  const seen = new Set<string>();
  return rows.map((row) => {
    const key = normalizeName(row.name);
    const duplicate = !!key && (existing.has(key) || seen.has(key));
    if (key) seen.add(key);
    return duplicate === row.duplicate ? row : { ...row, duplicate };
  });
}

export function rowValue(row: ImportPreviewRow): number | null {
  if (!row.valueText.trim()) return null;
  return parseBrazilianNumber(row.valueText);
}

export function isRowValid(row: ImportPreviewRow): boolean {
  const value = rowValue(row);
  return (
    row.saveStatus !== 'saved' &&
    row.name.trim().length > 0 &&
    value !== null && value > 0 &&
    row.category.trim().length > 0 &&
    row.categoryConfirmed &&
    row.tipoPatrimonio !== null
  );
}

/** Linha com nome/valor mas aguardando revisão de categoria e/ou patrimônio. */
export function isRowPendingReview(row: ImportPreviewRow): boolean {
  const value = rowValue(row);
  return row.saveStatus !== 'saved' && row.name.trim().length > 0 && value !== null && value > 0 && !isRowValid(row);
}

export function updateRow(rows: ImportPreviewRow[], id: string, patch: Partial<ImportPreviewRow>): ImportPreviewRow[] {
  const contentChanged = ['name', 'valueText', 'category', 'tipoPatrimonio'].some((k) => k in patch);
  return rows.map((row) => {
    if (row.id !== id || row.saveStatus === 'saved') return row;
    const next = { ...row, ...patch };
    // Editar conteúdo após falha gera nova identidade (recalculada contando as já gravadas);
    // linha gravada é imutável e conserva o importId.
    if (contentChanged && !('importId' in patch)) next.importId = undefined;
    return next;
  });
}

/** Congela o importId de cada item confirmado na sua linha, antes da tentativa de gravação. */
export function stampImportIds(rows: ImportPreviewRow[], items: ImportConfirmedItem[]): ImportPreviewRow[] {
  const byRow = new Map(items.map((i) => [i.rowId, i.importId]));
  return rows.map((row) => (byRow.has(row.id) ? { ...row, importId: byRow.get(row.id) } : row));
}

export function removeRow(rows: ImportPreviewRow[], id: string): ImportPreviewRow[] {
  return rows.filter((row) => row.id !== id);
}

/** Somente linhas válidas viram itens confirmados; inválidas/sem valor nunca são salvas. */
function hashText(text: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193);
    h2 = Math.imul(h2 + text.charCodeAt(i), 31);
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

/**
 * importId determinístico por conteúdo + ocorrência no lote: reimportar o mesmo
 * texto (mesmo após recarregar/resposta perdida) gera o mesmo ID e não duplica;
 * duas linhas idênticas legítimas no mesmo lote diferem pela ocorrência.
 * Nome semelhante sozinho nunca é identificador.
 */
export function makeImportId(item: { name: string; value: number; category: string; tipo_patrimonio: TipoPatrimonio }, occurrence: number, month: string): string {
  const key = [month, normalizeName(item.name), item.value.toFixed(2), normalizeName(item.category), item.tipo_patrimonio, occurrence].join('|');
  return `imp_${hashText(key)}`;
}

/** Já existe despesa gravada com este importId? (manual, sem importId, nunca casa) */
export function isImportAlreadySaved(expenses: Array<{ importId?: string }>, importId: string): boolean {
  return !!importId && expenses.some((e) => e.importId === importId);
}

export function confirmedItems(rows: ImportPreviewRow[], month = ''): ImportConfirmedItem[] {
  const occurrences = new Map<string, number>();
  const items: ImportConfirmedItem[] = [];
  for (const row of rows) {
    const valid = isRowValid(row);
    // Linhas já gravadas participam da contagem de ocorrência (sem serem reenviadas):
    // sem isso, a 2ª de duas idênticas viraria ocorrência 0 na nova tentativa e
    // colidiria com o importId da 1ª.
    if (!valid && row.saveStatus !== 'saved') continue;
    const base = {
      name: row.name.trim(),
      value: rowValue(row) as number,
      category: row.category,
      tipo_patrimonio: row.tipoPatrimonio as TipoPatrimonio,
    };
    const occKey = [normalizeName(base.name), base.value.toFixed(2), normalizeName(base.category), base.tipo_patrimonio].join('|');
    const occurrence = occurrences.get(occKey) || 0;
    occurrences.set(occKey, occurrence + 1);
    if (!valid) continue;
    items.push({
      rowId: row.id,
      // Identidade congelada na 1ª tentativa tem prioridade: falha/edição de outra
      // linha nunca muda o importId desta linha.
      importId: row.importId || makeImportId(base, occurrence, month),
      ...base,
    });
  }
  return items;
}

/** Marca sucesso/falha por linha; linhas gravadas saem de confirmedItems (sem duplicar em nova tentativa). */
export function applySaveResults(rows: ImportPreviewRow[], results: ImportSaveResult[]): ImportPreviewRow[] {
  const byId = new Map(results.map((r) => [r.rowId, r]));
  return rows.map((row) => {
    const result = byId.get(row.id);
    if (!result || row.saveStatus === 'saved') return row;
    return result.success
      ? { ...row, saveStatus: 'saved' as const, saveError: undefined }
      : { ...row, saveStatus: 'failed' as const, saveError: result.error || 'Falha ao gravar' };
  });
}
