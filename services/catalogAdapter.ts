import {
  CatalogImportMetadata,
  Combo,
  Ingredient,
  MeasureUnit,
  MenuCategory,
  Product,
  ProductIngredient,
} from '../types';
import { calculateProductCmv as calculateOfficialEngineProductCmv } from './cmvEngine';

/**
 * Modo efetivo de composição identificado pelo adaptador canônico:
 * - 'with_ficha': produto explicitamente marcado como ficha técnica ou produto legado com ingredientes.
 * - 'simple_resale': produto explicitamente marcado como revenda sem ficha técnica.
 * - 'legacy_unclassified': produto legado sem `catalogMode` e sem ingredientes cadastrados (requer revisão).
 */
export type ResolvedCompositionMode =
  | 'with_ficha'
  | 'simple_resale'
  | 'legacy_unclassified';

export interface UnitConversionResult {
  isCompatible: boolean;
  convertedQuantity: number;
  factor: number | null;
  sourceUnit?: MeasureUnit;
  targetUnit: MeasureUnit;
  usedLegacyFallback: boolean;
  reason?: string;
}

/**
 * Linha estrutural normalizada da ficha técnica (sem cálculo financeiro próprio no adaptador).
 */
export interface NormalizedProductIngredientLine {
  ingredientId: string;
  ingredientName: string;
  ingredientFound: boolean;
  rawQuantity: number;
  recipeUnit?: MeasureUnit;
  targetUnit?: MeasureUnit;
  convertedBatchQuantity: number;
  normalizedUnitQuantity: number;
  unitCompatible: boolean;
  hasValidQuantity: boolean;
  hasValidIngredientStructure: boolean;
  isSubRecipe: boolean;
  issue?: string;
}

export interface ResolvedProductYield {
  hasExplicitYield: boolean;
  yieldQuantity: number;
  yieldUnit?: string;
  divisor: number;
  isValid: boolean;
  issue?: string;
}

export type OfficialCmvEngineSource =
  | 'injected'
  | 'cmvEngine'
  | 'direct_input'
  | 'none';

export type OfficialCmvRoundingPolicy =
  | 'engine_native_rounded_2dp'
  | 'engine_native_full_precision'
  | 'direct_input_as_is'
  | 'none';

export interface OfficialCmvCalculationResult {
  unitCmv: number;
  hasValidFicha: boolean;
  reason?: string;
}

/**
 * Assinatura compatível com motor oficial puro que recebe o produto normalizado
 * e a lista de insumos normalizada (ex.: `cmvEngine.calculateProductCmv`).
 */
export type ProductCmvWithIngredientsFn = (
  product: Product,
  ingredients: Ingredient[]
) => number | OfficialCmvCalculationResult;

/**
 * Assinatura compatível com `AppContext.getProductCMV(prod: Product): number`,
 * que lê os insumos diretamente do estado encapsulado no contexto.
 */
export type ContextProductCmvFn = (product: Product) => number;

export interface CatalogCmvCalculatorInjection {
  /**
   * Motor oficial completo (recebe produto normalizado + lista de insumos normalizada).
   */
  calculateProductCmv?: ProductCmvWithIngredientsFn;
  /**
   * Função oficial ligada ao estado do contexto (compatível exatamente com `AppContext.getProductCMV`).
   * Utilizada somente quando `calculateProductCmv` não for fornecida.
   */
  getProductCMV?: ContextProductCmvFn;
  /**
   * Rótulo descritivo opcional do motor injetado para rastreabilidade.
   */
  engineLabel?: string;
}

export interface CatalogCostResolutionOptions {
  calculator?: CatalogCmvCalculatorInjection;
}

export interface ProductFichaPreparationResult {
  isStructurallyValid: boolean;
  normalizedProduct: Product;
  normalizedIngredients: Ingredient[];
  yield: ResolvedProductYield;
  lines: NormalizedProductIngredientLine[];
  missingIngredientIds: string[];
  invalidQuantityIngredientIds: string[];
  incompatibleUnitIngredientIds: string[];
  invalidIngredientCostIds: string[];
  invalidSubRecipeIngredientIds: string[];
  circularSubRecipeIngredientIds: string[];
  requiresSubRecipeIngredientNormalization: boolean;
  blockingReasons: string[];
}

export interface ResolvedProductCost {
  compositionMode: ResolvedCompositionMode;
  costSource: 'ficha' | 'direct_cost' | 'none';
  engineUsed: OfficialCmvEngineSource;
  engineLabel: string;
  roundingPolicy: OfficialCmvRoundingPolicy;
  costScope: 'unit' | 'per_yield_portion' | 'none';
  batchCostStatus:
    | 'same_as_unit'
    | 'requires_separate_unyielded_read'
    | 'unavailable';
  hasValidFicha: boolean;
  hasValidDirectCost: boolean;
  hasValidCost: boolean;
  /**
   * Custo do lote completo quando aplicável em leitura direta (divisor === 1).
   * Quando há rendimento > 1, o adaptador normaliza as quantidades para custo unitário/porção
   * em uma única chamada ao motor oficial e retorna `null` aqui para evitar dupla execução
   * do motor ou multiplicação financeira fora do motor.
   */
  batchCost: number | null;
  /**
   * Resultado oficial retornado diretamente pelo motor utilizado (ou `directUnitCost` para revenda),
   * sem arredondamentos adicionais pelo adaptador. Em fichas inválidas, é estritamente `0`.
   */
  unitCmv: number;
  yield: ResolvedProductYield;
  lines: NormalizedProductIngredientLine[];
  missingIngredientIds: string[];
  invalidQuantityIngredientIds: string[];
  incompatibleUnitIngredientIds: string[];
  invalidIngredientIds: string[];
  invalidSubRecipeIngredientIds: string[];
  circularSubRecipeIngredientIds: string[];
  subRecipeNormalizationLimitation: boolean;
  needsClassificationReview: boolean;
  reason?: string;
}

export interface ResolvedProductCategory {
  categoryId?: string;
  categoryName: string;
  order: number;
  matchedBy:
    | 'categoryId'
    | 'legacy_id_in_category'
    | 'name'
    | 'unregistered_name'
    | 'missing';
  isRegistered: boolean;
}

export interface ResolvedChannelPracticedPrice {
  practicedPrice: number | null;
  rawValue?: number;
  isConfigured: boolean;
}

export interface ResolvedIfoodHitsPracticedPrice
  extends ResolvedChannelPracticedPrice {
  hasExplicitHitsPrice: boolean;
  effectiveReferencePrice: number | null;
  referenceSource: 'ifood_hits' | 'ifood_conventional' | 'none';
}

