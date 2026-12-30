import {
  CatalogImportMetadata,
  CatalogImportReviewStatus,
  CatalogImportSourceType,
  Category,
  CfiConfig,
  Collaborator,
  CollaboratorMeal,
  CollaboratorPayment,
  Combo,
  ComboPackagingDeductionMode,
  ComboPricingMode,
  Expense,
  FixedCostMode,
  GlobalState,
  Ingredient,
  MeasureUnit,
  MenuCategory,
  MonthlyData,
  PlatformConfig,
  Product,
  ProductCatalogMode,
  ProductIngredient,
  ProductPricing,
  StoreInfo,
  Supplier,
} from '../types';
import {
  DEFAULT_COMBO_CATEGORIES,
  DEFAULT_COMBO_PROFIT_MARGIN,
  DEFAULT_PRODUCT_PROFIT_MARGIN,
  ESSENTIAL_COMBO_CATEGORIES,
  INITIAL_INGREDIENT_CATEGORIES,
  INITIAL_MENU_CATEGORIES,
} from '../constants';
import { sanitizeFood99PlatformConfig, sanitizeFood99ProductPricing } from '../components/pricing/food99Calc';
import { sanitizeKeetaPlatformConfig, sanitizeKeetaProductPricing } from '../components/pricing/keetaCalc';
import { isCorruptedBrendiImportTransaction } from './brendiReportParser';

export const LEGACY_COMBO_CATEGORIES_STORAGE_KEY = 'lucro_facil_combo_categories';

export const fixMoney = (val: any): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  if (typeof val === 'string') {
    if (/^-?\d+\.\d+$/.test(val) && !val.includes(',')) {
      return parseFloat(val);
    }
    const clean = val.replace(/[R$\s.]/g, '').replace(',', '.');
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
};

export const fixPercent = (val: any): number => {
  if (typeof val === 'number') return Number.isFinite(val) ? parseFloat(val.toFixed(1)) : 0;
  if (typeof val === 'string') {
    const clean = val.replace(/[%]/g, '').replace(',', '.');
    const num = parseFloat(clean);
    return isNaN(num) ? 0 : parseFloat(num.toFixed(1));
  }
  return 0;
};

const fixOptionalRate2Dec = (val: any): number | undefined => {
  if (val === undefined || val === null || val === '') return undefined;
  const num =
    typeof val === 'number'
      ? val
      : parseFloat(String(val).replace(/[%]/g, '').replace(',', '.'));
  if (!Number.isFinite(num)) return undefined;
  return parseFloat(num.toFixed(2));
};

export const sanitizeDefaultMargin = (val: unknown, fallback: number): number => {
  if (val === undefined || val === null || val === '') return fallback;
  const num =
    typeof val === 'number'
      ? val
      : parseFloat(String(val).replace(/[%]/g, '').replace(',', '.'));
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.max(0, Math.min(99, num));
  return parseFloat(clamped.toFixed(2));
};

