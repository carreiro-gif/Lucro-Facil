import { ParsedImportItem, normalizeName, parseBrazilianNumber } from './importParser';
import { MeasureUnit } from '../types';

/**
 * Prévia editável da importação de insumos por texto (Etapa 2B3).
 * Nada aqui grava: só monta/valida linhas para confirmação expressa na tela,
 * que salva pelo fluxo atual (addIngredient). Sem cálculo de custo novo.
 */

export interface IngredientPreviewRow {
  id: string;
  name: string;
  /** Preço do pacote como texto (ex.: "24,90"), editável na prévia. */
  priceText: string;
  /** Quantidade do pacote como texto (ex.: "500"), editável na prévia. */
  quantityText: string;
  unit: MeasureUnit;
  categoryId: string;
  /** Explicação quando a unidade colada foi convertida (kg→g, l→ml, dúzia→un). */
  unitHint?: string;
  raw: string;
  duplicate: boolean;
  /** Só linhas marcadas e válidas são salvas. Duplicadas nascem desmarcadas. */
  include: boolean;
}

export const MAX_IMPORT_LINES = 200;

let rowSeq = 0;

function formatNumberText(value: number): string {
  return Number.isInteger(value) ? String(value) : String(value).replace('.', ',');
}

/**
 * Converte a unidade detectada no texto para as unidades do cadastro de
 * insumos (UN/G/ML, as mesmas do formulário manual), ajustando a quantidade:
 * 5 kg vira 5000 g; 2 l vira 2000 ml; 1 dúzia vira 12 un.
 * Caixa/pacote não têm conteúdo conhecido: viram UN com a quantidade colada,
 * e a prévia avisa para conferir.
 */
export function convertImportedUnit(
  unit: string | null,
  quantity: number | null,
): { unit: MeasureUnit; quantity: number | null; unitHint?: string } {
  const u = (unit || '').toLowerCase();
  if (u === 'kg') {
    return {
      unit: MeasureUnit.G,
      quantity: quantity === null ? null : quantity * 1000,
      unitHint: 'veio em kg, convertido para gramas',
    };
  }
  if (u === 'g') return { unit: MeasureUnit.G, quantity };
  if (u === 'l') {
    return {
      unit: MeasureUnit.ML,
      quantity: quantity === null ? null : quantity * 1000,
      unitHint: 'veio em litros, convertido para ml',
    };
  }
  if (u === 'ml') return { unit: MeasureUnit.ML, quantity };
  if (u === 'dz' || u === 'duzia' || u === 'dúzia') {
    return {
      unit: MeasureUnit.UN,
      quantity: quantity === null ? null : quantity * 12,
      unitHint: 'veio em dúzias, convertido para unidades',
    };
  }
  if (u === 'cx' || u === 'caixa' || u === 'pct' || u === 'pacote') {
    return {
      unit: MeasureUnit.UN,
      quantity,
      unitHint: 'veio como caixa/pacote: confira quantas unidades vêm dentro',
    };
  }
  // un/unidade/unidades ou nenhuma unidade detectada: padrão do cadastro manual.
  return { unit: MeasureUnit.UN, quantity };
}

export function buildIngredientPreviewRows(items: ParsedImportItem[]): IngredientPreviewRow[] {
  return items.map((item) => {
    const converted = convertImportedUnit(item.unit, item.quantity);
    return {
      id: `ing-row-${++rowSeq}`,
      name: item.name,
      priceText: item.value === null ? '' : item.value.toFixed(2).replace('.', ','),
      quantityText: converted.quantity === null ? '1' : formatNumberText(converted.quantity),
      unit: converted.unit,
      categoryId: '',
      unitHint: converted.unitHint,
      raw: item.raw,
      duplicate: item.duplicate,
      include: !item.duplicate,
    };
  });
}

/**
 * Re-sinaliza duplicidades após edição na prévia (nome igual a insumo já
 * cadastrado ou repetido na própria lista). Nunca descarta nem desmarca
 * sozinho uma linha que o usuário marcou de propósito: só atualiza o aviso.
 */
export function markIngredientDuplicates(
  rows: IngredientPreviewRow[],
  existingNames: string[],
): IngredientPreviewRow[] {
  const existing = new Set(existingNames.map(normalizeName));
  const seen = new Set<string>();
  return rows.map((row) => {
    const key = normalizeName(row.name);
    const duplicate = !!key && (existing.has(key) || seen.has(key));
    if (key) seen.add(key);
    return duplicate === row.duplicate ? row : { ...row, duplicate };
  });
}

export function rowPrice(row: IngredientPreviewRow): number | null {
  if (!row.priceText.trim()) return null;
  return parseBrazilianNumber(row.priceText);
}

export function rowQuantity(row: IngredientPreviewRow): number | null {
  if (!row.quantityText.trim()) return null;
  return parseBrazilianNumber(row.quantityText);
}

/** Motivo em linguagem simples quando a linha ainda não pode ser salva. */
export function ingredientRowProblem(row: IngredientPreviewRow): string | null {
  if (!row.name.trim()) return 'Falta o nome';
  const price = rowPrice(row);
  if (price === null) return 'Falta o preço do pacote';
  if (price <= 0) return 'Preço precisa ser maior que zero';
  const quantity = rowQuantity(row);
  if (quantity === null) return 'Falta a quantidade do pacote';
  if (quantity <= 0) return 'Quantidade precisa ser maior que zero';
  return null;
}

export function isIngredientRowValid(row: IngredientPreviewRow): boolean {
  return ingredientRowProblem(row) === null;
}

export interface IngredientToSave {
  rowId: string;
  name: string;
  unit: MeasureUnit;
  price: number;
  packageQuantity: number;
  categoryId?: string;
}

/** Somente linhas marcadas E válidas viram cadastro; o resto fica na prévia. */
export function ingredientRowsToSave(rows: IngredientPreviewRow[]): IngredientToSave[] {
  return rows
    .filter((row) => row.include && isIngredientRowValid(row))
    .map((row) => ({
      rowId: row.id,
      name: row.name.trim(),
      unit: row.unit,
      price: rowPrice(row) as number,
      packageQuantity: rowQuantity(row) as number,
      categoryId: row.categoryId || undefined,
    }));
}

export function updateIngredientRow(
  rows: IngredientPreviewRow[],
  id: string,
  patch: Partial<IngredientPreviewRow>,
): IngredientPreviewRow[] {
  return rows.map((row) => (row.id === id ? { ...row, ...patch } : row));
}

export function removeIngredientRow(rows: IngredientPreviewRow[], id: string): IngredientPreviewRow[] {
  return rows.filter((row) => row.id !== id);
}
