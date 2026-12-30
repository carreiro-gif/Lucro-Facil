import type { BrendiOrder, GlobalState, StoreInfo } from '../types';
import { resolveComboCategories } from './stateSanitizer';

/**
 * Isolamento entre lojas (regra do dono: nunca pode existir vazamento).
 *
 * Pedidos Brendi são gravados por usuário (users/{uid}/brendi_orders) e cada
 * pedido carrega o merchantId da loja Brendi de origem. Uma loja do sistema
 * só enxerga pedidos cujo merchantId é exatamente o UUID Brendi ligado a ela
 * (storeInfo.brendiStoreUuid). Loja sem ligação não enxerga pedido nenhum.
 *
 * Compatibilidade: conta com uma única loja e integração Brendi configurada
 * usa o UUID da integração (não há outra loja para vazar). Com mais de uma
 * loja, sem ligação explícita na loja aberta, o resultado é vazio — nunca
 * os pedidos de outra loja.
 */
export function resolveStoreBrendiUuid(params: {
  storeInfo?: Pick<StoreInfo, 'brendiStoreUuid'> | null;
  integrationStoreUuid?: string | null;
  accountStoreCount?: number;
}): string | null {
  const linked = params.storeInfo?.brendiStoreUuid?.trim();
  if (linked) return linked;
  const integration = params.integrationStoreUuid?.trim();
  if (integration && (params.accountStoreCount ?? 0) <= 1) return integration;
  return null;
}

export function filterBrendiOrdersForStore(
  orders: BrendiOrder[],
  linkedBrendiUuid: string | null
): BrendiOrder[] {
  if (!linkedBrendiUuid) return [];
  const linked = linkedBrendiUuid.trim().toLowerCase();
  return (orders || []).filter(
    (order) => (order.merchantId || '').trim().toLowerCase() === linked
  );
}

export function filterBrendiOrdersByMonthForStore(
  byMonth: Record<string, BrendiOrder[]>,
  linkedBrendiUuid: string | null
): Record<string, BrendiOrder[]> {
  const result: Record<string, BrendiOrder[]> = {};
  for (const [month, orders] of Object.entries(byMonth || {})) {
    result[month] = filterBrendiOrdersForStore(orders, linkedBrendiUuid);
  }
  return result;
}

export type ReplicationType =
  | 'all'
  | 'ingredients'
  | 'products'
  | 'combos'
  | 'expenses'
  | 'categories'
  | 'cfi'
  | 'platform';

/**
 * Monta o novo estado da loja de destino a partir de cópias profundas das
 * seções replicadas. Cópia profunda é obrigatória: compartilhar referência
 * entre lojas faz edição numa loja aparecer na outra (vazamento).
 * A identidade da loja de destino (storeInfo, incluindo a ligação Brendi
 * dela) nunca é substituída pela da origem.
 */
export function buildReplicatedStoreData(
  source: GlobalState,
  target: GlobalState,
  type: string
): GlobalState {
  const clone = <T,>(value: T): T =>
    value === undefined ? value : JSON.parse(JSON.stringify(value));

  if (type === 'all') {
    return { ...clone(source), storeInfo: clone(target.storeInfo) };
  }

  const newData: GlobalState = { ...target };
  switch (type as ReplicationType) {
    case 'ingredients':
      newData.ingredients = clone(source.ingredients || []);
      break;
    case 'products':
      newData.products = clone(source.products || []);
      break;
    case 'combos':
      newData.combos = clone(source.combos || []);
      newData.comboCategories = resolveComboCategories({
        stateCategories: source.comboCategories || newData.comboCategories,
        combos: newData.combos,
      });
      break;
    case 'expenses':
      newData.expenses = clone(source.expenses || []);
      break;
    case 'categories':
      newData.categories = clone(source.categories || []);
      newData.suppliers = clone(source.suppliers || []);
      break;
    case 'cfi':
      newData.cfi = clone(source.cfi);
      break;
    case 'platform':
      newData.platformConfig = clone(source.platformConfig);
      break;
    default:
      throw new Error(`Tipo de replicação desconhecido: ${type}`);
  }
  return newData;
}

/** Seções que a replicação de cada tipo deve ter gravado, para conferência. */
export function replicatedSections(type: string): string[] {
  switch (type) {
    case 'all':
      return ['ingredients', 'products', 'combos', 'expenses', 'cfi', 'platformConfig'];
    case 'ingredients':
      return ['ingredients'];
    case 'products':
      return ['products'];
    case 'combos':
      return ['combos', 'comboCategories'];
    case 'expenses':
      return ['expenses'];
    case 'categories':
      return ['categories', 'suppliers'];
    case 'cfi':
      return ['cfi'];
    case 'platform':
      return ['platformConfig'];
    default:
      return [];
  }
}