export const readLegacyComboCategoriesFromStorage = (): string[] | undefined => {
  try {
    if (typeof localStorage === 'undefined') return undefined;
    const raw = localStorage.getItem(LEGACY_COMBO_CATEGORIES_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return undefined;
    return parsed
      .filter((c): c is string => typeof c === 'string')
      .map((c) => c.trim())
      .filter((c) => c.length > 0);
  } catch {
    return undefined;
  }
};

export function resolveComboCategories(params: {
  stateCategories?: unknown;
  combos?: Array<Pick<Combo, 'category'>>;
  legacyLocalStorageCategories?: string[];
}): string[] {
  const { stateCategories, combos = [], legacyLocalStorageCategories } = params;

  const hasPersistedCategories = Array.isArray(stateCategories);
  const rawStateCats = hasPersistedCategories
    ? stateCategories
        .filter((c): c is string => typeof c === 'string')
        .map((c) => c.trim())
        .filter((c) => c.length > 0)
    : undefined;

  let baseList: string[];
  if (rawStateCats !== undefined) {
    baseList = rawStateCats;
  } else if (Array.isArray(legacyLocalStorageCategories) && legacyLocalStorageCategories.length > 0) {
    baseList = legacyLocalStorageCategories;
  } else {
    baseList = DEFAULT_COMBO_CATEGORIES;
  }

  const comboReferencedCategories = (combos || [])
    .map((c) => (typeof c?.category === 'string' ? c.category.trim() : ''))
    .filter((c) => c.length > 0);

  const ordered = new Set<string>();
  ESSENTIAL_COMBO_CATEGORIES.forEach((c) => ordered.add(c));
  baseList.forEach((c) => {
    if (c) ordered.add(c);
  });
  comboReferencedCategories.forEach((c) => {
    if (c) ordered.add(c);
  });

  return Array.from(ordered);
}

const VALID_MEASURE_UNITS = new Set<string>(Object.values(MeasureUnit));
const VALID_IMPORT_SOURCE_TYPES = new Set<CatalogImportSourceType>(['link', 'image', 'pdf', 'manual']);
const VALID_IMPORT_REVIEW_STATUSES = new Set<CatalogImportReviewStatus>([
  'pending_review',
  'approved',
  'rejected',
]);
const DATA_URI_REGEX = /^data:/i;
const MAX_PHOTO_FIELD_LENGTH = 2048;

const sanitizeMeasureUnit = (val: unknown): MeasureUnit | undefined => {
  if (typeof val !== 'string') return undefined;
  const normalized = val.trim().toUpperCase();
  if (!VALID_MEASURE_UNITS.has(normalized)) return undefined;
  return normalized as MeasureUnit;
};

const sanitizePositiveFiniteNumber = (val: unknown): number | undefined => {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return undefined;
  return val;
};

const sanitizeOptionalNonEmptyString = (val: unknown): string | undefined => {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const sanitizePhotoField = (val: unknown): string | undefined => {
  const trimmed = sanitizeOptionalNonEmptyString(val);
  if (!trimmed) return undefined;
  if (DATA_URI_REGEX.test(trimmed) || trimmed.length > MAX_PHOTO_FIELD_LENGTH) {
    return undefined;
  }
  return trimmed;
};

const sanitizeProductCatalogMode = (val: unknown): ProductCatalogMode | undefined => {
  return val === 'with_ficha' || val === 'simple_resale' ? val : undefined;
};

const sanitizeCatalogImportMetadata = (raw: any): CatalogImportMetadata | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  if (!VALID_IMPORT_SOURCE_TYPES.has(raw.sourceType)) return undefined;
  if (!VALID_IMPORT_REVIEW_STATUSES.has(raw.reviewStatus)) return undefined;
  const importedAt = sanitizeOptionalNonEmptyString(raw.importedAt);
  if (!importedAt) return undefined;

  const meta: CatalogImportMetadata = {
    sourceType: raw.sourceType,
    importedAt,
    reviewStatus: raw.reviewStatus,
  };
  const sourceRef = sanitizePhotoField(raw.sourceRef);
  if (sourceRef !== undefined) {
    meta.sourceRef = sourceRef;
  }
  return meta;
};

const sanitizeProductIngredient = (raw: any): ProductIngredient | null => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const qtyNum = Number(raw.quantity);
  const item: ProductIngredient = {
    ingredientId: raw.ingredientId,
    quantity: Number.isFinite(qtyNum) ? qtyNum : 0,
  };
  const recipeUnit = sanitizeMeasureUnit(raw.recipeUnit);
  if (recipeUnit !== undefined) {
    item.recipeUnit = recipeUnit;
  }
  return item;
};

const sanitizeIfoodHitsProductPricing = (raw: any): ProductPricing['ifoodHits'] | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const practicedPrice = sanitizePositiveFiniteNumber(raw.practicedPrice);
  if (practicedPrice === undefined) return undefined;
  return { practicedPrice };
};

const sanitizeIfoodProductPricing = (raw: any): ProductPricing['ifood'] | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const result: NonNullable<ProductPricing['ifood']> = {
    fee: raw.fee !== undefined ? fixPercent(raw.fee) : undefined,
    onlinePayment: raw.onlinePayment !== undefined ? fixPercent(raw.onlinePayment) : undefined,
    anticipation: raw.anticipation !== undefined ? fixPercent(raw.anticipation) : undefined,
    delivery: raw.delivery !== undefined ? fixMoney(raw.delivery) : undefined,
    ciValue: raw.ciValue !== undefined ? fixMoney(raw.ciValue) : undefined,
    coupon: raw.coupon !== undefined ? fixMoney(raw.coupon) : undefined,
  };
  if (raw.practicedPrice !== undefined && raw.practicedPrice !== null && raw.practicedPrice !== '') {
    result.practicedPrice = fixMoney(raw.practicedPrice);
  }
  if (typeof raw.smartCampaign === 'boolean') {
    result.smartCampaign = raw.smartCampaign;
  }
  return result;
};