export interface ResolvedPracticedPrices {
  loja: ResolvedChannelPracticedPrice;
  ifood: ResolvedChannelPracticedPrice;
  ifoodHits: ResolvedIfoodHitsPracticedPrice;
  food99: ResolvedChannelPracticedPrice;
  keeta: ResolvedChannelPracticedPrice;
  hasAnyPracticedPrice: boolean;
}

export interface ResolvedCatalogPhoto {
  hasPhoto: boolean;
  photoUrl: string | null;
  photoPath: string | null;
  storageType: 'storage_ref' | 'external_url' | 'legacy_inline' | 'none';
  isInlineBase64: boolean;
}

export type CatalogPendingFieldCode =
  | 'classification_mode'
  | 'ficha_empty'
  | 'missing_ingredients'
  | 'invalid_quantity'
  | 'incompatible_unit'
  | 'invalid_ingredient_cost'
  | 'invalid_sub_recipe'
  | 'circular_sub_recipe'
  | 'sub_recipe_normalization_unsupported'
  | 'direct_cost_missing'
  | 'direct_cost_zero_or_invalid'
  | 'invalid_yield'
  | 'category_missing'
  | 'store_price_missing'
  | 'photo_missing'
  | 'import_review_pending';

export type CatalogIntegrityStatus =
  | 'complete'
  | 'partial'
  | 'pending_cost'
  | 'pending_review';

export interface ProductCatalogIntegrity {
  status: CatalogIntegrityStatus;
  isActive: boolean;
  hasValidCost: boolean;
  hasValidFicha: boolean;
  hasValidDirectCost: boolean;
  needsClassificationReview: boolean;
  hasPendingImportReview: boolean;
  hasStorePracticedPrice: boolean;
  hasAnyPracticedPrice: boolean;
  hasRegisteredCategory: boolean;
  hasPhoto: boolean;
  pendingFields: CatalogPendingFieldCode[];
  blockingIssues: string[];
  warnings: string[];
}

export interface ResolvedCatalogProduct {
  id: string;
  name: string;
  isActive: boolean;
  compositionMode: ResolvedCompositionMode;
  cost: ResolvedProductCost;
  category: ResolvedProductCategory;
  practicedPrices: ResolvedPracticedPrices;
  photo: ResolvedCatalogPhoto;
  yield: ResolvedProductYield;
  prepNotes?: string;
  notes?: string;
  importMetadata?: CatalogImportMetadata;
  integrity: ProductCatalogIntegrity;
}

export interface CatalogProductResolutionOptions {
  product: Product;
  ingredients: Ingredient[];
  menuCategories: MenuCategory[];
  calculator?: CatalogCmvCalculatorInjection;
}

const VALID_MEASURE_UNITS = new Set<MeasureUnit>([
  MeasureUnit.KG,
  MeasureUnit.G,
  MeasureUnit.L,
  MeasureUnit.ML,
  MeasureUnit.UN,
]);

function normalizeText(value: string | undefined | null): string {
  return (value || '').trim().toLowerCase();
}

function normalizePositiveNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

function pushUnique(target: string[], value: string): void {
  if (!target.includes(value)) {
    target.push(value);
  }
}

/**
 * Verifica se duas unidades de medida pertencem à mesma grandeza compatível.
 * Somente KG <-> G e L <-> ML (além de unidades idênticas) são compatíveis.
 */
export function areUnitsCompatible(
  sourceUnit: MeasureUnit,
  targetUnit: MeasureUnit
): boolean {
  if (sourceUnit === targetUnit) return true;
  if (
    (sourceUnit === MeasureUnit.KG && targetUnit === MeasureUnit.G) ||
    (sourceUnit === MeasureUnit.G && targetUnit === MeasureUnit.KG)
  ) {
    return true;
  }
  if (
    (sourceUnit === MeasureUnit.L && targetUnit === MeasureUnit.ML) ||
    (sourceUnit === MeasureUnit.ML && targetUnit === MeasureUnit.L)
  ) {
    return true;
  }
  return false;
}

/**
 * Converte a quantidade informada na receita para a unidade nativa de custo do insumo.
 *
 * REGRA CRÍTICA DE RETROCOMPATIBILIDADE:
 * Quando `recipeUnit` é `undefined`, NÃO converte nem multiplica/divide por 1.000,
 * preservando exatamente o comportamento legado do sistema.
 */
export function convertRecipeQuantity(
  quantity: number,
  recipeUnit: MeasureUnit | undefined,
  ingredientUnit: MeasureUnit
): UnitConversionResult {
  const safeQty =
    typeof quantity === 'number' && Number.isFinite(quantity) ? quantity : 0;

  if (!recipeUnit) {
    return {
      isCompatible: true,
      convertedQuantity: safeQty,
      factor: 1,
      sourceUnit: undefined,
      targetUnit: ingredientUnit,
      usedLegacyFallback: true,
    };
  }

  if (
    !VALID_MEASURE_UNITS.has(recipeUnit) ||
    !VALID_MEASURE_UNITS.has(ingredientUnit)
  ) {
    return {
      isCompatible: false,
      convertedQuantity: 0,
      factor: null,
      sourceUnit: recipeUnit,
      targetUnit: ingredientUnit,
      usedLegacyFallback: false,
      reason: `Unidade inválida (${String(recipeUnit)} -> ${String(ingredientUnit)})`,
    };
  }

  if (recipeUnit === ingredientUnit) {
    return {
      isCompatible: true,
      convertedQuantity: safeQty,
      factor: 1,
      sourceUnit: recipeUnit,
      targetUnit: ingredientUnit,
      usedLegacyFallback: false,
    };
  }

  if (recipeUnit === MeasureUnit.KG && ingredientUnit === MeasureUnit.G) {
    return {
      isCompatible: true,
      convertedQuantity: safeQty * 1000,
      factor: 1000,
      sourceUnit: recipeUnit,
      targetUnit: ingredientUnit,
      usedLegacyFallback: false,
    };
  }

  if (recipeUnit === MeasureUnit.G && ingredientUnit === MeasureUnit.KG) {
    return {
      isCompatible: true,
      convertedQuantity: safeQty / 1000,
      factor: 0.001,
      sourceUnit: recipeUnit,
      targetUnit: ingredientUnit,
      usedLegacyFallback: false,
    };
  }

  if (recipeUnit === MeasureUnit.L && ingredientUnit === MeasureUnit.ML) {
    return {
      isCompatible: true,
      convertedQuantity: safeQty * 1000,
      factor: 1000,
      sourceUnit: recipeUnit,
      targetUnit: ingredientUnit,
      usedLegacyFallback: false,
    };
  }

  if (recipeUnit === MeasureUnit.ML && ingredientUnit === MeasureUnit.L) {
    return {
      isCompatible: true,
      convertedQuantity: safeQty / 1000,
      factor: 0.001,
      sourceUnit: recipeUnit,
      targetUnit: ingredientUnit,
      usedLegacyFallback: false,
    };
  }

  return {
    isCompatible: false,
    convertedQuantity: 0,
    factor: null,
    sourceUnit: recipeUnit,
    targetUnit: ingredientUnit,
    usedLegacyFallback: false,
    reason: `Unidades incompatíveis: receita em ${recipeUnit} e insumo em ${ingredientUnit}`,
  };
}

