import type { Expense } from '../types';
import { normalizeName, parseBrazilianNumber } from './importParser';
import { getExpenseEffectiveMonth } from './expenseUtils';

/**
 * Despesas sugeridas para cliente novo (hamburgueria) e aviso de contas
 * vencendo nos próximos dias. Funções puras: nada aqui grava despesa.
 * A gravação acontece só na tela, após confirmação expressa do usuário,
 * pelo fluxo normal de cadastro (addExpenseWithInstallments).
 */

export interface SuggestedExpenseDef {
  id: string;
  name: string;
  /** Categorias preferidas, em ordem; usa a primeira que existir na loja. */
  categoryHints: string[];
  /** Nomes equivalentes: se já houver despesa com um deles no mês, é duplicidade. */
  aliases?: string[];
}

export const SUGGESTED_EXPENSES: SuggestedExpenseDef[] = [
  { id: 'aluguel', name: 'Aluguel', categoryHints: ['Aluguel'] },
  { id: 'energia', name: 'Energia elétrica', categoryHints: ['Luz', 'Consumo'], aliases: ['luz', 'conta de luz', 'energia'] },
  { id: 'agua', name: 'Água', categoryHints: ['Água', 'Consumo'], aliases: ['conta de água', 'conta de agua'] },
  { id: 'internet', name: 'Internet', categoryHints: ['Internet', 'Telefone'] },
  { id: 'telefone', name: 'Telefone', categoryHints: ['Telefone', 'Internet'] },
  { id: 'contador', name: 'Contador', categoryHints: ['Contador', 'Despesas Administrativas'] },
  { id: 'folha', name: 'Folha de pagamento (salários)', categoryHints: ['Salário dos Funcionários'], aliases: ['folha de pagamento', 'salários', 'salarios', 'salário dos funcionários'] },
  { id: 'encargos', name: 'Encargos da folha (INSS/FGTS)', categoryHints: ['Impostos', 'Salário dos Funcionários'], aliases: ['encargos', 'inss', 'fgts'] },
  { id: 'gas', name: 'Gás de cozinha', categoryHints: ['Consumo', 'Outros'], aliases: ['gás', 'gas'] },
  { id: 'embalagens', name: 'Embalagens e descartáveis', categoryHints: ['Embalagens e Descartáveis'], aliases: ['embalagens', 'descartáveis'] },
  { id: 'taxas-cartao', name: 'Taxas de cartão e maquininhas', categoryHints: ['Despesas Financeiras (Taxas de cartão + Aluguel Máquinas)'], aliases: ['taxas de cartão', 'taxa de cartão', 'maquininha', 'maquininhas'] },
  { id: 'sistema', name: 'Sistema / tecnologia', categoryHints: ['Tecnologia e Sistemas'], aliases: ['sistema', 'tecnologia e sistemas', 'software'] },
  { id: 'marketing', name: 'Marketing e anúncios', categoryHints: ['Marketing (Panfletos, Anúncios, etc)'], aliases: ['marketing', 'anúncios', 'anuncios'] },
  { id: 'limpeza', name: 'Produtos de limpeza e higiene', categoryHints: ['Produtos de Limpeza e Higiene'], aliases: ['limpeza', 'produtos de limpeza'] },
  { id: 'manutencao', name: 'Manutenção de equipamentos', categoryHints: ['Manutenção de equipamentos'], aliases: ['manutenção', 'manutencao'] },
  { id: 'motoboy', name: 'Motoboy / entregas', categoryHints: ['Motoboy'], aliases: ['motoboy', 'entregas', 'entregador'] },
  { id: 'impostos', name: 'Impostos (DAS-MEI etc.)', categoryHints: ['Impostos'], aliases: ['impostos', 'das-mei', 'das mei', 'das'] },
  { id: 'pro-labore', name: 'Pró-labore', categoryHints: ['Pró-labore'], aliases: ['pro-labore', 'pró labore'] },
  { id: 'seguranca', name: 'Segurança / alarme', categoryHints: ['Segurança'], aliases: ['segurança', 'seguranca', 'alarme'] },
  { id: 'comissoes', name: 'Comissões e gorjetas', categoryHints: ['Comissões/Gorjetas'], aliases: ['comissões', 'comissoes', 'gorjetas'] },
];