const sanitizeProductPricingObject = (raw: any): ProductPricing | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const ifoodHits = sanitizeIfoodHitsProductPricing(raw.ifoodHits);
  const result: ProductPricing = {
    profitMargin:
      raw.profitMargin !== undefined && raw.profitMargin !== null && raw.profitMargin !== ''
        ? fixOptionalRate2Dec(raw.profitMargin)
        : undefined,
    ifood: sanitizeIfoodProductPricing(raw.ifood),
    food99: sanitizeFood99ProductPricing(raw.food99),
    keeta: sanitizeKeetaProductPricing(raw.keeta),
  };
  if (ifoodHits !== undefined) {
    result.ifoodHits = ifoodHits;
  }
  return result;
};

const sanitizeSingleProductPricing = (raw: any): ProductPricing | undefined => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const ifoodHits = sanitizeIfoodHitsProductPricing(raw.ifoodHits);
  const result: ProductPricing = {
    profitMargin:
      raw.profitMargin !== undefined && raw.profitMargin !== null && raw.profitMargin !== ''
        ? fixPercent(raw.profitMargin)
        : undefined,
    ifood: sanitizeIfoodProductPricing(raw.ifood),
    food99: sanitizeFood99ProductPricing(raw.food99),
    keeta: sanitizeKeetaProductPricing(raw.keeta),
  };
  if (ifoodHits !== undefined) {
    result.ifoodHits = ifoodHits;
  }
  return result;
};

export interface SanitizeGlobalStateOptions {
  legacyComboCategories?: string[];
}

