import jsPDF from 'jspdf';
import autoTable, { UserOptions } from 'jspdf-autotable';
import { Product, Combo, Ingredient, IngredientCategory, Expense, MonthlyData, CfiConfig, PlatformConfig, MenuCategory, SalesTransaction, CategoryRankingItem, RealtimeMonthMetrics } from '../types';
import { isJuridicaExpense } from './expenseUtils';
import { calculateStorePrice, computeProductPricingSnapshot } from '../components/pricing/pricingCalc';
import { calculateComboCmv, resolveComboProfitMargin } from '../components/pricing/comboPricingAdapter';
import {
  convertRecipeQuantity,
  resolveProductCategory,
  resolveProductYield,
} from '../services/catalogAdapter';

export function buildProductFichaPdfRow(params: {
  item: { ingredientId: string; quantity: number; recipeUnit?: Ingredient['unit'] };
  ingredients: Ingredient[];
  getIngredientRealCost: (ing: Ingredient) => number;
  productYield?: Pick<Product, 'yieldQuantity' | 'yieldUnit'>;
}): {
  ingredientName: string;
  qtyLabel: string;
  unitCost: number;
  itemCost: number | null;
  isCompatible: boolean;
  isYieldValid: boolean;
} {
  const { item, ingredients, getIngredientRealCost, productYield } = params;
  const ing = (ingredients || []).find(i => i.id === item.ingredientId);
  if (!ing) {
    return {
      ingredientName: 'Item não identificado',
      qtyLabel: `${item.quantity}`,
      unitCost: 0,
      itemCost: null,
      isCompatible: false,
      isYieldValid: true,
    };
  }

  const unitCost = getIngredientRealCost(ing);
  const displayUnit = item.recipeUnit || ing.unit;
  const conv = convertRecipeQuantity(item.quantity, item.recipeUnit, ing.unit);
  const resolvedYield = resolveProductYield(productYield || {});

  if (!conv.isCompatible || !resolvedYield.isValid) {
    return {
      ingredientName: ing.name,
      qtyLabel: `${item.quantity} ${displayUnit}`,
      unitCost,
      itemCost: null,
      isCompatible: conv.isCompatible,
      isYieldValid: resolvedYield.isValid,
    };
  }

  const normalizedQty = conv.convertedQuantity / resolvedYield.divisor;
  return {
    ingredientName: ing.name,
    qtyLabel: `${item.quantity} ${displayUnit}`,
    unitCost,
    itemCost: unitCost * normalizedQty,
    isCompatible: true,
    isYieldValid: true,
  };
}

// Formatters
export const formatCurrency = (val: number): string => {
  if (isNaN(val) || val === null || val === undefined) return 'R$ 0,00';
  return `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const formatPct = (val: number): string => {
  if (isNaN(val) || val === null || val === undefined) return '0,00%';
  return `${val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
};

export const sanitizeFileName = (storeName: string, screenName: string): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const dateStr = `${year}${month}${day}`;

  const cleanStore = (storeName || 'Loja')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_');

  const cleanScreen = (screenName || 'Relatorio')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_');

  return `${cleanStore}-${cleanScreen}-${dateStr}.pdf`;
};