/** Categoria existente mais adequada: dica exata, depois parcial, depois "Outros", depois a primeira. */
export function resolveSuggestedCategory(hints: string[], categoryNames: string[]): string {
  const names = categoryNames.filter((n) => n && n.trim());
  if (names.length === 0) return '';
  for (const hint of hints) {
    const exact = names.find((n) => normalizeName(n) === normalizeName(hint));
    if (exact) return exact;
  }
  for (const hint of hints) {
    const h = normalizeName(hint);
    const partial = names.find((n) => {
      const nn = normalizeName(n);
      return nn.includes(h) || h.includes(nn);
    });
    if (partial) return partial;
  }
  return names.find((n) => normalizeName(n) === 'outros') || names[0];
}

export interface SuggestedExpenseRow {
  id: string;
  name: string;
  category: string;
  valueText: string;
  selected: boolean;
  /** Já existe despesa com o mesmo nome (ou equivalente) no mês em exibição. */
  alreadyExists: boolean;
}

/** Nomes (normalizados) das despesas cuja competência é o mês informado. */
export function existingNamesInMonth(expenses: Array<Partial<Expense>>, monthKey: string): Set<string> {
  const names = new Set<string>();
  for (const e of expenses) {
    if (e.description && getExpenseEffectiveMonth(e) === monthKey) {
      names.add(normalizeName(e.description));
    }
  }
  return names;
}

export function isSuggestedDuplicate(def: SuggestedExpenseDef, existingNormalized: Set<string>): boolean {
  if (existingNormalized.has(normalizeName(def.name))) return true;
  return (def.aliases || []).some((a) => existingNormalized.has(normalizeName(a)));
}

export function buildSuggestedRows(categoryNames: string[], existingNormalized: Set<string>): SuggestedExpenseRow[] {
  return SUGGESTED_EXPENSES.map((def) => {
    const alreadyExists = isSuggestedDuplicate(def, existingNormalized);
    return {
      id: def.id,
      name: def.name,
      category: resolveSuggestedCategory(def.categoryHints, categoryNames),
      valueText: '',
      selected: !alreadyExists,
      alreadyExists,
    };
  });
}

export interface SuggestedExpenseItem {
  name: string;
  value: number;
  category: string;
}

/**
 * Itens que podem ser gravados: marcados, sem duplicidade no mês,
 * com valor válido maior que zero e categoria existente.
 * Sem valor ou desmarcado nunca entra.
 */
export function confirmableSuggestedItems(rows: SuggestedExpenseRow[]): SuggestedExpenseItem[] {
  const items: SuggestedExpenseItem[] = [];
  for (const row of rows) {
    if (!row.selected || row.alreadyExists || !row.category) continue;
    const value = parseBrazilianNumber(row.valueText);
    if (value === null || !(value > 0)) continue;
    items.push({ name: row.name, value, category: row.category });
  }
  return items;
}

/**
 * Contas não pagas vencendo hoje ou nos próximos `days` dias (inclusive).
 * Vencidas e pagas ficam de fora; sem data de vencimento também.
 */
export function expensesDueInNextDays<T extends Partial<Expense>>(
  expenses: T[],
  days = 7,
  today: Date = new Date(),
): T[] {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const limit = new Date(start);
  limit.setDate(limit.getDate() + days);
  return expenses
    .filter((e) => {
      if (e.paid || !e.dueDate) return false;
      const due = new Date(`${e.dueDate}T00:00:00`);
      if (Number.isNaN(due.getTime())) return false;
      return due.getTime() >= start.getTime() && due.getTime() <= limit.getTime();
    })
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
}