/**
 * Identifica o modo de composição do produto sem reclassificar produtos antigos vazios como revenda.
 */
export function resolveProductCompositionMode(
  product: Pick<Product, 'catalogMode' | 'ingredients'>
): ResolvedCompositionMode {
  if (product.catalogMode === 'simple_resale') {
    return 'simple_resale';
  }
  if (product.catalogMode === 'with_ficha') {
    return 'with_ficha';
  }
  if (Array.isArray(product.ingredients) && product.ingredients.length > 0) {
    return 'with_ficha';
  }
  return 'legacy_unclassified';
}

/**
 * Resolve o rendimento explícito do produto.
 * Sem rendimento informado, preserva divisor 1 (comportamento legado exato).
 */
export function resolveProductYield(
  product: Pick<Product, 'yieldQuantity' | 'yieldUnit'>
): ResolvedProductYield {
  const cleanUnit =
    typeof product.yieldUnit === 'string' && product.yieldUnit.trim()
      ? product.yieldUnit.trim()
      : undefined;

  if (product.yieldQuantity === undefined || product.yieldQuantity === null) {
    return {
      hasExplicitYield: false,
      yieldQuantity: 1,
      yieldUnit: cleanUnit,
      divisor: 1,
      isValid: true,
    };
  }

  if (
    typeof product.yieldQuantity !== 'number' ||
    !Number.isFinite(product.yieldQuantity) ||
    product.yieldQuantity <= 0
  ) {
    return {
      hasExplicitYield: true,
      yieldQuantity:
        typeof product.yieldQuantity === 'number' &&
        Number.isFinite(product.yieldQuantity)
          ? product.yieldQuantity
          : 0,
      yieldUnit: cleanUnit,
      divisor: 1,
      isValid: false,
      issue: 'Rendimento informado inválido (deve ser maior que zero).',
    };
  }

  return {
    hasExplicitYield: true,
    yieldQuantity: product.yieldQuantity,
    yieldUnit: cleanUnit,
    divisor: product.yieldQuantity,
    isValid: true,
  };
}

interface IngredientValidationOutcome {
  isValid: boolean;
  requiresSubRecipeNormalization: boolean;
  issue?: string;
}

/**
 * Valida estruturalmente um insumo ou sub-receita (sem calcular custos)
 * e normaliza cópias de sub-receitas que possuam `recipeUnit` em seus sub-itens.
 */
function validateAndNormalizeIngredient(
  ing: Ingredient,
  ingredientMap: Map<string, Ingredient>,
  normalizedMap: Map<string, Ingredient>,
  visited: Set<string>,
  collectors: {
    missingIngredientIds: string[];
    invalidQuantityIngredientIds: string[];
    incompatibleUnitIngredientIds: string[];
    invalidIngredientCostIds: string[];
    invalidSubRecipeIngredientIds: string[];
    circularSubRecipeIngredientIds: string[];
    blockingReasons: string[];
  }
): IngredientValidationOutcome {
  if (visited.has(ing.id)) {
    pushUnique(collectors.circularSubRecipeIngredientIds, ing.id);
    pushUnique(collectors.invalidSubRecipeIngredientIds, ing.id);
    const reason = `Referência circular detectada na sub-receita "${ing.name}".`;
    pushUnique(collectors.blockingReasons, reason);
    return { isValid: false, requiresSubRecipeNormalization: false, issue: reason };
  }

  if (!VALID_MEASURE_UNITS.has(ing.unit)) {
    pushUnique(collectors.invalidIngredientCostIds, ing.id);
    const reason = `Insumo "${ing.name}" com unidade de medida inválida.`;
    pushUnique(collectors.blockingReasons, reason);
    return { isValid: false, requiresSubRecipeNormalization: false, issue: reason };
  }

  if (
    typeof ing.packageQuantity !== 'number' ||
    !Number.isFinite(ing.packageQuantity) ||
    ing.packageQuantity <= 0
  ) {
    pushUnique(collectors.invalidIngredientCostIds, ing.id);
    const reason = `Insumo "${ing.name}" sem quantidade válida na embalagem.`;
    pushUnique(collectors.blockingReasons, reason);
    return { isValid: false, requiresSubRecipeNormalization: false, issue: reason };
  }

  const lossPercent = ing.lossPercent ?? 0;
  if (
    typeof lossPercent !== 'number' ||
    !Number.isFinite(lossPercent) ||
    lossPercent < 0 ||
    lossPercent >= 100
  ) {
    pushUnique(collectors.invalidIngredientCostIds, ing.id);
    const reason = `Insumo "${ing.name}" possui percentual de perda inválido.`;
    pushUnique(collectors.blockingReasons, reason);
    return { isValid: false, requiresSubRecipeNormalization: false, issue: reason };
  }

  if (!ing.isSubRecipe) {
    if (
      typeof ing.price !== 'number' ||
      !Number.isFinite(ing.price) ||
      ing.price <= 0
    ) {
      pushUnique(collectors.invalidIngredientCostIds, ing.id);
      const reason = `Insumo "${ing.name}" com custo de compra ausente ou inválido.`;
      pushUnique(collectors.blockingReasons, reason);
      return { isValid: false, requiresSubRecipeNormalization: false, issue: reason };
    }

    if (!normalizedMap.has(ing.id)) {
      normalizedMap.set(ing.id, { ...ing });
    }
    return { isValid: true, requiresSubRecipeNormalization: false };
  }

  // Sub-receita: valida estrutura dos sub-itens e normaliza `recipeUnit` em cópia
  if (!Array.isArray(ing.ingredients) || ing.ingredients.length === 0) {
    pushUnique(collectors.invalidSubRecipeIngredientIds, ing.id);
    const reason = `Sub-receita "${ing.name}" não possui ingredientes cadastrados.`;
    pushUnique(collectors.blockingReasons, reason);
    return { isValid: false, requiresSubRecipeNormalization: false, issue: reason };
  }

  const nextVisited = new Set(visited);
  nextVisited.add(ing.id);

  let allSubItemsValid = true;
  let requiresSubRecipeNormalization = false;
  let firstIssue: string | undefined;
  const normalizedSubItems: ProductIngredient[] = [];

  for (const subItem of ing.ingredients) {
    if (
      typeof subItem.quantity !== 'number' ||
      !Number.isFinite(subItem.quantity) ||
      subItem.quantity <= 0
    ) {
      allSubItemsValid = false;
      pushUnique(collectors.invalidQuantityIngredientIds, subItem.ingredientId);
      pushUnique(collectors.invalidSubRecipeIngredientIds, ing.id);
      firstIssue =
        firstIssue ||
        `Sub-receita "${ing.name}" possui quantidade inválida em um componente.`;
      pushUnique(collectors.blockingReasons, firstIssue);
      continue;
    }

    const subIng = ingredientMap.get(subItem.ingredientId);
    if (!subIng) {
      allSubItemsValid = false;
      pushUnique(collectors.missingIngredientIds, subItem.ingredientId);
      pushUnique(collectors.invalidSubRecipeIngredientIds, ing.id);
      firstIssue =
        firstIssue ||
        `Sub-receita "${ing.name}" referencia insumo inexistente (${subItem.ingredientId}).`;
      pushUnique(collectors.blockingReasons, firstIssue);
      continue;
    }

    const conversion = convertRecipeQuantity(
      subItem.quantity,
      subItem.recipeUnit,
      subIng.unit
    );
    if (!conversion.isCompatible) {
      allSubItemsValid = false;
      pushUnique(collectors.incompatibleUnitIngredientIds, subIng.id);
      pushUnique(collectors.invalidSubRecipeIngredientIds, ing.id);
      firstIssue =
        firstIssue ||
        conversion.reason ||
        `Unidade incompatível na sub-receita "${ing.name}".`;
      pushUnique(collectors.blockingReasons, firstIssue);
      continue;
    }

    if (subItem.recipeUnit && subItem.recipeUnit !== subIng.unit) {
      requiresSubRecipeNormalization = true;
    }

    const childOutcome = validateAndNormalizeIngredient(
      subIng,
      ingredientMap,
      normalizedMap,
      nextVisited,
      collectors
    );
    if (!childOutcome.isValid) {
      allSubItemsValid = false;
      pushUnique(collectors.invalidSubRecipeIngredientIds, ing.id);
      firstIssue = firstIssue || childOutcome.issue;
    }
    if (childOutcome.requiresSubRecipeNormalization) {
      requiresSubRecipeNormalization = true;
    }

    normalizedSubItems.push({
      ingredientId: subItem.ingredientId,
      quantity: conversion.convertedQuantity,
    });
  }

  if (!normalizedMap.has(ing.id)) {
    normalizedMap.set(ing.id, {
      ...ing,
      ingredients: normalizedSubItems,
    });
  }

  return {
    isValid: allSubItemsValid,
    requiresSubRecipeNormalization,
    issue: firstIssue,
  };
}

