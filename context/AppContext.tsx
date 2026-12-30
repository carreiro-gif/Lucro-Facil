
import React, { createContext, useContext, useState, ReactNode, useEffect, useRef, useCallback, useMemo } from 'react';
import { GlobalState, Ingredient, Product, Expense, MonthlyData, CfiConfig, PlatformConfig, Category, IngredientCategory, Supplier, FixedCostMode, Combo, ComboPackagingDeductionMode, StoreInfo, MenuCategory, PurchaseEntry, SupplierMapping, SalesTransaction, Collaborator, CollaboratorPayment, CollaboratorMeal, PaymentMethod, PaymentFrequency, AccountReceivable, CustomReceivableOrigin, AccountReceivablePayment, ReceivablePaymentMethod, ReceivableStatus, BrendiOrder, CategoryRankingItem, RealtimeMonthMetrics, UserIntegrationBrendi, VariableCost, OfficialFinancialMetrics } from '../types';
import { DEFAULT_COMBO_PROFIT_MARGIN, DEFAULT_PRODUCT_PROFIT_MARGIN, EMPTY_STATE, ESSENTIAL_COMBO_CATEGORIES, INITIAL_INGREDIENT_CATEGORIES } from '../constants';
import { useAuth } from './AuthContext';
import { onSnapshot, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { BrendiConsolidatedReport, isCorruptedBrendiImportTransaction } from '../utils/brendiReportParser';
import { bulkUpdateCombos } from '../utils/comboBulkPricing';
import { getExpenseEffectiveMonth, isJuridicaExpense } from '../utils/expenseUtils';
import { totalCfiPercent } from '../utils/cfiCalc';
import { calculateRealSalesPeriodCmv } from '../services/realSalesCmvService';
import { calculateComboCmv, calculateComboCmvBreakdown, ComboCmvBreakdown } from '../components/pricing/comboPricingAdapter';
import { readLegacyComboCategoriesFromStorage, resolveComboCategories, sanitizeDefaultMargin } from '../utils/stateSanitizer';
import {
  resolveCatalogProduct,
  resolveProductCategory,
  resolveProductCost,
  ResolvedCatalogProduct,
  ResolvedProductCost,
} from '../services/catalogAdapter';
import {
  BrendiCursor,
  BrendiMonthCacheMeta,
  BrendiRangeQueryResult,
  createEmptyMonthMeta,
  fetchBrendiOrdersByDateRange,
  fetchBrendiOrdersForMonth,
  flattenBrendiOrdersByMonth,
  mergeBrendiOrdersByMonth,
  subscribeBrendiMonthRealtime,
} from '../services/brendiOrdersService';
import {
  getCurrentSaoPauloMonthKey,
  getMonthDateBounds,
  isValidDateKey,
  isValidMonthKey,
} from '../utils/brendiDate';
import {
  filterBrendiOrdersByMonthForStore,
  resolveStoreBrendiUuid,
} from '../utils/storeIsolation';

export function computeContextIngredientRealCost(
  ing: Ingredient,
  allIngredients: Ingredient[],
  visited = new Set<string>()
): number {
  if (!ing.packageQuantity || ing.packageQuantity <= 0) return 0;

  if (visited.has(ing.id)) return 0;
  visited.add(ing.id);

  let basePrice = ing.price;
  if (ing.isSubRecipe && ing.ingredients) {
    basePrice = ing.ingredients.reduce((total, item) => {
      const subIng = allIngredients.find(i => i.id === item.ingredientId);
      if (!subIng) return total;
      const realPrice = computeContextIngredientRealCost(subIng, allIngredients, new Set(visited));
      return total + (realPrice * item.quantity);
    }, 0);
  }

  const realQty = ing.packageQuantity * (1 - (ing.lossPercent / 100));
  if (realQty <= 0) return 0;
  return basePrice / realQty;
}

export function createCatalogContextResolvers(params: {
  products: Product[];
  ingredients: Ingredient[];
  menuCategories: MenuCategory[];
}) {
  const safeProducts = params.products || [];
  const safeIngredients = params.ingredients || [];
  const safeMenuCategories = params.menuCategories || [];

  const calculateNormalizedContextProductCmv = (
    normalizedProd: Product,
    normalizedIngredients: Ingredient[]
  ): number => {
    return (normalizedProd.ingredients || []).reduce((total, item) => {
      const ing = normalizedIngredients.find(i => i.id === item.ingredientId);
      if (!ing) return total;
      const realPrice = computeContextIngredientRealCost(ing, normalizedIngredients);
      return total + (realPrice * item.quantity);
    }, 0);
  };

  const contextCalculator = {
    calculateProductCmv: calculateNormalizedContextProductCmv,
    engineLabel: 'AppContext.getIngredientRealCost',
  };

  const resolveProductCostInfo = (prod: Product): ResolvedProductCost => {
    return resolveProductCost(prod, safeIngredients, {
      calculator: contextCalculator,
    });
  };

  const resolveCatalogProductItem = (prod: Product): ResolvedCatalogProduct => {
    return resolveCatalogProduct({
      product: prod,
      ingredients: safeIngredients,
      menuCategories: safeMenuCategories,
      calculator: contextCalculator,
    });
  };

  const getProductCMV = (prod: Product): number => {
    const resolved = resolveProductCostInfo(prod);
    return resolved.hasValidCost ? resolved.unitCmv : 0;
  };

  const getSortedProducts = (): Product[] => {
    const catOrderById: Record<string, number> = {};
    const catOrderByName: Record<string, number> = {};
    safeMenuCategories.forEach(c => {
      catOrderById[c.id] = c.order;
      catOrderByName[c.name] = c.order;
    });

    return [...safeProducts].sort((a, b) => {
      const catA = resolveProductCategory(a, safeMenuCategories);
      const catB = resolveProductCategory(b, safeMenuCategories);
      const orderA = (catA.categoryId ? catOrderById[catA.categoryId] : undefined) ?? catOrderByName[catA.categoryName] ?? 999;
      const orderB = (catB.categoryId ? catOrderById[catB.categoryId] : undefined) ?? catOrderByName[catB.categoryName] ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.order - b.order;
    });
  };

  const getCmvAvgPercent = (): number => {
    let totalPct = 0;
    let count = 0;

    safeProducts.forEach(p => {
      const resolvedCost = resolveProductCostInfo(p);
      const cost = resolvedCost.hasValidCost ? resolvedCost.unitCmv : 0;
      const price = p.fixedPriceStore || 0;
      if (resolvedCost.hasValidCost && cost > 0 && price > 0) {
        totalPct += (cost / price) * 100;
        count++;
      }
    });

    if (count > 0) {
      return totalPct / count;
    }
    return 35;
  };

  return {
    resolveProductCostInfo,
    resolveCatalogProductItem,
    getProductCMV,
    getSortedProducts,
    getCmvAvgPercent,
  };
}

interface AppContextType extends GlobalState {
  addIngredient: (ing: Ingredient) => void;
  updateIngredient: (id: string, ing: Partial<Ingredient>) => void;
  deleteIngredient: (id: string) => void;
  
  addIngredientCategory: (name: string) => void;
  updateIngredientCategory: (id: string, name: string) => void;
  deleteIngredientCategory: (id: string) => void;
  reorderIngredientCategory: (id: string, direction: 'up' | 'down') => void;
  addProduct: (prod: Product) => void;
  updateProduct: (id: string, prod: Partial<Product>) => void;
  bulkUpdateProductsPricing: (key: string, value: number) => void;
  bulkUpdateCombosPricing: (key: string, value: number) => void;
  deleteProduct: (id: string) => void;
  reorderProduct: (id: string, direction: 'up' | 'down') => void;

  addMenuCategory: (name: string) => void;
  updateMenuCategory: (id: string, name: string) => void;
  deleteMenuCategory: (id: string) => void;
  reorderMenuCategory: (id: string, direction: 'up' | 'down') => void;

  addCombo: (combo: Combo) => void;
  updateCombo: (id: string, combo: Partial<Combo>) => void;
  deleteCombo: (id: string) => void;
  setComboCategories: (categories: string[]) => void;
  addComboCategory: (name: string) => void;
  renameComboCategory: (oldName: string, newName: string) => void;
  deleteComboCategory: (name: string) => void;
  reorderComboCategory: (name: string, direction: -1 | 1) => void;
  updateDefaultMargins: (margins: { productMargin?: number; comboMargin?: number }) => void;
  
  addExpense: (exp: Expense) => void;
  updateExpense: (id: string, exp: Partial<Expense>) => void;
  updateExpenseAndFutureInstallments: (id: string, exp: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  addExpenseWithInstallments: (baseExp: Omit<Expense, 'id' | 'installment'>, installments: number) => void;
  beginStatePersistenceConfirmation: (expectedImportIds?: string[]) => { promise: Promise<StoreSaveResult>; cancel: () => void };
  retryStatePersistence: () => Promise<StoreSaveResult>;
  
  addCategory: (cat: Category) => void;
  deleteCategory: (id: string) => void;
  
  addSupplier: (sup: Supplier) => void;
  deleteSupplier: (id: string) => void;
  
  updateCfi: (cfi: Partial<CfiConfig>) => void;
  updatePlatformConfig: (cfg: Partial<PlatformConfig>) => void;
  updateMonthlyRevenue: (data: MonthlyData[]) => void;
  updateStoreInfo: (info: Partial<StoreInfo>) => void;
  
  addPurchaseEntry: (entry: PurchaseEntry) => void;
  deletePurchaseEntry: (id: string) => void;
  addSupplierMapping: (mapping: SupplierMapping) => void;
  updateIngredientPriceFromXML: (ingredientId: string, newPrice: number) => void;
  
  addSalesTransaction: (trans: SalesTransaction) => void;
  addSalesTransactionsBatch: (transList: SalesTransaction[]) => void;
  deleteSalesTransaction: (id: string) => void;
  clearSalesTransactions: () => void;
  clearSalesTransactionsByMonth: (month: string) => void;
  updateMonthlyRevenueFromIntegration: (month: string, revenue: number) => void;
  syncIfoodSubscriptionAndCampaign: (brendiConfig?: UserIntegrationBrendi) => void;
  addBrendiConsolidatedReport: (report: BrendiConsolidatedReport) => void;
  removeBrendiConsolidatedReport: (reportId: string) => void;
  sanitizeCorruptedBrendiSales: () => { removedCount: number; affectedMonths: string[] };

  // Collaborators
  addCollaborator: (collab: Collaborator) => void;
  updateCollaborator: (id: string, collab: Partial<Collaborator>) => void;
  deleteCollaborator: (id: string) => void;
  addCustomCollaboratorRole: (roleName: string) => void;
  addCollaboratorPayment: (payment: CollaboratorPayment, options?: { skipExpenseSync?: boolean }) => void;
  addCollaboratorPaymentsBatch: (payments: CollaboratorPayment[], options?: { consolidateToExpenses?: boolean; consolidatedTitle?: string; expenseCategory?: string }) => void;
  updateCollaboratorPaymentStatus: (id: string, status: 'pago' | 'pendente' | 'parcial', updateData?: { amountPaid?: number; paymentMethod?: PaymentMethod; paymentDate?: string }) => void;
  deleteCollaboratorPayment: (id: string) => void;
  closeCollaboratorPayments: (params: {
    paymentIds: string[];
    amountToPay?: number;
    paymentMethod: PaymentMethod;
    paymentDate: string;
    consolidateToExpenses?: boolean;
    consolidatedTitle?: string;
    expenseCategory?: string;
    notes?: string;
  }) => void;
  consolidateLegacyCollaboratorExpenses: () => { consolidatedCount: number };

  // Meals & Benefits
  addCollaboratorMeal: (meal: CollaboratorMeal) => void;
  updateCollaboratorMeal: (id: string, meal: Partial<CollaboratorMeal>) => void;
  deleteCollaboratorMeal: (id: string) => void;
  addCollaboratorMealsBatch: (meals: CollaboratorMeal[]) => void;

  // Accounts Receivable
  addAccountReceivable: (item: AccountReceivable) => void;
  updateAccountReceivable: (id: string, item: Partial<AccountReceivable>) => void;
  markAccountReceivableAsReceived: (id: string, receivedDate?: string) => void;
  deleteAccountReceivable: (id: string) => void;
  addReceivablePayment: (
    receivableId: string, 
    payment: { amount: number; date: string; paymentMethod: ReceivablePaymentMethod; notes?: string; nextDueDate?: string }
  ) => void;
  deleteReceivablePayment: (receivableId: string, paymentId: string) => void;
  addCustomReceivableOrigin: (name: string) => boolean;
  updateCustomReceivableOrigin: (id: string, name: string) => boolean;
  toggleCustomReceivableOriginStatus: (id: string, active: boolean) => void;
  deleteCustomReceivableOrigin: (id: string) => { action: 'deleted' | 'disabled' };

  // Variable Costs Actions
  addVariableCost: (cost: VariableCost) => void;
  updateVariableCost: (id: string, cost: Partial<VariableCost>) => void;
  deleteVariableCost: (id: string) => void;
  addVariableCostsBatch: (costs: VariableCost[]) => void;
  importDeliveryFeesFromCollaborators: (period: string) => { importedCount: number };
  
  setFixedCostMode: (mode: FixedCostMode) => void;
  resetSystem: () => void;
  updateResetPassword: (newPassword: string) => void;
  
  getIngredientRealCost: (ing: Ingredient) => number;
  getProductCMV: (prod: Product) => number;
  resolveProductCostInfo: (prod: Product) => ResolvedProductCost;
  resolveCatalogProductItem: (prod: Product) => ResolvedCatalogProduct;
  calculateFixedCostPercent: (currentMonth?: string) => number;
  calculateTotalCfiPercent: () => number;
  getSortedProducts: () => Product[];
  getCmvAvgPercent: () => number;
  calculateBreakEven: (month: string) => number;
  getOfficialFinancialMetrics: (monthKey?: string) => OfficialFinancialMetrics;
  brendiOrders: BrendiOrder[];
  brendiOrdersByMonth: Record<string, BrendiOrder[]>;
  brendiMonthsMeta: Record<string, BrendiMonthCacheMeta>;
  activeBrendiMonthKey: string;
  ensureBrendiMonthLoaded: (
    monthKey: string,
    options?: { force?: boolean; maxPages?: number }
  ) => Promise<BrendiRangeQueryResult>;
  loadMoreBrendiOrdersForMonth: (monthKey: string) => Promise<BrendiRangeQueryResult>;
  refreshBrendiMonth: (monthKey: string) => Promise<BrendiRangeQueryResult>;
  fetchBrendiOrdersForRange: (
    startDateKey: string,
    endDateKey: string,
    options?: { cursor?: BrendiCursor | null; maxPages?: number }
  ) => Promise<BrendiRangeQueryResult>;
  isBrendiSyncing: boolean;
  getComboCMV: (combo: Combo, options?: { packagingDeductionMode?: ComboPackagingDeductionMode }) => number;
  getComboCmvBreakdown: (combo: Combo, packagingDeductionMode?: ComboPackagingDeductionMode) => ComboCmvBreakdown;
  getRealtimeMonthMetrics: (monthKey?: string) => RealtimeMonthMetrics;
  getCategoryRanking: (monthKey?: string) => CategoryRankingItem[];
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const STORE_SAVE_DEBOUNCE_MS = 1200;

export interface PersistedStateSnapshot<T> {
  storeId: string;
  state: T;
}

export const isValidPersistenceScopeId = (id: string | null | undefined): id is string =>
  typeof id === 'string' && id.trim().length > 0 && !id.includes('/');

export function shouldEmitStatePersistence<T>(
  previous: PersistedStateSnapshot<T> | null,
  nextStoreId: string,
  nextState: T
): boolean {
  if (!isValidPersistenceScopeId(nextStoreId)) return false;
  if (!previous) return false;
  // Troca de loja não representa uma edição operacional.
  if (previous.storeId !== nextStoreId) return false;
  // Mudança apenas na referência do callback ou re-render com o mesmo estado não deve gravar.
  return !Object.is(previous.state, nextState);
};

export type StoreSaveResult =
  | { status: 'saved'; userId: string; storeId: string }
  | { status: 'failed'; userId: string; storeId: string; error: unknown }
  | { status: 'cancelled'; userId: string | null; storeId: string | null; reason: string };

interface StoreSaveWaiter {
  resolve: (result: StoreSaveResult) => void;
}

interface StoreSaveJob<T> {
  state: T;
  waiters: StoreSaveWaiter[];
}

interface StoreSaveScope<T> {
  key: string;
  userId: string;
  storeId: string;
  timer: ReturnType<typeof setTimeout> | null;
  pending: StoreSaveJob<T> | null;
  ready: StoreSaveJob<T> | null;
  running: boolean;
  idleWaiters: Array<() => void>;
}

export interface StoreSaveQueueOptions<T> {
  debounceMs?: number;
  getActiveScope: () => { userId: string | null; storeId: string | null };
  persist: (params: { userId: string; storeId: string; state: T }) => Promise<void> | void;
  onError?: (params: { userId: string; storeId: string; error: unknown }) => void;
}

/**
 * Fila de persistência serializada por (usuário, loja).
 * Cada solicitação devolve uma Promise que só resolve com sucesso quando o
 * estado persistido inclui aquela alteração (ou uma mais recente coalescida),
 * falha quando a gravação correspondente rejeita, ou cancelamento explícito
 * quando a solicitação ainda não iniciada sai do escopo ativo. Gravação já
 * iniciada permanece vinculada ao usuário/loja originais e nunca é
 * sobrescrita por outra fora de ordem: no máximo uma gravação por escopo.
 */
export function createDebouncedStoreSaveQueue<T>(options: StoreSaveQueueOptions<T>) {
  const debounceMs = options.debounceMs ?? STORE_SAVE_DEBOUNCE_MS;
  const scopes = new Map<string, StoreSaveScope<T>>();

  const makeKey = (userId: string, storeId: string) => `${userId}::${storeId}`;

  const settle = (job: StoreSaveJob<T> | null, result: StoreSaveResult) => {
    job?.waiters.forEach((waiter) => waiter.resolve(result));
  };

  const pump = async (scope: StoreSaveScope<T>): Promise<void> => {
    if (scope.running) return;
    scope.running = true;
    try {
      while (scope.ready) {
        const job = scope.ready;
        scope.ready = null;
        try {
          await options.persist({ userId: scope.userId, storeId: scope.storeId, state: job.state });
          settle(job, { status: 'saved', userId: scope.userId, storeId: scope.storeId });
        } catch (error) {
          options.onError?.({ userId: scope.userId, storeId: scope.storeId, error });
          settle(job, { status: 'failed', userId: scope.userId, storeId: scope.storeId, error });
        }
      }
    } finally {
      scope.running = false;
      if (!scope.pending && !scope.ready) {
        scope.idleWaiters.splice(0).forEach((resolve) => resolve());
        scopes.delete(scope.key);
      }
    }
  };

  const cancelScope = (scope: StoreSaveScope<T>, reason: string) => {
    if (scope.timer) clearTimeout(scope.timer);
    scope.timer = null;
    const result: StoreSaveResult = {
      status: 'cancelled', userId: scope.userId, storeId: scope.storeId, reason,
    };
    settle(scope.pending, result);
    settle(scope.ready, result);
    scope.pending = null;
    scope.ready = null;
    if (!scope.running) {
      scope.idleWaiters.splice(0).forEach((resolve) => resolve());
      scopes.delete(scope.key);
    }
  };

  const schedule = (params: { userId: string | null; storeId: string | null; state: T }): Promise<StoreSaveResult> => {
    const { userId, storeId, state } = params;
    if (!isValidPersistenceScopeId(userId) || !isValidPersistenceScopeId(storeId)) {
      return Promise.resolve({ status: 'cancelled', userId, storeId, reason: 'invalid-scope' });
    }
    const active = options.getActiveScope();
    if (active.userId !== userId || active.storeId !== storeId) {
      return Promise.resolve({ status: 'cancelled', userId, storeId, reason: 'outside-active-scope' });
    }

    const key = makeKey(userId, storeId);
    let scope = scopes.get(key);
    if (!scope) {
      scope = { key, userId, storeId, timer: null, pending: null, ready: null, running: false, idleWaiters: [] };
      scopes.set(key, scope);
    }
    const currentScope = scope;

    return new Promise<StoreSaveResult>((resolve) => {
      if (currentScope.pending) {
        // Coalescência: o estado mais recente inclui as alterações anteriores.
        currentScope.pending.state = state;
        currentScope.pending.waiters.push({ resolve });
      } else {
        currentScope.pending = { state, waiters: [{ resolve }] };
      }
      if (currentScope.timer) clearTimeout(currentScope.timer);
      currentScope.timer = setTimeout(() => {
        currentScope.timer = null;
        const job = currentScope.pending;
        currentScope.pending = null;
        if (!job) return;
        const current = options.getActiveScope();
        if (current.userId !== userId || current.storeId !== storeId) {
          settle(job, { status: 'cancelled', userId, storeId, reason: 'scope-changed-before-save' });
          if (!currentScope.running && !currentScope.ready) scopes.delete(key);
          return;
        }
        if (currentScope.ready) {
          currentScope.ready.state = job.state;
          currentScope.ready.waiters.push(...job.waiters);
        } else {
          currentScope.ready = job;
        }
        void pump(currentScope);
      }, debounceMs);
    });
  };

  const cancelOutsideScope = (activeUserId: string | null, activeStoreId: string | null) => {
    scopes.forEach((scope) => {
      if (scope.userId !== activeUserId || scope.storeId !== activeStoreId) {
        cancelScope(scope, 'scope-changed');
      }
    });
  };

  const cancelAll = () => {
    scopes.forEach((scope) => cancelScope(scope, 'cancelled-all'));
  };

  return {
    schedule,
    cancelStore: (userId: string, storeId: string) => {
      const scope = scopes.get(makeKey(userId, storeId));
      if (scope) cancelScope(scope, 'store-cancelled');
    },
    cancelOutsideScope,
    cancelAll,
    /**
     * Descarta gravações ainda não iniciadas da loja e espera a gravação
     * em andamento terminar. Obrigatório antes de uma escrita direta no
     * documento da loja (ex.: replicação entre lojas): sem isso, uma
     * gravação antiga em fila sobrescreve a escrita nova e a alteração
     * "some" (bug da replicação perdida em 2026-12-30).
     */
    discardPendingAndWaitIdle: (userId: string, storeId: string): Promise<void> => {
      const scope = scopes.get(makeKey(userId, storeId));
      if (!scope) return Promise.resolve();
      cancelScope(scope, 'superseded-by-direct-write');
      if (!scope.running) return Promise.resolve();
      return new Promise<void>((resolve) => scope.idleWaiters.push(resolve));
    },
    getPendingCount: () =>
      [...scopes.values()].filter((scope) => scope.pending || scope.ready).length,
    hasPending: (userId: string, storeId: string) => {
      const scope = scopes.get(makeKey(userId, storeId));
      return !!(scope && (scope.pending || scope.ready));
    },
  };
};

export function snapshotContainsImportIds(state: unknown, importIds: string[]): boolean {
  if (importIds.length === 0) return true;
  const expenses = (state as { expenses?: Array<{ importId?: string }> } | null)?.expenses;
  if (!Array.isArray(expenses)) return false;
  const present = new Set(expenses.map((e) => e?.importId).filter(Boolean));
  return importIds.every((id) => present.has(id));
}

interface ConfirmationWaiter {
  userId: string;
  storeId: string;
  expectedImportIds: string[];
  resolve: (result: StoreSaveResult) => void;
  timer: ReturnType<typeof setTimeout> | null;
  settled: boolean;
}

/**
 * Associação confirmação -> snapshot: a promessa só recebe o resultado de uma
 * emissão cujo snapshot contém TODOS os importIds solicitados. Emissão não
 * relacionada não confirma; sem emissão correspondente dentro do prazo, a
 * promessa resolve cancelada (retentativa segura via importId), nunca pendente.
 */
export function createPersistenceConfirmationRegistry(options?: { timeoutMs?: number }) {
  const timeoutMs = options?.timeoutMs ?? 15000;
  let waiters: ConfirmationWaiter[] = [];
  const settle = (w: ConfirmationWaiter, result: StoreSaveResult) => {
    if (w.settled) return;
    w.settled = true;
    if (w.timer) clearTimeout(w.timer);
    waiters = waiters.filter((x) => x !== w);
    w.resolve(result);
  };
  return {
    begin(userId: string | null, storeId: string, expectedImportIds: string[] = []) {
      if (!isValidPersistenceScopeId(userId)) {
        return {
          promise: Promise.resolve({ status: 'cancelled', userId, storeId, reason: 'invalid-scope' } as StoreSaveResult),
          cancel: () => {},
        };
      }
      let resolveFn: (r: StoreSaveResult) => void = () => {};
      const promise = new Promise<StoreSaveResult>((resolve) => { resolveFn = resolve; });
      const waiter: ConfirmationWaiter = { userId, storeId, expectedImportIds, resolve: resolveFn, timer: null, settled: false };
      waiter.timer = setTimeout(() => settle(waiter, {
        status: 'cancelled', userId, storeId, reason: 'confirmation-timeout-no-matching-emission',
      }), timeoutMs);
      waiters.push(waiter);
      return { promise, cancel: () => settle(waiter, { status: 'cancelled', userId, storeId, reason: 'confirmation-cancelled' }) };
    },
    onEmission(userId: string | null, storeId: string, state: unknown, result: Promise<StoreSaveResult>) {
      waiters
        .filter((w) => w.userId === userId && w.storeId === storeId && snapshotContainsImportIds(state, w.expectedImportIds))
        .forEach((w) => { void result.then((r) => settle(w, r)); });
    },
    cancelOutsideStore(activeUserId: string | null, activeStoreId: string) {
      [...waiters].filter((w) => w.userId !== activeUserId || w.storeId !== activeStoreId)
        .forEach((w) => settle(w, { status: 'cancelled', userId: w.userId, storeId: w.storeId, reason: 'scope-changed' }));
    },
    getPendingCount: () => waiters.length,
  };
}

export const AppProvider: React.FC<{ 
  children: ReactNode; 
  userId?: string | null;
  storeId: string;
  initialData?: GlobalState;
  accountStoreCount?: number;
  onStateChange?: (newState: GlobalState, sourceStoreId?: string) => Promise<StoreSaveResult> | StoreSaveResult | void;
}> = ({ children, userId = null, storeId, initialData, accountStoreCount = 1, onStateChange }) => {
  
  const [state, setState] = useState<GlobalState>(() => {
    if (initialData) {
        // DATA GUARD: Ensure all arrays are initialized even if missing in initialData (localStorage/Backup issues)
        return {
            ...EMPTY_STATE, // Base defaults
            ...initialData, // User data overwrites
            ingredients: initialData.ingredients || [],
            products: (initialData.products || []).map(p => ({
              ...p,
              ingredients: (p.ingredients || []).map(ing => ({ ...ing }))
            })),
            menuCategories: initialData.menuCategories || [],
            combos: initialData.combos || [],
            comboCategories: resolveComboCategories({
              stateCategories: initialData.comboCategories,
              combos: initialData.combos || [],
              legacyLocalStorageCategories: Array.isArray(initialData.comboCategories)
                ? undefined
                : readLegacyComboCategoriesFromStorage(),
            }),
            defaultProductProfitMargin: sanitizeDefaultMargin(
              initialData.defaultProductProfitMargin,
              DEFAULT_PRODUCT_PROFIT_MARGIN
            ),
            defaultComboProfitMargin: sanitizeDefaultMargin(
              initialData.defaultComboProfitMargin,
              DEFAULT_COMBO_PROFIT_MARGIN
            ),
            expenses: initialData.expenses || [],
            monthlyRevenue: initialData.monthlyRevenue || [],
            categories: initialData.categories || [],
            suppliers: initialData.suppliers || [],
            purchaseEntries: initialData.purchaseEntries || [],
            supplierMappings: initialData.supplierMappings || [],
            salesTransactions: (initialData.salesTransactions || []).filter((t: any) => !isCorruptedBrendiImportTransaction(t)),
            ingredientCategories: initialData.ingredientCategories || INITIAL_INGREDIENT_CATEGORIES,
            collaborators: initialData.collaborators || [],
            collaboratorPayments: initialData.collaboratorPayments || [],
            collaboratorMeals: initialData.collaboratorMeals || [],
            customCollaboratorRoles: initialData.customCollaboratorRoles || [],
            accountsReceivable: initialData.accountsReceivable || [],
            customReceivableOrigins: initialData.customReceivableOrigins || [],
            brendiConsolidatedReports: initialData.brendiConsolidatedReports || [],
            variableCosts: initialData.variableCosts || [],
            // Deep merge objects if necessary, but shallow merge for config objects usually suffices if they exist
            cfi: { ...EMPTY_STATE.cfi, ...(initialData.cfi || {}) },
            platformConfig: { 
                ifood: { ...EMPTY_STATE.platformConfig.ifood, ...(initialData.platformConfig?.ifood || {}) },
                food99: {
                  ...EMPTY_STATE.platformConfig.food99,
                  ...(initialData.platformConfig?.food99 || {}),
                  enabledCampaigns: {
                    ...EMPTY_STATE.platformConfig.food99.enabledCampaigns!,
                    ...(initialData.platformConfig?.food99?.enabledCampaigns || {}),
                  },
                  distanceBands:
                    initialData.platformConfig?.food99?.distanceBands?.map((b) => ({ ...b })) ??
                    EMPTY_STATE.platformConfig.food99.distanceBands?.map((b) => ({ ...b })),
                },
                keeta: {
                  ...EMPTY_STATE.platformConfig.keeta,
                  ...(initialData.platformConfig?.keeta || {}),
                  distanceBands:
                    initialData.platformConfig?.keeta?.distanceBands?.map((b) => ({ ...b })) ??
                    EMPTY_STATE.platformConfig.keeta.distanceBands?.map((b) => ({ ...b })),
                },
            }
        };
    }
    return {
      ...EMPTY_STATE,
      comboCategories: resolveComboCategories({
        combos: EMPTY_STATE.combos,
        legacyLocalStorageCategories: readLegacyComboCategoriesFromStorage(),
      }),
    };
  });

  const { user, emulatedUser } = useAuth();
  const activeUserId = emulatedUser ? emulatedUser.userId : (user ? user.uid : null);

  const activeBrendiMonthKey = useMemo(() => getCurrentSaoPauloMonthKey(), []);
  const [brendiOrdersByMonth, setBrendiOrdersByMonth] = useState<Record<string, BrendiOrder[]>>({});
  const [brendiMonthsMeta, setBrendiMonthsMeta] = useState<Record<string, BrendiMonthCacheMeta>>({});
  const [isBrendiSyncing, setIsBrendiSyncing] = useState<boolean>(false);

  const brendiScopeRef = useRef<string>('');
  const brendiOrdersByMonthRef = useRef<Record<string, BrendiOrder[]>>({});
  const brendiMonthsMetaRef = useRef<Record<string, BrendiMonthCacheMeta>>({});
  const brendiInFlightRef = useRef<Map<string, Promise<BrendiRangeQueryResult>>>(new Map());

const [userIntegrationBrendi, setUserIntegrationBrendi] = useState<UserIntegrationBrendi | null>(null);

  // Listen to user integrations config
  useEffect(() => {
    if (!activeUserId) {
      setUserIntegrationBrendi(null);
      return;
    }
    const userDocRef = doc(db, 'users', activeUserId);
    const unsub = onSnapshot(userDocRef, (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        setUserIntegrationBrendi(d.integrations?.brendi || null);
      }
    }, (err) => {
      console.warn('[AppContext] User integrations listener warning:', err);
    });
    return () => unsub();
  }, [activeUserId]);

  // ISOLAMENTO ENTRE LOJAS: pedidos Brendi são gravados por usuário, mas
  // esta loja só enxerga os do merchant ligado a ela. Loja sem ligação
  // (ex.: JK sem Brendi) enxerga zero pedidos — nunca os de outra loja.
  const linkedBrendiUuid = resolveStoreBrendiUuid({
    storeInfo: state.storeInfo,
    integrationStoreUuid: userIntegrationBrendi?.storeUuid,
    accountStoreCount,
  });
  const visibleBrendiOrdersByMonth = useMemo(
    () => filterBrendiOrdersByMonthForStore(brendiOrdersByMonth, linkedBrendiUuid),
    [brendiOrdersByMonth, linkedBrendiUuid]
  );
  const brendiOrders = useMemo(
    () => flattenBrendiOrdersByMonth(visibleBrendiOrdersByMonth),
    [visibleBrendiOrdersByMonth]
  );

  const updateBrendiMonthOrdersState = useCallback(
    (incomingOrders: BrendiOrder[]) => {
      if (!incomingOrders || incomingOrders.length === 0) return;
      const merged = mergeBrendiOrdersByMonth(brendiOrdersByMonthRef.current, incomingOrders);
      brendiOrdersByMonthRef.current = merged;
      setBrendiOrdersByMonth(merged);
    },
    []
  );

  const updateBrendiMonthMetaState = useCallback(
    (monthKey: string, updater: (prev: BrendiMonthCacheMeta) => BrendiMonthCacheMeta) => {
      const prevMeta = brendiMonthsMetaRef.current[monthKey] || createEmptyMonthMeta(monthKey);
      const nextMeta = updater(prevMeta);
      const nextMap = {
        ...brendiMonthsMetaRef.current,
        [monthKey]: nextMeta,
      };
      brendiMonthsMetaRef.current = nextMap;
      setBrendiMonthsMeta(nextMap);
    },
    []
  );

  const ensureBrendiMonthLoaded = useCallback(
    async (
      monthKey: string,
      options?: { force?: boolean; maxPages?: number }
    ): Promise<BrendiRangeQueryResult> => {
      const normalizedMonth = String(monthKey || '').trim();
      const loadedAt = new Date().toISOString();

      if (!isValidMonthKey(normalizedMonth)) {
        return {
          orders: [],
          rawFetchedCount: 0,
          pagesFetched: 0,
          hasMore: false,
          reachedSafetyLimit: false,
          isComplete: false,
          nextCursor: null,
          source: 'empty',
          error: `Mês inválido: "${normalizedMonth}".`,
          monthKey: normalizedMonth,
          startDateKey: '',
          endDateKey: '',
          loadedAt,
        };
      }

      const { startDateKey, endDateKey } = getMonthDateBounds(normalizedMonth);

      if (!activeUserId) {
        return {
          orders: [],
          rawFetchedCount: 0,
          pagesFetched: 0,
          hasMore: false,
          reachedSafetyLimit: false,
          isComplete: false,
          nextCursor: null,
          source: 'empty',
          error: 'Usuário/loja não autenticado.',
          monthKey: normalizedMonth,
          startDateKey,
          endDateKey,
          loadedAt,
        };
      }

      const scopeAtStart = `${activeUserId}::${storeId || ''}`;
      const existingMeta = brendiMonthsMetaRef.current[normalizedMonth];
      const existingOrders = brendiOrdersByMonthRef.current[normalizedMonth] || [];

      if (!options?.force && existingMeta?.status === 'complete') {
        return {
          orders: existingOrders,
          rawFetchedCount: existingMeta.rawFetchedCount,
          pagesFetched: existingMeta.pagesFetched,
          hasMore: existingMeta.hasMore,
          reachedSafetyLimit: existingMeta.reachedSafetyLimit,
          isComplete: existingMeta.isComplete,
          nextCursor: existingMeta.nextCursor,
          source: existingMeta.source,
          error: existingMeta.error,
          monthKey: normalizedMonth,
          startDateKey,
          endDateKey,
          loadedAt: existingMeta.loadedAt || loadedAt,
        };
      }

      const flightKey = `${scopeAtStart}::${normalizedMonth}`;
      const inFlight = brendiInFlightRef.current.get(flightKey);
      if (inFlight && !options?.force) {
        return inFlight;
      }

      updateBrendiMonthMetaState(normalizedMonth, (prev) => ({
        ...prev,
        status: 'loading',
        error: null,
      }));

      const promise = (async () => {
        try {
          const result = await fetchBrendiOrdersForMonth({
            userId: activeUserId,
            monthKey: normalizedMonth,
            maxPages: options?.maxPages,
            existingOrders: options?.force ? [] : existingOrders,
          });

          if (brendiScopeRef.current !== scopeAtStart) {
            return result;
          }

          if (result.orders.length > 0) {
            updateBrendiMonthOrdersState(result.orders);
          } else if (options?.force && !result.error) {
            const nextMap = { ...brendiOrdersByMonthRef.current };
            if (!nextMap[normalizedMonth]) {
              nextMap[normalizedMonth] = [];
              brendiOrdersByMonthRef.current = nextMap;
              setBrendiOrdersByMonth(nextMap);
            }
          }

          const finalOrdersCount =
            (brendiOrdersByMonthRef.current[normalizedMonth] || result.orders).length;

          updateBrendiMonthMetaState(normalizedMonth, (prev) => ({
            ...prev,
            monthKey: normalizedMonth,
            status: result.error
              ? 'error'
              : result.reachedSafetyLimit
              ? 'partial_limit'
              : 'complete',
            pagesFetched: result.pagesFetched,
            rawFetchedCount: result.rawFetchedCount,
            orderCount: finalOrdersCount,
            hasMore: result.hasMore,
            reachedSafetyLimit: result.reachedSafetyLimit,
            isComplete: result.isComplete,
            nextCursor: result.nextCursor,
            error: result.error,
            source: result.source,
            loadedAt: result.loadedAt,
          }));

          return result;
        } finally {
          if (brendiInFlightRef.current.get(flightKey) === promise) {
            brendiInFlightRef.current.delete(flightKey);
          }
        }
      })();

      brendiInFlightRef.current.set(flightKey, promise);
      return promise;
    },
    [activeUserId, storeId, updateBrendiMonthMetaState, updateBrendiMonthOrdersState]
  );

  const loadMoreBrendiOrdersForMonth = useCallback(
    async (monthKey: string): Promise<BrendiRangeQueryResult> => {
      const normalizedMonth = String(monthKey || '').trim();
      const loadedAt = new Date().toISOString();

      if (!isValidMonthKey(normalizedMonth) || !activeUserId) {
        return {
          orders: [],
          rawFetchedCount: 0,
          pagesFetched: 0,
          hasMore: false,
          reachedSafetyLimit: false,
          isComplete: false,
          nextCursor: null,
          source: 'empty',
          error: !activeUserId
            ? 'Usuário/loja não autenticado.'
            : `Mês inválido: "${normalizedMonth}".`,
          monthKey: normalizedMonth,
          startDateKey: '',
          endDateKey: '',
          loadedAt,
        };
      }

      const { startDateKey, endDateKey } = getMonthDateBounds(normalizedMonth);
      const prevMeta = brendiMonthsMetaRef.current[normalizedMonth];
      const existingOrders = brendiOrdersByMonthRef.current[normalizedMonth] || [];

      if (!prevMeta?.nextCursor) {
        return {
          orders: existingOrders,
          rawFetchedCount: prevMeta?.rawFetchedCount || 0,
          pagesFetched: prevMeta?.pagesFetched || 0,
          hasMore: false,
          reachedSafetyLimit: false,
          isComplete: Boolean(prevMeta?.isComplete),
          nextCursor: null,
          source: prevMeta?.source || 'empty',
          error: null,
          monthKey: normalizedMonth,
          startDateKey,
          endDateKey,
          loadedAt: prevMeta?.loadedAt || loadedAt,
        };
      }

      const scopeAtStart = `${activeUserId}::${storeId || ''}`;
      updateBrendiMonthMetaState(normalizedMonth, (prev) => ({
        ...prev,
        status: 'loading',
        error: null,
      }));

      const result = await fetchBrendiOrdersForMonth({
        userId: activeUserId,
        monthKey: normalizedMonth,
        cursor: prevMeta.nextCursor,
        existingOrders,
      });

      if (brendiScopeRef.current !== scopeAtStart) {
        return result;
      }

      if (result.orders.length > 0) {
        updateBrendiMonthOrdersState(result.orders);
      }

      const accumulatedPages = (prevMeta.pagesFetched || 0) + result.pagesFetched;
      const accumulatedRaw = (prevMeta.rawFetchedCount || 0) + result.rawFetchedCount;
      const finalOrdersCount =
        (brendiOrdersByMonthRef.current[normalizedMonth] || result.orders).length;

      updateBrendiMonthMetaState(normalizedMonth, (prev) => ({
        ...prev,
        monthKey: normalizedMonth,
        status: result.error
          ? 'error'
          : result.reachedSafetyLimit
          ? 'partial_limit'
          : 'complete',
        pagesFetched: accumulatedPages,
        rawFetchedCount: accumulatedRaw,
        orderCount: finalOrdersCount,
        hasMore: result.hasMore,
        reachedSafetyLimit: result.reachedSafetyLimit,
        isComplete: result.isComplete,
        nextCursor: result.nextCursor,
        error: result.error,
        source: result.source !== 'empty' ? result.source : prev.source,
        loadedAt: result.loadedAt,
      }));

      return {
        ...result,
        pagesFetched: accumulatedPages,
        rawFetchedCount: accumulatedRaw,
      };
    },
    [activeUserId, storeId, updateBrendiMonthMetaState, updateBrendiMonthOrdersState]
  );

  const refreshBrendiMonth = useCallback(
    (monthKey: string) => ensureBrendiMonthLoaded(monthKey, { force: true }),
    [ensureBrendiMonthLoaded]
  );

  const fetchBrendiOrdersForRange = useCallback(
    async (
      startDateKey: string,
      endDateKey: string,
      options?: { cursor?: BrendiCursor | null; maxPages?: number }
    ): Promise<BrendiRangeQueryResult> => {
      const loadedAt = new Date().toISOString();
      if (!activeUserId || !isValidDateKey(startDateKey) || !isValidDateKey(endDateKey)) {
        return {
          orders: [],
          rawFetchedCount: 0,
          pagesFetched: 0,
          hasMore: false,
          reachedSafetyLimit: false,
          isComplete: false,
          nextCursor: null,
          source: 'empty',
          error: !activeUserId
            ? 'Usuário/loja não autenticado.'
            : `Intervalo inválido: ${startDateKey} até ${endDateKey}.`,
          startDateKey,
          endDateKey,
          loadedAt,
        };
      }

      const scopeAtStart = `${activeUserId}::${storeId || ''}`;
      const result = await fetchBrendiOrdersByDateRange({
        userId: activeUserId,
        startDateKey,
        endDateKey,
        cursor: options?.cursor ?? null,
        maxPages: options?.maxPages,
      });

      if (brendiScopeRef.current !== scopeAtStart) {
        return result;
      }

      if (result.orders.length > 0) {
        updateBrendiMonthOrdersState(result.orders);
      }

      return result;
    },
    [activeUserId, storeId, updateBrendiMonthOrdersState]
  );

  // Limpa cache ao trocar usuário/loja, executa backfill paginado completo do mês ativo
  // e mantém listener em tempo real focado apenas na janela do mês atual.
  // Entrega B: NÃO atualiza monthlyRevenue automaticamente nesta etapa.
  useEffect(() => {
    const nextScope = `${activeUserId || ''}::${storeId || ''}`;
    brendiScopeRef.current = nextScope;
    brendiInFlightRef.current.clear();
    brendiOrdersByMonthRef.current = {};
    brendiMonthsMetaRef.current = {};
    setBrendiOrdersByMonth({});
    setBrendiMonthsMeta({});

    if (!activeUserId) {
      setIsBrendiSyncing(false);
      return;
    }

    let cancelled = false;
    setIsBrendiSyncing(true);

    ensureBrendiMonthLoaded(activeBrendiMonthKey, { force: true }).finally(() => {
      if (!cancelled && brendiScopeRef.current === nextScope) {
        setIsBrendiSyncing(false);
      }
    });

    const unsubscribe = subscribeBrendiMonthRealtime({
      userId: activeUserId,
      monthKey: activeBrendiMonthKey,
      onOrders: (liveOrders, meta) => {
        if (cancelled || brendiScopeRef.current !== nextScope) return;
        if (liveOrders.length > 0) {
          updateBrendiMonthOrdersState(liveOrders);
        }
        const count = (brendiOrdersByMonthRef.current[activeBrendiMonthKey] || liveOrders).length;
        updateBrendiMonthMetaState(activeBrendiMonthKey, (prev) => ({
          ...prev,
          monthKey: activeBrendiMonthKey,
          orderCount: count,
          isRealtimeAttached: true,
          source: prev.source === 'empty' && meta.source !== 'empty' ? meta.source : prev.source,
        }));
      },
      onError: (error) => {
        console.warn('[AppContext] Real-time brendi_orders listener warning:', error);
        if (cancelled || brendiScopeRef.current !== nextScope) return;
        updateBrendiMonthMetaState(activeBrendiMonthKey, (prev) => ({
          ...prev,
          isRealtimeAttached: false,
          error: prev.error || error.message,
        }));
      },
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [
    activeUserId,
    storeId,
    activeBrendiMonthKey,
    ensureBrendiMonthLoaded,
    updateBrendiMonthOrdersState,
    updateBrendiMonthMetaState,
  ]);


  const syncIfoodSubscriptionAndCampaign = useCallback((brendiOverride?: UserIntegrationBrendi) => {
    const brendi = brendiOverride || userIntegrationBrendi;
    if (!brendi) return;

    setState(prev => {
      let expensesChanged = false;
      let newExpenses = [...(prev.expenses || [])];
      const currentMonth = new Date().toISOString().slice(0, 7);

      // 1. Campanha Inteligente iFood
      if (brendi.smartCampaign?.active && Number(brendi.smartCampaign.dailyInvestment) > 0) {
        const monthlyCost = Math.round(Number(brendi.smartCampaign.dailyInvestment) * 30 * 100) / 100;
        const existingIdx = newExpenses.findIndex(e => e.month === currentMonth && e.description === 'Campanha Inteligente iFood');
        if (existingIdx === -1) {
            newExpenses.push({
            id: `exp_ci_ifood_${currentMonth}`,
            month: currentMonth,
            description: 'Campanha Inteligente iFood',
            value: monthlyCost,
            category: 'Marketing e Divulgação',
            dueDate: `${currentMonth}-10`,
            paid: false,
            tipo_patrimonio: 'Jurídica',
          });
          expensesChanged = true;
        }
      }

      // 2. Mensalidade iFood
      if (brendi.monthlySubscription) {
        const threshold = Number(brendi.monthlySubscription.billingThreshold) || 1800;
        const feeValue = Number(brendi.monthlySubscription.feeAmount) || (brendi.monthlySubscription.plan === 'delivery' ? 150 : 110);

        const monthsSet = new Set<string>([currentMonth]);
        (prev.salesTransactions || []).forEach(t => {
          if (t.date) monthsSet.add(t.date.slice(0, 7));
        });
        (brendiOrders || []).forEach(o => {
          if (o.createdAt) monthsSet.add(o.createdAt.slice(0, 7));
        });

        monthsSet.forEach(m => {
          const txIfoodRev = (prev.salesTransactions || [])
            .filter(t => (t.date || '').slice(0, 7) === m && (t.channel || '').toLowerCase().includes('ifood'))
            .reduce((sum, t) => sum + (Number(t.totalAmount) || (Number(t.pricePaidByCustomer) || 0) * (Number(t.qty) || 1)), 0);

          const ordersIfoodRev = (brendiOrders || [])
            .filter(o => (o.createdAt || '').slice(0, 7) === m && ((o.channel || '').toLowerCase().includes('ifood') || (o.merchantId || '').toLowerCase().includes('ifood')))
            .reduce((sum, o) => sum + Number(o.total || 0), 0);

          const totalIfoodMonthRev = Math.max(txIfoodRev, ordersIfoodRev, txIfoodRev + ordersIfoodRev);

          if (totalIfoodMonthRev >= threshold) {
            const hasSub = newExpenses.some(e => e.month === m && (e.description === 'Mensalidade iFood' || e.id === `exp_ifood_sub_${m}`));
            if (!hasSub) {
              newExpenses.push({
                id: `exp_ifood_sub_${m}`,
                month: m,
                description: 'Mensalidade iFood',
                value: feeValue,
                category: 'Taxas e Serviços',
                dueDate: `${m}-15`,
                paid: false,
                tipo_patrimonio: 'Jurídica',
              });
              expensesChanged = true;
            }
          }
        });
      }

      if (expensesChanged) {
        return {
          ...prev,
          expenses: newExpenses
        };
      }
      return prev;
    });
  }, [userIntegrationBrendi, brendiOrders]);

  useEffect(() => {
    if (userIntegrationBrendi) {
      syncIfoodSubscriptionAndCampaign(userIntegrationBrendi);
    }
  }, [userIntegrationBrendi, syncIfoodSubscriptionAndCampaign]);

  const onStateChangeRef = useRef<((newState: GlobalState, sourceStoreId?: string) => Promise<StoreSaveResult> | StoreSaveResult | void) | undefined>(onStateChange);
  const lastObservedStateRef = useRef<PersistedStateSnapshot<GlobalState>>({
    storeId,
    state,
  });
  const confirmationRegistryRef = useRef(createPersistenceConfirmationRegistry());
  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  // Registra interesse na próxima emissão de persistência. Deve ser chamado
  // ANTES da alteração de estado que se quer confirmar (ex.: importação).
  const beginStatePersistenceConfirmation = (expectedImportIds: string[] = []) =>
    confirmationRegistryRef.current.begin(userId, storeId, expectedImportIds);

  // Reemite o estado atual para nova tentativa após falha de persistência,
  // sem alterar dados (o importId impede duplicidade na retentativa).
  const retryStatePersistence = (): Promise<StoreSaveResult> => {
    const result = onStateChangeRef.current?.(latestStateRef.current, storeId);
    return Promise.resolve(
      result ?? ({ status: 'cancelled', userId: null, storeId, reason: 'no-persistence-handler' } as StoreSaveResult)
    );
  };

  useEffect(() => {
    onStateChangeRef.current = onStateChange;
  }, [onStateChange]);

  useEffect(() => {
    confirmationRegistryRef.current.cancelOutsideStore(userId, storeId);
    if (!shouldEmitStatePersistence(lastObservedStateRef.current, storeId, state)) {
      if (isValidPersistenceScopeId(storeId) && lastObservedStateRef.current.storeId !== storeId) {
        lastObservedStateRef.current = { storeId, state };
        confirmationRegistryRef.current.cancelOutsideStore(userId, storeId);
      }
      return;
    }

    lastObservedStateRef.current = { storeId, state };
    const result = onStateChangeRef.current?.(state, storeId);
    const promise = Promise.resolve(
      result ?? ({ status: 'cancelled', userId: null, storeId, reason: 'no-persistence-handler' } as StoreSaveResult)
    );
    confirmationRegistryRef.current.onEmission(userId, storeId, state, promise);
  }, [state, storeId, userId]);

  // --- ACTIONS ---

  const addIngredient = (ing: Ingredient) => setState(s => ({ ...s, ingredients: [...s.ingredients, ing] }));
  const updateIngredient = (id: string, data: Partial<Ingredient>) => {
    setState(s => ({ ...s, ingredients: s.ingredients.map(i => i.id === id ? { ...i, ...data } : i) }));
  };
  const deleteIngredient = (id: string) => setState(s => ({ ...s, ingredients: s.ingredients.filter(i => i.id !== id) }));

  const addIngredientCategory = (name: string) => {
    const newCat = { id: 'ing_cat_' + Math.random().toString(36).substr(2, 9), name };
    setState(s => ({
      ...s,
      ingredientCategories: [...(s.ingredientCategories || INITIAL_INGREDIENT_CATEGORIES), newCat]
    }));
  };

  const updateIngredientCategory = (id: string, name: string) => {
    setState(s => ({
      ...s,
      ingredientCategories: (s.ingredientCategories || INITIAL_INGREDIENT_CATEGORIES).map(c => c.id === id ? { ...c, name } : c)
    }));
  };

  const deleteIngredientCategory = (id: string) => {
    setState(s => ({
      ...s,
      ingredientCategories: (s.ingredientCategories || INITIAL_INGREDIENT_CATEGORIES).filter(c => c.id !== id),
      ingredients: s.ingredients.map(ing => ing.categoryId === id ? { ...ing, categoryId: undefined } : ing)
    }));
  };

  const reorderIngredientCategory = (id: string, direction: 'up' | 'down') => {
    setState(s => {
      const list = [...(s.ingredientCategories || INITIAL_INGREDIENT_CATEGORIES)];
      const idx = list.findIndex(c => c.id === id);
      if (idx === -1) return s;
      if (direction === 'up' && idx === 0) return s;
      if (direction === 'down' && idx === list.length - 1) return s;

      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      const temp = list[idx];
      list[idx] = list[targetIdx];
      list[targetIdx] = temp;

      return {
        ...s,
        ingredientCategories: list
      };
    });
  };

  // Products
  const addProduct = (prod: Product) => setState(s => {
      const sameCat = s.products.filter(p => p.category === prod.category);
      const maxOrder = sameCat.length > 0 ? Math.max(...sameCat.map(p => p.order)) : -1;
      const defaultMargin = sanitizeDefaultMargin(
        s.defaultProductProfitMargin,
        DEFAULT_PRODUCT_PROFIT_MARGIN
      );
      const copiedPricing = prod.pricing ? JSON.parse(JSON.stringify(prod.pricing)) : undefined;
      const cleanPricing = copiedPricing
        ? {
            ...copiedPricing,
            profitMargin:
              copiedPricing.profitMargin !== undefined ? copiedPricing.profitMargin : defaultMargin,
          }
        : { profitMargin: defaultMargin };
      const cleanProd: Product = {
        ...prod,
        ingredients: (prod.ingredients || []).map(i => ({ ...i })),
        pricing: cleanPricing,
        order: maxOrder + 1
      };
      return { ...s, products: [...s.products, cleanProd] };
  });

  const updateProduct = (id: string, data: Partial<Product>) => {
    setState(s => ({ 
      ...s, 
      products: s.products.map(p => {
        if (p.id !== id) return p;
        const updated = { ...p, ...data };
        if (data.ingredients) {
          updated.ingredients = data.ingredients.map(ing => ({ ...ing }));
        }
        return updated;
      }) 
    }));
  };

  const bulkUpdateProductsPricing = (key: string, value: number) => {
    setState(s => {
      const updatedProducts = (s.products || []).map(p => {
        const newPricing = p.pricing ? JSON.parse(JSON.stringify(p.pricing)) : {};
        if (key.includes('.')) {
          const [parent, child] = key.split('.');
          if (!newPricing[parent] || typeof newPricing[parent] !== 'object') {
            newPricing[parent] = {};
          }
          newPricing[parent][child] = value;
        } else {
          newPricing[key] = value;
        }
        return { ...p, pricing: newPricing };
      });
      return {
        ...s,
        products: updatedProducts
      };
    });
  };

  const deleteProduct = (id: string) => setState(s => ({ ...s, products: s.products.filter(p => p.id !== id) }));

  const reorderProduct = (id: string, direction: 'up' | 'down') => {
    setState(s => {
      const product = s.products.find(p => p.id === id);
      if (!product) return s;
      
      const targetCatKey = resolveProductCategory(product, s.menuCategories || []).categoryName;
      const sameCat = s.products
        .filter(p => resolveProductCategory(p, s.menuCategories || []).categoryName === targetCatKey)
        .sort((a, b) => a.order - b.order);
      
      const idx = sameCat.findIndex(p => p.id === id);
      if (direction === 'up' && idx === 0) return s;
      if (direction === 'down' && idx === sameCat.length - 1) return s;
      
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      const targetProduct = sameCat[targetIdx];
      
      const newProducts = s.products.map(p => {
        if (p.id === product.id) return { ...p, order: targetProduct.order };
        if (p.id === targetProduct.id) return { ...p, order: product.order };
        return p;
      });
      
      return { ...s, products: newProducts };
    });
  };

  // Menu Categories
  const addMenuCategory = (name: string) => setState(s => {
      const maxOrder = s.menuCategories.length > 0 ? Math.max(...s.menuCategories.map(c => c.order)) : -1;
      return { ...s, menuCategories: [...s.menuCategories, { id: Date.now().toString(), name, order: maxOrder + 1 }] };
  });

  const updateMenuCategory = (id: string, name: string) => setState(s => {
    const oldCat = s.menuCategories.find(cat => cat.id === id);
    return {
      ...s,
      menuCategories: s.menuCategories.map(c => c.id === id ? { ...c, name } : c),
      products: s.products.map(p => {
        if (oldCat && (p.category === oldCat.name || p.categoryId === id)) {
          return { ...p, category: name };
        }
        return p;
      })
    };
  });

  const deleteMenuCategory = (id: string) => setState(s => {
    const categoryToDelete = s.menuCategories.find(c => c.id === id);
    const catName = categoryToDelete?.name || "";
    
    return {
      ...s,
      menuCategories: s.menuCategories.filter(c => c.id !== id),
      // Move produtos que usavam essa categoria para "Sem Categoria"
      products: s.products.map(p => {
        if (p.category === catName || p.categoryId === id) {
          const nextProd: Product = { ...p, category: "Sem Categoria" };
          delete nextProd.categoryId;
          return nextProd;
        }
        return p;
      })
    };
  });

  const reorderMenuCategory = (id: string, direction: 'up' | 'down') => {
    setState(s => {
        const sorted = [...s.menuCategories].sort((a,b) => a.order - b.order);
        const idx = sorted.findIndex(c => c.id === id);
        if (direction === 'up' && idx === 0) return s;
        if (direction === 'down' && idx === sorted.length - 1) return s;

        const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
        const current = sorted[idx];
        const target = sorted[targetIdx];

        const newList = s.menuCategories.map(c => {
            if (c.id === current.id) return { ...c, order: target.order };
            if (c.id === target.id) return { ...c, order: current.order };
            return c;
        });
        return { ...s, menuCategories: newList };
    });
  };

  const addCombo = (combo: Combo) => setState(s => {
    const defaultMargin = sanitizeDefaultMargin(
      s.defaultComboProfitMargin,
      DEFAULT_COMBO_PROFIT_MARGIN
    );
    const cleanCombo: Combo = {
      ...combo,
      profitMargin:
        combo.profitMargin !== undefined && Number.isFinite(combo.profitMargin)
          ? combo.profitMargin
          : defaultMargin,
      category: combo.category?.trim() || 'Padrão',
    };
    const nextCombos = [...s.combos, cleanCombo];
    return {
      ...s,
      combos: nextCombos,
      comboCategories: resolveComboCategories({
        stateCategories: s.comboCategories,
        combos: nextCombos,
      }),
    };
  });
  const updateCombo = (id: string, data: Partial<Combo>) => {
    setState(s => {
      const nextCombos = s.combos.map(c => (c.id === id ? { ...c, ...data } : c));
      return {
        ...s,
        combos: nextCombos,
        comboCategories: resolveComboCategories({
          stateCategories: s.comboCategories,
          combos: nextCombos,
        }),
      };
    });
  };
  const deleteCombo = (id: string) => setState(s => ({ ...s, combos: s.combos.filter(c => c.id !== id) }));

  const bulkUpdateCombosPricing = (key: string, value: number) => {
    setState(s => ({ ...s, combos: bulkUpdateCombos(s.combos || [], key, value) }));
  };

  const setComboCategories = (categories: string[]) => {
    setState(s => ({
      ...s,
      comboCategories: resolveComboCategories({
        stateCategories: categories,
        combos: s.combos,
      }),
    }));
  };

  const addComboCategory = (name: string) => {
    const cleaned = name.trim();
    if (!cleaned) return;
    setState(s => {
      const current = resolveComboCategories({
        stateCategories: s.comboCategories,
        combos: s.combos,
      });
      if (current.includes(cleaned)) return s;
      return {
        ...s,
        comboCategories: [...current, cleaned],
      };
    });
  };

  const renameComboCategory = (oldName: string, newName: string) => {
    const cleaned = newName.trim();
    if (!cleaned || cleaned === oldName) return;
    setState(s => {
      const current = resolveComboCategories({
        stateCategories: s.comboCategories,
        combos: s.combos,
      });
      if (current.includes(cleaned)) return s;
      const updatedCategories = current.map(c => (c === oldName ? cleaned : c));
      const updatedCombos = (s.combos || []).map(c =>
        c.category === oldName ? { ...c, category: cleaned } : c
      );
      return {
        ...s,
        combos: updatedCombos,
        comboCategories: resolveComboCategories({
          stateCategories: updatedCategories,
          combos: updatedCombos,
        }),
      };
    });
  };

  const deleteComboCategory = (name: string) => {
    if (ESSENTIAL_COMBO_CATEGORIES.includes(name)) return;
    setState(s => {
      const current = resolveComboCategories({
        stateCategories: s.comboCategories,
        combos: s.combos,
      });
      const updatedCombos = (s.combos || []).map(c =>
        c.category === name ? { ...c, category: 'Padrão' } : c
      );
      const filteredCategories = current.filter(c => c !== name);
      return {
        ...s,
        combos: updatedCombos,
        comboCategories: resolveComboCategories({
          stateCategories: filteredCategories,
          combos: updatedCombos,
        }),
      };
    });
  };

  const reorderComboCategory = (name: string, direction: -1 | 1) => {
    setState(s => {
      const current = resolveComboCategories({
        stateCategories: s.comboCategories,
        combos: s.combos,
      });
      const idx = current.indexOf(name);
      if (idx === -1) return s;
      const newIdx = idx + direction;
      if (newIdx < 0 || newIdx >= current.length) return s;
      const next = [...current];
      const temp = next[idx];
      next[idx] = next[newIdx];
      next[newIdx] = temp;
      return {
        ...s,
        comboCategories: next,
      };
    });
  };

  const updateDefaultMargins = (margins: { productMargin?: number; comboMargin?: number }) => {
    setState(s => ({
      ...s,
      ...(margins.productMargin !== undefined
        ? {
            defaultProductProfitMargin: sanitizeDefaultMargin(
              margins.productMargin,
              DEFAULT_PRODUCT_PROFIT_MARGIN
            ),
          }
        : {}),
      ...(margins.comboMargin !== undefined
        ? {
            defaultComboProfitMargin: sanitizeDefaultMargin(
              margins.comboMargin,
              DEFAULT_COMBO_PROFIT_MARGIN
            ),
          }
        : {}),
    }));
  };

  const addExpense = (exp: Expense) => setState(s => ({ 
    ...s, 
    expenses: [...s.expenses, { ...exp, tipo_patrimonio: exp.tipo_patrimonio || 'Jurídica' }] 
  }));

  const updateExpense = (id: string, data: Partial<Expense>) => {
    setState(s => {
      const expenseToUpdate = s.expenses.find(e => e.id === id);
      if (!expenseToUpdate) return s;

      const groupId = expenseToUpdate.installment?.id;
      const shouldSyncGroupPatrimonio = Boolean(
        groupId &&
        data.tipo_patrimonio !== undefined &&
        data.tipo_patrimonio !== expenseToUpdate.tipo_patrimonio
      );

      return {
        ...s,
        expenses: s.expenses.map(e => {
          if (e.id === id) {
            return { ...e, ...data };
          }
          if (shouldSyncGroupPatrimonio && e.installment?.id === groupId) {
            return { ...e, tipo_patrimonio: data.tipo_patrimonio };
          }
          return e;
        })
      };
    });
  };

  const updateExpenseAndFutureInstallments = (id: string, data: Partial<Expense>) => {
    setState(s => {
      const expenseToUpdate = s.expenses.find(e => e.id === id);
      if (!expenseToUpdate || !expenseToUpdate.installment) {
        return { ...s, expenses: s.expenses.map(e => e.id === id ? { ...e, ...data } : e) };
      }
      
      const groupId = expenseToUpdate.installment.id;
      const currentInstallment = expenseToUpdate.installment.current;
      const shouldSyncGroupPatrimonio = Boolean(
        groupId &&
        data.tipo_patrimonio !== undefined
      );
      
      return {
        ...s,
        expenses: s.expenses.map(e => {
          if (e.id === id) {
            return { ...e, ...data };
          }
          if (Boolean(groupId) && e.installment?.id === groupId && e.installment.current > currentInstallment) {
            return { 
              ...e, 
              value: data.value ?? e.value,
              description: data.description ?? e.description,
              category: data.category ?? e.category,
              creditor: data.creditor !== undefined ? data.creditor : e.creditor,
              tipo_patrimonio: data.tipo_patrimonio !== undefined ? data.tipo_patrimonio : e.tipo_patrimonio
            };
          }
          if (shouldSyncGroupPatrimonio && e.installment?.id === groupId) {
            return {
              ...e,
              tipo_patrimonio: data.tipo_patrimonio
            };
          }
          return e;
        })
      };
    });
  };

  const deleteExpense = (id: string) => setState(s => ({ ...s, expenses: s.expenses.filter(e => e.id !== id) }));

  const addExpenseWithInstallments = (baseExp: Omit<Expense, 'id' | 'installment'>, installments: number) => {
    const finalTipo = baseExp.tipo_patrimonio || 'Jurídica';
    const finalBaseExp = { ...baseExp, tipo_patrimonio: finalTipo };

    if (installments <= 1) {
      // Idempotência da importação (2B2): importId já gravado não duplica,
      // mesmo após resposta perdida/recarregamento. Checagem dentro do
      // atualizador de estado: tentativas simultâneas rodam em sequência.
      setState(s => (finalBaseExp.importId && s.expenses.some(e => e.importId === finalBaseExp.importId))
        ? s
        : { ...s, expenses: [...s.expenses, { ...finalBaseExp, id: Math.random().toString(36).substr(2, 9) }] });
      return;
    }
    const newExpenses: Expense[] = [];
    const groupId = `grp_${Date.now().toString(36)}_${Math.random().toString(36).substr(2, 7)}`;
    let [year, month] = finalBaseExp.month.split('-').map(Number);
    for (let i = 1; i <= installments; i++) {
      const monthStr = `${year}-${month.toString().padStart(2, '0')}`;
      let dueDateStr = undefined;
      if (finalBaseExp.dueDate) {
        const [dYear, dMonth, dDay] = finalBaseExp.dueDate.split('-').map(Number);
        let targetMonth = dMonth + (i - 1);
        let targetYear = dYear;
        while (targetMonth > 12) { targetMonth -= 12; targetYear++; }
        const maxDays = new Date(targetYear, targetMonth, 0).getDate();
        const safeDay = Math.min(dDay, maxDays);
        dueDateStr = `${targetYear}-${targetMonth.toString().padStart(2, '0')}-${safeDay.toString().padStart(2, '0')}`;
      }
      newExpenses.push({ 
        ...finalBaseExp, 
        id: Math.random().toString(36).substr(2, 9), 
        month: monthStr, 
        dueDate: dueDateStr, 
        installment: { current: i, total: installments, id: groupId } 
      });
      month++; if (month > 12) { month = 1; year++; }
    }
    setState(s => ({ ...s, expenses: [...s.expenses, ...newExpenses] }));
  };

  const addCategory = (cat: Category) => setState(s => ({ ...s, categories: [...s.categories, cat] }));
  const deleteCategory = (id: string) => setState(s => ({ ...s, categories: s.categories.filter(c => c.id !== id) }));
  const addSupplier = (sup: Supplier) => setState(s => ({ ...s, suppliers: [...s.suppliers, sup] }));
  const deleteSupplier = (id: string) => setState(s => ({ ...s, suppliers: s.suppliers.filter(s => s.id !== id) }));
  const updateCfi = (cfi: Partial<CfiConfig>) => setState(s => ({ ...s, cfi: { ...s.cfi, ...cfi } }));
  const updatePlatformConfig = (cfg: Partial<PlatformConfig>) => {
    setState(s => ({ 
      ...s, 
      platformConfig: { 
        ...s.platformConfig, 
        ...cfg, 
        ifood: { ...s.platformConfig.ifood, ...(cfg.ifood || {}) }, 
        food99: {
          ...s.platformConfig.food99,
          ...(cfg.food99 || {}),
          enabledCampaigns:
            cfg.food99?.enabledCampaigns || s.platformConfig.food99.enabledCampaigns
              ? {
                  off_30: false,
                  off_40: false,
                  off_50: false,
                  ...(s.platformConfig.food99.enabledCampaigns || {}),
                  ...(cfg.food99?.enabledCampaigns || {}),
                }
              : undefined,
          distanceBands:
            cfg.food99?.distanceBands !== undefined
              ? cfg.food99.distanceBands.map((b) => ({ ...b }))
              : s.platformConfig.food99.distanceBands,
        },
        keeta: {
          ...s.platformConfig.keeta,
          ...(cfg.keeta || {}),
          distanceBands:
            cfg.keeta?.distanceBands !== undefined
              ? cfg.keeta.distanceBands.map((b) => ({ ...b }))
              : s.platformConfig.keeta.distanceBands,
        }
      } 
    }));
  };
  const updateMonthlyRevenue = (data: MonthlyData[]) => setState(s => ({ ...s, monthlyRevenue: data }));
  const updateStoreInfo = (info: Partial<StoreInfo>) => setState(s => ({ ...s, storeInfo: { ...s.storeInfo, ...info } }));

  const addPurchaseEntry = (entry: PurchaseEntry) => setState(s => ({ ...s, purchaseEntries: [entry, ...s.purchaseEntries] }));
  const deletePurchaseEntry = (id: string) => setState(s => ({ ...s, purchaseEntries: s.purchaseEntries.filter(e => e.id !== id) }));
  
  const addSalesTransaction = (trans: SalesTransaction) => setState(s => ({ ...s, salesTransactions: [...(s.salesTransactions || []), trans] }));
  const addSalesTransactionsBatch = (transList: SalesTransaction[]) => setState(s => ({ ...s, salesTransactions: [...(s.salesTransactions || []), ...transList] }));
  const deleteSalesTransaction = (id: string) => setState(s => ({ ...s, salesTransactions: (s.salesTransactions || []).filter(t => t.id !== id) }));
  const clearSalesTransactions = () => setState(s => ({ ...s, salesTransactions: [] }));
  const clearSalesTransactionsByMonth = (month: string) => setState(s => ({
    ...s,
    salesTransactions: (s.salesTransactions || []).filter(t => (t.date || '').slice(0, 7) !== month)
  }));

  const updateMonthlyRevenueFromIntegration = (month: string, revenue: number) => {
    setState(prev => {
      const revList = [...(prev.monthlyRevenue || [])];
      const idx = revList.findIndex(r => r.month === month);

      // If already manually edited by the user in Billing, KEEP MANUAL VALUE
      if (idx >= 0) {
        if (revList[idx].isManual === true) {
          console.log(`[AppContext] Faturamento de ${month} mantido como manual (R$ ${revList[idx].revenue}). Não sobrescrito.`);
          return prev;
        }
        revList[idx] = { 
          ...revList[idx], 
          revenue, 
          isManual: false, 
          source: 'integration', 
          updatedAt: new Date().toISOString() 
        };
      } else {
        revList.push({ 
          month, 
          revenue, 
          isManual: false, 
          source: 'integration', 
          updatedAt: new Date().toISOString() 
        });
      }

      return { ...prev, monthlyRevenue: revList };
    });
  };

  const addBrendiConsolidatedReport = (report: BrendiConsolidatedReport) => {
    setState(prev => {
      const existing = prev.brendiConsolidatedReports || [];
      const filtered = existing.filter(r => r.id !== report.id && r.period.formattedPeriod !== report.period.formattedPeriod);
      return {
        ...prev,
        brendiConsolidatedReports: [report, ...filtered]
      };
    });
  };

  const removeBrendiConsolidatedReport = (reportId: string) => {
    setState(prev => ({
      ...prev,
      brendiConsolidatedReports: (prev.brendiConsolidatedReports || []).filter(r => r.id !== reportId)
    }));
  };

  const sanitizeCorruptedBrendiSales = () => {
    let removedCount = 0;
    const affectedMonths = new Set<string>();

    setState(prev => {
      const currentTransactions = prev.salesTransactions || [];
      const validTransactions = currentTransactions.filter(t => {
        const isCorrupted = isCorruptedBrendiImportTransaction(t);
        if (isCorrupted) {
          removedCount++;
          const m = (t.date || '').slice(0, 7);
          if (m) affectedMonths.add(m);
          return false;
        }
        return true;
      });

      const updatedRevList = [...(prev.monthlyRevenue || [])];

      updatedRevList.forEach((revEntry, idx) => {
        const m = revEntry.month;
        if (affectedMonths.has(m) || (!revEntry.isManual && revEntry.revenue > 100000)) {
          const brendiOrdersThisMonth = (brendiOrders || []).filter(o => {
            const isCancelled = o.status === 'CANCELLED' || o.status === 'CANCELLATION_REQUESTED';
            return !isCancelled && (o.createdAt || '').slice(0, 7) === m;
          });

          const brendiRevenueRealtime = brendiOrdersThisMonth.reduce((sum, o) => sum + Number(o.total || 0), 0);

          if (brendiRevenueRealtime > 0) {
            updatedRevList[idx] = {
              ...revEntry,
              revenue: brendiRevenueRealtime,
              source: 'integration',
              isManual: false,
              updatedAt: new Date().toISOString()
            };
          } else {
            const consolidatedForMonth = (prev.brendiConsolidatedReports || []).find(r => r.period.monthKey === m);
            if (consolidatedForMonth && consolidatedForMonth.metrics.totalSales > 0) {
              updatedRevList[idx] = {
                ...revEntry,
                revenue: consolidatedForMonth.metrics.totalSales,
                source: 'integration',
                isManual: false,
                updatedAt: new Date().toISOString()
              };
            } else {
              const validMonthTotal = validTransactions
                .filter(vt => (vt.date || '').slice(0, 7) === m)
                .reduce((acc, vt) => acc + ((vt.pricePaidByCustomer || 0) + (vt.platformSubsidy || 0)) * (vt.qty || 1), 0);

              updatedRevList[idx] = {
                ...revEntry,
                revenue: validMonthTotal,
                source: 'integration',
                isManual: false,
                updatedAt: new Date().toISOString()
              };
            }
          }
        }
      });

      return {
        ...prev,
        salesTransactions: validTransactions,
        monthlyRevenue: updatedRevList
      };
    });

    return { removedCount, affectedMonths: Array.from(affectedMonths) };
  };
  
  const addSupplierMapping = (mapping: SupplierMapping) => setState(s => {
    const filtered = s.supplierMappings.filter(m => !(m.cnpj === mapping.cnpj && m.xmlItemName === mapping.xmlItemName));
    return { ...s, supplierMappings: [...filtered, mapping] };
  });

  const updateIngredientPriceFromXML = (ingredientId: string, newPrice: number) => {
    setState(s => ({
      ...s,
      ingredients: s.ingredients.map(ing => ing.id === ingredientId ? { ...ing, price: newPrice } : ing)
    }));
  };

  const setFixedCostMode = (mode: FixedCostMode) => setState(s => ({ ...s, fixedCostMode: mode }));

  const resetSystem = () => {
    setState(s => ({
      ...EMPTY_STATE,
      storeInfo: s.storeInfo,
      resetPassword: s.resetPassword // Keep the current password even after reset
    }));
  };

  const updateResetPassword = (newPassword: string) => {
    setState(s => ({ ...s, resetPassword: newPassword }));
  };

  // --- COLLABORATORS ACTIONS ---
  const addCollaborator = (collab: Collaborator) => {
    setState(s => ({
      ...s,
      collaborators: [...(s.collaborators || []), collab]
    }));
  };

  const updateCollaborator = (id: string, data: Partial<Collaborator>) => {
    setState(s => ({
      ...s,
      collaborators: (s.collaborators || []).map(c => c.id === id ? { ...c, ...data } : c)
    }));
  };

  const deleteCollaborator = (id: string) => {
    setState(s => ({
      ...s,
      collaborators: (s.collaborators || []).filter(c => c.id !== id)
    }));
  };

  const addCustomCollaboratorRole = (roleName: string) => {
    const trimmed = roleName.trim();
    if (!trimmed) return;
    setState(s => {
      const existing = s.customCollaboratorRoles || [];
      if (existing.includes(trimmed)) return s;
      return {
        ...s,
        customCollaboratorRoles: [...existing, trimmed]
      };
    });
  };

  const helperSyncPaymentToExpenses = (payment: CollaboratorPayment, currentExpenses: Expense[]): { updatedExpenses: Expense[], linkedExpId?: string } => {
    if (payment.baseAmount <= 0) {
      if (payment.linkedExpenseId) {
        return {
          updatedExpenses: currentExpenses.filter(e => e.id !== payment.linkedExpenseId),
          linkedExpId: undefined
        };
      }
      return { updatedExpenses: currentExpenses, linkedExpId: undefined };
    }

    const expId = payment.linkedExpenseId || `exp_collab_${payment.id}`;
    const monthStr = payment.date.slice(0, 7);

    let expCategory = 'Mão de obra Não Contratada (Extras)';
    if (payment.remunerationType === 'pro_labore') {
      expCategory = 'Pró-labore';
    } else if (payment.remunerationType === 'salario') {
      expCategory = 'Salário dos Funcionários';
    }

    const expenseObj: Expense = {
      id: expId,
      month: monthStr,
      description: `Mão de Obra (${payment.collaboratorName} - ${payment.collaboratorRole})`,
      value: payment.baseAmount,
      category: expCategory,
      dueDate: payment.date,
      paid: payment.status === 'pago',
      tipo_patrimonio: 'Jurídica'
    };

    const existingIdx = currentExpenses.findIndex(e => e.id === expId);
    let updatedExpenses: Expense[];
    if (existingIdx >= 0) {
      updatedExpenses = [...currentExpenses];
      updatedExpenses[existingIdx] = expenseObj;
    } else {
      updatedExpenses = [...currentExpenses, expenseObj];
    }

    return { updatedExpenses, linkedExpId: expId };
  };

  const addCollaboratorPayment = (payment: CollaboratorPayment, options?: { skipExpenseSync?: boolean }) => {
    setState(s => {
      let currentExpenses = s.expenses || [];
      let linkedExpId = payment.linkedExpenseId;

      if (!options?.skipExpenseSync) {
        const syncRes = helperSyncPaymentToExpenses(payment, currentExpenses);
        currentExpenses = syncRes.updatedExpenses;
        linkedExpId = syncRes.linkedExpId;
      }

      const totalPaid = payment.totalPaid ?? Math.max(0, (payment.baseAmount + payment.deliveryFeeAmount) - (payment.mealDeduction || 0));
      const amountPaid = payment.amountPaid !== undefined ? payment.amountPaid : (payment.status === 'pago' ? totalPaid : 0);
      const pendingBalance = payment.pendingBalance !== undefined ? payment.pendingBalance : (payment.status === 'pago' ? 0 : Math.max(0, totalPaid - amountPaid));

      const paymentWithLink: CollaboratorPayment = {
        ...payment,
        totalPaid,
        amountPaid,
        pendingBalance,
        linkedExpenseId: linkedExpId
      };

      return {
        ...s,
        expenses: currentExpenses,
        collaboratorPayments: [...(s.collaboratorPayments || []), paymentWithLink]
      };
    });
  };

  const addCollaboratorPaymentsBatch = (
    payments: CollaboratorPayment[],
    options?: { consolidateToExpenses?: boolean; consolidatedTitle?: string; expenseCategory?: string }
  ) => {
    setState(s => {
      let currentExpenses = [...(s.expenses || [])];
      const finalPayments: CollaboratorPayment[] = [];

      if (options?.consolidateToExpenses) {
        // Calculate total fixed labor (baseAmount) - ONLY base amounts enter expenses, delivery fees DO NOT!
        const totalBaseAmount = payments.reduce((acc, p) => acc + (Number(p.baseAmount) || 0), 0);
        const refDate = payments[0]?.date || new Date().toISOString().slice(0, 10);
        const monthStr = refDate.slice(0, 7);

        let consolidatedExpId: string | undefined = undefined;
        if (totalBaseAmount > 0) {
          consolidatedExpId = `exp_collab_batch_${Date.now().toString(36)}_${Math.random().toString(36).substr(2, 5)}`;
          const allPaid = payments.every(p => p.status === 'pago');
          const title = options.consolidatedTitle || `👥 Fechamento Mão de Obra — ${refDate.split('-').reverse().join('/')} (${payments.length} colab.)`;

          const consExpense: Expense = {
            id: consolidatedExpId,
            month: monthStr,
            description: title,
            value: totalBaseAmount,
            category: options.expenseCategory || 'Mão de obra Não Contratada (Extras)',
            dueDate: refDate,
            paid: allPaid,
            tipo_patrimonio: 'Jurídica'
          };
          currentExpenses.push(consExpense);
        }

        payments.forEach(p => {
          const tot = p.totalPaid ?? Math.max(0, (p.baseAmount + p.deliveryFeeAmount) - (p.mealDeduction || 0));
          const amtPaid = p.amountPaid !== undefined ? p.amountPaid : (p.status === 'pago' ? tot : 0);
          const pndBal = p.pendingBalance !== undefined ? p.pendingBalance : (p.status === 'pago' ? 0 : Math.max(0, tot - amtPaid));

          finalPayments.push({
            ...p,
            totalPaid: tot,
            amountPaid: amtPaid,
            pendingBalance: pndBal,
            consolidatedExpenseId: consolidatedExpId,
            linkedExpenseId: undefined
          });
        });
      } else {
        // Individual linking (legacy / standard)
        payments.forEach(p => {
          const { updatedExpenses, linkedExpId } = helperSyncPaymentToExpenses(p, currentExpenses);
          currentExpenses = updatedExpenses;
          const tot = p.totalPaid ?? Math.max(0, (p.baseAmount + p.deliveryFeeAmount) - (p.mealDeduction || 0));
          const amtPaid = p.amountPaid !== undefined ? p.amountPaid : (p.status === 'pago' ? tot : 0);
          const pndBal = p.pendingBalance !== undefined ? p.pendingBalance : (p.status === 'pago' ? 0 : Math.max(0, tot - amtPaid));

          finalPayments.push({
            ...p,
            totalPaid: tot,
            amountPaid: amtPaid,
            pendingBalance: pndBal,
            linkedExpenseId: linkedExpId
          });
        });
      }

      return {
        ...s,
        expenses: currentExpenses,
        collaboratorPayments: [...(s.collaboratorPayments || []), ...finalPayments]
      };
    });
  };

  const updateCollaboratorPaymentStatus = (
    id: string,
    status: 'pago' | 'pendente' | 'parcial',
    updateData?: { amountPaid?: number; paymentMethod?: PaymentMethod; paymentDate?: string }
  ) => {
    setState(s => {
      const target = (s.collaboratorPayments || []).find(p => p.id === id);
      if (!target) return s;

      const newPaymentDate = status === 'pago' || status === 'parcial'
        ? (updateData?.paymentDate || new Date().toISOString().slice(0, 10))
        : undefined;

      const updatedPayments = (s.collaboratorPayments || []).map(p => {
        if (p.id === id) {
          const totalPaid = p.totalPaid ?? Math.max(0, (p.baseAmount + p.deliveryFeeAmount) - (p.mealDeduction || 0));
          let amountPaid = updateData?.amountPaid !== undefined ? updateData.amountPaid : p.amountPaid;
          if (status === 'pago') amountPaid = totalPaid;
          if (status === 'pendente') amountPaid = 0;
          const pendingBalance = Math.max(0, totalPaid - (amountPaid || 0));

          return {
            ...p,
            status,
            amountPaid,
            pendingBalance,
            paymentDate: newPaymentDate,
            paymentMethod: updateData?.paymentMethod || p.paymentMethod
          };
        }
        return p;
      });

      let updatedExpenses = s.expenses || [];

      // If individual linked expense
      if (target.linkedExpenseId) {
        updatedExpenses = updatedExpenses.map(e => e.id === target.linkedExpenseId ? { ...e, paid: status === 'pago' } : e);
      }

      // If part of consolidated batch
      if (target.consolidatedExpenseId) {
        const batchPayments = updatedPayments.filter(p => p.consolidatedExpenseId === target.consolidatedExpenseId);
        const allBatchPaid = batchPayments.every(p => p.status === 'pago');
        updatedExpenses = updatedExpenses.map(e => e.id === target.consolidatedExpenseId ? { ...e, paid: allBatchPaid } : e);
      }

      return {
        ...s,
        expenses: updatedExpenses,
        collaboratorPayments: updatedPayments
      };
    });
  };

  const deleteCollaboratorPayment = (id: string) => {
    setState(s => {
      const target = (s.collaboratorPayments || []).find(p => p.id === id);
      const updatedPayments = (s.collaboratorPayments || []).filter(p => p.id !== id);

      let updatedExpenses = s.expenses || [];
      if (target) {
        if (target.linkedExpenseId) {
          updatedExpenses = updatedExpenses.filter(e => e.id !== target.linkedExpenseId);
        } else if (target.consolidatedExpenseId) {
          // Adjust consolidated expense value
          const otherInBatch = updatedPayments.filter(p => p.consolidatedExpenseId === target.consolidatedExpenseId);
          if (otherInBatch.length === 0) {
            updatedExpenses = updatedExpenses.filter(e => e.id !== target.consolidatedExpenseId);
          } else {
            const newTotalBase = otherInBatch.reduce((sum, p) => sum + (Number(p.baseAmount) || 0), 0);
            if (newTotalBase <= 0) {
              updatedExpenses = updatedExpenses.filter(e => e.id !== target.consolidatedExpenseId);
            } else {
              const allBatchPaid = otherInBatch.every(p => p.status === 'pago');
              updatedExpenses = updatedExpenses.map(e => e.id === target.consolidatedExpenseId ? {
                ...e,
                value: newTotalBase,
                paid: allBatchPaid,
                description: e.description.replace(/\(\d+ colab\.\)/, `(${otherInBatch.length} colab.)`)
              } : e);
            }
          }
        }
      }

      return {
        ...s,
        expenses: updatedExpenses,
        collaboratorPayments: updatedPayments
      };
    });
  };

  const closeCollaboratorPayments = (params: {
    paymentIds: string[];
    amountToPay?: number;
    paymentMethod: PaymentMethod;
    paymentDate: string;
    consolidateToExpenses?: boolean;
    consolidatedTitle?: string;
    expenseCategory?: string;
    notes?: string;
  }) => {
    setState(s => {
      const targetIds = new Set(params.paymentIds);
      const targetPayments = (s.collaboratorPayments || []).filter(p => targetIds.has(p.id));
      if (targetPayments.length === 0) return s;

      let currentExpenses = [...(s.expenses || [])];
      let consExpId: string | undefined = undefined;

      const totalBase = targetPayments.reduce((acc, p) => acc + (Number(p.baseAmount) || 0), 0);

      if (params.consolidateToExpenses && totalBase > 0) {
        consExpId = `exp_collab_batch_${Date.now().toString(36)}_${Math.random().toString(36).substr(2, 5)}`;
        const refMonth = params.paymentDate.slice(0, 7);
        const consTitle = params.consolidatedTitle || `👥 Pagamento Mão de Obra — ${params.paymentDate.split('-').reverse().join('/')} (${targetPayments.length} colab.)`;

        const newConsExpense: Expense = {
          id: consExpId,
          month: refMonth,
          description: consTitle,
          value: totalBase,
          category: params.expenseCategory || 'Mão de obra Não Contratada (Extras)',
          dueDate: params.paymentDate,
          paid: true,
          tipo_patrimonio: 'Jurídica'
        };
        currentExpenses.push(newConsExpense);

        // Clean up individual linked expenses if any existed to avoid duplication
        const oldIndividualIds = new Set(targetPayments.map(p => p.linkedExpenseId).filter(Boolean));
        if (oldIndividualIds.size > 0) {
          currentExpenses = currentExpenses.filter(e => !oldIndividualIds.has(e.id));
        }
      }

      const updatedPayments = (s.collaboratorPayments || []).map(p => {
        if (!targetIds.has(p.id)) return p;
        const total = p.totalPaid ?? Math.max(0, (p.baseAmount + p.deliveryFeeAmount) - (p.mealDeduction || 0));
        return {
          ...p,
          status: 'pago' as const,
          amountPaid: total,
          pendingBalance: 0,
          paymentDate: params.paymentDate,
          paymentMethod: params.paymentMethod,
          notes: params.notes ? (p.notes ? `${p.notes} | ${params.notes}` : params.notes) : p.notes,
          consolidatedExpenseId: consExpId || p.consolidatedExpenseId,
          linkedExpenseId: consExpId ? undefined : p.linkedExpenseId
        };
      });

      // If not consolidated into a new batch expense, update individual linked expenses
      if (!consExpId) {
        targetPayments.forEach(tp => {
          if (tp.linkedExpenseId) {
            currentExpenses = currentExpenses.map(e => e.id === tp.linkedExpenseId ? { ...e, paid: true } : e);
          }
        });
      }

      return {
        ...s,
        expenses: currentExpenses,
        collaboratorPayments: updatedPayments
      };
    });
  };

  const consolidateLegacyCollaboratorExpenses = (): { consolidatedCount: number } => {
    let count = 0;
    setState(s => {
      const expenses = s.expenses || [];
      const legacyCollabExps = expenses.filter(e => e.id.startsWith('exp_collab_') && !e.id.startsWith('exp_collab_batch_'));
      if (legacyCollabExps.length <= 1) return s;

      // Group by month
      const byMonth: Record<string, Expense[]> = {};
      legacyCollabExps.forEach(e => {
        const m = e.month || 'sem_mes';
        if (!byMonth[m]) byMonth[m] = [];
        byMonth[m].push(e);
      });

      let updatedExpenses = [...expenses];
      let updatedPayments = [...(s.collaboratorPayments || [])];

      Object.entries(byMonth).forEach(([month, exps]) => {
        if (exps.length <= 1) return;
        const totalVal = exps.reduce((sum, e) => sum + Number(e.value || 0), 0);
        const allPaid = exps.every(e => e.paid);
        const newBatchId = `exp_collab_batch_${month}_${Date.now().toString(36)}`;
        const legacyIds = new Set(exps.map(e => e.id));

        const batchExp: Expense = {
          id: newBatchId,
          month,
          description: `👥 Mão de Obra Consolidada — ${month} (${exps.length} lançamentos)`,
          value: totalVal,
          category: 'Mão de obra Não Contratada (Extras)',
          dueDate: `${month}-28`,
          paid: allPaid,
          tipo_patrimonio: 'Jurídica'
        };

        // Replace individual expenses with single consolidated expense
        updatedExpenses = updatedExpenses.filter(e => !legacyIds.has(e.id));
        updatedExpenses.push(batchExp);

        // Update linked payments
        updatedPayments = updatedPayments.map(p => {
          if (p.linkedExpenseId && legacyIds.has(p.linkedExpenseId)) {
            return {
              ...p,
              linkedExpenseId: undefined,
              consolidatedExpenseId: newBatchId
            };
          }
          return p;
        });

        count += exps.length;
      });

      return {
        ...s,
        expenses: updatedExpenses,
        collaboratorPayments: updatedPayments
      };
    });
    return { consolidatedCount: count };
  };

  // --- COLLABORATOR MEALS & BENEFITS ACTIONS ---
  const addCollaboratorMeal = (meal: CollaboratorMeal) => {
    setState(s => ({
      ...s,
      collaboratorMeals: [...(s.collaboratorMeals || []), meal]
    }));
  };

  const updateCollaboratorMeal = (id: string, mealData: Partial<CollaboratorMeal>) => {
    setState(s => ({
      ...s,
      collaboratorMeals: (s.collaboratorMeals || []).map(m => m.id === id ? { ...m, ...mealData } : m)
    }));
  };

  const deleteCollaboratorMeal = (id: string) => {
    setState(s => ({
      ...s,
      collaboratorMeals: (s.collaboratorMeals || []).filter(m => m.id !== id)
    }));
  };

  const addCollaboratorMealsBatch = (meals: CollaboratorMeal[]) => {
    setState(s => ({
      ...s,
      collaboratorMeals: [...(s.collaboratorMeals || []), ...meals]
    }));
  };

  // --- CALCULATIONS ---
  
  const getIngredientRealCost = (ing: Ingredient, visited = new Set<string>()): number => {
    return computeContextIngredientRealCost(ing, state.ingredients || [], visited);
  };

  const catalogResolvers = createCatalogContextResolvers({
    products: state.products || [],
    ingredients: state.ingredients || [],
    menuCategories: state.menuCategories || [],
  });

  const resolveProductCostInfo = (prod: Product): ResolvedProductCost => {
    return catalogResolvers.resolveProductCostInfo(prod);
  };

  const resolveCatalogProductItem = (prod: Product): ResolvedCatalogProduct => {
    return catalogResolvers.resolveCatalogProductItem(prod);
  };

  const getProductCMV = (prod: Product) => {
    return catalogResolvers.getProductCMV(prod);
  };

  const calculateFixedCostPercent = (currentMonth?: string) => {
    // Ensure arrays are present before reducing
    const safeExpenses = state.expenses || [];
    const safeRevenue = state.monthlyRevenue || [];

    if (state.fixedCostMode === 'AVERAGE') {
       // 1. Get months with valid revenue (> 0)
       const activeRevenueMonths = safeRevenue
          .filter(r => Number(r.revenue) > 0)
          .sort((a, b) => a.month.localeCompare(b.month));
          
       // 2. Consider only the last 12 active months
       const last12 = activeRevenueMonths.slice(-12);
       
       if (last12.length === 0) return 0;

       let totalFixedCost = 0;
       let totalRevenue = 0;
       
       // 3. Sum Cost and Revenue for these specific months
       last12.forEach(m => {
          const monthCost = safeExpenses
            .filter(e => getExpenseEffectiveMonth(e) === m.month && isJuridicaExpense(e))
            .reduce((sum, e) => sum + Number(e.value), 0);
          
          totalFixedCost += monthCost;
          totalRevenue += Number(m.revenue);
       });
       
       if (totalRevenue === 0) return 0;
       
       // 4. Calculate %
       return (totalFixedCost / totalRevenue) * 100;

    } else {
        // Mode: CURRENT_MONTH
        const targetMonth = currentMonth || state.cfi?.fixedCostMonth || new Date().toISOString().slice(0, 7);
        
        const totalFixedCost = safeExpenses
            .filter(e => getExpenseEffectiveMonth(e) === targetMonth && isJuridicaExpense(e))
            .reduce((sum, e) => sum + Number(e.value), 0);
            
        const revenueEntry = safeRevenue.find(r => r.month === targetMonth);
        const revenue = revenueEntry ? Number(revenueEntry.revenue) : 0;
        
        if (revenue === 0) return 0;
        
        return (totalFixedCost / revenue) * 100;
    }
  };

  const calculateTotalCfiPercent = () => {
    return totalCfiPercent(state.cfi, calculateFixedCostPercent());
  };

  const getSortedProducts = () => {
    return catalogResolvers.getSortedProducts();
  };

  const getCmvAvgPercent = (): number => {
    return catalogResolvers.getCmvAvgPercent();
  };

  const getOfficialFinancialMetrics = (monthKey?: string): OfficialFinancialMetrics => {
    // Determina o mês alvo: se não fornecido, busca o mês mais recente com faturamento ou dados reais
    let targetMonth = monthKey;
    if (!targetMonth) {
      const activeRevenueMonths = (state.monthlyRevenue || []).filter(m => (m.revenue || 0) > 0);
      if (activeRevenueMonths.length > 0) {
        targetMonth = activeRevenueMonths[activeRevenueMonths.length - 1].month;
      } else {
        const brendiMonths = (brendiOrders || []).map(o => (o.createdAt || '').slice(0, 7)).filter(Boolean);
        targetMonth = brendiMonths.length > 0 ? brendiMonths[brendiMonths.length - 1] : new Date().toISOString().slice(0, 7);
      }
    }

    // 1. Obter vendas reais e CMV real transacional através do serviço canônico
    const realSalesOutput = calculateRealSalesPeriodCmv({
      brendiOrders: brendiOrders || [],
      salesTransactions: state.salesTransactions || [],
      catalog: {
        products: state.products || [],
        ingredients: state.ingredients || [],
        combos: state.combos || []
      },
      period: targetMonth
    });

    const realSales = realSalesOutput.cmvResult;
    let revenue = realSales.totalRevenue;
    const realCmv = realSales.totalCmv;

    // Se não existirem vendas transacionais reais no período, permite usar monthlyRevenue se disponível
    if (realSales.salesCount === 0 && revenue === 0) {
      const manualEntry = (state.monthlyRevenue || []).find(r => r.month === targetMonth);
      if (manualEntry && typeof manualEntry.revenue === 'number' && manualEntry.revenue > 0) {
        revenue = manualEntry.revenue;
      }
    }

    // Contagem de pedidos reais
    let ordersCount = realSales.salesCount;
    if (ordersCount === 0) {
      try {
        const saved = localStorage.getItem('lucro_facil_be_monthly_orders_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          ordersCount = Number(parsed[targetMonth]) || 0;
        }
      } catch (e) {}
    }

    // Ticket médio real
    let ticketMedio = 0;
    if (ordersCount > 0 && revenue > 0) {
      ticketMedio = revenue / ordersCount;
    } else {
      try {
        const savedTm = localStorage.getItem('lucro_facil_be_monthly_ticket_v1');
        if (savedTm) {
          const parsedTm = JSON.parse(savedTm);
          ticketMedio = Number(parsedTm[targetMonth]) || 0;
        }
      } catch (e) {}
    }

    const cmvPercent = revenue > 0 ? (realCmv / revenue) * 100 : 0;

    // 2. Custos Variáveis Reais Registrados (state.variableCosts)
    // EXCLUINDO categoria 'CMV' para garantir que não haja dupla contagem com realCmv
    const safeVarCosts = state.variableCosts || [];
    const otherVariableCosts = safeVarCosts
      .filter(c => {
        const costPeriod = c.period || (c.date ? c.date.slice(0, 7) : '');
        const isPeriodMatch = costPeriod === targetMonth;
        const isActive = c.status === 'Ativo';
        const isNotCmv = c.category !== 'CMV';
        return isPeriodMatch && isActive && isNotCmv;
      })
      .reduce((sum, c) => sum + (Number(c.value) || 0), 0);

    const otherVariableCostsPercent = revenue > 0 ? (otherVariableCosts / revenue) * 100 : 0;
    const totalVariableCosts = realCmv + otherVariableCosts;
    const variableCostFraction = revenue > 0 ? totalVariableCosts / revenue : 0;
    const contributionMargin = 1 - variableCostFraction;
    const contributionMarginValue = revenue - totalVariableCosts;
    const contributionMarginPercent = revenue > 0 ? (contributionMarginValue / revenue) * 100 : 0;

    // 3. Custos Fixos com competência estrita canônica (getExpenseEffectiveMonth)
    const safeExpenses = state.expenses || [];
    const fixedCosts = safeExpenses
      .filter(e => getExpenseEffectiveMonth(e) === targetMonth && isJuridicaExpense(e))
      .reduce((sum, e) => sum + (Number(e.value) || 0), 0);

    // 4. Ponto de Equilíbrio Canônico
    const breakEvenValue = contributionMargin > 0 ? fixedCosts / contributionMargin : 0;

    let breakEvenStatus: OfficialFinancialMetrics['breakEvenStatus'] = 'sem_dados';
    let breakEvenStatusText = 'Sem dados suficientes';
    let progressPercent = 0;

    if (breakEvenValue === 0) {
      if (revenue > 0 && fixedCosts === 0) {
        breakEvenStatus = 'sem_custos_fixos';
        breakEvenStatusText = 'Superou Ponto de Equilíbrio (Lucro - Sem custos fixos no período)';
        progressPercent = 100;
      }
    } else {
      progressPercent = (revenue / breakEvenValue) * 100;
      if (revenue >= breakEvenValue) {
        breakEvenStatus = 'superado';
        breakEvenStatusText = `Superou Ponto de Equilíbrio (${progressPercent.toFixed(1)}% atingido - Lucro Operacional)`;
      } else {
        breakEvenStatus = 'nao_atingido';
        breakEvenStatusText = `Abaixo do Ponto de Equilíbrio (${progressPercent.toFixed(1)}% atingido - Faltam R$ ${(breakEvenValue - revenue).toFixed(2)})`;
      }
    }

    // 5. Resultado Líquido / Lucro Operacional
    const operatingProfit = revenue - totalVariableCosts - fixedCosts;
    const profitMarginPercent = revenue > 0 ? (operatingProfit / revenue) * 100 : 0;

    return {
      period: targetMonth,
      revenue,
      ordersCount,
      ticketMedio,
      realCmv,
      cmvPercent,
      otherVariableCosts,
      otherVariableCostsPercent,
      totalVariableCosts,
      variableCostPercent: variableCostFraction * 100,
      contributionMarginValue,
      contributionMarginPercent,
      fixedCosts,
      breakEvenValue,
      breakEvenStatus,
      breakEvenStatusText,
      progressPercent,
      operatingProfit,
      profitMarginPercent
    };
  };

  const calculateBreakEven = (month: string): number => {
    return getOfficialFinancialMetrics(month).breakEvenValue;
  };

  const getComboCmvBreakdown = (
    combo: Combo,
    packagingDeductionMode?: ComboPackagingDeductionMode
  ): ComboCmvBreakdown => {
    return calculateComboCmvBreakdown({
      combo,
      products: state.products || [],
      getProductCMV,
      ingredients: state.ingredients || [],
      ingredientCategories: state.ingredientCategories || [],
      getIngredientRealCost,
      packagingDeductionMode,
    });
  };

  const getComboCMV = (
    combo: Combo,
    options?: { packagingDeductionMode?: ComboPackagingDeductionMode }
  ): number => {
    return calculateComboCmv({
      combo,
      products: state.products || [],
      getProductCMV,
      ingredients: state.ingredients || [],
      ingredientCategories: state.ingredientCategories || [],
      getIngredientRealCost,
      packagingDeductionMode: options?.packagingDeductionMode,
    });
  };

  const getRealtimeMonthMetrics = (monthKey?: string): RealtimeMonthMetrics => {
    const targetMonth = monthKey || new Date().toISOString().slice(0, 7);

    // 1. Monthly Revenue
    const manualRevEntry = (state.monthlyRevenue || []).find(r => r.month === targetMonth);
    const manualRevenue = manualRevEntry ? Number(manualRevEntry.revenue) : 0;

    // Filter non-cancelled Brendi orders for target month
    const validBrendiOrders = (brendiOrders || []).filter(o => {
      const m = (o.createdAt || '').slice(0, 7);
      const isCancelled = o.status === 'CANCELLED' || o.status === 'CANCELLATION_REQUESTED';
      return m === targetMonth && !isCancelled;
    });

    const brendiRevenue = validBrendiOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
    const brendiOrdersCount = validBrendiOrders.length;

    // Effective revenue for this month
    const effectiveRevenue = Math.max(manualRevenue, brendiRevenue);

    // Order Count
    let orderCount = brendiOrdersCount;
    if (orderCount === 0) {
      try {
        const saved = localStorage.getItem('lucro_facil_be_monthly_orders_v1');
        if (saved) {
          const parsed = JSON.parse(saved);
          orderCount = Number(parsed[targetMonth]) || 0;
        }
      } catch (e) {}
    }
    const ticketMedio = orderCount > 0 && effectiveRevenue > 0 ? effectiveRevenue / orderCount : 0;

    // 2. Real CMV of sold items
    let cmvTotalInsumos = 0;
    let itemsSoldRevenue = 0;

    const productMap = new Map<string, Product>();
    (state.products || []).forEach(p => {
      productMap.set(p.name.trim().toLowerCase(), p);
      if (p.id) productMap.set(p.id, p);
    });

    const comboMap = new Map<string, Combo>();
    (state.combos || []).forEach(c => {
      comboMap.set(c.name.trim().toLowerCase(), c);
      if (c.id) comboMap.set(c.id, c);
    });

    const avgCmvFallbackPct = getCmvAvgPercent();

    // From Brendi orders
    validBrendiOrders.forEach(o => {
      (o.items || []).forEach(it => {
        const rawName = (it.name || '').trim().toLowerCase();
        const qty = Number(it.quantity) || 1;
        const lineTotal = Number(it.totalPrice) || ((Number(it.unitPrice) || 0) * qty);
        itemsSoldRevenue += lineTotal;

        const rawId = (it as any).productId ? String((it as any).productId) : '';
        const prod = (rawId ? productMap.get(rawId) : undefined) || productMap.get(rawName);
        const combo = comboMap.get(rawName);

        if (prod) {
          const unitCmv = getProductCMV(prod);
          cmvTotalInsumos += (unitCmv * qty);
        } else if (combo) {
          const unitCmv = getComboCMV(combo);
          cmvTotalInsumos += (unitCmv * qty);
        } else {
          cmvTotalInsumos += lineTotal * (avgCmvFallbackPct / 100);
        }
      });
    });

    // Also include salesTransactions for this month
    const monthSalesTrans = (state.salesTransactions || []).filter(t => {
      const m = (t.date || '').slice(0, 7);
      const isFromBrendi = t.id?.startsWith('brendi_') || (t as any).orderId;
      return m === targetMonth && !isFromBrendi;
    });

    monthSalesTrans.forEach(t => {
      const rawName = (t.productName || '').trim().toLowerCase();
      const qty = Number(t.quantity) || 1;
      const lineTotal = Number(t.total) || ((Number(t.price) || 0) * qty);
      itemsSoldRevenue += lineTotal;

      const prod = (t.productId ? productMap.get(t.productId) : undefined) || productMap.get(rawName);
      const combo = comboMap.get(rawName);

      if (prod) {
        cmvTotalInsumos += (getProductCMV(prod) * qty);
      } else if (combo) {
        cmvTotalInsumos += (getComboCMV(combo) * qty);
      } else {
        cmvTotalInsumos += lineTotal * (avgCmvFallbackPct / 100);
      }
    });

    // Fallback if no itemized sales but revenue is entered manually
    if (effectiveRevenue > itemsSoldRevenue && itemsSoldRevenue === 0) {
      cmvTotalInsumos = effectiveRevenue * (avgCmvFallbackPct / 100);
    }

    // 3. Fixed Costs / CFI
    const fixedCosts = (state.expenses || [])
      .filter(e => getExpenseEffectiveMonth(e) === targetMonth && isJuridicaExpense(e))
      .reduce((sum, e) => sum + Number(e.value || 0), 0);

    const cfiPercent = calculateTotalCfiPercent();

    // 4. Net Profit Real in R$ (Faturamento - CMV Real Insumos - Custos Fixos)
    const netProfitReal = effectiveRevenue - cmvTotalInsumos - fixedCosts;
    const profitMargin = effectiveRevenue > 0 ? (netProfitReal / effectiveRevenue) * 100 : 0;
    const cmvPercentAvg = effectiveRevenue > 0 ? (cmvTotalInsumos / effectiveRevenue) * 100 : avgCmvFallbackPct;

    // 5. Break-even
    const breakEvenR$ = calculateBreakEven(targetMonth);
    const gapToBe = Math.max(0, breakEvenR$ - effectiveRevenue);
    const isBreakEvenReached = effectiveRevenue >= breakEvenR$ && breakEvenR$ > 0;

    const lastOrderAt = validBrendiOrders[0]?.createdAt;

    return {
      monthKey: targetMonth,
      revenue: effectiveRevenue,
      manualRevenue,
      brendiRevenue,
      orderCount,
      ticketMedio,
      cmvTotalInsumos,
      cmvPercentAvg,
      fixedCosts,
      cfiPercent,
      netProfitReal,
      profitMargin,
      breakEvenR$,
      gapToBe,
      isBreakEvenReached,
      brendiOrdersCount,
      isRealtimeActive: brendiOrdersCount > 0,
      lastOrderAt
    };
  };

  const getCategoryRanking = (monthKey?: string): CategoryRankingItem[] => {
    const targetMonth = monthKey || new Date().toISOString().slice(0, 7);

    // Filter non-cancelled Brendi orders for this month
    const validBrendiOrders = (brendiOrders || []).filter(o => {
      const m = (o.createdAt || '').slice(0, 7);
      const isCancelled = o.status === 'CANCELLED' || o.status === 'CANCELLATION_REQUESTED';
      return m === targetMonth && !isCancelled;
    });

    const itemMap = new Map<string, {
      rawName: string;
      totalQty: number;
      totalRevenue: number;
    }>();

    // Aggregate from Brendi orders
    validBrendiOrders.forEach(o => {
      (o.items || []).forEach(it => {
        const rawName = (it.name || 'Produto').trim();
        const normKey = rawName.toLowerCase();
        const qty = Number(it.quantity) || 1;
        const lineTotal = Number(it.totalPrice) || ((Number(it.unitPrice) || 0) * qty);

        const curr = itemMap.get(normKey) || { rawName, totalQty: 0, totalRevenue: 0 };
        curr.totalQty += qty;
        curr.totalRevenue += lineTotal;
        itemMap.set(normKey, curr);
      });
    });

    // Also aggregate from salesTransactions for this month
    const monthSalesTrans = (state.salesTransactions || []).filter(t => {
      const m = (t.date || '').slice(0, 7);
      const isFromBrendi = t.id?.startsWith('brendi_') || (t as any).orderId;
      return m === targetMonth && !isFromBrendi;
    });

    monthSalesTrans.forEach(t => {
      const rawName = (t.productName || 'Produto').trim();
      const normKey = rawName.toLowerCase();
      const qty = Number(t.quantity) || 1;
      const lineTotal = Number(t.total) || ((Number(t.price) || 0) * qty);

      const curr = itemMap.get(normKey) || { rawName, totalQty: 0, totalRevenue: 0 };
      curr.totalQty += qty;
      curr.totalRevenue += lineTotal;
      itemMap.set(normKey, curr);
    });

    // Lookup maps
    const productMap = new Map<string, Product>();
    (state.products || []).forEach(p => {
      productMap.set(p.name.trim().toLowerCase(), p);
    });

    const comboMap = new Map<string, Combo>();
    (state.combos || []).forEach(c => {
      comboMap.set(c.name.trim().toLowerCase(), c);
    });

    const totalMonthRevenue = Array.from(itemMap.values()).reduce((sum, it) => sum + it.totalRevenue, 0);
    const monthFixedCosts = (state.expenses || [])
      .filter(e => getExpenseEffectiveMonth(e) === targetMonth && isJuridicaExpense(e))
      .reduce((sum, e) => sum + Number(e.value || 0), 0);

    const avgCmvPercentFallback = getCmvAvgPercent();

    // If no sales yet, populate ranking from registered products so the user can analyze menu items
    if (itemMap.size === 0 && (state.products || []).length > 0) {
      (state.products || []).forEach(p => {
        itemMap.set(p.name.trim().toLowerCase(), {
          rawName: p.name,
          totalQty: 0,
          totalRevenue: 0
        });
      });
    }

    const rankingList: CategoryRankingItem[] = [];

    itemMap.forEach((entry, normKey) => {
      const prod = productMap.get(normKey);
      const combo = comboMap.get(normKey);

      let id = entry.rawName;
      let name = entry.rawName;
      let category = 'Outros';
      let itemType: 'product' | 'combo' | 'unregistered' = 'unregistered';
      let unitCmv = 0;
      let hasFichaTecnica = false;

      if (prod) {
        id = prod.id;
        name = prod.name;
        category = resolveProductCategory(prod, state.menuCategories || []).categoryName || prod.category || 'Hambúrgueres';
        itemType = 'product';
        const costInfo = resolveProductCostInfo(prod);
        unitCmv = costInfo.hasValidCost ? costInfo.unitCmv : 0;
        hasFichaTecnica = costInfo.hasValidCost;
      } else if (combo) {
        id = combo.id;
        name = combo.name;
        category = combo.category || 'Combos';
        itemType = 'combo';
        unitCmv = getComboCMV(combo);
        hasFichaTecnica = true;
      } else {
        unitCmv = entry.totalQty > 0 ? (entry.totalRevenue / entry.totalQty) * (avgCmvPercentFallback / 100) : 0;
      }

      const totalQty = entry.totalQty;
      const totalRevenue = entry.totalRevenue;
      const avgPrice = totalQty > 0 ? totalRevenue / totalQty : (prod?.fixedPriceStore || 0);
      const totalCmv = unitCmv * (totalQty > 0 ? totalQty : 1);
      const cmvPercent = avgPrice > 0 ? (unitCmv / avgPrice) * 100 : avgCmvPercentFallback;
      const grossProfit = totalRevenue > 0 ? (totalRevenue - (unitCmv * totalQty)) : (avgPrice - unitCmv);

      // Parcela proporcional do Custo Fixo
      const fixedCostShare = totalMonthRevenue > 0 ? (totalRevenue / totalMonthRevenue) * monthFixedCosts : 0;
      const netProfit = grossProfit - fixedCostShare;
      const netMarginPercent = (totalRevenue > 0 ? totalRevenue : avgPrice) > 0
        ? (netProfit / (totalRevenue > 0 ? totalRevenue : avgPrice)) * 100
        : 0;

      rankingList.push({
        id,
        name,
        category,
        type: itemType,
        totalQty,
        totalRevenue,
        avgPrice,
        unitCmv,
        totalCmv: unitCmv * totalQty,
        cmvPercent,
        grossProfit,
        fixedCostShare,
        netProfit,
        netMarginPercent,
        rankOverall: 0,
        rankCategory: 0,
        decision: 'continue',
        recommendation: '',
        hasFichaTecnica
      });
    });

    // Sort by totalQty desc (or totalRevenue desc)
    rankingList.sort((a, b) => {
      if (b.totalQty !== a.totalQty) return b.totalQty - a.totalQty;
      return b.totalRevenue - a.totalRevenue;
    });

    // Calculate volume threshold for classification
    const maxQty = rankingList.length > 0 ? rankingList[0].totalQty : 0;
    const highVolumeThreshold = Math.max(1, maxQty * 0.3);

    rankingList.forEach((item, idx) => {
      item.rankOverall = idx + 1;

      const isHighVolume = item.totalQty >= highVolumeThreshold;
      const isGoodMargin = item.cmvPercent <= 35 && item.netProfit > 0;
      const isCriticalCmv = item.cmvPercent > 38;

      if (isHighVolume && isGoodMargin) {
        item.decision = 'continue';
        item.recommendation = '🏆 Campeão de Lucro! Alta saída e excelente margem. Mantenha em destaque no cardápio!';
      } else if (isHighVolume && isCriticalCmv) {
        item.decision = 'save_margin';
        item.recommendation = '⚠️ Salva-Margem Urgente! Vende muito mas margem está espremida. Combine com batata/refri turbinado!';
      } else if (!isHighVolume && isGoodMargin) {
        item.decision = 'potential';
        item.recommendation = '💎 Alta Rentabilidade! Margem excelente mas pouca saída. Melhore a foto e coloque no topo do cardápio!';
      } else {
        item.decision = 'remove';
        item.recommendation = '❌ Candidato a Retirada. Vende pouco e gera pouco lucro ou prejuízo. Reformule a receita ou retire do cardápio.';
      }
    });

    // Category Rank
    const categoryCountMap: Record<string, number> = {};
    rankingList.forEach(item => {
      const cat = item.category || 'Outros';
      categoryCountMap[cat] = (categoryCountMap[cat] || 0) + 1;
      item.rankCategory = categoryCountMap[cat];
    });

    return rankingList;
  };

  // Accounts Receivable Actions
  const addAccountReceivable = (item: AccountReceivable) => {
    setState(s => ({
      ...s,
      accountsReceivable: [...(s.accountsReceivable || []), item]
    }));
  };

  const updateAccountReceivable = (id: string, itemData: Partial<AccountReceivable>) => {
    setState(s => ({
      ...s,
      accountsReceivable: (s.accountsReceivable || []).map(ar => 
        ar.id === id ? { ...ar, ...itemData, updatedAt: new Date().toISOString() } : ar
      )
    }));
  };

  const markAccountReceivableAsReceived = (id: string, receivedDate?: string) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const dateToUse = receivedDate || todayStr;
    setState(s => ({
      ...s,
      accountsReceivable: (s.accountsReceivable || []).map(ar => {
        if (ar.id !== id) return ar;
        const currentPayments = ar.payments || [];
        const paidSoFar = currentPayments.reduce((acc, p) => acc + p.amount, 0);
        const remaining = Math.max(0, ar.amount - paidSoFar);

        const newPayments = [...currentPayments];
        if (remaining > 0) {
          newPayments.push({
            id: 'pay_' + Math.random().toString(36).substr(2, 9),
            amount: remaining,
            date: dateToUse,
            paymentMethod: 'pix',
            notes: 'Quitação total do título',
            createdAt: new Date().toISOString()
          });
        }

        return {
          ...ar,
          status: 'recebido' as const,
          receivedDate: dateToUse,
          payments: newPayments,
          updatedAt: new Date().toISOString()
        };
      })
    }));
  };

  const addReceivablePayment = (
    receivableId: string, 
    payment: { amount: number; date: string; paymentMethod: ReceivablePaymentMethod; notes?: string; nextDueDate?: string }
  ) => {
    const todayStr = new Date().toISOString().slice(0, 10);
    
    setState(s => ({
      ...s,
      accountsReceivable: (s.accountsReceivable || []).map(ar => {
        if (ar.id !== receivableId) return ar;

        const currentPayments = ar.payments || [];
        const newPayment: AccountReceivablePayment = {
          id: 'pay_' + Math.random().toString(36).substr(2, 9),
          amount: payment.amount,
          date: payment.date || todayStr,
          paymentMethod: payment.paymentMethod,
          notes: payment.notes || undefined,
          createdAt: new Date().toISOString()
        };

        const updatedPayments = [...currentPayments, newPayment];
        const totalPaid = updatedPayments.reduce((acc, p) => acc + p.amount, 0);

        let newStatus: ReceivableStatus = ar.status;
        let newDueDate = ar.dueDate;

        if (totalPaid >= ar.amount) {
          newStatus = 'recebido';
        } else if (totalPaid > 0) {
          newStatus = 'parcial';
          if (payment.nextDueDate) {
            newDueDate = payment.nextDueDate;
          }
        }

        return {
          ...ar,
          status: newStatus,
          dueDate: newDueDate,
          receivedDate: payment.date || todayStr,
          payments: updatedPayments,
          updatedAt: new Date().toISOString()
        };
      })
    }));
  };

  const deleteReceivablePayment = (receivableId: string, paymentId: string) => {
    const todayStr = new Date().toISOString().slice(0, 10);

    setState(s => ({
      ...s,
      accountsReceivable: (s.accountsReceivable || []).map(ar => {
        if (ar.id !== receivableId) return ar;

        const currentPayments = ar.payments || [];
        const updatedPayments = currentPayments.filter(p => p.id !== paymentId);
        const totalPaid = updatedPayments.reduce((acc, p) => acc + p.amount, 0);

        let newStatus: ReceivableStatus = 'a_receber';
        let lastReceivedDate: string | undefined = undefined;

        if (totalPaid >= ar.amount) {
          newStatus = 'recebido';
          lastReceivedDate = updatedPayments[updatedPayments.length - 1]?.date || todayStr;
        } else if (totalPaid > 0) {
          newStatus = 'parcial';
          lastReceivedDate = updatedPayments[updatedPayments.length - 1]?.date || todayStr;
        } else {
          if (ar.dueDate < todayStr) {
            newStatus = 'atrasado';
          } else {
            newStatus = 'a_receber';
          }
        }

        return {
          ...ar,
          status: newStatus,
          receivedDate: lastReceivedDate,
          payments: updatedPayments,
          updatedAt: new Date().toISOString()
        };
      })
    }));
  };

  const deleteAccountReceivable = (id: string) => {
    setState(s => ({
      ...s,
      accountsReceivable: (s.accountsReceivable || []).filter(ar => ar.id !== id)
    }));
  };

  const addCustomReceivableOrigin = (name: string): boolean => {
    const trimmed = name.trim();
    if (!trimmed) return false;

    const defaultNames = ['fiado', 'ifood', '99food', 'keeta', 'brendi', 'venda para empresa', 'evento', 'encomenda', 'outro', 'fiado / cliente', 'evento / encomenda'];
    const existing = state.customReceivableOrigins || [];
    
    if (
      defaultNames.some(d => d.toLowerCase() === trimmed.toLowerCase()) ||
      existing.some(c => c.name.toLowerCase() === trimmed.toLowerCase())
    ) {
      return false;
    }

    const newOrigin: CustomReceivableOrigin = {
      id: 'cro_' + Math.random().toString(36).substr(2, 9),
      name: trimmed,
      active: true,
      createdAt: new Date().toISOString()
    };

    setState(s => ({
      ...s,
      customReceivableOrigins: [...(s.customReceivableOrigins || []), newOrigin]
    }));
    return true;
  };

  const updateCustomReceivableOrigin = (id: string, name: string): boolean => {
    const trimmed = name.trim();
    if (!trimmed) return false;

    const defaultNames = ['fiado', 'ifood', '99food', 'keeta', 'brendi', 'venda para empresa', 'evento', 'encomenda', 'outro', 'fiado / cliente', 'evento / encomenda'];
    const existing = state.customReceivableOrigins || [];
    
    if (
      defaultNames.some(d => d.toLowerCase() === trimmed.toLowerCase()) ||
      existing.some(c => c.id !== id && c.name.toLowerCase() === trimmed.toLowerCase())
    ) {
      return false;
    }

    setState(s => ({
      ...s,
      customReceivableOrigins: (s.customReceivableOrigins || []).map(cro => 
        cro.id === id ? { ...cro, name: trimmed } : cro
      )
    }));
    return true;
  };

  const toggleCustomReceivableOriginStatus = (id: string, active: boolean) => {
    setState(s => ({
      ...s,
      customReceivableOrigins: (s.customReceivableOrigins || []).map(cro => 
        cro.id === id ? { ...cro, active } : cro
      )
    }));
  };

  const deleteCustomReceivableOrigin = (id: string): { action: 'deleted' | 'disabled' } => {
    const target = (state.customReceivableOrigins || []).find(c => c.id === id);
    if (!target) return { action: 'deleted' };

    const isUsed = (state.accountsReceivable || []).some(ar => 
      ar.customOrigin === target.name || ar.origin === id as any
    );

    if (isUsed) {
      setState(s => ({
        ...s,
        customReceivableOrigins: (s.customReceivableOrigins || []).map(cro => 
          cro.id === id ? { ...cro, active: false } : cro
        )
      }));
      return { action: 'disabled' };
    } else {
      setState(s => ({
        ...s,
        customReceivableOrigins: (s.customReceivableOrigins || []).filter(cro => cro.id !== id)
      }));
      return { action: 'deleted' };
    }
  };

  // Variable Costs Actions
  const addVariableCost = (cost: VariableCost) => {
    setState(s => ({
      ...s,
      variableCosts: [
        ...(s.variableCosts || []),
        {
          ...cost,
          id: cost.id || 'cv_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 6),
          period: cost.period || cost.date.slice(0, 7),
          status: cost.status || 'Ativo',
          mode: cost.mode || 'Manual',
          createdAt: cost.createdAt || new Date().toISOString()
        }
      ]
    }));
  };

  const updateVariableCost = (id: string, costData: Partial<VariableCost>) => {
    setState(s => ({
      ...s,
      variableCosts: (s.variableCosts || []).map(c => 
        c.id === id ? { 
          ...c, 
          ...costData, 
          period: costData.date ? costData.date.slice(0, 7) : (costData.period || c.period),
          updatedAt: new Date().toISOString() 
        } : c
      )
    }));
  };

  const deleteVariableCost = (id: string) => {
    setState(s => ({
      ...s,
      variableCosts: (s.variableCosts || []).filter(c => c.id !== id)
    }));
  };

  const addVariableCostsBatch = (costs: VariableCost[]) => {
    if (!costs || costs.length === 0) return;
    setState(s => {
      const existing = s.variableCosts || [];
      const existingSourceIds = new Set(existing.map(c => c.sourceId).filter(Boolean));

      // Filter out duplicate sources if sourceId is provided
      const newItems = costs
        .filter(c => !c.sourceId || !existingSourceIds.has(c.sourceId))
        .map(cost => ({
          ...cost,
          id: cost.id || 'cv_' + Date.now().toString(36) + '_' + Math.random().toString(36).substr(2, 6),
          period: cost.period || cost.date.slice(0, 7),
          status: cost.status || 'Ativo',
          createdAt: cost.createdAt || new Date().toISOString()
        }));

      return {
        ...s,
        variableCosts: [...existing, ...newItems]
      };
    });
  };

  // Sincronização automática com taxas de entrega dos colaboradores
  const importDeliveryFeesFromCollaborators = (period: string): { importedCount: number } => {
    const safePayments = state.collaboratorPayments || [];
    const safeVarCosts = state.variableCosts || [];
    const existingSourceIds = new Set(safeVarCosts.map(c => c.sourceId).filter(Boolean));

    // Encontra pagamentos com deliveryFeeAmount > 0 pertencentes ao período solicitado
    const eligiblePayments = safePayments.filter(p => {
      const pPeriod = p.date ? p.date.slice(0, 7) : '';
      const fee = Number(p.deliveryFeeAmount) || 0;
      return pPeriod === period && fee > 0 && !existingSourceIds.has(`collab_fee_${p.id}`);
    });

    if (eligiblePayments.length === 0) {
      return { importedCount: 0 };
    }

    const newCosts: VariableCost[] = eligiblePayments.map(p => {
      const collabName = p.collaboratorName || 'Entregador';
      const countStr = p.deliveryCount ? ` (${p.deliveryCount} entregas)` : '';
      return {
        id: 'cv_collab_' + p.id,
        date: p.date,
        category: 'TAXA_DE_ENTREGA' as const,
        description: `Taxa de entrega — ${collabName}${countStr}`,
        value: Number(p.deliveryFeeAmount) || 0,
        origin: 'Colaboradores' as const,
        mode: 'Automático' as const,
        period: p.date.slice(0, 7),
        status: 'Ativo' as const,
        sourceType: 'collaborator_payment',
        sourceId: `collab_fee_${p.id}`,
        notes: `Importado de Colaboradores: Pagamento ${p.id}`,
        createdAt: new Date().toISOString()
      };
    });

    setState(s => ({
      ...s,
      variableCosts: [...(s.variableCosts || []), ...newCosts]
    }));

    return { importedCount: newCosts.length };
  };

  return (
    <AppContext.Provider value={{
      ...state,
      addIngredient, updateIngredient, deleteIngredient,
      addIngredientCategory, updateIngredientCategory, deleteIngredientCategory, reorderIngredientCategory,
      addProduct, updateProduct, bulkUpdateProductsPricing, deleteProduct, reorderProduct,
      addMenuCategory, updateMenuCategory, deleteMenuCategory, reorderMenuCategory,
      addCombo, updateCombo, deleteCombo, bulkUpdateCombosPricing,
      setComboCategories, addComboCategory, renameComboCategory, deleteComboCategory, reorderComboCategory,
      updateDefaultMargins,
      addExpense, updateExpense, updateExpenseAndFutureInstallments, deleteExpense, addExpenseWithInstallments,
      beginStatePersistenceConfirmation, retryStatePersistence,
      addCategory, deleteCategory,
      addSupplier, deleteSupplier,
      updateCfi, updatePlatformConfig, updateMonthlyRevenue, updateStoreInfo,
      addPurchaseEntry, deletePurchaseEntry, addSupplierMapping, updateIngredientPriceFromXML,
      addSalesTransaction, addSalesTransactionsBatch, deleteSalesTransaction, clearSalesTransactions,
      clearSalesTransactionsByMonth, updateMonthlyRevenueFromIntegration,
      syncIfoodSubscriptionAndCampaign,
      addBrendiConsolidatedReport, removeBrendiConsolidatedReport, sanitizeCorruptedBrendiSales,
      addCollaborator, updateCollaborator, deleteCollaborator, addCustomCollaboratorRole,
      addCollaboratorPayment, addCollaboratorPaymentsBatch, updateCollaboratorPaymentStatus, deleteCollaboratorPayment,
      closeCollaboratorPayments, consolidateLegacyCollaboratorExpenses,
      addCollaboratorMeal, updateCollaboratorMeal, deleteCollaboratorMeal, addCollaboratorMealsBatch,
      addAccountReceivable, updateAccountReceivable, markAccountReceivableAsReceived, deleteAccountReceivable,
      addReceivablePayment, deleteReceivablePayment,
      addCustomReceivableOrigin, updateCustomReceivableOrigin, toggleCustomReceivableOriginStatus, deleteCustomReceivableOrigin,
      addVariableCost, updateVariableCost, deleteVariableCost, addVariableCostsBatch, importDeliveryFeesFromCollaborators,
      setFixedCostMode, resetSystem, updateResetPassword,
      getIngredientRealCost, getProductCMV, resolveProductCostInfo, resolveCatalogProductItem, calculateFixedCostPercent, calculateTotalCfiPercent,
      getSortedProducts,
      getCmvAvgPercent,
      calculateBreakEven,
      getOfficialFinancialMetrics,
      brendiOrders,
      brendiOrdersByMonth: visibleBrendiOrdersByMonth,
      brendiMonthsMeta,
      activeBrendiMonthKey,
      ensureBrendiMonthLoaded,
      loadMoreBrendiOrdersForMonth,
      refreshBrendiMonth,
      fetchBrendiOrdersForRange,
      isBrendiSyncing,
      getComboCMV,
      getComboCmvBreakdown,
      getRealtimeMonthMetrics,
      getCategoryRanking
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (context === undefined) throw new Error('useApp must be used within an AppProvider');
  return context;
};