export const sanitizeGlobalState = (
  data: any,
  options: SanitizeGlobalStateOptions = {}
): GlobalState => {
  const safeData = data || {};

  // 1. Store Info
  const storeInfo: StoreInfo = {
    id: safeData.storeInfo?.id || '1',
    name: safeData.storeInfo?.name || 'Nova Loja',
    address: safeData.storeInfo?.address || '',
    logo: safeData.storeInfo?.logo || '',
    // Ligação Brendi desta loja: sem preservar aqui, o reload apagava a
    // ligação e a loja dona dos pedidos também zerava (isolamento).
    ...(typeof safeData.storeInfo?.brendiStoreUuid === 'string' &&
    safeData.storeInfo.brendiStoreUuid.trim()
      ? { brendiStoreUuid: safeData.storeInfo.brendiStoreUuid.trim() }
      : {}),
  };

  // 2. Ingredients (Raw)
  const ingredients: Ingredient[] = Array.isArray(safeData.ingredients)
    ? safeData.ingredients
        .filter((i: any) => i && typeof i === 'object')
        .map((i: any) => ({
          id: i.id || Math.random().toString(36).substr(2, 9),
          name: i.name || '',
          unit: i.unit || 'UN',
          price: fixMoney(i.price),
          packageQuantity: Number(i.packageQuantity) || 0,
          lossPercent: fixPercent(i.lossPercent),
          categoryId: i.categoryId || undefined,
          isSubRecipe: !!i.isSubRecipe,
          ingredients: Array.isArray(i.ingredients)
            ? i.ingredients
                .map(sanitizeProductIngredient)
                .filter((pi: ProductIngredient | null): pi is ProductIngredient => pi !== null)
            : undefined,
        }))
    : [];

  // 3. Products (Raw)
  const products: Product[] = Array.isArray(safeData.products)
    ? safeData.products
        .filter((p: any) => p && typeof p === 'object')
        .map((p: any) => {
          const baseProduct: Product = {
            id: p.id || Math.random().toString(36).substr(2, 9),
            name: p.name || '',
            category: p.category || 'Sem Categoria',
            order: Number(p.order) || 0,
            fixedPriceStore: fixMoney(p.fixedPriceStore),
            isTopSeller: p.isTopSeller !== undefined ? !!p.isTopSeller : undefined,
            isSlowMover: p.isSlowMover !== undefined ? !!p.isSlowMover : undefined,
            isAnchor: p.isAnchor !== undefined ? !!p.isAnchor : undefined,
            ingredients: Array.isArray(p.ingredients)
              ? p.ingredients
                  .map(sanitizeProductIngredient)
                  .filter((pi: ProductIngredient | null): pi is ProductIngredient => pi !== null)
              : [],
            pricing: sanitizeSingleProductPricing(p.pricing),
          };

          const categoryId = sanitizeOptionalNonEmptyString(p.categoryId);
          if (categoryId !== undefined) baseProduct.categoryId = categoryId;

          const catalogMode = sanitizeProductCatalogMode(p.catalogMode);
          if (catalogMode !== undefined) baseProduct.catalogMode = catalogMode;

          const directUnitCost = sanitizePositiveFiniteNumber(p.directUnitCost);
          if (directUnitCost !== undefined) baseProduct.directUnitCost = directUnitCost;

          const yieldQuantity = sanitizePositiveFiniteNumber(p.yieldQuantity);
          if (yieldQuantity !== undefined) baseProduct.yieldQuantity = yieldQuantity;

          const yieldUnit = sanitizeOptionalNonEmptyString(p.yieldUnit);
          if (yieldUnit !== undefined) baseProduct.yieldUnit = yieldUnit;

          const prepNotes = sanitizeOptionalNonEmptyString(p.prepNotes);
          if (prepNotes !== undefined) baseProduct.prepNotes = prepNotes;

          const notes = sanitizeOptionalNonEmptyString(p.notes);
          if (notes !== undefined) baseProduct.notes = notes;

          if (typeof p.isActive === 'boolean') baseProduct.isActive = p.isActive;

          const photoUrl = sanitizePhotoField(p.photoUrl);
          if (photoUrl !== undefined) baseProduct.photoUrl = photoUrl;

          const photoPath = sanitizePhotoField(p.photoPath);
          if (photoPath !== undefined) baseProduct.photoPath = photoPath;

          const importMetadata = sanitizeCatalogImportMetadata(p.importMetadata);
          if (importMetadata !== undefined) baseProduct.importMetadata = importMetadata;

          return baseProduct;
        })
    : [];

  // 4. Expenses (Raw)
  const expenses: Expense[] = Array.isArray(safeData.expenses)
    ? safeData.expenses.map((e: any) => ({
        id: e.id || Math.random().toString(36).substr(2, 9),
        month: e.month || '',
        description: e.description || e.name || '',
        value: fixMoney(e.value),
        category: e.category || 'Outros',
        dueDate: e.dueDate,
        paid: !!e.paid,
        creditor: e.creditor || undefined,
        tipo_patrimonio: e.tipo_patrimonio === 'Física' ? 'Física' : 'Jurídica',
        installment: e.installment
          ? {
              current: Number(e.installment.current),
              total: Number(e.installment.total),
              id: e.installment.id,
            }
          : undefined,
      }))
    : [];

  // 5. Monthly Revenue (Raw)
  const monthlyRevenue: MonthlyData[] = Array.isArray(safeData.monthlyRevenue)
    ? safeData.monthlyRevenue.map((m: any) => {
        let month = m.month || '';
        if (m.year && month && !month.includes('-')) {
          const monthMap: Record<string, string> = {
            Janeiro: '01',
            Fevereiro: '02',
            Março: '03',
            Abril: '04',
            Maio: '05',
            Junho: '06',
            Julho: '07',
            Agosto: '08',
            Setembro: '09',
            Outubro: '10',
            Novembro: '11',
            Dezembro: '12',
          };
          const monthNum = monthMap[month] || '01';
          month = `${m.year}-${monthNum}`;
        }
        return {
          month,
          revenue: fixMoney(m.revenue),
          ...(m.isManual !== undefined ? { isManual: !!m.isManual } : {}),
          ...(m.source !== undefined ? { source: m.source } : {}),
          ...(m.updatedAt !== undefined ? { updatedAt: m.updatedAt } : {}),
        };
      })
    : [];

  // 6. CFI Config (Raw Inputs only)
  const brandRows = (raw: any) =>
    Array.isArray(raw)
      ? raw.filter((b: any) => b && typeof b === 'object').slice(0, 30)
      : undefined;
  const sanitizeCardBrands = (raw: any) =>
    brandRows(raw)?.map((b: any, i: number) => ({
      id: String(b.id || `cartao-${i}`),
      name: String(b.name || 'Bandeira').slice(0, 40),
      debitTax: fixOptionalRate2Dec(b.debitTax) ?? 0,
      creditTax: fixOptionalRate2Dec(b.creditTax) ?? 0,
    }));
  const sanitizeVoucherBrands = (raw: any) =>
    brandRows(raw)?.map((b: any, i: number) => ({
      id: String(b.id || `voucher-${i}`),
      name: String(b.name || 'Bandeira').slice(0, 40),
      tax: fixOptionalRate2Dec(b.tax) ?? 0,
    }));
  const cfi: CfiConfig = {
    debitTax: fixOptionalRate2Dec(safeData.cfi?.debitTax) ?? 0,
    creditTax: fixOptionalRate2Dec(safeData.cfi?.creditTax) ?? 0,
    voucherTax: fixOptionalRate2Dec(safeData.cfi?.voucherTax) ?? 0,
    tax: fixPercent(safeData.cfi?.tax),
    royalties: fixPercent(safeData.cfi?.royalties),
    marketing: fixPercent(safeData.cfi?.marketing),
    commission: fixPercent(safeData.cfi?.commission),
    otherTaxes: fixPercent(safeData.cfi?.otherTaxes),
    cardBrands: sanitizeCardBrands(safeData.cfi?.cardBrands),
    voucherBrands: sanitizeVoucherBrands(safeData.cfi?.voucherBrands),
    customTaxes: Array.isArray(safeData.cfi?.customTaxes)
      ? safeData.cfi.customTaxes
          .filter((t: any) => t && typeof t === 'object')
          .slice(0, 20)
          .map((t: any, i: number) => ({
            id: String(t.id || `taxa-${i}`),
            name: String(t.name || 'Nova taxa').slice(0, 40),
            rate: fixPercent(t.rate),
          }))
      : undefined,
    fixedCostMonth:
      typeof safeData.cfi?.fixedCostMonth === 'string' && /^\d{4}-\d{2}$/.test(safeData.cfi.fixedCostMonth)
        ? safeData.cfi.fixedCostMonth
        : undefined,
    profitMargin: fixPercent(safeData.cfi?.profitMargin ?? 20.0),
  };

  // 7. Platform Config (Raw Inputs)
  const platformConfig: PlatformConfig = {
    ifood: {
      fee: fixPercent(safeData.platformConfig?.ifood?.fee ?? 12),
      onlinePayment: fixPercent(safeData.platformConfig?.ifood?.onlinePayment ?? 3.2),
      anticipation: fixPercent(safeData.platformConfig?.ifood?.anticipation ?? 1.9),
      delivery: fixMoney(safeData.platformConfig?.ifood?.delivery ?? 4.0),
      ciValue: fixMoney(safeData.platformConfig?.ifood?.ciValue ?? 5.0),
    },
    food99: sanitizeFood99PlatformConfig(safeData.platformConfig?.food99),
    keeta: sanitizeKeetaPlatformConfig(safeData.platformConfig?.keeta),
  };

  // 7.1 Editable Global Default Margins (Never overwrites existing items)
  const defaultProductProfitMargin = sanitizeDefaultMargin(
    safeData.defaultProductProfitMargin,
    DEFAULT_PRODUCT_PROFIT_MARGIN
  );
  const defaultComboProfitMargin = sanitizeDefaultMargin(
    safeData.defaultComboProfitMargin,
    DEFAULT_COMBO_PROFIT_MARGIN
  );

  // 8. Categories & Suppliers
  const categories: Category[] = Array.isArray(safeData.categories)
    ? safeData.categories.map((c: any) => ({ id: c.id, name: c.name, isCustom: !!c.isCustom }))
    : [];

  const suppliers: Supplier[] = Array.isArray(safeData.suppliers)
    ? safeData.suppliers.map((s: any) => ({ id: s.id, name: s.name, contact: s.contact }))
    : [];

  const menuCategories: MenuCategory[] = Array.isArray(safeData.menuCategories)
    ? safeData.menuCategories.map((mc: any) => ({
        id: mc.id,
        name: mc.name,
        order: Number(mc.order) || 0,
      }))
    : INITIAL_MENU_CATEGORIES;

  const combos: Combo[] = Array.isArray(safeData.combos)
    ? safeData.combos
        .filter((c: any) => c && typeof c === 'object')
        .map((c: any) => {
          const sanitizedPricing = sanitizeProductPricingObject(c.pricing);
          const packagingDeductionMode: ComboPackagingDeductionMode | undefined =
            c.packagingDeductionMode === 'exclude_item_packaging' ||
            c.packagingDeductionMode === 'keep_all'
              ? c.packagingDeductionMode
              : undefined;
          const pricingMode: ComboPricingMode | undefined =
            c.pricingMode === 'legacy_snapshot' || c.pricingMode === 'dynamic_global'
              ? c.pricingMode
              : undefined;

          const baseCombo: Combo = {
            id: c.id,
            name: c.name,
            description: c.description || '',
            category: c.category || 'Padrão',
            type: c.type || 'fixed',
            items: Array.isArray(c.items)
              ? c.items.map((it: any) => ({ productId: it.productId, quantity: Number(it.quantity) }))
              : [],
            freeChoiceCount: Number(c.freeChoiceCount) || 2,
            profitMargin:
              c.profitMargin !== undefined && c.profitMargin !== null && c.profitMargin !== ''
                ? fixPercent(c.profitMargin)
                : defaultComboProfitMargin,
            ifoodFee: fixPercent(
              c.ifoodFee ??
                platformConfig.ifood.fee +
                  platformConfig.ifood.onlinePayment +
                  platformConfig.ifood.anticipation
            ),
            food99Fee: fixPercent(
              c.food99Fee ??
                platformConfig.food99.fee +
                  platformConfig.food99.onlinePayment +
                  platformConfig.food99.anticipation
            ),
            keetaFee: fixPercent(
              c.keetaFee ??
                platformConfig.keeta.fee +
                  platformConfig.keeta.onlinePayment +
                  platformConfig.keeta.anticipation
            ),
            ifoodDelivery: fixMoney(c.ifoodDelivery ?? c.delivery),
            food99Delivery: fixMoney(c.food99Delivery ?? c.delivery),
            keetaDelivery: fixMoney(c.keetaDelivery ?? c.delivery),
            ifoodCoupon: fixMoney(c.ifoodCoupon ?? c.coupon),
            food99Coupon: fixMoney(c.food99Coupon ?? c.coupon),
            keetaCoupon: fixMoney(c.keetaCoupon ?? c.coupon),
            ciValue: fixMoney(c.ciValue ?? platformConfig.ifood.ciValue),
            customPackagingCost: fixMoney(c.customPackagingCost),
            fixedPriceStore: fixMoney(c.fixedPriceStore),
            order: Number(c.order) || 0,
          };

          const categoryId = sanitizeOptionalNonEmptyString(c.categoryId);
          if (categoryId !== undefined) baseCombo.categoryId = categoryId;

          if (typeof c.isActive === 'boolean') baseCombo.isActive = c.isActive;

          const photoUrl = sanitizePhotoField(c.photoUrl);
          if (photoUrl !== undefined) baseCombo.photoUrl = photoUrl;

          const photoPath = sanitizePhotoField(c.photoPath);
          if (photoPath !== undefined) baseCombo.photoPath = photoPath;

          const importMetadata = sanitizeCatalogImportMetadata(c.importMetadata);
          if (importMetadata !== undefined) baseCombo.importMetadata = importMetadata;

          if (sanitizedPricing !== undefined) {
            baseCombo.pricing = sanitizedPricing;
          }
          if (pricingMode !== undefined) {
            baseCombo.pricingMode = pricingMode;
          }
          if (packagingDeductionMode !== undefined) {
            baseCombo.packagingDeductionMode = packagingDeductionMode;
          }

          return baseCombo;
        })
    : [];

  const legacyCatsForMigration = Array.isArray(safeData.comboCategories)
    ? undefined
    : options.legacyComboCategories ?? readLegacyComboCategoriesFromStorage();

  const comboCategories = resolveComboCategories({
    stateCategories: safeData.comboCategories,
    combos,
    legacyLocalStorageCategories: legacyCatsForMigration,
  });

  const fixedCostMode: FixedCostMode =
    safeData.fixedCostMode === 'CURRENT_MONTH' ? 'CURRENT_MONTH' : 'AVERAGE';

  const ingredientCategories = Array.isArray(safeData.ingredientCategories)
    ? safeData.ingredientCategories.map((ic: any) => ({
        id: ic.id || Math.random().toString(36).substr(2, 9),
        name: ic.name || '',
      }))
    : INITIAL_INGREDIENT_CATEGORIES;

  const accountsReceivable = Array.isArray(safeData.accountsReceivable)
    ? safeData.accountsReceivable.map((ar: any) => {
        const rawPayments = Array.isArray(ar.payments)
          ? ar.payments.map((p: any) => ({
              id: p.id || 'pay_' + Math.random().toString(36).substr(2, 9),
              amount: fixMoney(p.amount),
              date: p.date || ar.receivedDate || new Date().toISOString().slice(0, 10),
              paymentMethod: p.paymentMethod || 'pix',
              notes: p.notes || undefined,
              createdAt: p.createdAt || new Date().toISOString(),
            }))
          : [];

        if (ar.status === 'recebido' && rawPayments.length === 0 && fixMoney(ar.amount) > 0) {
          rawPayments.push({
            id: 'pay_legacy_' + Math.random().toString(36).substr(2, 9),
            amount: fixMoney(ar.amount),
            date: ar.receivedDate || new Date().toISOString().slice(0, 10),
            paymentMethod: 'pix',
            notes: 'Recebimento integral (sistema)',
            createdAt: ar.createdAt || new Date().toISOString(),
          });
        }

        return {
          id: ar.id || 'ar_' + Math.random().toString(36).substr(2, 9),
          origin: ar.origin || 'outro',
          customOrigin: ar.customOrigin || undefined,
          description: ar.description || '',
          customerName: ar.customerName || undefined,
          customerPhone: ar.customerPhone || undefined,
          orderNumber: ar.orderNumber || undefined,
          saleDate: ar.saleDate || new Date().toISOString().slice(0, 10),
          dueDate: ar.dueDate || new Date().toISOString().slice(0, 10),
          amount: fixMoney(ar.amount),
          status: ar.status || 'a_receber',
          receivedDate: ar.receivedDate || undefined,
          payments: rawPayments,
          notes: ar.notes || undefined,
          createdAt: ar.createdAt || new Date().toISOString(),
          updatedAt: ar.updatedAt || undefined,
        };
      })
    : [];

  const customReceivableOrigins = Array.isArray(safeData.customReceivableOrigins)
    ? safeData.customReceivableOrigins
        .map((cro: any) => ({
          id: cro.id || 'cro_' + Math.random().toString(36).substr(2, 9),
          name: typeof cro.name === 'string' ? cro.name.trim() : '',
          active: cro.active !== false,
          createdAt: cro.createdAt || new Date().toISOString(),
        }))
        .filter((cro: any) => cro.name.length > 0)
    : [];

  const collaborators: Collaborator[] = Array.isArray(safeData.collaborators)
    ? safeData.collaborators
        .map((c: any) => ({
          id: c.id || 'collab_' + Math.random().toString(36).substr(2, 9),
          name: typeof c.name === 'string' ? c.name.trim() : '',
          role: typeof c.role === 'string' ? c.role.trim() : 'Outro',
          category: typeof c.category === 'string' ? c.category.trim() : undefined,
          remunerationType: c.remunerationType || 'diaria',
          defaultAmount: fixMoney(c.defaultAmount),
          paymentFrequency: c.paymentFrequency || 'no_dia',
          weeklyRules: Array.isArray(c.weeklyRules)
            ? c.weeklyRules.map((wr: any) => ({
                dayOfWeek: Number(wr.dayOfWeek) || 0,
                remunerationType: wr.remunerationType || 'diaria',
                baseValue: fixMoney(wr.baseValue),
                active: wr.active !== false,
              }))
            : undefined,
          benefits: Array.isArray(c.benefits)
            ? c.benefits.map((b: any) => ({
                id: b.id || 'ben_' + Math.random().toString(36).substr(2, 9),
                type: b.type || 'cartao_alimentacao',
                name: typeof b.name === 'string' ? b.name : 'Benefício',
                monthlyAmount: b.monthlyAmount !== undefined ? fixMoney(b.monthlyAmount) : undefined,
                dailyAmount: b.dailyAmount !== undefined ? fixMoney(b.dailyAmount) : undefined,
                paidByCompany: fixMoney(b.paidByCompany ?? b.monthlyAmount ?? b.dailyAmount),
                notes: b.notes || undefined,
              }))
            : undefined,
          startDate: c.startDate || undefined,
          status: c.status === 'inactive' ? 'inactive' : 'active',
          notes: c.notes || undefined,
          createdAt: c.createdAt || new Date().toISOString(),
          updatedAt: c.updatedAt || undefined,
        }))
        .filter((c: any) => c.name.length > 0)
    : [];

  const collaboratorPayments: CollaboratorPayment[] = Array.isArray(safeData.collaboratorPayments)
    ? safeData.collaboratorPayments.map((cp: any) => {
        const baseAmount = fixMoney(cp.baseAmount);
        const deliveryFeeAmount = fixMoney(cp.deliveryFeeAmount);
        const totalPaid = fixMoney(cp.totalPaid ?? baseAmount + deliveryFeeAmount);
        const amountPaid =
          cp.amountPaid !== undefined
            ? fixMoney(cp.amountPaid)
            : cp.status === 'pago'
            ? totalPaid
            : 0;
        const pendingBalance =
          cp.pendingBalance !== undefined
            ? fixMoney(cp.pendingBalance)
            : cp.status === 'pago'
            ? 0
            : Math.max(0, totalPaid - amountPaid);

        let status: 'pago' | 'pendente' | 'parcial' = 'pendente';
        if (cp.status === 'pago' || (amountPaid >= totalPaid && totalPaid > 0)) {
          status = 'pago';
        } else if (cp.status === 'parcial' || (amountPaid > 0 && pendingBalance > 0)) {
          status = 'parcial';
        }

        return {
          id: cp.id || 'cp_' + Math.random().toString(36).substr(2, 9),
          collaboratorId: cp.collaboratorId || '',
          collaboratorName: cp.collaboratorName || '',
          collaboratorRole: cp.collaboratorRole || '',
          date: cp.date || new Date().toISOString().slice(0, 10),
          remunerationType: cp.remunerationType || 'diaria',
          baseAmount,
          deliveryFeeAmount,
          deliveryCount:
            cp.deliveryCount !== undefined &&
            cp.deliveryCount !== null &&
            cp.deliveryCount !== ''
              ? Number(cp.deliveryCount)
              : undefined,
          totalPaid,
          amountPaid,
          pendingBalance,
          status,
          paymentDate: cp.paymentDate || undefined,
          paymentMethod: cp.paymentMethod || undefined,
          linkedExpenseId: cp.linkedExpenseId || undefined,
          consolidatedExpenseId: cp.consolidatedExpenseId || undefined,
          periodStart: cp.periodStart || undefined,
          periodEnd: cp.periodEnd || undefined,
          periodType: cp.periodType || undefined,
          notes: cp.notes || undefined,
          createdAt: cp.createdAt || new Date().toISOString(),
        };
      })
    : [];

  const collaboratorMeals: CollaboratorMeal[] = Array.isArray(safeData.collaboratorMeals)
    ? safeData.collaboratorMeals.map((cm: any) => {
        const rawItems = Array.isArray(cm.items)
          ? cm.items.map((it: any) => ({
              id: it.id || 'cmi_' + Math.random().toString(36).substr(2, 9),
              type: it.type === 'custom' ? 'custom' : 'product',
              productId: it.productId || undefined,
              name: typeof it.name === 'string' ? it.name : 'Item de Refeição',
              category: it.category || undefined,
              cost: fixMoney(it.cost),
              salePriceReference:
                it.salePriceReference !== undefined
                  ? fixMoney(it.salePriceReference)
                  : undefined,
              quantity: Math.max(1, Number(it.quantity) || 1),
            }))
          : [];

        const computedTotal = rawItems.reduce(
          (acc: number, cur: any) => acc + cur.cost * cur.quantity,
          0
        );

        return {
          id: cm.id || 'meal_' + Math.random().toString(36).substr(2, 9),
          collaboratorId: cm.collaboratorId || '',
          collaboratorName: cm.collaboratorName || '',
          date: cm.date || new Date().toISOString().slice(0, 10),
          items: rawItems,
          totalCost: fixMoney(cm.totalCost ?? computedTotal),
          notes: cm.notes || undefined,
          createdAt: cm.createdAt || new Date().toISOString(),
        };
      })
    : [];

  const customCollaboratorRoles: string[] = Array.isArray(safeData.customCollaboratorRoles)
    ? safeData.customCollaboratorRoles
        .map((r: any) => (typeof r === 'string' ? r.trim() : ''))
        .filter((r: string) => r.length > 0)
    : [];

  const variableCosts = Array.isArray(safeData.variableCosts)
    ? safeData.variableCosts
        .filter((vc: any) => vc && typeof vc === 'object')
        .map((vc: any) => ({
          id: String(vc.id || 'cv_' + Math.random().toString(36).substr(2, 9)),
          date: String(vc.date || new Date().toISOString().slice(0, 10)),
          category: vc.category || 'OUTROS',
          description: String(vc.description || 'Custo Variável'),
          value: fixMoney(vc.value),
          origin: vc.origin || 'Manual',
          mode: vc.mode || 'Manual',
          period: String(
            vc.period ||
              (vc.date ? vc.date.slice(0, 7) : new Date().toISOString().slice(0, 7))
          ),
          status: vc.status || 'Ativo',
          sourceType: vc.sourceType || undefined,
          sourceId: vc.sourceId || undefined,
          storeId: vc.storeId || undefined,
          notes: vc.notes || undefined,
          createdAt: vc.createdAt || new Date().toISOString(),
          updatedAt: vc.updatedAt || undefined,
        }))
    : [];

  return {
    storeInfo,
    ingredients,
    products,
    menuCategories,
    combos,
    comboCategories,
    defaultProductProfitMargin,
    defaultComboProfitMargin,
    expenses,
    monthlyRevenue,
    cfi,
    platformConfig,
    categories,
    suppliers,
    fixedCostMode,
    purchaseEntries: Array.isArray(safeData.purchaseEntries) ? safeData.purchaseEntries : [],
    supplierMappings: Array.isArray(safeData.supplierMappings) ? safeData.supplierMappings : [],
    salesTransactions: Array.isArray(safeData.salesTransactions)
      ? safeData.salesTransactions.filter((t: any) => !isCorruptedBrendiImportTransaction(t))
      : [],
    resetPassword: safeData.resetPassword || '1234',
    ingredientCategories,
    collaborators,
    collaboratorPayments,
    collaboratorMeals,
    customCollaboratorRoles,
    accountsReceivable,
    customReceivableOrigins,
    variableCosts,
  };
};

export const migrateStoresData = (
  data: Record<string, any>,
  options: SanitizeGlobalStateOptions = {}
): Record<string, GlobalState> => {
  const migrated: Record<string, GlobalState> = {};
  Object.keys(data).forEach((key) => {
    if (data[key]) {
      migrated[key] = sanitizeGlobalState(data[key], options);
    }
  });
  return migrated;
};