/**
 * Valida estruturalmente e normaliza produto + insumos para execução pelo motor oficial de CMV.
 * Não realiza nenhum cálculo de custo em reais.
 */
export function prepareProductForCmvEngine(
  product: Product,
  allIngredients: Ingredient[]
): ProductFichaPreparationResult {
  const resolvedYield = resolveProductYield(product);
  const recipeItems: ProductIngredient[] = Array.isArray(product.ingredients)
    ? product.ingredients
    : [];

  const ingredientMap = new Map<string, Ingredient>();
  (allIngredients || []).forEach((ing) => {
    ingredientMap.set(ing.id, ing);
  });

  const normalizedMap = new Map<string, Ingredient>();
  const lines: NormalizedProductIngredientLine[] = [];
  const missingIngredientIds: string[] = [];
  const invalidQuantityIngredientIds: string[] = [];
  const incompatibleUnitIngredientIds: string[] = [];
  const invalidIngredientCostIds: string[] = [];
  const invalidSubRecipeIngredientIds: string[] = [];
  const circularSubRecipeIngredientIds: string[] = [];
  const blockingReasons: string[] = [];

  if (!resolvedYield.isValid && resolvedYield.issue) {
    pushUnique(blockingReasons, resolvedYield.issue);
  }

  if (recipeItems.length === 0) {
    pushUnique(blockingReasons, 'Ficha técnica vazia.');
  }

  let requiresSubRecipeIngredientNormalization = false;
  const normalizedRecipeItems: ProductIngredient[] = [];

  for (const item of recipeItems) {
    const rawQtyValid =
      typeof item.quantity === 'number' &&
      Number.isFinite(item.quantity) &&
      item.quantity > 0;
    const rawQuantity = rawQtyValid ? item.quantity : Number(item.quantity) || 0;
    const ing = ingredientMap.get(item.ingredientId);

    if (!ing) {
      pushUnique(missingIngredientIds, item.ingredientId);
      const reason = `Insumo (${item.ingredientId}) não encontrado no cadastro.`;
      pushUnique(blockingReasons, reason);
      lines.push({
        ingredientId: item.ingredientId,
        ingredientName: 'Insumo não encontrado',
        ingredientFound: false,
        rawQuantity,
        recipeUnit: item.recipeUnit,
        convertedBatchQuantity: 0,
        normalizedUnitQuantity: 0,
        unitCompatible: false,
        hasValidQuantity: rawQtyValid,
        hasValidIngredientStructure: false,
        isSubRecipe: false,
        issue: reason,
      });
      continue;
    }

    if (!rawQtyValid) {
      pushUnique(invalidQuantityIngredientIds, ing.id);
      const reason = `Quantidade inválida para o insumo "${ing.name}".`;
      pushUnique(blockingReasons, reason);
      lines.push({
        ingredientId: ing.id,
        ingredientName: ing.name,
        ingredientFound: true,
        rawQuantity,
        recipeUnit: item.recipeUnit,
        targetUnit: ing.unit,
        convertedBatchQuantity: 0,
        normalizedUnitQuantity: 0,
        unitCompatible: false,
        hasValidQuantity: false,
        hasValidIngredientStructure: false,
        isSubRecipe: Boolean(ing.isSubRecipe),
        issue: reason,
      });
      continue;
    }

    const conversion = convertRecipeQuantity(rawQuantity, item.recipeUnit, ing.unit);
    if (!conversion.isCompatible) {
      pushUnique(incompatibleUnitIngredientIds, ing.id);
      const reason =
        conversion.reason || `Unidade incompatível para "${ing.name}".`;
      pushUnique(blockingReasons, reason);
      lines.push({
        ingredientId: ing.id,
        ingredientName: ing.name,
        ingredientFound: true,
        rawQuantity,
        recipeUnit: item.recipeUnit,
        targetUnit: ing.unit,
        convertedBatchQuantity: 0,
        normalizedUnitQuantity: 0,
        unitCompatible: false,
        hasValidQuantity: true,
        hasValidIngredientStructure: false,
        isSubRecipe: Boolean(ing.isSubRecipe),
        issue: reason,
      });
      continue;
    }

    const ingValidation = validateAndNormalizeIngredient(
      ing,
      ingredientMap,
      normalizedMap,
      new Set<string>(),
      {
        missingIngredientIds,
        invalidQuantityIngredientIds,
        incompatibleUnitIngredientIds,
        invalidIngredientCostIds,
        invalidSubRecipeIngredientIds,
        circularSubRecipeIngredientIds,
        blockingReasons,
      }
    );

    if (ingValidation.requiresSubRecipeNormalization) {
      requiresSubRecipeIngredientNormalization = true;
    }

    const normalizedUnitQuantity = resolvedYield.isValid
      ? conversion.convertedQuantity / resolvedYield.divisor
      : 0;

    lines.push({
      ingredientId: ing.id,
      ingredientName: ing.name,
      ingredientFound: true,
      rawQuantity,
      recipeUnit: item.recipeUnit,
      targetUnit: ing.unit,
      convertedBatchQuantity: conversion.convertedQuantity,
      normalizedUnitQuantity,
      unitCompatible: true,
      hasValidQuantity: true,
      hasValidIngredientStructure: ingValidation.isValid,
      isSubRecipe: Boolean(ing.isSubRecipe),
      issue: ingValidation.issue,
    });

    if (ingValidation.isValid && resolvedYield.isValid) {
      normalizedRecipeItems.push({
        ingredientId: ing.id,
        quantity: normalizedUnitQuantity,
      });
    }
  }

  const normalizedIngredients: Ingredient[] = (allIngredients || []).map((ing) => {
    const normalized = normalizedMap.get(ing.id);
    return normalized ? normalized : { ...ing };
  });

  const isStructurallyValid =
    recipeItems.length > 0 &&
    resolvedYield.isValid &&
    missingIngredientIds.length === 0 &&
    invalidQuantityIngredientIds.length === 0 &&
    incompatibleUnitIngredientIds.length === 0 &&
    invalidIngredientCostIds.length === 0 &&
    invalidSubRecipeIngredientIds.length === 0 &&
    circularSubRecipeIngredientIds.length === 0;

  const normalizedProduct: Product = {
    ...product,
    ingredients: normalizedRecipeItems,
  };

  return {
    isStructurallyValid,
    normalizedProduct,
    normalizedIngredients,
    yield: resolvedYield,
    lines,
    missingIngredientIds,
    invalidQuantityIngredientIds,
    incompatibleUnitIngredientIds,
    invalidIngredientCostIds,
    invalidSubRecipeIngredientIds,
    circularSubRecipeIngredientIds,
    requiresSubRecipeIngredientNormalization,
    blockingReasons,
  };
}