// Common header & footer drawer
const drawDocumentHeader = (
  doc: jsPDF, 
  title: string, 
  storeName: string, 
  extraInfo?: string[]
): number => {
  const pageWidth = doc.internal.pageSize.getWidth();
  
  // Header background bar in dark blue #1A1A2E
  doc.setFillColor(26, 26, 46);
  doc.rect(0, 0, pageWidth, 28, 'F');
  
  // Brand name in Gold #F5B913
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(245, 185, 19);
  doc.text('CARDÁPIO BLINDADO', 14, 12);
  
  // Store name in White #FFFFFF
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(`Estabelecimento: ${storeName || 'Minha Loja'}`, 14, 20);

  // Screen Title & Date/Time on the right
  const now = new Date();
  const dateStr = now.toLocaleDateString('pt-BR');
  const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text(title.toUpperCase(), pageWidth - 14, 12, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(200, 200, 210);
  doc.text(`Gerado em: ${dateStr} às ${timeStr}`, pageWidth - 14, 20, { align: 'right' });

  // Optional Extra Info bar below header
  let startY = 34;
  if (extraInfo && extraInfo.length > 0) {
    doc.setFillColor(243, 244, 246);
    doc.roundedRect(14, startY, pageWidth - 28, 7 * extraInfo.length + 3, 2, 2, 'F');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(31, 41, 55);

    extraInfo.forEach((info, idx) => {
      doc.text(info, 18, startY + 6 + (idx * 7));
    });

    startY += (7 * extraInfo.length + 8);
  }

  return startY;
};

// Common pagination and footer
const applyFooters = (doc: jsPDF) => {
  const pageCount = (doc as any).internal.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    
    // Thin divider line
    doc.setDrawColor(229, 231, 235);
    doc.setLineWidth(0.5);
    doc.line(14, pageHeight - 12, pageWidth - 14, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(156, 163, 175);
    doc.text('Cardápio Blindado • Gestão Financeira Inteligente', 14, pageHeight - 7);
    doc.text(`Página ${i} de ${pageCount}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
  }
};

// 1. RELATÓRIO DE PREÇO DE VENDA
export const exportPricingReport = (params: {
  storeName: string;
  cfiTotal: number;
  menuCategories: MenuCategory[];
  products: Product[];
  platformConfig: PlatformConfig;
  getProductCMV: (prod: Product) => number;
}) => {
  const { storeName, cfiTotal, menuCategories, products, platformConfig, getProductCMV } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  
  const startY = drawDocumentHeader(
    doc, 
    'Relatório de Preço de Venda', 
    storeName,
    [`CFI Total da Empresa (Custos Fixos + Custos Variáveis): ${formatPct(cfiTotal)}`]
  );

  // Categories and grouping
  const sortedCategories = [...(menuCategories || [])].sort((a, b) => a.order - b.order);
  const groups: Record<string, Product[]> = {};
  sortedCategories.forEach(cat => { groups[cat.name] = []; });
  groups['Sem Categoria'] = [];

  (products || []).forEach(p => {
    const resolvedCatInfo = resolveProductCategory(p, sortedCategories);
    const resolvedCat = resolvedCatInfo.isRegistered && groups[resolvedCatInfo.categoryName]
      ? resolvedCatInfo.categoryName
      : (groups[p.category] ? p.category : 'Sem Categoria');
    if (groups[resolvedCat]) groups[resolvedCat].push(p);
    else groups['Sem Categoria'].push(p);
  });

  const tableBody: any[] = [];

  const catNames = [...sortedCategories.map(c => c.name), 'Sem Categoria'];

  catNames.forEach(catName => {
    const groupProds = groups[catName] || [];
    if (groupProds.length === 0) return;

    // Category Header Row spanning all columns
    tableBody.push([
      { 
        content: `CATEGORIA: ${catName.toUpperCase()} (${groupProds.length} ${groupProds.length === 1 ? 'item' : 'itens'})`, 
        colSpan: 25, 
        styles: { 
          fillColor: [230, 235, 245], 
          textColor: [26, 26, 46], 
          fontStyle: 'bold', 
          fontSize: 7.5,
          halign: 'left',
          cellPadding: { top: 1.8, right: 2, bottom: 1.8, left: 2 }
        } 
      }
    ]);

    groupProds.forEach(prod => {
      const cmv = getProductCMV(prod);
      const snap = computeProductPricingSnapshot(prod, cmv, cfiTotal, platformConfig);

      tableBody.push([
        prod.name,
        formatCurrency(snap.cmv),
        formatPct(cfiTotal),
        formatPct(snap.profitMargin),
        formatCurrency(snap.storePrice),
        // iFood
        formatPct(snap.ifood.fee),
        formatPct(snap.ifood.onlinePayment),
        formatPct(snap.ifood.anticipation),
        formatCurrency(snap.ifood.delivery),
        formatCurrency(snap.ifood.coupon),
        formatCurrency(snap.ifood.price),
        formatCurrency(snap.ifood.ciValue),
        formatCurrency(snap.ifood.ciPrice),
        // 99Food
        formatPct(snap.food99.fee),
        formatPct(snap.food99.onlinePayment),
        formatCurrency(snap.food99.delivery),
        formatPct(snap.food99.anticipation),
        formatCurrency(snap.food99.coupon),
        formatCurrency(snap.food99.price),
        // Keeta
        formatPct(snap.keeta.fee),
        formatPct(snap.keeta.onlinePayment),
        formatCurrency(snap.keeta.delivery),
        formatPct(snap.keeta.anticipation),
        formatCurrency(snap.keeta.coupon),
        formatCurrency(snap.keeta.price),
      ]);
    });
  });

  autoTable(doc, {
    startY: startY,
    rowPageBreak: 'avoid',
    tableWidth: 282,
    head: [[
      { content: 'Produto', styles: { halign: 'left' } },
      'CMV+Emb', 'CFI %', 'Lucro %', 'PV Loja',
      'iFood %', 'Online %', 'Antec. %', 'Entr. R$', 'Cup. R$', 'PV iFood', 'CI R$', 'PV CI',
      '99 %', 'Online %', 'Entr. R$', 'Antec. %', 'Cup. R$', 'PV 99',
      'Keeta %', 'Online %', 'Entr. R$', 'Antec. %', 'Cup. R$', 'PV Keeta'
    ]],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 5.3,
      cellPadding: { top: 1.3, right: 0.6, bottom: 1.3, left: 0.6 },
      textColor: [31, 41, 55],
      lineColor: [220, 225, 230],
      lineWidth: 0.2,
      halign: 'center',
      valign: 'middle',
      overflow: 'linebreak'
    },
    headStyles: {
      fillColor: [26, 26, 46],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 5.0,
      cellPadding: { top: 1.6, right: 0.5, bottom: 1.6, left: 0.5 },
      halign: 'center',
      valign: 'middle'
    },
    alternateRowStyles: {
      fillColor: [250, 250, 252]
    },
    columnStyles: {
      0: { halign: 'left', fontStyle: 'bold', cellWidth: 34.0 },
      1: { cellWidth: 12.0 },
      2: { cellWidth: 9.0 },
      3: { cellWidth: 9.5 },
      4: { fontStyle: 'bold', fillColor: [240, 244, 255], cellWidth: 12.0 },
      5: { cellWidth: 9.5 },
      6: { cellWidth: 9.5 },
      7: { cellWidth: 9.5 },
      8: { cellWidth: 10.3 },
      9: { cellWidth: 10.3 },
      10: { fontStyle: 'bold', textColor: [180, 20, 20], cellWidth: 12.0 },
      11: { cellWidth: 10.0 },
      12: { fontStyle: 'bold', textColor: [120, 20, 150], cellWidth: 12.0 },
      13: { cellWidth: 9.0 },
      14: { cellWidth: 9.5 },
      15: { cellWidth: 10.3 },
      16: { cellWidth: 9.5 },
      17: { cellWidth: 10.3 },
      18: { fontStyle: 'bold', textColor: [150, 100, 0], cellWidth: 12.0 },
      19: { cellWidth: 9.5 },
      20: { cellWidth: 9.5 },
      21: { cellWidth: 10.3 },
      22: { cellWidth: 9.5 },
      23: { cellWidth: 10.3 },
      24: { fontStyle: 'bold', textColor: [20, 120, 30], cellWidth: 12.7 }
    },
    margin: { left: 7.5, right: 7.5, bottom: 16 },
    didDrawCell: (data) => {
      if (data.row.section !== 'body') return;
      if (data.column.index !== data.table.columns.length - 1) return;

      const bodyRows = data.table.body;
      const nextRow = bodyRows[data.row.index + 1];
      const nextNextRow = bodyRows[data.row.index + 2];
      if (!nextRow || !nextNextRow) return;

      const isNextCategoryHeader = nextRow.cells?.[0]?.colSpan === 25;
      if (!isNextCategoryHeader) return;

      const pageHeight = doc.internal.pageSize.getHeight();
      const bottomMargin = data.table.settings.margin.bottom || 16;
      const remainingAfterCurrent = pageHeight - bottomMargin - (data.cursor.y + data.row.height);
      const minNeededForHeaderAndFirstItem = nextRow.height + nextNextRow.height;

      if (remainingAfterCurrent < minNeededForHeaderAndFirstItem) {
        data.cursor.y = pageHeight - bottomMargin;
      }
    }
  });

  applyFooters(doc);
  doc.save(sanitizeFileName(storeName, 'Preco_de_Venda'));
};

// 2. RELATÓRIO DE LUCRO ATUAL
export const exportProfitReport = (params: {
  storeName: string;
  totalCfiPercent: number;
  menuCategories: MenuCategory[];
  products: Product[];
  combos: Combo[];
  getProductCMV: (prod: Product) => number;
  ingredients?: Ingredient[];
  ingredientCategories?: IngredientCategory[];
  getIngredientRealCost?: (ing: Ingredient) => number;
  defaultComboProfitMargin?: number;
}) => {
  const {
    storeName,
    totalCfiPercent,
    menuCategories,
    products,
    combos,
    getProductCMV,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
    defaultComboProfitMargin,
  } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const startY = drawDocumentHeader(
    doc,
    'Relatório de Lucro Atual',
    storeName,
    [`CFI Total Integrado: ${formatPct(totalCfiPercent)} • Análise de Rentabilidade Real e Preços Praticados`]
  );

  const getComboCMV = (combo: Combo) =>
    calculateComboCmv({
      combo,
      products: products || [],
      getProductCMV,
      ingredients,
      ingredientCategories,
      getIngredientRealCost,
    });

  const getProductSuggestedPrice = (product: Product) => {
    const cmv = getProductCMV(product);
    const margin = product.pricing?.profitMargin !== undefined ? product.pricing.profitMargin : 20;
    return calculateStorePrice(cmv, totalCfiPercent, margin);
  };

  const getComboSuggestedPrice = (combo: Combo) => {
    const cmv = getComboCMV(combo);
    const margin = resolveComboProfitMargin(combo, defaultComboProfitMargin);
    return calculateStorePrice(cmv, totalCfiPercent, margin);
  };

  const sortedCategories = [...(menuCategories || [])].sort((a, b) => a.order - b.order);
  const groups: Record<string, Array<{ type: 'product' | 'combo'; data: Product | Combo }>> = {};

  sortedCategories.forEach(cat => { groups[cat.name] = []; });
  groups['Sem Categoria'] = [];
  groups['Padrão'] = [];

  (products || []).forEach(p => {
    const resolvedCatInfo = resolveProductCategory(p, sortedCategories);
    const resolvedCat = resolvedCatInfo.isRegistered && groups[resolvedCatInfo.categoryName]
      ? resolvedCatInfo.categoryName
      : (groups[p.category] ? p.category : 'Sem Categoria');
    if (groups[resolvedCat]) groups[resolvedCat].push({ type: 'product', data: p });
    else groups['Sem Categoria'].push({ type: 'product', data: p });
  });

  (combos || []).forEach(c => {
    const catName = c.category || 'Padrão';
    if (!groups[catName]) groups[catName] = [];
    groups[catName].push({ type: 'combo', data: c });
  });

  const catNames = [...sortedCategories.map(c => c.name), 'Sem Categoria', 'Padrão', ...Object.keys(groups).filter(k => !sortedCategories.some(c => c.name === k) && k !== 'Sem Categoria' && k !== 'Padrão')];

  let totalAnalyzed = 0;
  let countOk = 0;
  let countLow = 0;
  let countLoss = 0;

  const tableBody: any[] = [];
  let itemIndex = 1;

  catNames.forEach(catName => {
    const groupItems = groups[catName] || [];
    if (groupItems.length === 0) return;

    tableBody.push([
      {
        content: `📂 ${catName.toUpperCase()} (${groupItems.length} itens)`,
        colSpan: 9,
        styles: {
          fillColor: [235, 240, 250],
          textColor: [26, 26, 46],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'left'
        }
      }
    ]);

    groupItems.forEach(item => {
      const isCombo = item.type === 'combo';
      const data = item.data;
      const cmv = isCombo ? getComboCMV(data as Combo) : getProductCMV(data as Product);
      const suggestedPrice = isCombo ? getComboSuggestedPrice(data as Combo) : getProductSuggestedPrice(data as Product);
      const hasFixedPrice = !!(data.fixedPriceStore && data.fixedPriceStore > 0);
      const pvAtual = hasFixedPrice ? (data.fixedPriceStore || 0) : suggestedPrice;
      const deliveryCost = isCombo ? ((data as Combo).keetaDelivery || 0) : ((data as Product).pricing?.keeta?.delivery || 0);

      const cfiCost = pvAtual * (totalCfiPercent / 100);
      const profitValue = pvAtual - (cmv + cfiCost + deliveryCost);
      const profitPercent = pvAtual > 0 ? (profitValue / pvAtual) * 100 : 0;

      let status = 'OK';
      let statusColor = [22, 163, 74]; // green
      if (profitPercent <= 0) {
        status = 'PREJUÍZO';
        statusColor = [220, 38, 38]; // red
        countLoss++;
      } else if (profitPercent < 15) {
        status = 'BAIXO';
        statusColor = [217, 119, 6]; // amber
        countLow++;
      } else {
        countOk++;
      }
      totalAnalyzed++;

      tableBody.push([
        itemIndex++,
        `${data.name}${isCombo ? ' [COMBO]' : ''}`,
        suggestedPrice > 0 ? formatCurrency(suggestedPrice) : '-',
        formatCurrency(pvAtual),
        formatPct(totalCfiPercent),
        formatCurrency(deliveryCost),
        formatCurrency(cmv),
        formatCurrency(profitValue),
        formatPct(profitPercent),
        {
          content: status,
          styles: { textColor: statusColor as [number, number, number], fontStyle: 'bold' as const }
        }
      ]);
    });
  });

  autoTable(doc, {
    startY: startY,
    head: [[
      '#', 'Produto', 'PV Recom. (R$)', 'Venda Atual (R$)', 'CFI (%)', 'Entrega (R$)', 'CMV+Emb (R$)', 'Lucro Atual (R$)', 'Lucro %', 'Status'
    ]],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 7,
      cellPadding: 1.8,
      textColor: [31, 41, 55],
      lineColor: [229, 231, 235],
      lineWidth: 0.3,
      halign: 'center'
    },
    headStyles: {
      fillColor: [26, 26, 46],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center'
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251]
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 42, halign: 'left', fontStyle: 'bold' },
      2: { fontStyle: 'bold' },
      3: { fontStyle: 'bold' },
      7: { fontStyle: 'bold' },
      8: { fontStyle: 'bold' }
    },
    margin: { left: 14, right: 14, bottom: 16 }
  });

  // Summary box at bottom
  const finalY = (doc as any).lastAutoTable.finalY + 8;
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(243, 244, 246);
  doc.roundedRect(14, finalY, pageWidth - 28, 22, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(26, 26, 46);
  doc.text('RESUMO EXECUTIVO DA ANÁLISE DE MARGEM:', 18, finalY + 7);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  doc.text(`• Total de itens analisados: ${totalAnalyzed}`, 18, finalY + 15);
  
  doc.setTextColor(22, 163, 74);
  doc.text(`• Margem Saudável (OK): ${countOk}`, 75, finalY + 15);

  doc.setTextColor(217, 119, 6);
  doc.text(`• Margem Baixa (<15%): ${countLow}`, 125, finalY + 15);

  doc.setTextColor(220, 38, 38);
  doc.text(`• Em Prejuízo (<=0%): ${countLoss}`, 175, finalY + 15);

  applyFooters(doc);
  doc.save(sanitizeFileName(storeName, 'Lucro_Atual'));
};

// 3. RELATÓRIO DE INSUMOS E SUB-RECEITAS
export const exportIngredientsReport = (params: {
  storeName: string;
  ingredients: Ingredient[];
  ingredientCategories: Array<{ id: string; name: string }>;
  getIngredientRealCost: (ing: Ingredient) => number;
}) => {
  const { storeName, ingredients, ingredientCategories, getIngredientRealCost } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const startY = drawDocumentHeader(
    doc,
    'Relatório de Insumos e Sub-receitas',
    storeName,
    [`Total de Insumos e Preparações Cadastrados: ${ingredients.length}`]
  );

  const getCatName = (catId?: string) => {
    if (!catId) return 'Sem Categoria';
    const found = ingredientCategories.find(c => c.id === catId);
    return found ? found.name : 'Sem Categoria';
  };

  const tableBody = (ingredients || []).map((ing, idx) => {
    const realCost = getIngredientRealCost(ing);
    return [
      idx + 1,
      `${ing.name}${ing.isSubRecipe ? ' (Sub-receita)' : ''}`,
      getCatName(ing.categoryId),
      ing.unit,
      formatCurrency(ing.price || 0),
      `${ing.packageQuantity} ${ing.unit}`,
      formatPct(ing.lossPercent || 0),
      formatCurrency(realCost)
    ];
  });

  autoTable(doc, {
    startY: startY,
    head: [[
      '#', 'Nome do Insumo', 'Categoria', 'Unidade', 'Preço Compra', 'Qtd Pacote/Rendimento', 'Fator Perda %', 'Custo Real / Unid.'
    ]],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [31, 41, 55],
      lineColor: [229, 231, 235],
      lineWidth: 0.3,
      halign: 'center'
    },
    headStyles: {
      fillColor: [26, 26, 46],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center'
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251]
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 50, halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: 30, halign: 'left' },
      7: { fontStyle: 'bold', textColor: [26, 26, 46] }
    },
    margin: { left: 14, right: 14, bottom: 16 }
  });

  applyFooters(doc);
  doc.save(sanitizeFileName(storeName, 'Insumos_e_Subreceitas'));
};

// 4. RELATÓRIO DE FICHA TÉCNICA
export const exportProductsReport = (params: {
  storeName: string;
  products: Product[];
  ingredients: Ingredient[];
  menuCategories: MenuCategory[];
  getProductCMV: (prod: Product) => number;
  getIngredientRealCost: (ing: Ingredient) => number;
}) => {
  const { storeName, products, ingredients, menuCategories, getProductCMV, getIngredientRealCost } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const startY = drawDocumentHeader(
    doc,
    'Relatório de Fichas Técnicas',
    storeName,
    [`Total de Produtos / Pratos no Cardápio: ${products.length}`]
  );

  const getCatName = (catIdOrName: string) => {
    const found = menuCategories.find(c => c.id === catIdOrName || c.name === catIdOrName);
    return found ? found.name : (catIdOrName || 'Sem Categoria');
  };

  const tableBody: any[] = [];

  (products || []).forEach((prod, pIdx) => {
    const totalCmv = getProductCMV(prod);
    const catName = resolveProductCategory(prod, menuCategories).categoryName;
    const resolvedYield = resolveProductYield(prod);
    const yieldLabel =
      resolvedYield.hasExplicitYield && resolvedYield.isValid
        ? `  •  Rendimento: ${resolvedYield.yieldQuantity}${resolvedYield.yieldUnit ? ` ${resolvedYield.yieldUnit}` : ''}`
        : '';

    // Product Title Row
    tableBody.push([
      {
        content: `${pIdx + 1}. ${prod.name.toUpperCase()}  •  Categoria: ${catName}${yieldLabel}  •  CMV Total: ${formatCurrency(totalCmv)}`,
        colSpan: 4,
        styles: {
          fillColor: [26, 26, 46],
          textColor: [245, 185, 19],
          fontStyle: 'bold',
          fontSize: 8.5,
          halign: 'left'
        }
      }
    ]);

    // Sub-header for ingredients
    tableBody.push([
      { content: 'Ingrediente Utilizado', styles: { fontStyle: 'bold', fillColor: [240, 243, 248], textColor: [26, 26, 46], halign: 'left' } },
      { content: 'Qtd Usada', styles: { fontStyle: 'bold', fillColor: [240, 243, 248], textColor: [26, 26, 46], halign: 'center' } },
      { content: 'Custo Unitário', styles: { fontStyle: 'bold', fillColor: [240, 243, 248], textColor: [26, 26, 46], halign: 'center' } },
      { content: 'Custo Total no Item', styles: { fontStyle: 'bold', fillColor: [240, 243, 248], textColor: [26, 26, 46], halign: 'right' } }
    ]);

    if (!prod.ingredients || prod.ingredients.length === 0) {
      tableBody.push([
        { content: 'Nenhum ingrediente vinculado a esta ficha técnica.', colSpan: 4, styles: { fontStyle: 'italic', textColor: [156, 163, 175], halign: 'center' } }
      ]);
    } else {
      prod.ingredients.forEach(item => {
        const row = buildProductFichaPdfRow({
          item,
          ingredients: ingredients || [],
          getIngredientRealCost,
          productYield: prod,
        });

        tableBody.push([
          row.ingredientName,
          row.qtyLabel,
          formatCurrency(row.unitCost),
          row.itemCost !== null ? formatCurrency(row.itemCost) : '—'
        ]);
      });
    }
  });

  autoTable(doc, {
    startY: startY,
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 1.8,
      textColor: [31, 41, 55],
      lineColor: [229, 231, 235],
      lineWidth: 0.2
    },
    columnStyles: {
      0: { cellWidth: 80, halign: 'left' },
      1: { cellWidth: 35, halign: 'center' },
      2: { cellWidth: 35, halign: 'center' },
      3: { cellWidth: 32, halign: 'right', fontStyle: 'bold' }
    },
    margin: { left: 14, right: 14, bottom: 16 }
  });

  applyFooters(doc);
  doc.save(sanitizeFileName(storeName, 'Fichas_Tecnicas'));
};

// 5. RELATÓRIO DE DESPESAS FIXAS / CONTAS A PAGAR
export const exportExpensesReport = (params: {
  storeName: string;
  selectedMonth?: string;
  expenses: Expense[];
  categories: Array<{ id: string; name: string }>;
  filtersSummary?: string[];
  title?: string;
}) => {
  const { storeName, selectedMonth, expenses, categories, filtersSummary, title } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  // Determine target list: if filtersSummary is passed, expenses is already the filtered list
  const targetExpenses = filtersSummary ? expenses : (selectedMonth ? expenses.filter(e => e.month === selectedMonth) : expenses);

  const totalValue = targetExpenses.reduce((acc, e) => acc + (Number(e.value) || 0), 0);
  const totalPaid = targetExpenses.filter(e => e.paid).reduce((acc, e) => acc + (Number(e.value) || 0), 0);
  const totalPending = totalValue - totalPaid;

  const totalJuridica = targetExpenses.filter(e => isJuridicaExpense(e)).reduce((acc, e) => acc + (Number(e.value) || 0), 0);
  const totalFisica = targetExpenses.filter(e => !isJuridicaExpense(e)).reduce((acc, e) => acc + (Number(e.value) || 0), 0);
  const countJuridica = targetExpenses.filter(e => isJuridicaExpense(e)).length;
  const countFisica = targetExpenses.filter(e => !isJuridicaExpense(e)).length;

  // Header Extra Info
  const headerInfo: string[] = [];
  if (filtersSummary && filtersSummary.length > 0) {
    headerInfo.push(...filtersSummary);
  } else if (selectedMonth) {
    const [yearStr, monthStr] = selectedMonth.split('-');
    const monthNames: Record<string, string> = {
      '01': 'Janeiro', '02': 'Fevereiro', '03': 'Março', '04': 'Abril',
      '05': 'Maio', '06': 'Junho', '07': 'Julho', '08': 'Agosto',
      '09': 'Setembro', '10': 'Outubro', '11': 'Novembro', '12': 'Dezembro'
    };
    headerInfo.push(`Mês de Referência: ${monthNames[monthStr] || monthStr} de ${yearStr}`);
  }
  headerInfo.push(`Total Geral: ${formatCurrency(totalValue)} • PJ (Empresa): ${formatCurrency(totalJuridica)} (${countJuridica}) • PF (Pessoal): ${formatCurrency(totalFisica)} (${countFisica})`);
  headerInfo.push(`Status: Pago: ${formatCurrency(totalPaid)} • Pendente: ${formatCurrency(totalPending)} • Total de Lançamentos: ${targetExpenses.length}`);

  const reportTitle = title || 'Relatório de Contas a Pagar / Despesas Fixas';
  const startY = drawDocumentHeader(doc, reportTitle, storeName, headerInfo);

  const getCatName = (catIdOrName: string) => {
    const found = categories.find(c => c.id === catIdOrName || c.name === catIdOrName);
    return found ? found.name : (catIdOrName || 'Geral');
  };

  const tableBody = targetExpenses.map((exp, idx) => {
    const dueDateFormatted = exp.dueDate ? exp.dueDate.split('-').reverse().join('/') : '-';
    const statusText = exp.paid ? 'PAGO' : 'PENDENTE';
    const statusColor = exp.paid ? [22, 163, 74] : [220, 38, 38];
    const installmentText = exp.installment ? `${exp.installment.current}/${exp.installment.total}` : '-';
    const isPJ = isJuridicaExpense(exp);
    const patText = isPJ ? 'PJ' : 'PF';
    const patColor = isPJ ? [30, 64, 175] : [126, 34, 206];

    return [
      idx + 1,
      exp.description,
      exp.creditor || '-',
      getCatName(exp.category),
      { content: patText, styles: { textColor: patColor as [number, number, number], fontStyle: 'bold' as const } },
      dueDateFormatted,
      installmentText,
      formatCurrency(Number(exp.value) || 0),
      { content: statusText, styles: { textColor: statusColor as [number, number, number], fontStyle: 'bold' as const } }
    ];
  });

  autoTable(doc, {
    startY: startY,
    head: [[
      '#', 'Descrição da Despesa', 'Credor / Origem', 'Categoria', 'Patrimônio', 'Vencimento', 'Parcela', 'Valor (R$)', 'Status'
    ]],
    body: tableBody,
    foot: [[
      { content: 'TOTAL GERAL', colSpan: 7, styles: { fontStyle: 'bold', halign: 'right' } },
      { content: formatCurrency(totalValue), styles: { fontStyle: 'bold', halign: 'center' } },
      { content: '', colSpan: 1 }
    ]],
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [31, 41, 55],
      lineColor: [229, 231, 235],
      lineWidth: 0.3,
      halign: 'center'
    },
    headStyles: {
      fillColor: [26, 26, 46],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center'
    },
    footStyles: {
      fillColor: [243, 244, 246],
      textColor: [26, 26, 46],
      fontSize: 8.5
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251]
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 65, halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: 42, halign: 'left' },
      3: { cellWidth: 38, halign: 'left' },
      4: { cellWidth: 20, halign: 'center' },
      5: { cellWidth: 24, halign: 'center' },
      6: { cellWidth: 18, halign: 'center' },
      7: { cellWidth: 30, halign: 'center', fontStyle: 'bold' },
      8: { cellWidth: 22, halign: 'center' }
    },
    margin: { left: 14, right: 14, bottom: 16 }
  });

  // Calculate Subtotals by Patrimony
  const paidJuridica = targetExpenses.filter(e => isJuridicaExpense(e) && e.paid).reduce((acc, e) => acc + (Number(e.value) || 0), 0);
  const pendJuridica = totalJuridica - paidJuridica;
  const pctJuridica = totalValue > 0 ? (totalJuridica / totalValue) * 100 : 0;

  const paidFisica = targetExpenses.filter(e => !isJuridicaExpense(e) && e.paid).reduce((acc, e) => acc + (Number(e.value) || 0), 0);
  const pendFisica = totalFisica - paidFisica;
  const pctFisica = totalValue > 0 ? (totalFisica / totalValue) * 100 : 0;

  const patrimonyRows = [
    [
      'Pessoa Jurídica (Empresa - CFI & Equilíbrio)',
      countJuridica.toString(),
      formatCurrency(totalJuridica),
      formatCurrency(paidJuridica),
      formatCurrency(pendJuridica),
      formatPct(pctJuridica)
    ],
    [
      'Pessoa Física (Pessoal - Isolada do Negócio)',
      countFisica.toString(),
      formatCurrency(totalFisica),
      formatCurrency(paidFisica),
      formatCurrency(pendFisica),
      formatPct(pctFisica)
    ]
  ];

  const firstTableFinalY = (doc as any).lastAutoTable.finalY || startY + 50;
  const pageHeight = doc.internal.pageSize.getHeight();
  let currentY = firstTableFinalY + 10;
  if (currentY + 35 > pageHeight) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(26, 26, 46);
  doc.text('SUBTOTAIS POR SEPARAÇÃO PATRIMONIAL (PJ x PF)', 14, currentY - 2);

  autoTable(doc, {
    startY: currentY,
    head: [[
      'Classificação Patrimonial', 'Qtd. Despesas', 'Total (R$)', 'Total Pago (R$)', 'A Pagar (R$)', '% do Total'
    ]],
    body: patrimonyRows,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [31, 41, 55],
      lineColor: [229, 231, 235],
      lineWidth: 0.3,
      halign: 'center'
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center'
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251]
    },
    columnStyles: {
      0: { cellWidth: 80, halign: 'left', fontStyle: 'bold' },
      1: { cellWidth: 30, halign: 'center' },
      2: { cellWidth: 40, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 40, halign: 'center' },
      4: { cellWidth: 40, halign: 'center' },
      5: { cellWidth: 30, halign: 'center' }
    },
    margin: { left: 14, right: 14, bottom: 16 }
  });

  // Calculate Subtotals by Category
  const catMap: Record<string, { count: number; total: number; paid: number }> = {};
  targetExpenses.forEach(exp => {
    const catName = getCatName(exp.category);
    if (!catMap[catName]) {
      catMap[catName] = { count: 0, total: 0, paid: 0 };
    }
    const val = Number(exp.value) || 0;
    catMap[catName].count++;
    catMap[catName].total += val;
    if (exp.paid) catMap[catName].paid += val;
  });

  const catRows = Object.entries(catMap)
    .sort((a, b) => b[1].total - a[1].total)
    .map(([catName, stats]) => {
      const pct = totalValue > 0 ? (stats.total / totalValue) * 100 : 0;
      return [
        catName,
        stats.count.toString(),
        formatCurrency(stats.total),
        formatCurrency(stats.paid),
        formatCurrency(stats.total - stats.paid),
        formatPct(pct)
      ];
    });

  if (catRows.length > 0) {
    const patTableFinalY = (doc as any).lastAutoTable.finalY || currentY + 30;
    let subtotalStartY = patTableFinalY + 10;
    if (subtotalStartY + 40 > pageHeight) {
      doc.addPage();
      subtotalStartY = 20;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(26, 26, 46);
    doc.text('SUBTOTAIS POR CATEGORIA', 14, subtotalStartY - 2);

    autoTable(doc, {
      startY: subtotalStartY,
      head: [[
        'Categoria Financeira', 'Qtd. Despesas', 'Total (R$)', 'Total Pago (R$)', 'A Pagar (R$)', '% do Total'
      ]],
      body: catRows,
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 2,
        textColor: [31, 41, 55],
        lineColor: [229, 231, 235],
        lineWidth: 0.3,
        halign: 'center'
      },
      headStyles: {
        fillColor: [55, 65, 81],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8.5,
        halign: 'center'
      },
      alternateRowStyles: {
        fillColor: [249, 250, 251]
      },
      columnStyles: {
        0: { cellWidth: 70, halign: 'left', fontStyle: 'bold' },
        1: { cellWidth: 30, halign: 'center' },
        2: { cellWidth: 40, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 40, halign: 'center' },
        4: { cellWidth: 40, halign: 'center' },
        5: { cellWidth: 30, halign: 'center' }
      },
      margin: { left: 14, right: 14, bottom: 16 }
    });
  }

  applyFooters(doc);
  const fileSuffix = selectedMonth ? `_${selectedMonth}` : '_Geral';
  doc.save(sanitizeFileName(storeName, `Contas_a_Pagar${fileSuffix}`));
};

// 6. RELATÓRIO DE PONTO DE EQUILÍBRIO
export const exportBreakEvenReport = (params: {
  storeName: string;
  selectedMonth: string;
  monthlyRevenue: number;
  totalExpenses: number;
  cmvAvgPct: number;
  cfiPct?: number;
  variableCostPct?: number;
  breakEvenValue: number;
  tenDaysGoal: number;
  tenDaysCurrent: number;
}) => {
  const {
    storeName,
    selectedMonth,
    monthlyRevenue,
    totalExpenses,
    cmvAvgPct,
    cfiPct,
    variableCostPct,
    breakEvenValue,
    tenDaysGoal,
    tenDaysCurrent
  } = params;

  const effectiveVarCostPct = variableCostPct ?? cfiPct ?? 0;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const [yearStr, monthStr] = selectedMonth.split('-');
  const monthNames: Record<string, string> = {
    '01': 'Janeiro', '02': 'Fevereiro', '03': 'Março', '04': 'Abril',
    '05': 'Maio', '06': 'Junho', '07': 'Julho', '08': 'Agosto',
    '09': 'Setembro', '10': 'Outubro', '11': 'Novembro', '12': 'Dezembro'
  };
  const monthDisplay = `${monthNames[monthStr] || monthStr} de ${yearStr}`;

  const isAchieved = !isNaN(monthlyRevenue) && monthlyRevenue >= 0 && (breakEvenValue <= 0 || monthlyRevenue >= breakEvenValue);
  const percentAchieved = breakEvenValue > 0 ? (monthlyRevenue / breakEvenValue) * 100 : 0;
  const statusStr = isAchieved 
    ? (breakEvenValue <= 0 
        ? 'EQUILIBRADO / PONTO DE EQUILÍBRIO ATINGIDO' 
        : `ATINGIDO (${percentAchieved.toFixed(1)}% da meta de sobrevivência)`) 
    : `EM ANDAMENTO (${percentAchieved.toFixed(1)}% do Ponto de Equilíbrio)`;

  const tenDaysPct = tenDaysGoal > 0 ? (tenDaysCurrent / tenDaysGoal) * 100 : 0;
  const tenDaysStatus = tenDaysCurrent >= tenDaysGoal && tenDaysGoal > 0
    ? `BATIDO NOS PRIMEIROS 10 DIAS! (${tenDaysPct.toFixed(1)}%)`
    : `${tenDaysPct.toFixed(1)}% da meta dos primeiros 10 dias`;

  const startY = drawDocumentHeader(
    doc,
    'Resumo do Ponto de Equilíbrio',
    storeName,
    [
      `Mês Analisado: ${monthDisplay}`,
      `Status do Ponto de Equilíbrio: ${statusStr}`
    ]
  );

  const financialStatusText = !isAchieved
    ? 'ABAIXO DO PONTO DE EQUILÍBRIO (ATENÇÃO)'
    : breakEvenValue <= 0
    ? 'EQUILIBRADO / PONTO DE EQUILÍBRIO ATINGIDO'
    : 'SUPEROU PONTO DE EQUILÍBRIO (LUCRO)';

  const financialStatusDesc = isAchieved 
    ? (breakEvenValue <= 0 ? 'Custos fixos zerados ou cobertos pela operação' : 'Operação em zona de lucro real')
    : 'Ainda pagando estrutura de custos';

  const tableBody = [
    ['Faturamento Total do Mês (Bruto)', formatCurrency(monthlyRevenue), 'Volume total faturado no período'],
    ['Despesas Fixas Totais', formatCurrency(totalExpenses), 'Soma de todos os custos fixos cadastrados'],
    ['CMV Médio da Loja (%)', formatPct(cmvAvgPct), 'Custo médio de insumos por prato vendido'],
    ['Custo Variável Total (%)', formatPct(effectiveVarCostPct), 'CMV e outros custos variáveis reais'],
    ['Ponto de Equilíbrio Calculado (R$)', formatCurrency(breakEvenValue), 'Faturamento mínimo necessário para cobrir custos (Lucro Zero)'],
    ['Status Financeiro do Mês', financialStatusText, financialStatusDesc],
    ['Termômetro dos 10 Primeiros Dias', formatCurrency(tenDaysCurrent), `Meta: ${formatCurrency(tenDaysGoal)} • ${tenDaysStatus}`]
  ];

  autoTable(doc, {
    startY: startY,
    head: [[
      'Indicador Estratégico', 'Valor do Indicador', 'Descrição / Interpretação'
    ]],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [31, 41, 55],
      lineColor: [229, 231, 235],
      lineWidth: 0.3
    },
    headStyles: {
      fillColor: [26, 26, 46],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
      halign: 'left'
    },
    columnStyles: {
      0: { cellWidth: 65, fontStyle: 'bold', halign: 'left' },
      1: { cellWidth: 45, fontStyle: 'bold', halign: 'center', textColor: [26, 26, 46] },
      2: { cellWidth: 72, halign: 'left', textColor: [100, 110, 120] }
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251]
    },
    margin: { left: 14, right: 14, bottom: 16 }
  });

  applyFooters(doc);
  doc.save(sanitizeFileName(storeName, `Ponto_de_Equilibrio_${selectedMonth}`));
};

// 7. RELATÓRIO DE COMBOS
export const exportCombosReport = (params: {
  storeName: string;
  combos: Combo[];
  products: Product[];
  totalCfiPercent: number;
  getProductCMV: (prod: Product) => number;
  ingredients?: Ingredient[];
  ingredientCategories?: IngredientCategory[];
  getIngredientRealCost?: (ing: Ingredient) => number;
  defaultComboProfitMargin?: number;
}) => {
  const {
    storeName,
    combos,
    products,
    totalCfiPercent,
    getProductCMV,
    ingredients,
    ingredientCategories,
    getIngredientRealCost,
    defaultComboProfitMargin,
  } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const startY = drawDocumentHeader(
    doc,
    'Relatório de Combos e Ofertas',
    storeName,
    [`Total de Combos Cadastrados: ${combos.length} • CFI Integrado: ${formatPct(totalCfiPercent)}`]
  );

  const getComboCMV = (combo: Combo) =>
    calculateComboCmv({
      combo,
      products: products || [],
      getProductCMV,
      ingredients,
      ingredientCategories,
      getIngredientRealCost,
    });

  const getComboMinPrice = (combo: Combo) => {
    const cmv = getComboCMV(combo);
    const margin = resolveComboProfitMargin(combo, defaultComboProfitMargin);
    return calculateStorePrice(cmv, totalCfiPercent, margin);
  };

  const tableBody = (combos || []).map((c, idx) => {
    const cmv = getComboCMV(c);
    const minPrice = getComboMinPrice(c);
    const defPrice = (c.fixedPriceStore && c.fixedPriceStore > 0) ? c.fixedPriceStore : minPrice;
    
    // Real margin
    const cfiValue = defPrice * (totalCfiPercent / 100);
    const profitVal = defPrice - (cmv + cfiValue + (c.keetaDelivery || 0));
    const realMarginPct = defPrice > 0 ? (profitVal / defPrice) * 100 : 0;

    // Type description
    const typeLabel = c.type === 'free_choice' 
      ? `Escolha Livre (${c.freeChoiceCount || 2})` 
      : c.type === 'boosted' 
      ? 'Turbinado' 
      : 'Fixo';

    // Composing items
    const itemsDescription = (c.items || []).map(i => {
      const p = products.find(prod => prod.id === i.productId);
      return `${i.quantity}x ${p ? p.name : 'Produto'}`;
    }).join(', ');

    return [
      idx + 1,
      c.name,
      c.category || 'Padrão',
      typeLabel,
      itemsDescription || '-',
      formatCurrency(cmv),
      formatCurrency(minPrice),
      formatCurrency(defPrice),
      formatPct(realMarginPct)
    ];
  });

  autoTable(doc, {
    startY: startY,
    head: [[
      '#', 'Nome do Combo', 'Categoria', 'Tipo', 'Composição', 'CMV Total', 'Preço Mín.', 'Preço Def.', 'Margem Real'
    ]],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [31, 41, 55],
      lineColor: [229, 231, 235],
      lineWidth: 0.3,
      halign: 'center'
    },
    headStyles: {
      fillColor: [26, 26, 46],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center'
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251]
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 32, halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: 20, halign: 'left' },
      3: { cellWidth: 22, halign: 'center' },
      4: { cellWidth: 36, halign: 'left', fontSize: 6.5 },
      5: { cellWidth: 18, halign: 'center' },
      6: { cellWidth: 18, halign: 'center' },
      7: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      8: { cellWidth: 16, halign: 'center', fontStyle: 'bold', textColor: [22, 163, 74] }
    },
    margin: { left: 10, right: 10, bottom: 16 }
  });

  applyFooters(doc);
  doc.save(sanitizeFileName(storeName, 'Combos'));
};

// 8. RELATÓRIO DE INTEGRAR VENDAS
export const exportSalesImportReport = (params: {
  storeName: string;
  grossRevenue: number;
  totalCmvCost: number;
  totalCfiCost: number;
  netProfit: number;
  netMarginPct: number;
  transactions: SalesTransaction[];
}) => {
  const {
    storeName,
    grossRevenue,
    totalCmvCost,
    totalCfiCost,
    netProfit,
    netMarginPct,
    transactions
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const startY = drawDocumentHeader(
    doc,
    'Relatório de Vendas e Rentabilidade',
    storeName,
    [
      `Faturamento Bruto: ${formatCurrency(grossRevenue)} • Lucro Líquido Real: ${formatCurrency(netProfit)} (${formatPct(netMarginPct)})`,
      `CMV Total de Insumos: ${formatCurrency(totalCmvCost)} • CFI Integrado: ${formatCurrency(totalCfiCost)}`
    ]
  );

  // Group sold products by name
  const aggregated: Record<string, { qty: number; totalRevenue: number; cmvTotal: number }> = {};

  (transactions || []).forEach(t => {
    const key = t.productName || 'Item';
    if (!aggregated[key]) {
      aggregated[key] = { qty: 0, totalRevenue: 0, cmvTotal: 0 };
    }
    const q = t.qty || 1;
    const rev = (t.pricePaidByCustomer || 0) * q;
    aggregated[key].qty += q;
    aggregated[key].totalRevenue += rev;
  });

  const tableBody = Object.entries(aggregated).map(([prodName, data], idx) => {
    const unitPrice = data.qty > 0 ? data.totalRevenue / data.qty : 0;
    const itemEstCmv = data.totalRevenue * 0.32; // Standard estimation proportion
    const estProfit = data.totalRevenue - itemEstCmv;

    return [
      idx + 1,
      prodName,
      data.qty,
      formatCurrency(unitPrice),
      formatCurrency(data.totalRevenue),
      formatCurrency(unitPrice * 0.32),
      formatCurrency(itemEstCmv),
      formatCurrency(estProfit)
    ];
  });

  autoTable(doc, {
    startY: startY,
    head: [[
      '#', 'Produto Vendido', 'Qtd', 'Preço Médio Unit.', 'Total Bruto (R$)', 'CMV Unit.', 'CMV Total (R$)', 'Lucro Bruto Est.'
    ]],
    body: tableBody,
    foot: [[
      { content: 'TOTAIS CONSOLIDADOS', colSpan: 2, styles: { fontStyle: 'bold' as const, halign: 'right' } },
      { content: String(transactions.reduce((acc, t) => acc + (t.qty || 1), 0)), styles: { fontStyle: 'bold' as const, halign: 'center' } },
      { content: '', styles: { halign: 'center' } },
      { content: formatCurrency(grossRevenue), styles: { fontStyle: 'bold' as const, halign: 'center' } },
      { content: '', styles: { halign: 'center' } },
      { content: formatCurrency(totalCmvCost), styles: { fontStyle: 'bold' as const, halign: 'center' } },
      { content: formatCurrency(grossRevenue - totalCmvCost), styles: { fontStyle: 'bold' as const, halign: 'center' } }
    ]],
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
      textColor: [31, 41, 55],
      lineColor: [229, 231, 235],
      lineWidth: 0.3,
      halign: 'center'
    },
    headStyles: {
      fillColor: [26, 26, 46],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center'
    },
    footStyles: {
      fillColor: [243, 244, 246],
      textColor: [26, 26, 46],
      fontSize: 8.5
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251]
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 55, halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: 15, halign: 'center' },
      3: { cellWidth: 25, halign: 'center' },
      4: { cellWidth: 25, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 20, halign: 'center' },
      6: { cellWidth: 20, halign: 'center' },
      7: { cellWidth: 22, halign: 'center', fontStyle: 'bold', textColor: [22, 163, 74] }
    },
    margin: { left: 12, right: 12, bottom: 16 }
  });

  applyFooters(doc);
  doc.save(sanitizeFileName(storeName, 'Integrar_Vendas'));
};

export const exportCategoryRankingReport = ({
  storeName,
  monthLabel,
  metrics,
  items
}: {
  storeName: string;
  monthLabel: string;
  metrics: RealtimeMonthMetrics;
  items: CategoryRankingItem[];
}) => {
  const doc = new jsPDF('landscape');
  let currentY = drawDocumentHeader(doc, 'RANKING DE VENDAS & LUCRO REAL', storeName, [
    `Período: ${monthLabel}`,
    `Faturamento: ${formatCurrency(metrics.revenue)}`,
    `Lucro Líquido Real: ${formatCurrency(metrics.netProfitReal)} (${formatPct(metrics.profitMargin)})`
  ]);

  currentY += 4;

  const pageWidth = doc.internal.pageSize.getWidth();
  const boxWidth = (pageWidth - 28 - 12) / 4;
  const boxHeight = 16;

  // Box 1: Faturamento
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(14, currentY, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(100, 116, 139);
  doc.text('FATURAMENTO REAL', 18, currentY + 5);
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(formatCurrency(metrics.revenue), 18, currentY + 12);

  // Box 2: CMV Insumos
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(14 + boxWidth + 4, currentY, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('CMV TOTAL INSUMOS', 18 + boxWidth + 4, currentY + 5);
  doc.setFontSize(10.5);
  doc.setTextColor(220, 38, 38);
  doc.text(`${formatCurrency(metrics.cmvTotalInsumos)} (${formatPct(metrics.cmvPercentAvg)})`, 18 + boxWidth + 4, currentY + 12);

  // Box 3: Custos Fixos / CFI
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(14 + (boxWidth + 4) * 2, currentY, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('CUSTOS FIXOS / CFI', 18 + (boxWidth + 4) * 2, currentY + 5);
  doc.setFontSize(10.5);
  doc.setTextColor(71, 85, 105);
  doc.text(formatCurrency(metrics.fixedCosts), 18 + (boxWidth + 4) * 2, currentY + 12);

  // Box 4: Lucro Líquido Real
  const isProfit = metrics.netProfitReal >= 0;
  doc.setFillColor(isProfit ? 240 : 254, isProfit ? 253 : 242, isProfit ? 244 : 242);
  doc.roundedRect(14 + (boxWidth + 4) * 3, currentY, boxWidth, boxHeight, 2, 2, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(isProfit ? 22 : 185, isProfit ? 101 : 28, isProfit ? 52 : 28);
  doc.text('LUCRO LÍQUIDO REAL', 18 + (boxWidth + 4) * 3, currentY + 5);
  doc.setFontSize(11);
  doc.text(`${formatCurrency(metrics.netProfitReal)} (${formatPct(metrics.profitMargin)})`, 18 + (boxWidth + 4) * 3, currentY + 12);

  currentY += boxHeight + 6;

  // Group items by category
  const categories = Array.from(new Set(items.map(it => it.category || 'Outros')));
  const tableBody: any[] = [];

  categories.forEach(cat => {
    const catItems = items.filter(it => (it.category || 'Outros') === cat);
    if (catItems.length === 0) return;

    tableBody.push([
      {
        content: `📂 ${cat.toUpperCase()} (${catItems.length} ${catItems.length === 1 ? 'item' : 'itens'})`,
        colSpan: 9,
        styles: {
          fillColor: [230, 235, 245],
          textColor: [26, 26, 46],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'left'
        }
      }
    ]);

    catItems.forEach(item => {
      let decisionText = 'VALE A PENA CONTINUAR';
      if (item.decision === 'save_margin') decisionText = 'SALVA-MARGEM (ALERTA)';
      else if (item.decision === 'potential') decisionText = 'POTENCIAL / PROMOVER';
      else if (item.decision === 'remove') decisionText = 'DEVE TIRAR / REFORMULAR';

      tableBody.push([
        `#${item.rankOverall}`,
        item.name,
        item.totalQty.toString(),
        formatCurrency(item.totalRevenue),
        `${formatCurrency(item.unitCmv)} (${formatPct(item.cmvPercent)})`,
        formatCurrency(item.totalCmv),
        formatCurrency(item.netProfit),
        formatPct(item.netMarginPercent),
        decisionText
      ]);
    });
  });

  autoTable(doc, {
    startY: currentY,
    head: [[
      'Rank',
      'Produto / Item',
      'Qtd Vendida',
      'Faturamento R$',
      'CMV Unit. (%)',
      'CMV Total Insumos',
      'Lucro Líquido Real',
      'Margem Real',
      'Diagnóstico / Veredito'
    ]],
    body: tableBody,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      lineColor: [220, 225, 235],
      lineWidth: 0.2
    },
    headStyles: {
      fillColor: [26, 26, 46],
      textColor: [245, 185, 19],
      fontStyle: 'bold',
      halign: 'center'
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 55, halign: 'left' },
      2: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 28, halign: 'center' },
      5: { cellWidth: 28, halign: 'right' },
      6: { cellWidth: 30, halign: 'right', fontStyle: 'bold' },
      7: { cellWidth: 20, halign: 'center' },
      8: { cellWidth: 50, halign: 'left', fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const row = data.row.raw as any[];
        if (Array.isArray(row) && row.length > 8) {
          const decision = row[8];
          if (data.column.index === 6) {
            const rawProfitText = String(row[6] || '');
            if (rawProfitText.includes('-')) {
              data.cell.styles.textColor = [220, 38, 38];
            } else {
              data.cell.styles.textColor = [22, 163, 74];
            }
          }
          if (data.column.index === 8) {
            if (typeof decision === 'string') {
              if (decision.includes('VALE A PENA')) {
                data.cell.styles.textColor = [22, 163, 74];
              } else if (decision.includes('SALVA-MARGEM')) {
                data.cell.styles.textColor = [217, 119, 6];
              } else if (decision.includes('POTENCIAL')) {
                data.cell.styles.textColor = [37, 99, 235];
              } else if (decision.includes('TIRAR')) {
                data.cell.styles.textColor = [220, 38, 38];
              }
            }
          }
        }
      }
    },
    margin: { left: 14, right: 14, bottom: 16 }
  });

  applyFooters(doc);
  doc.save(sanitizeFileName(storeName, `Ranking_Vendas_Lucro_${monthLabel.replace(/\s+/g, '_')}`));
};