function createInvalidFichaResult(params: {
  compositionMode: ResolvedCompositionMode;
  prep: ProductFichaPreparationResult;
  reason?: string;
}): ResolvedProductCost {
  const { compositionMode, prep, reason } = params;
  return {
    compositionMode,
    costSource: 'none',
    engineUsed: 'none',
    engineLabel: 'none',
    roundingPolicy: 'none',
    costScope: 'none',
    batchCostStatus: 'unavailable',
    hasValidFicha: false,
    hasValidDirectCost: false,
    hasValidCost: false,
    batchCost: null,
    unitCmv: 0,
    yield: prep.yield,
    lines: prep.lines,
    missingIngredientIds: prep.missingIngredientIds,
    invalidQuantityIngredientIds: prep.invalidQuantityIngredientIds,
    incompatibleUnitIngredientIds: prep.incompatibleUnitIngredientIds,
    invalidIngredientIds: prep.invalidIngredientCostIds,
    invalidSubRecipeIngredientIds: prep.invalidSubRecipeIngredientIds,
    circularSubRecipeIngredientIds: prep.circularSubRecipeIngredientIds,
    subRecipeNormalizationLimitation: false,
    needsClassificationReview: false,
    reason: reason || prep.blockingReasons[0] || 'Ficha técnica inválida.',
  };
}

/**
 * Normaliza, valida e delega o cálculo de CMV do produto para UM único motor oficial:
 * 1. Para `simple_resale`: valida e devolve `directUnitCost` sem chamar motor de ficha técnica.
 * 2. Para `with_ficha`: normaliza unidades, sub-receitas e rendimento em cópias e delega:
 *    - à função oficial injetada (`options.calculator.calculateProductCmv` ou `getProductCMV`), quando fornecida;
 *    - ou a `services/cmvEngine.calculateProductCmv`, como fallback padrão.
 *
 * Nunca executa os dois motores na mesma resolução, nunca calcula custo de insumos ou somatório
 * próprio e nunca retorna soma parcial como CMV válido.
 */
export function resolveProductCost(
  product: Product,
  allIngredients: Ingredient[],
  options?: CatalogCostResolutionOptions
): ResolvedProductCost {
  const compositionMode = resolveProductCompositionMode(product);
  const resolvedYield = resolveProductYield(product);

  if (compositionMode === 'legacy_unclassified') {
    return {
      compositionMode,
      costSource: 'none',
      engineUsed: 'none',
      engineLabel: 'none',
      roundingPolicy: 'none',
      costScope: 'none',
      batchCostStatus: 'unavailable',
      hasValidFicha: false,
      hasValidDirectCost: false,
      hasValidCost: false,
      batchCost: null,
      unitCmv: 0,
      yield: resolvedYield,
      lines: [],
      missingIngredientIds: [],
      invalidQuantityIngredientIds: [],
      incompatibleUnitIngredientIds: [],
      invalidIngredientIds: [],
      invalidSubRecipeIngredientIds: [],
      circularSubRecipeIngredientIds: [],
      subRecipeNormalizationLimitation: false,
      needsClassificationReview: true,
      reason:
        'Produto antigo sem ficha técnica cadastrada; requer classificação ou preenchimento.',
    };
  }

  if (compositionMode === 'simple_resale') {
    const rawDirect = product.directUnitCost;
    if (rawDirect === undefined || rawDirect === null) {
      return {
        compositionMode,
        costSource: 'none',
        engineUsed: 'none',
        engineLabel: 'none',
        roundingPolicy: 'none',
        costScope: 'none',
        batchCostStatus: 'unavailable',
        hasValidFicha: false,
        hasValidDirectCost: false,
        hasValidCost: false,
        batchCost: null,
        unitCmv: 0,
        yield: resolvedYield,
        lines: [],
        missingIngredientIds: [],
        invalidQuantityIngredientIds: [],
        incompatibleUnitIngredientIds: [],
        invalidIngredientIds: [],
        invalidSubRecipeIngredientIds: [],
        circularSubRecipeIngredientIds: [],
        subRecipeNormalizationLimitation: false,
        needsClassificationReview: false,
        reason: 'Produto sem ficha técnica com custo direto ausente.',
      };
    }

    const validDirect = normalizePositiveNumber(rawDirect);
    if (validDirect === null) {
      return {
        compositionMode,
        costSource: 'none',
        engineUsed: 'none',
        engineLabel: 'none',
        roundingPolicy: 'none',
        costScope: 'none',
        batchCostStatus: 'unavailable',
        hasValidFicha: false,
        hasValidDirectCost: false,
        hasValidCost: false,
        batchCost: null,
        unitCmv: 0,
        yield: resolvedYield,
        lines: [],
        missingIngredientIds: [],
        invalidQuantityIngredientIds: [],
        incompatibleUnitIngredientIds: [],
        invalidIngredientIds: [],
        invalidSubRecipeIngredientIds: [],
        circularSubRecipeIngredientIds: [],
        subRecipeNormalizationLimitation: false,
        needsClassificationReview: false,
        reason: 'Custo direto deve ser um número finito maior que zero.',
      };
    }

    return {
      compositionMode,
      costSource: 'direct_cost',
      engineUsed: 'direct_input',
      engineLabel: 'directUnitCost',
      roundingPolicy: 'direct_input_as_is',
      costScope: 'unit',
      batchCostStatus: 'same_as_unit',
      hasValidFicha: false,
      hasValidDirectCost: true,
      hasValidCost: true,
      batchCost: validDirect,
      unitCmv: validDirect,
      yield: resolvedYield,
      lines: [],
      missingIngredientIds: [],
      invalidQuantityIngredientIds: [],
      incompatibleUnitIngredientIds: [],
      invalidIngredientIds: [],
      invalidSubRecipeIngredientIds: [],
      circularSubRecipeIngredientIds: [],
      subRecipeNormalizationLimitation: false,
      needsClassificationReview: false,
    };
  }

  // compositionMode === 'with_ficha'
  const prep = prepareProductForCmvEngine(product, allIngredients);

  if (!prep.isStructurallyValid) {
    return createInvalidFichaResult({ compositionMode, prep });
  }

  const calculator = options?.calculator;
  let engineUsed: OfficialCmvEngineSource = 'cmvEngine';
  let engineLabel = 'cmvEngine.calculateProductCmv';
  let roundingPolicy: OfficialCmvRoundingPolicy = 'engine_native_rounded_2dp';
  let engineUnitCmv = 0;
  let engineValid = false;
  let engineReason: string | undefined;

  if (calculator?.calculateProductCmv) {
    engineUsed = 'injected';
    engineLabel = calculator.engineLabel || 'injected:calculateProductCmv';
    roundingPolicy = 'engine_native_full_precision';

    const rawResult = calculator.calculateProductCmv(
      prep.normalizedProduct,
      prep.normalizedIngredients
    );
    if (typeof rawResult === 'number') {
      engineUnitCmv = rawResult;
      engineValid = Number.isFinite(rawResult) && rawResult > 0;
    } else if (rawResult && typeof rawResult === 'object') {
      engineUnitCmv = rawResult.unitCmv;
      engineValid =
        Boolean(rawResult.hasValidFicha) &&
        Number.isFinite(rawResult.unitCmv) &&
        rawResult.unitCmv > 0;
      engineReason = rawResult.reason;
    }
  } else if (calculator?.getProductCMV) {
    if (prep.requiresSubRecipeIngredientNormalization) {
      return {
        ...createInvalidFichaResult({
          compositionMode,
          prep,
          reason:
            'A função injetada do contexto (sem parâmetro de insumos) não recebe sub-receitas normalizadas por recipeUnit; utilize o motor com lista de insumos ou normalize a sub-receita.',
        }),
        subRecipeNormalizationLimitation: true,
      };
    }

    engineUsed = 'injected';
    engineLabel = calculator.engineLabel || 'injected:AppContext.getProductCMV';
    roundingPolicy = 'engine_native_full_precision';

    const rawValue = calculator.getProductCMV(prep.normalizedProduct);
    engineUnitCmv = rawValue;
    engineValid = Number.isFinite(rawValue) && rawValue > 0;
  } else {
    const cmvResult = calculateOfficialEngineProductCmv(
      prep.normalizedProduct,
      prep.normalizedIngredients
    );
    engineUsed = 'cmvEngine';
    engineLabel = 'cmvEngine.calculateProductCmv';
    roundingPolicy = 'engine_native_rounded_2dp';
    engineUnitCmv = cmvResult.unitCmv;
    engineValid =
      cmvResult.hasValidFicha &&
      Number.isFinite(cmvResult.unitCmv) &&
      cmvResult.unitCmv > 0;
    engineReason = cmvResult.reason;
  }

  if (!engineValid) {
    return createInvalidFichaResult({
      compositionMode,
      prep,
      reason: engineReason || 'Custo total retornado pelo motor oficial é inválido ou zerado.',
    });
  }

  const isYieldDivisorOne = !prep.yield.hasExplicitYield || prep.yield.divisor === 1;

  return {
    compositionMode,
    costSource: 'ficha',
    engineUsed,
    engineLabel,
    roundingPolicy,
    costScope: isYieldDivisorOne ? 'unit' : 'per_yield_portion',
    batchCostStatus: isYieldDivisorOne
      ? 'same_as_unit'
      : 'requires_separate_unyielded_read',
    hasValidFicha: true,
    hasValidDirectCost: false,
    hasValidCost: true,
    batchCost: isYieldDivisorOne ? engineUnitCmv : null,
    unitCmv: engineUnitCmv,
    yield: prep.yield,
    lines: prep.lines,
    missingIngredientIds: prep.missingIngredientIds,
    invalidQuantityIngredientIds: prep.invalidQuantityIngredientIds,
    incompatibleUnitIngredientIds: prep.incompatibleUnitIngredientIds,
    invalidIngredientIds: prep.invalidIngredientCostIds,
    invalidSubRecipeIngredientIds: prep.invalidSubRecipeIngredientIds,
    circularSubRecipeIngredientIds: prep.circularSubRecipeIngredientIds,
    subRecipeNormalizationLimitation: false,
    needsClassificationReview: false,
  };
}

/**
 * Valida estruturalmente se o produto possui ficha técnica íntegra e utilizável,
 * sem recalcular CMV independentemente.
 */
export function hasValidProductFicha(
  product: Product,
  allIngredients: Ingredient[]
): boolean {
  if (resolveProductCompositionMode(product) !== 'with_ficha') {
    return false;
  }
  return prepareProductForCmvEngine(product, allIngredients).isStructurallyValid;
}

/**
 * Helper direto para identificar se um produto sem ficha possui custo direto válido.
 */
export function hasValidProductDirectCost(
  product: Pick<Product, 'catalogMode' | 'ingredients' | 'directUnitCost'>
): boolean {
  if (resolveProductCompositionMode(product) !== 'simple_resale') {
    return false;
  }
  return normalizePositiveNumber(product.directUnitCost) !== null;
}

/**
 * Resolve a categoria de um produto preservando registros antigos por nome ou ID.
 */
export function resolveProductCategory(
  product: Pick<Product, 'category' | 'categoryId'>,
  menuCategories: MenuCategory[]
): ResolvedProductCategory {
  const safeCategories = Array.isArray(menuCategories) ? menuCategories : [];

  if (product.categoryId) {
    const byExplicitId = safeCategories.find((c) => c.id === product.categoryId);
    if (byExplicitId) {
      return {
        categoryId: byExplicitId.id,
        categoryName: byExplicitId.name,
        order: byExplicitId.order,
        matchedBy: 'categoryId',
        isRegistered: true,
      };
    }
  }

  const rawCategory = (product.category || '').trim();
  if (!rawCategory) {
    return {
      categoryId: product.categoryId,
      categoryName: 'Sem Categoria',
      order: 999,
      matchedBy: 'missing',
      isRegistered: false,
    };
  }

  const byLegacyId = safeCategories.find((c) => c.id === rawCategory);
  if (byLegacyId) {
    return {
      categoryId: byLegacyId.id,
      categoryName: byLegacyId.name,
      order: byLegacyId.order,
      matchedBy: 'legacy_id_in_category',
      isRegistered: true,
    };
  }

  const byExactName = safeCategories.find((c) => c.name === rawCategory);
  if (byExactName) {
    return {
      categoryId: byExactName.id,
      categoryName: byExactName.name,
      order: byExactName.order,
      matchedBy: 'name',
      isRegistered: true,
    };
  }

  const normalizedTarget = normalizeText(rawCategory);
  const byNormalizedName = safeCategories.find(
    (c) => normalizeText(c.name) === normalizedTarget
  );
  if (byNormalizedName) {
    return {
      categoryId: byNormalizedName.id,
      categoryName: byNormalizedName.name,
      order: byNormalizedName.order,
      matchedBy: 'name',
      isRegistered: true,
    };
  }

  return {
    categoryId: product.categoryId,
    categoryName: rawCategory,
    order: 999,
    matchedBy: 'unregistered_name',
    isRegistered: false,
  };
}

function buildChannelPracticedPrice(
  rawValue: number | undefined
): ResolvedChannelPracticedPrice {
  const valid = normalizePositiveNumber(rawValue);
  return {
    practicedPrice: valid,
    rawValue,
    isConfigured: valid !== null,
  };
}

/**
 * Consulta padronizada dos preços efetivamente praticados por canal.
 * Nunca confunde com preço sugerido, nunca inventa valor ausente e não sobrescreve dados.
 * Para o iFood Hits sem preço específico, indica ausência do preço próprio e oferece
 * referência somente leitura ao preço convencional do iFood.
 */
export function resolveProductPracticedPrices(
  item:
    | Pick<Product, 'fixedPriceStore' | 'pricing'>
    | Pick<Combo, 'fixedPriceStore' | 'pricing'>
): ResolvedPracticedPrices {
  const loja = buildChannelPracticedPrice(item.fixedPriceStore);
  const ifood = buildChannelPracticedPrice(item.pricing?.ifood?.practicedPrice);
  const hitsRaw = item.pricing?.ifoodHits?.practicedPrice;
  const hitsValid = normalizePositiveNumber(hitsRaw);

  const ifoodHits: ResolvedIfoodHitsPracticedPrice = {
    practicedPrice: hitsValid,
    rawValue: hitsRaw,
    isConfigured: hitsValid !== null,
    hasExplicitHitsPrice: hitsValid !== null,
    effectiveReferencePrice: hitsValid ?? ifood.practicedPrice,
    referenceSource:
      hitsValid !== null
        ? 'ifood_hits'
        : ifood.practicedPrice !== null
        ? 'ifood_conventional'
        : 'none',
  };

  const food99 = buildChannelPracticedPrice(item.pricing?.food99?.practicedPrice);
  const keeta = buildChannelPracticedPrice(item.pricing?.keeta?.practicedPrice);

  const hasAnyPracticedPrice =
    loja.isConfigured ||
    ifood.isConfigured ||
    ifoodHits.hasExplicitHitsPrice ||
    food99.isConfigured ||
    keeta.isConfigured;

  return {
    loja,
    ifood,
    ifoodHits,
    food99,
    keeta,
    hasAnyPracticedPrice,
  };
}

/**
 * Identifica os dados de imagem disponíveis por referência de arquivo/URL,
 * sinalizando caso haja Base64 inline legado sem gravá-lo novamente.
 */
export function resolveCatalogPhoto(
  item: Partial<Pick<Product, 'photoUrl' | 'photoPath'>> & Record<string, any>
): ResolvedCatalogPhoto {
  const cleanUrl =
    typeof item.photoUrl === 'string' && item.photoUrl.trim()
      ? item.photoUrl.trim()
      : null;
  const cleanPath =
    typeof item.photoPath === 'string' && item.photoPath.trim()
      ? item.photoPath.trim()
      : null;

  if (cleanUrl) {
    const isInline = /^data:image\//i.test(cleanUrl);
    return {
      hasPhoto: true,
      photoUrl: cleanUrl,
      photoPath: cleanPath,
      storageType: isInline
        ? 'legacy_inline'
        : cleanPath
        ? 'storage_ref'
        : 'external_url',
      isInlineBase64: isInline,
    };
  }

  if (cleanPath) {
    return {
      hasPhoto: true,
      photoUrl: null,
      photoPath: cleanPath,
      storageType: 'storage_ref',
      isInlineBase64: false,
    };
  }

  const legacyFallback =
    typeof item.image === 'string' && item.image.trim()
      ? item.image.trim()
      : typeof item.photo === 'string' && item.photo.trim()
      ? item.photo.trim()
      : null;

  if (legacyFallback) {
    const isInline = /^data:image\//i.test(legacyFallback);
    return {
      hasPhoto: true,
      photoUrl: legacyFallback,
      photoPath: null,
      storageType: isInline ? 'legacy_inline' : 'external_url',
      isInlineBase64: isInline,
    };
  }

  return {
    hasPhoto: false,
    photoUrl: null,
    photoPath: null,
    storageType: 'none',
    isInlineBase64: false,
  };
}

/**
 * Avalia a integridade cadastral do produto e aponta pendências objetivas.
 */
export function getProductCatalogIntegrity(params: {
  product: Product;
  cost: ResolvedProductCost;
  category: ResolvedProductCategory;
  practicedPrices: ResolvedPracticedPrices;
  photo: ResolvedCatalogPhoto;
}): ProductCatalogIntegrity {
  const { product, cost, category, practicedPrices, photo } = params;

  const pendingFields: CatalogPendingFieldCode[] = [];
  const blockingIssues: string[] = [];
  const warnings: string[] = [];

  const isActive = product.isActive !== false;
  const hasPendingImportReview =
    product.importMetadata?.reviewStatus === 'pending_review';

  if (hasPendingImportReview) {
    pendingFields.push('import_review_pending');
    blockingIssues.push(
      'Item importado aguardando revisão e confirmação do usuário.'
    );
  }

  if (cost.needsClassificationReview) {
    pendingFields.push('classification_mode');
    blockingIssues.push(
      'Produto antigo sem ficha técnica; definir se é revenda ou preencher ficha.'
    );
  } else if (cost.compositionMode === 'simple_resale') {
    if (product.directUnitCost === undefined || product.directUnitCost === null) {
      pendingFields.push('direct_cost_missing');
      blockingIssues.push('Custo direto unitário não informado.');
    } else if (!cost.hasValidDirectCost) {
      pendingFields.push('direct_cost_zero_or_invalid');
      blockingIssues.push('Custo direto zerado ou inválido.');
    }
  } else if (cost.compositionMode === 'with_ficha') {
    if (!product.ingredients || product.ingredients.length === 0) {
      pendingFields.push('ficha_empty');
      blockingIssues.push('Ficha técnica vazia.');
    } else {
      if (cost.missingIngredientIds.length > 0) {
        pendingFields.push('missing_ingredients');
        blockingIssues.push('Ficha técnica possui insumo(s) não encontrado(s).');
      }
      if (cost.invalidQuantityIngredientIds.length > 0) {
        pendingFields.push('invalid_quantity');
        blockingIssues.push('Ficha técnica possui quantidade inválida (<= 0).');
      }
      if (cost.incompatibleUnitIngredientIds.length > 0) {
        pendingFields.push('incompatible_unit');
        blockingIssues.push('Ficha técnica possui unidade de medida incompatível.');
      }
      if (cost.invalidIngredientIds.length > 0) {
        pendingFields.push('invalid_ingredient_cost');
        blockingIssues.push(
          'Há insumo(s) com preço, embalagem ou perda inválida.'
        );
      }
      if (cost.circularSubRecipeIngredientIds.length > 0) {
        pendingFields.push('circular_sub_recipe');
        blockingIssues.push('Sub-receita possui referência circular.');
      }
      if (cost.invalidSubRecipeIngredientIds.length > 0) {
        pendingFields.push('invalid_sub_recipe');
        blockingIssues.push('Ficha técnica possui sub-receita inválida ou incompleta.');
      }
      if (cost.subRecipeNormalizationLimitation) {
        pendingFields.push('sub_recipe_normalization_unsupported');
        blockingIssues.push(
          'Motor de contexto sem parâmetro de insumos não suporta conversão de recipeUnit dentro de sub-receita.'
        );
      }
    }
  }

  if (!cost.yield.isValid) {
    pendingFields.push('invalid_yield');
    blockingIssues.push(cost.yield.issue || 'Rendimento inválido.');
  }

  if (category.matchedBy === 'missing') {
    pendingFields.push('category_missing');
    warnings.push('Categoria do cardápio não informada.');
  }

  if (!practicedPrices.loja.isConfigured) {
    pendingFields.push('store_price_missing');
    warnings.push('Preço praticado na loja não informado.');
  }

  if (!photo.hasPhoto) {
    pendingFields.push('photo_missing');
    warnings.push('Foto do item não cadastrada.');
  }

  let status: CatalogIntegrityStatus = 'complete';
  if (hasPendingImportReview || cost.needsClassificationReview) {
    status = 'pending_review';
  } else if (!cost.hasValidCost) {
    status = 'pending_cost';
  } else if (!practicedPrices.loja.isConfigured || category.matchedBy === 'missing') {
    status = 'partial';
  }

  return {
    status,
    isActive,
    hasValidCost: cost.hasValidCost,
    hasValidFicha: cost.hasValidFicha,
    hasValidDirectCost: cost.hasValidDirectCost,
    needsClassificationReview: cost.needsClassificationReview,
    hasPendingImportReview,
    hasStorePracticedPrice: practicedPrices.loja.isConfigured,
    hasAnyPracticedPrice: practicedPrices.hasAnyPracticedPrice,
    hasRegisteredCategory: category.isRegistered,
    hasPhoto: photo.hasPhoto,
    pendingFields,
    blockingIssues,
    warnings,
  };
}

/**
 * Fachada canônica única para leitura padronizada de um produto no Cardápio Central.
 * Função pura e não-destrutiva: normaliza, valida e delega o CMV para um único motor oficial.
 */
export function resolveCatalogProduct(
  params: CatalogProductResolutionOptions
): ResolvedCatalogProduct {
  const { product, ingredients, menuCategories, calculator } = params;

  const cost = resolveProductCost(product, ingredients, { calculator });
  const category = resolveProductCategory(product, menuCategories);
  const practicedPrices = resolveProductPracticedPrices(product);
  const photo = resolveCatalogPhoto(product);
  const integrity = getProductCatalogIntegrity({
    product,
    cost,
    category,
    practicedPrices,
    photo,
  });

  return {
    id: product.id,
    name: product.name,
    isActive: product.isActive !== false,
    compositionMode: cost.compositionMode,
    cost,
    category,
    practicedPrices,
    photo,
    yield: cost.yield,
    prepNotes: product.prepNotes,
    notes: product.notes,
    importMetadata: product.importMetadata,
    integrity,
  };
}
