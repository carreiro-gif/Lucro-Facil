import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { MeasureUnit, Ingredient } from '../types';
import { Trash2, Plus, Edit2, Search, HelpCircle, X, Beef, Info, FileText, ChevronDown, ChevronUp, Zap, ClipboardPaste, CheckCircle2, AlertTriangle, Camera, Link2 } from 'lucide-react';
import { formatPercent, formatMoney } from '../constants';
import { ExportReportButton } from '../components/ExportReportButton';
import { exportIngredientsReport } from '../utils/pdfExport';
import { parseImportText, normalizeName, parseBrazilianNumber } from '../utils/importParser';
import {
  IngredientPreviewRow,
  MAX_IMPORT_LINES,
  buildIngredientPreviewRows,
  ingredientRowProblem,
  ingredientRowsToSave,
  markIngredientDuplicates,
  removeIngredientRow,
  updateIngredientRow,
} from '../utils/importPreviewIngredients';
import { ImagePicker } from '../components/ImagePicker';
import { spreadsheetFileToText } from '../utils/spreadsheetText';
import { compressImageFile, validateImageValue } from '../utils/imageLite';

const Ingredients: React.FC = () => {
  const { 
    ingredients, 
    ingredientCategories, 
    addIngredient, 
    updateIngredient, 
    deleteIngredient, 
    getIngredientRealCost,
    reorderIngredientCategory,
    storeInfo
  } = useApp();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [showHelp, setShowHelp] = useState(false);

  // Cadastro rápido (uma linha, sem abrir o formulário completo)
  const [quick, setQuick] = useState({ name: '', priceText: '', quantityText: '', unit: MeasureUnit.UN, categoryId: '' });
  const [quickError, setQuickError] = useState('');
  const [quickSuccess, setQuickSuccess] = useState('');
  const [quickDuplicateName, setQuickDuplicateName] = useState<string | null>(null);
  const quickNameRef = useRef<HTMLInputElement>(null);

  // Importação por texto colado, sempre com prévia editável antes de salvar
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importRows, setImportRows] = useState<IngredientPreviewRow[]>([]);
  const [importMessage, setImportMessage] = useState('');

  // Atalhos de foto no topo: enviar do aparelho ou colar link,
  // abrindo o cadastro de novo insumo já com a foto escolhida.
  const topPhotoRef = useRef<HTMLInputElement>(null);
  const [showTopPhotoLink, setShowTopPhotoLink] = useState(false);
  const [topPhotoLink, setTopPhotoLink] = useState('');
  const [topPhotoError, setTopPhotoError] = useState('');
  const [topPhotoBusy, setTopPhotoBusy] = useState(false);

  // Initial form state to ensure all fields are controlled, including the categoryId
  const [formData, setFormData] = useState<Partial<Ingredient>>({
    name: '',
    unit: MeasureUnit.UN,
    price: 0,
    packageQuantity: 1,
    lossPercent: 0,
    isSubRecipe: false,
    ingredients: [],
    categoryId: ''
  });

  // CLEANUP & LOCK: Protect against black screen and scroll locking
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };

    if (isModalOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleEsc);
    } else {
      document.body.style.overflow = 'unset';
    }

    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isModalOpen]);

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingId(null);
    setFormData({ 
      name: '', 
      unit: MeasureUnit.UN, 
      price: 0, 
      packageQuantity: 1, 
      lossPercent: 0, 
      isSubRecipe: false, 
      ingredients: [], 
      categoryId: '' 
    });
  };

  const addIngredientToSubRecipe = (ingId: string) => {
    setFormData(prev => ({
      ...prev,
      ingredients: [...(prev.ingredients || []), { ingredientId: ingId, quantity: 1 }]
    }));
  };

  const updateSubRecipeItemQty = (idx: number, qty: number) => {
    setFormData(prev => {
      const newIngs = [...(prev.ingredients || [])];
      newIngs[idx].quantity = qty;
      return { ...prev, ingredients: newIngs };
    });
  };

  const removeSubRecipeItem = (idx: number) => {
    setFormData(prev => {
      const newIngs = [...(prev.ingredients || [])];
      newIngs.splice(idx, 1);
      return { ...prev, ingredients: newIngs };
    });
  };

  const getSubRecipeBasePrice = () => {
    if (!formData.isSubRecipe || !formData.ingredients) return Number(formData.price) || 0;
    return formData.ingredients.reduce((total, item) => {
       const subIng = ingredients.find(i => i.id === item.ingredientId);
       if (!subIng) return total;
       return total + (getIngredientRealCost(subIng) * item.quantity);
    }, 0);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const photoCheck = validateImageValue(formData.photoUrl);
    if (!photoCheck.ok) { window.alert(photoCheck.message); return; }
    const payload = {
      name: formData.name || '',
      unit: (formData.unit as MeasureUnit) || MeasureUnit.UN,
      price: formData.isSubRecipe ? getSubRecipeBasePrice() : (Number(formData.price) || 0),
      packageQuantity: Number(formData.packageQuantity) || 1,
      lossPercent: Number(formData.lossPercent) || 0,
      isSubRecipe: formData.isSubRecipe || false,
      ingredients: formData.ingredients || [],
      categoryId: formData.categoryId || undefined,
      photoUrl: formData.photoUrl?.trim() || undefined
    };

    if (editingId) {
      updateIngredient(editingId, payload);
    } else {
      // Avisa antes de duplicar um insumo com o mesmo nome; quem decide é o usuário.
      if (isDuplicateName(payload.name) && !window.confirm(`Já existe um insumo chamado "${payload.name}". Quer cadastrar outro com o mesmo nome mesmo assim?`)) {
        return;
      }
      addIngredient({
        id: newIngredientId(),
        ...payload
      });
    }
    closeModal();
  };

  const newIngredientId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

  const isDuplicateName = (name: string, excludeId?: string) => {
    const key = normalizeName(name);
    return !!key && (ingredients || []).some(i => i.id !== excludeId && normalizeName(i.name) === key);
  };

  const openNewIngredient = (prefillName = '', prefillPhotoUrl = '') => {
    setEditingId(null);
    setFormData({
      name: prefillName,
      unit: MeasureUnit.UN,
      price: 0,
      packageQuantity: 1,
      lossPercent: 0,
      isSubRecipe: false,
      ingredients: [],
      categoryId: '',
      photoUrl: prefillPhotoUrl
    });
    setIsModalOpen(true);
  };

  const handleTopPhotoFile = async (file?: File | null) => {
    if (!file) return;
    setTopPhotoBusy(true); setTopPhotoError('');
    try {
      const dataUrl = await compressImageFile(file);
      openNewIngredient('', dataUrl);
    } catch (e) {
      setTopPhotoError(e instanceof Error ? e.message : 'Não consegui usar essa foto. Cole um link da imagem.');
    } finally {
      setTopPhotoBusy(false);
      if (topPhotoRef.current) topPhotoRef.current.value = '';
    }
  };

  const handleTopPhotoLink = () => {
    const link = topPhotoLink.trim();
    const check = validateImageValue(link);
    if (!link || !check.ok) {
      setTopPhotoError(check.message || 'Cole o link completo da imagem, começando com https://');
      return;
    }
    setTopPhotoError(''); setShowTopPhotoLink(false); setTopPhotoLink('');
    openNewIngredient('', link);
  };

  // Cadastro rápido: nome + preço do pacote + quantidade + unidade.
  // Perda começa em 0 e pode ser ajustada depois em Editar (mesmo salvamento atual).
  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setQuickSuccess('');
    const name = quick.name.trim();
    const price = parseBrazilianNumber(quick.priceText);
    const quantity = parseBrazilianNumber(quick.quantityText);
    if (!name) { setQuickError('Escreva o nome do insumo. Ex.: Queijo mussarela'); return; }
    if (price === null || price <= 0) { setQuickError('Informe o preço que você pagou no pacote. Ex.: 24,90'); return; }
    if (quantity === null || quantity <= 0) { setQuickError('Informe quanto vem no pacote. Ex.: 500 (se for 500 g)'); return; }

    if (isDuplicateName(name) && quickDuplicateName !== normalizeName(name)) {
      setQuickError('');
      setQuickDuplicateName(normalizeName(name));
      return;
    }

    addIngredient({
      id: newIngredientId(),
      name,
      unit: quick.unit,
      price,
      packageQuantity: quantity,
      lossPercent: 0,
      isSubRecipe: false,
      ingredients: [],
      categoryId: quick.categoryId || undefined
    });
    setQuickError('');
    setQuickDuplicateName(null);
    setQuickSuccess(`"${name}" cadastrado! Pode cadastrar o próximo aqui embaixo.`);
    // Mantém unidade/categoria para cadastrar vários seguidos; volta o foco ao nome.
    setQuick(prev => ({ ...prev, name: '', priceText: '', quantityText: '' }));
    quickNameRef.current?.focus();
  };

  // Importação por texto: monta a prévia, nada é salvo nesta etapa.
  const handleBuildImportPreview = () => {
    const lines = importText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (lines.length === 0) {
      setImportMessage('Cole pelo menos uma linha. Ex.: Queijo mussarela 500g R$ 24,90');
      setImportRows([]);
      return;
    }
    const limited = lines.slice(0, MAX_IMPORT_LINES);
    const existingNames = (ingredients || []).map(i => i.name);
    const rows = buildIngredientPreviewRows(parseImportText(limited.join('\n'), existingNames));
    setImportRows(rows);
    const duplicates = rows.filter(r => r.duplicate).length;
    setImportMessage(
      `Prévia montada com ${rows.length} ${rows.length === 1 ? 'linha' : 'linhas'}. Confira e corrija o que precisar — nada foi salvo ainda.` +
      (duplicates > 0 ? ` ${duplicates} já ${duplicates === 1 ? 'existe' : 'existem'} no cadastro e ${duplicates === 1 ? 'veio desmarcada' : 'vieram desmarcadas'} para não duplicar.` : '') +
      (lines.length > MAX_IMPORT_LINES ? ` Só as primeiras ${MAX_IMPORT_LINES} linhas entraram; cole o resto depois.` : '')
    );
  };

  const handleImportRowChange = (id: string, patch: Partial<IngredientPreviewRow>) => {
    setImportRows(prev => markIngredientDuplicates(
      updateIngredientRow(prev, id, patch),
      (ingredients || []).map(i => i.name)
    ));
  };

  // Salvamento da importação: só com este clique, só linhas marcadas e válidas,
  // pelo mesmo addIngredient do cadastro manual.
  const handleSaveImport = () => {
    const toSave = ingredientRowsToSave(importRows);
    if (toSave.length === 0) return;
    const savedRowIds = new Set<string>();
    const savedNames: string[] = [];
    for (const item of toSave) {
      try {
        addIngredient({
          id: newIngredientId(),
          name: item.name,
          unit: item.unit,
          price: item.price,
          packageQuantity: item.packageQuantity,
          lossPercent: 0,
          isSubRecipe: false,
          ingredients: [],
          categoryId: item.categoryId
        });
        savedRowIds.add(item.rowId);
        savedNames.push(item.name);
      } catch {
        // Linha que falhar fica na prévia para nova tentativa.
      }
    }
    const remaining = markIngredientDuplicates(
      importRows.filter(r => !savedRowIds.has(r.id)),
      [...(ingredients || []).map(i => i.name), ...savedNames]
    );
    setImportRows(remaining);
    if (remaining.length === 0) setImportText('');
    setImportMessage(
      savedRowIds.size > 0
        ? `${savedRowIds.size} ${savedRowIds.size === 1 ? 'insumo salvo' : 'insumos salvos'} no cadastro.` +
          (remaining.length > 0 ? ` ${remaining.length} ${remaining.length === 1 ? 'linha ficou' : 'linhas ficaram'} na prévia para você conferir.` : '')
        : 'Não consegui salvar agora. As linhas continuam na prévia, tente de novo.'
    );
  };

  const handleEdit = (ing: Ingredient) => {
    setFormData({ 
      ...ing, 
      ingredients: ing.ingredients || [], 
      isSubRecipe: ing.isSubRecipe || false,
      categoryId: ing.categoryId || '' 
    });
    setEditingId(ing.id);
    setIsModalOpen(true);
  };

  // Busca sem acento e sem diferenciar maiúsculas: "pao" encontra "Pão".
  // Também encontra pelo nome da categoria (ex.: buscar "carnes").
  const filteredIngredients = (ingredients || []).filter(i => {
    const term = normalizeName(searchTerm);
    const categoryName = (ingredientCategories || []).find(c => c.id === i.categoryId)?.name || '';
    const matchesSearch = !term || normalizeName(i.name).includes(term) || normalizeName(categoryName).includes(term);
    if (!matchesSearch) return false;

    if (selectedCategoryFilter === 'all') return true;
    if (selectedCategoryFilter === 'none') return !i.categoryId;
    return i.categoryId === selectedCategoryFilter;
  });

  // Keep exact user category sorting order
  const sortedCategories = ingredientCategories || [];

  interface GroupedIngredients {
    id: string;
    name: string;
    colorClass: string;
    items: typeof ingredients;
  }

  const ingredientGroups: GroupedIngredients[] = [];

  // 1. Populate items matching categories
  sortedCategories.forEach((cat, index) => {
    const catItems = filteredIngredients
      .filter(i => i.categoryId === cat.id)
      .sort((a, b) => a.name.localeCompare(b.name));

    if (catItems.length > 0) {
      const colors = [
        'bg-purple-600',
        'bg-teal-600',
        'bg-rose-500',
        'bg-blue-600',
        'bg-emerald-600',
        'bg-sky-500',
        'bg-pink-600',
        'bg-indigo-600',
        'bg-cyan-600',
        'bg-violet-600',
        'bg-orange-500',
        'bg-fuchsia-600',
        'bg-lime-600',
        'bg-amber-600'
      ];
      const colorClass = colors[index % colors.length];
      
      ingredientGroups.push({
        id: cat.id,
        name: cat.name,
        colorClass,
        items: catItems
      });
    }
  });

  // 2. Populate uncategorized items at the bottom of the list
  const uncategorizedItems = filteredIngredients
    .filter(i => !i.categoryId)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (uncategorizedItems.length > 0) {
    ingredientGroups.push({
      id: 'none',
      name: 'Sem Categoria de Insumo',
      colorClass: 'bg-amber-400',
      items: uncategorizedItems
    });
  }

  // Local calculation helpers to avoid complex inline logic
  const getRealQty = () => {
    const qty = Number(formData.packageQuantity) || 0;
    const loss = Number(formData.lossPercent) || 0;
    return qty * (1 - (loss / 100));
  };

  const getSimulatedUnitCost = () => {
    const price = formData.isSubRecipe ? getSubRecipeBasePrice() : (Number(formData.price) || 0);
    const realQty = getRealQty();
    return realQty > 0 ? price / realQty : 0;
  };

  return (
    <div className="w-full animate-fade-in pb-20 space-y-6">
      
      {/* Header Page */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
           <div className="flex items-center gap-2">
            <h2 className="text-3xl font-bold text-gray-900 uppercase tracking-wide">Insumos / Sub-receitas</h2>
            <button 
                onClick={() => setShowHelp(!showHelp)} 
                className="text-gray-400 hover:text-brand-red transition-colors"
                title="Ajuda: como cadastrar insumos e sub-receitas"
            >
                <HelpCircle size={20} />
            </button>
            <span className="relative group inline-flex">
              <button
                  onClick={() => topPhotoRef.current?.click()}
                  disabled={topPhotoBusy}
                  className="bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white p-2.5 rounded-xl transition shadow-sm cursor-pointer"
                  aria-label="Enviar foto do insumo"
              >
                  <Camera size={18} />
              </button>
              <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-2 z-30 w-56 rounded-xl bg-slate-900 text-white text-xs font-semibold leading-relaxed px-3 py-2 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
                Enviar foto: escolha a foto do insumo no seu aparelho. O cadastro abre já com ela, reduzida para não pesar.
              </span>
            </span>
            <span className="relative group inline-flex">
              <button
                  onClick={() => { setShowTopPhotoLink(prev => !prev); setTopPhotoError(''); }}
                  className="bg-violet-600 hover:bg-violet-700 text-white p-2.5 rounded-xl transition shadow-sm cursor-pointer"
                  aria-label="Colar link da foto do insumo"
              >
                  <Link2 size={18} />
              </button>
              <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-full mt-2 z-30 w-56 rounded-xl bg-slate-900 text-white text-xs font-semibold leading-relaxed px-3 py-2 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
                Colar link: cole o endereço de uma foto da internet. O cadastro abre já com ela e não ocupa espaço.
              </span>
            </span>
            <input ref={topPhotoRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleTopPhotoFile(e.target.files?.[0])} />
           </div>
           <p className="text-gray-500 text-sm">Gerencie matérias-primas, sub-receitas, classificações por categoria e custos reais.</p>
        </div>
        
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
            <button title="Colar uma lista de insumos (um por linha) e cadastrar vários de uma vez, conferindo antes de salvar"
                onClick={() => setShowImport(prev => !prev)}
                className="bg-white hover:bg-gray-50 border border-gray-300 text-gray-800 px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 font-bold transition shadow-sm uppercase text-xs tracking-wide w-full sm:w-auto shrink-0"
            >
                <ClipboardPaste size={18} /> Importar por texto
            </button>

            <ExportReportButton
              onExportPDF={() => {
                exportIngredientsReport({
                  storeName: storeInfo?.name || 'Minha Loja',
                  ingredients: ingredients || [],
                  ingredientCategories: ingredientCategories || [],
                  getIngredientRealCost
                });
              }}
            />

            <button title="Cadastrar um novo insumo (ingrediente) da loja, com todas as opções (perda, sub-receita...)"
                onClick={() => openNewIngredient()}
                className="bg-brand-red hover:bg-red-700 text-white px-6 py-2.5 rounded-xl flex items-center justify-center gap-2 font-bold transition shadow-lg shadow-red-900/20 uppercase text-xs tracking-wide w-full sm:w-auto shrink-0"
            >
                <Plus size={18} /> Novo Insumo
            </button>
        </div>
      </div>

      {(showTopPhotoLink || topPhotoError) && (
        <div className="bg-white border border-violet-200 rounded-2xl p-3 sm:p-4 shadow-sm space-y-2">
          {showTopPhotoLink && (
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                autoFocus
                value={topPhotoLink}
                onChange={(e) => setTopPhotoLink(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleTopPhotoLink(); } }}
                placeholder="Cole aqui o link da foto do insumo (https://...)"
                title="Endereço de uma imagem já publicada na internet. Link não ocupa espaço no banco de dados."
                className="flex-1 bg-gray-50 border border-gray-300 text-gray-900 rounded-xl px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-500"
              />
              <button
                onClick={handleTopPhotoLink}
                title="Abrir o cadastro de novo insumo já com esta foto"
                className="bg-violet-600 hover:bg-violet-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wide transition cursor-pointer"
              >
                Usar esta foto
              </button>
            </div>
          )}
          {topPhotoError && <p className="text-xs font-semibold text-red-600">{topPhotoError}</p>}
        </div>
      )}

      {/* Busca grande e visível no topo */}
      <div className="bg-white border border-gray-200 rounded-2xl p-3 sm:p-4 shadow-sm">
        <label htmlFor="ingredient-search" className="text-[10px] font-black uppercase tracking-widest text-gray-500 block mb-2">
          Buscar insumo
        </label>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={22} />
          <input
            id="ingredient-search"
            type="text"
            placeholder="Digite o nome do insumo... ex.: queijo, bacon, pão"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-2xl pl-12 pr-12 py-3.5 text-base font-semibold focus:ring-4 focus:ring-brand-red/10 focus:border-brand-red outline-none placeholder:font-normal placeholder:text-gray-400"
          />
          {searchTerm && (
            <button
              title="Limpar a busca e mostrar todos os insumos de novo"
              onClick={() => setSearchTerm('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 bg-gray-200/70 hover:bg-gray-200 rounded-full p-1.5 transition"
              aria-label="Limpar busca"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <p className="text-xs text-gray-500 mt-2">
          {searchTerm.trim()
            ? <>Mostrando <strong>{filteredIngredients.length}</strong> de {(ingredients || []).length} insumos para “{searchTerm.trim()}”. Não precisa digitar acento.</>
            : <>{(ingredients || []).length} {(ingredients || []).length === 1 ? 'insumo cadastrado' : 'insumos cadastrados'}. Estes insumos alimentam a ficha técnica do Cardápio e o CMV automaticamente.</>}
        </p>
      </div>

      {/* Cadastro rápido: o essencial em uma linha, sem abrir o formulário completo */}
      <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-2 mb-1">
          <span className="bg-brand-red/10 text-brand-red p-1.5 rounded-lg"><Zap size={16} /></span>
          <h3 className="font-black text-sm uppercase tracking-wide text-gray-900">Cadastro rápido</h3>
        </div>
        <p className="text-xs text-gray-500 mb-3">
          Para cadastrar vários seguidos: nome, preço do pacote e quanto vem no pacote. Ex.: Queijo mussarela — R$ 24,90 — 500 g.
          Perda e sub-receita você ajusta depois em Editar, se precisar.
        </p>
        <form onSubmit={handleQuickAdd} className="grid grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto] gap-2">
          <input
            ref={quickNameRef}
            type="text"
            placeholder="Nome do insumo"
            value={quick.name}
            onChange={(e) => { setQuick(prev => ({ ...prev, name: e.target.value })); setQuickDuplicateName(null); }}
            className="col-span-2 lg:col-span-1 bg-gray-50 border border-gray-300 text-gray-900 rounded-xl px-3 py-2.5 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none"
            aria-label="Nome do insumo"
          />
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">R$</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Preço pacote"
              value={quick.priceText}
              onChange={(e) => setQuick(prev => ({ ...prev, priceText: e.target.value }))}
              className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-xl pl-9 pr-3 py-2.5 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none"
              aria-label="Preço do pacote em reais"
            />
          </div>
          <input
            type="text"
            inputMode="decimal"
            placeholder="Qtd. no pacote"
            value={quick.quantityText}
            onChange={(e) => setQuick(prev => ({ ...prev, quantityText: e.target.value }))}
            className="bg-gray-50 border border-gray-300 text-gray-900 rounded-xl px-3 py-2.5 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none"
            aria-label="Quantidade que vem no pacote"
          />
          <select
            value={quick.unit}
            onChange={(e) => setQuick(prev => ({ ...prev, unit: e.target.value as MeasureUnit }))}
            className="bg-gray-50 border border-gray-300 text-gray-900 rounded-xl px-3 py-2.5 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none cursor-pointer"
            aria-label="Unidade de medida"
            title="Como você mede este insumo: unidade, gramas ou mililitros"
          >
            <option value={MeasureUnit.UN}>Unidade (UN)</option>
            <option value={MeasureUnit.G}>Gramas (G)</option>
            <option value={MeasureUnit.ML}>Mililitros (ML)</option>
          </select>
          <select
            value={quick.categoryId}
            onChange={(e) => setQuick(prev => ({ ...prev, categoryId: e.target.value }))}
            className="bg-gray-50 border border-gray-300 text-gray-900 rounded-xl px-3 py-2.5 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none cursor-pointer"
            aria-label="Categoria do insumo (opcional)"
            title="Categoria para organizar a lista (opcional, pode deixar sem categoria)"
          >
            <option value="">Sem categoria</option>
            {(ingredientCategories || []).map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
          <button
            type="submit"
            title={quickDuplicateName ? 'Você foi avisado que já existe um insumo com este nome: clique para cadastrar outro mesmo assim' : 'Salvar este insumo e já deixar o campo pronto para o próximo'}
            className={`col-span-2 lg:col-span-1 px-5 py-2.5 rounded-xl text-white font-bold text-xs uppercase tracking-wide transition shadow-md flex items-center justify-center gap-2 ${quickDuplicateName ? 'bg-amber-500 hover:bg-amber-600' : 'bg-brand-red hover:bg-red-700'}`}
          >
            <Plus size={16} /> {quickDuplicateName ? 'Adicionar mesmo assim' : 'Adicionar'}
          </button>
        </form>
        {quickDuplicateName && (
          <p className="mt-3 flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold rounded-xl px-3 py-2.5">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            Já existe um insumo chamado “{quick.name.trim()}” no cadastro. Se for o mesmo produto, use a busca acima e edite o preço dele.
            Se for outro produto com o mesmo nome, clique em “Adicionar mesmo assim”.
          </p>
        )}
        {quickError && (
          <p className="mt-3 bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-xl px-3 py-2.5">{quickError}</p>
        )}
        {quickSuccess && (
          <p className="mt-3 flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl px-3 py-2.5">
            <CheckCircle2 size={15} className="shrink-0" /> {quickSuccess}
          </p>
        )}
      </div>

      {/* Importação por texto colado, com prévia editável e confirmação expressa */}
      {showImport && (
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-black text-sm uppercase tracking-wide text-gray-900 flex items-center gap-2">
                <ClipboardPaste size={16} className="text-brand-red" /> Importar insumos por texto
              </h3>
              <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                <strong>1.</strong> Cole a lista, um insumo por linha, com quantidade e preço. <strong>2.</strong> Confira a prévia e corrija o que precisar.
                <strong> 3.</strong> Só salva quando você clicar em salvar. Quem já existe no cadastro vem desmarcado para não duplicar.
              </p>
            </div>
            <button title="Fechar a importação sem salvar nada da prévia" onClick={() => setShowImport(false)} className="text-gray-400 hover:text-gray-700 p-1 shrink-0" aria-label="Fechar importação">
              <X size={18} />
            </button>
          </div>

          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={5}
            placeholder={'Cole aqui, um por linha. Ex.:\nQueijo mussarela 500g R$ 24,90\nCarne bovina 5 kg R$ 189,50\nPão de hambúrguer 12 un R$ 18,00'}
            className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-2xl p-4 text-sm font-mono focus:ring-4 focus:ring-brand-red/10 focus:border-brand-red outline-none placeholder:text-gray-400"
            aria-label="Lista de insumos para importar, um por linha"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              title="Ler o texto colado e montar a prévia para você conferir. Nada é salvo neste passo"
              onClick={handleBuildImportPreview}
              className="bg-gray-900 hover:bg-black text-white px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wide transition"
            >
              Montar prévia
            </button>
            <label title="Escolher planilha .xlsx, .xls ou .csv. Ela vira texto na caixa acima para você montar a prévia e conferir antes de salvar" className="bg-white border border-gray-300 hover:bg-gray-50 text-gray-800 px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wide transition cursor-pointer">
              Ou enviar planilha
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value=''; if (!f) return; try { setImportText(await spreadsheetFileToText(f)); setImportMessage('Planilha lida! Confira o texto e clique em Montar prévia. Nada foi salvo ainda.'); } catch (err:any) { setImportMessage(err?.message || 'Não consegui ler essa planilha.'); } }} />
            </label>
            {importRows.length > 0 && (
              <button
                title="Descartar a prévia atual sem salvar nada"
                onClick={() => { setImportRows([]); setImportMessage('Prévia descartada. Nada foi salvo.'); }}
                className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wide transition"
              >
                Descartar prévia
              </button>
            )}
          </div>

          {importMessage && (
            <p className="bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold rounded-xl px-3 py-2.5">{importMessage}</p>
          )}

          {importRows.length > 0 && (
            <>
              <div className="overflow-x-auto border border-gray-200 rounded-2xl">
                <table className="w-full text-left min-w-[760px]">
                  <thead className="bg-gray-50 text-gray-500 text-[10px] uppercase font-bold tracking-wider border-b border-gray-200">
                    <tr>
                      <th className="px-3 py-3 text-center w-14">Salvar?</th>
                      <th className="px-3 py-3">Nome</th>
                      <th className="px-3 py-3 w-32">Preço pacote (R$)</th>
                      <th className="px-3 py-3 w-28">Qtd. pacote</th>
                      <th className="px-3 py-3 w-32">Unidade</th>
                      <th className="px-3 py-3 w-40">Categoria</th>
                      <th className="px-3 py-3 w-44">Situação</th>
                      <th className="px-3 py-3 w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm">
                    {importRows.map(row => {
                      const problem = ingredientRowProblem(row);
                      return (
                        <tr key={row.id} className={row.include ? '' : 'opacity-55'}>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={row.include}
                              onChange={(e) => handleImportRowChange(row.id, { include: e.target.checked })}
                              className="w-5 h-5 accent-red-600 cursor-pointer"
                              aria-label={`Salvar ${row.name || 'esta linha'}`}
                              title={row.duplicate ? 'Este nome já existe no cadastro: marque só se quiser cadastrar outro mesmo assim' : 'Marque para salvar esta linha; desmarque para deixar de fora'}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) => handleImportRowChange(row.id, { name: e.target.value })}
                              className="w-full bg-gray-50 border border-gray-200 text-gray-900 rounded-lg px-2.5 py-2 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none"
                              aria-label="Nome do insumo"
                            />
                            {row.unitHint && <span className="block text-[10px] text-amber-600 font-semibold mt-1">{row.unitHint}</span>}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="0,00"
                              value={row.priceText}
                              onChange={(e) => handleImportRowChange(row.id, { priceText: e.target.value })}
                              className="w-full bg-gray-50 border border-gray-200 text-gray-900 rounded-lg px-2.5 py-2 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none"
                              aria-label="Preço do pacote"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.quantityText}
                              onChange={(e) => handleImportRowChange(row.id, { quantityText: e.target.value })}
                              className="w-full bg-gray-50 border border-gray-200 text-gray-900 rounded-lg px-2.5 py-2 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none"
                              aria-label="Quantidade do pacote"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={row.unit}
                              onChange={(e) => handleImportRowChange(row.id, { unit: e.target.value as MeasureUnit })}
                              className="w-full bg-gray-50 border border-gray-200 text-gray-900 rounded-lg px-2.5 py-2 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none cursor-pointer"
                              aria-label="Unidade de medida"
                              title="Confira a unidade: é assim que o insumo entra na ficha técnica"
                            >
                              <option value={MeasureUnit.UN}>Unidade (UN)</option>
                              <option value={MeasureUnit.G}>Gramas (G)</option>
                              <option value={MeasureUnit.ML}>Mililitros (ML)</option>
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={row.categoryId}
                              onChange={(e) => handleImportRowChange(row.id, { categoryId: e.target.value })}
                              className="w-full bg-gray-50 border border-gray-200 text-gray-900 rounded-lg px-2.5 py-2 text-sm font-semibold focus:ring-2 focus:ring-brand-red outline-none cursor-pointer"
                              aria-label="Categoria do insumo (opcional)"
                              title="Categoria para organizar a lista (opcional)"
                            >
                              <option value="">Sem categoria</option>
                              {(ingredientCategories || []).map(cat => (
                                <option key={cat.id} value={cat.id}>{cat.name}</option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            {problem ? (
                              <span className="inline-flex items-center gap-1 bg-red-50 text-red-700 border border-red-200 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide">
                                <AlertTriangle size={11} /> {problem}
                              </span>
                            ) : row.duplicate ? (
                              <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide" title="Já existe insumo com este nome. Desmarcado para não duplicar; marque só se for outro produto">
                                <AlertTriangle size={11} /> Já existe
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide">
                                <CheckCircle2 size={11} /> Pronto
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-center">
                            <button
                              title="Tirar esta linha da prévia (não salva nem exclui nada do cadastro)"
                              onClick={() => setImportRows(prev => markIngredientDuplicates(removeIngredientRow(prev, row.id), (ingredients || []).map(i => i.name)))}
                              className="text-gray-300 hover:text-red-500 transition p-1"
                              aria-label="Remover linha da prévia"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  title="Salvar no cadastro somente as linhas marcadas e prontas da prévia. Linhas com problema ou desmarcadas ficam aqui para você corrigir"
                  onClick={handleSaveImport}
                  disabled={ingredientRowsToSave(importRows).length === 0}
                  className="bg-brand-red hover:bg-red-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-6 py-3 rounded-xl font-bold text-xs uppercase tracking-wide transition shadow-md"
                >
                  Salvar {ingredientRowsToSave(importRows).length} {ingredientRowsToSave(importRows).length === 1 ? 'insumo' : 'insumos'} da prévia
                </button>
                <p className="text-xs text-gray-500">
                  Só entram as linhas marcadas e sem problema. Depois de salvar, eles já valem para a ficha técnica e o CMV, igual ao cadastro manual.
                </p>
              </div>
            </>
          )}
        </div>
      )}

      {showHelp && (
        <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl relative animate-fade-in shadow-sm">
            <button title="Fechar esta explicação" onClick={() => setShowHelp(false)} className="absolute top-2 right-2 text-blue-400 hover:text-blue-300"><X size={16}/></button>
            <h4 className="font-bold text-blue-700 mb-2 flex items-center gap-2 text-sm uppercase tracking-wider">
                <Info size={16}/> Gestão de Insumos & Categorias
            </h4>
            <p className="text-xs text-blue-800 leading-relaxed space-y-1">
              <span>• <strong>Jeito rápido:</strong> use a busca grande no topo para achar um insumo, o <strong>Cadastro rápido</strong> para cadastrar um por vez sem abrir formulário, ou <strong>Importar por texto</strong> para colar a lista inteira e conferir na prévia antes de salvar.</span><br />
              <span>• Tudo que você cadastra aqui alimenta a <strong>ficha técnica do Cardápio e o CMV</strong> automaticamente — é o mesmo cadastro, sem nada separado.</span><br />
              <span>• Cadastre os ingredientes com perdas estimadas para ter o custo de rendimento real de cada item aplicados na Ficha Técnica.</span><br />
              <span>• Utilize a classificação por <strong>Categorias de Insumos</strong> para organizar melhor o seu estoque e visualizar quais itens compõem cada conjunto.</span><br />
              <span>• <strong>Migração facilitada</strong>: Use a aba <strong className="text-amber-600">"Sem Categoria"</strong> no filtro horizontal para listar rapidamente itens sem categoria e editá-los um a um para adicionar sua respectiva classificação sem afetar o CMV dos lanches!</span>
            </p>
        </div>
      )}

      {/* Horizontal Category Tab Filter */}
      <div className="flex flex-wrap gap-2 pb-2">
         <button title="Mostrar todos os insumos cadastrados" 
             onClick={() => setSelectedCategoryFilter('all')}
             className={`px-4 py-2 rounded-xl text-[10px] font-black transition-all uppercase tracking-wider ${selectedCategoryFilter === 'all' ? 'bg-brand-red text-white shadow-md shadow-red-900/20' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}
         >
             Todos ({ (ingredients || []).length })
         </button>
         <button title="Mostrar só os insumos que estão sem categoria" 
             onClick={() => setSelectedCategoryFilter('none')}
             className={`px-4 py-2 rounded-xl text-[10px] font-black transition-all uppercase tracking-wider border ${selectedCategoryFilter === 'none' ? 'bg-amber-500 text-white border-transparent shadow-md shadow-amber-900/10' : 'bg-white text-amber-600 border-amber-200 hover:bg-amber-50'}`}
         >
             Sem Categoria ({ (ingredients || []).filter(i => !i.categoryId).length })
         </button>
         {(ingredientCategories || []).map(cat => {
             const count = (ingredients || []).filter(i => i.categoryId === cat.id).length;
             return (
                 <button title={`Mostrar só os insumos da categoria ${cat.name}`} 
                     key={cat.id}
                     onClick={() => setSelectedCategoryFilter(cat.id)}
                     className={`px-4 py-2 rounded-xl text-[10px] font-black transition-all uppercase tracking-wider ${selectedCategoryFilter === cat.id ? 'bg-purple-600 text-white shadow-md shadow-purple-900/20' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}
                 >
                     {cat.name} ({count})
                 </button>
             );
         })}
      </div>

      {/* Main Table */}
      <div className="md:hidden flex items-center gap-2 justify-center bg-brand-red/5 border border-brand-red/10 text-brand-red py-2 px-3 rounded-lg text-[11px] font-bold select-none shadow-sm mb-3">
        <span className="animate-bounce">↔</span>
        <span>DESLIZE A TABELA PARA OS LADOS PARA VER TODOS OS DADOS</span>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-lg">
        <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
                <thead className="bg-gray-50 text-gray-500 text-[10px] uppercase font-bold tracking-wider border-b border-gray-200">
                    <tr>
                        <th className="px-6 py-4 w-16 text-center">Item</th>
                        <th className="px-6 py-4">Insumo / Categoria</th>
                        <th className="px-6 py-4 text-center">Peso/Qtd</th>
                        <th className="px-6 py-4 text-center">Unidade</th>
                        <th className="px-6 py-4 text-right">Preço Pacote</th>
                        <th className="px-6 py-4 text-center">Perda</th>
                        <th className="px-6 py-4 text-right text-brand-red">Custo Real Un.</th>
                        <th className="px-6 py-4 text-center">Ações</th>
                    </tr>
                </thead>
                <tbody className="text-sm">
                    {ingredientGroups.map((group) => (
                        <React.Fragment key={group.id}>
                            {/* Category Header Row */}
                            <tr className="bg-gray-50/70 border-y border-gray-150">
                                <td colSpan={8} className="px-6 py-3">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2.5">
                                            <span className={`w-2.5 h-2.5 rounded-full ${group.colorClass} shadow-sm`} />
                                            <span className="font-extrabold text-xs uppercase tracking-wider text-gray-950">
                                                {group.name}
                                            </span>
                                            <span className="bg-gray-200/60 text-gray-600 px-2 py-0.5 rounded-full text-[9px] font-black border border-gray-300/10">
                                                {group.items.length} {group.items.length === 1 ? 'insumo' : 'insumos'}
                                            </span>
                                        </div>
                                        {group.id !== 'none' && (
                                            <div className="flex items-center gap-1.5 no-print">
                                                <button 
                                                    onClick={() => reorderIngredientCategory(group.id, 'up')}
                                                    className="bg-white hover:bg-gray-100 border border-gray-200 text-gray-500 hover:text-purple-600 p-1 rounded-lg transition shadow-sm"
                                                    title="Mover para cima"
                                                >
                                                    <ChevronUp size={14} />
                                                </button>
                                                <button 
                                                    onClick={() => reorderIngredientCategory(group.id, 'down')}
                                                    className="bg-white hover:bg-gray-100 border border-gray-200 text-gray-500 hover:text-purple-600 p-1 rounded-lg transition shadow-sm"
                                                    title="Mover para baixo"
                                                >
                                                    <ChevronDown size={14} />
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </td>
                            </tr>
                            {group.items.map((ing, idx) => (
                                <tr key={ing.id} className="hover:bg-gray-50 transition group border-b border-gray-105">
                                    <td className="px-6 py-4 text-gray-400 font-mono text-xs text-center">{idx + 1}</td>
                                    <td className="px-6 py-4">
                                        <span className="flex items-center gap-2.5">
                                          {ing.photoUrl && <img src={ing.photoUrl} alt={ing.name} referrerPolicy="no-referrer" loading="lazy" className="w-10 h-10 rounded-lg object-cover border border-gray-200 shrink-0" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                                          <span className="font-bold text-gray-950 uppercase text-xs block">{ing.name}</span>
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                            {ing.isSubRecipe && (
                                                <span 
                                                    className="bg-fuchsia-600 text-white px-2 py-0.5 rounded-md text-[8px] uppercase font-black tracking-wider shadow-sm border border-black/10 animate-pulse"
                                                    style={{ textShadow: '-1px -1px 0 #005, 1px -1px 0 #005, -1px 1px 0 #005, 1px 1px 0 #005' }}
                                                >
                                                    Sub-receita
                                                </span>
                                            )}
                                            {(() => {
                                                const cat = (ingredientCategories || []).find(c => c.id === ing.categoryId);
                                                if (cat) {
                                                    return (
                                                        <span 
                                                            className={`${group.colorClass} text-white px-2 py-0.5 rounded-md text-[8px] uppercase font-black tracking-wider shadow-sm border border-black/10`}
                                                            style={{ textShadow: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000' }}
                                                        >
                                                            {cat.name}
                                                        </span>
                                                    );
                                                } else {
                                                    return (
                                                        <span 
                                                            className="bg-amber-500 text-white px-2 py-0.5 rounded-md text-[8px] uppercase font-black tracking-wider shadow-sm border border-black/10"
                                                            style={{ textShadow: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000' }}
                                                        >
                                                            Sem Categoria
                                                        </span>
                                                    );
                                                }
                                            })()}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center text-gray-600 font-semibold text-xs">{ing.packageQuantity}</td>
                                    <td className="px-6 py-4 text-center">
                                        <span className="bg-gray-100 text-gray-500 px-2 py-0.5 rounded text-[10px] font-black border border-gray-200/35">
                                            {ing.unit}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4 text-right font-mono text-xs text-gray-900 font-semibold">{formatMoney(ing.price)}</td>
                                    <td className="px-6 py-4 text-center text-red-500 font-bold text-xs">
                                        {ing.lossPercent > 0 ? formatPercent(ing.lossPercent) : '-'}
                                    </td>
                                    <td className="px-6 py-4 text-right font-black text-gray-950 font-mono bg-gray-50/50">
                                        {formatMoney(getIngredientRealCost(ing))}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center gap-3">
                                            <button title="Editar os dados e o preço deste insumo" onClick={() => handleEdit(ing)} className="text-blue-500 hover:scale-110 transition shrink-0 p-1"><Edit2 size={15} /></button>
                                            <button title="Excluir este insumo do cadastro" 
                                              onClick={() => {
                                                if (window.confirm(`Tem certeza que deseja excluir o insumo "${ing.name}"? Isso pode impactar as fichas técnicas que o utilizam!`)) {
                                                  deleteIngredient(ing.id);
                                                }
                                              }} 
                                              className="text-gray-400 hover:text-red-500 hover:scale-110 transition shrink-0 p-1"
                                            >
                                              <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </React.Fragment>
                    ))}
                    {filteredIngredients.length === 0 && (
                        <tr>
                            <td colSpan={8} className="px-6 py-16 text-center">
                                <p className="text-gray-600 text-sm font-semibold">
                                    {searchTerm.trim()
                                      ? <>Nenhum insumo encontrado para “{searchTerm.trim()}”.</>
                                      : (ingredients || []).length === 0
                                        ? 'Nenhum insumo cadastrado ainda. Comece pelo Cadastro rápido aqui em cima — leva menos de um minuto por item.'
                                        : 'Nenhum insumo nesta categoria.'}
                                </p>
                                <div className="flex flex-wrap justify-center gap-2 mt-4">
                                    {searchTerm.trim() && (
                                      <>
                                        <button title="Limpar a busca e mostrar todos os insumos" onClick={() => setSearchTerm('')} className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wide transition">
                                          Limpar busca
                                        </button>
                                        <button title="Abrir o cadastro já com este nome preenchido" onClick={() => openNewIngredient(searchTerm.trim())} className="bg-brand-red hover:bg-red-700 text-white px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wide transition">
                                          Cadastrar “{searchTerm.trim()}”
                                        </button>
                                      </>
                                    )}
                                    {selectedCategoryFilter !== 'all' && (
                                      <button title="Mostrar insumos de todas as categorias" onClick={() => setSelectedCategoryFilter('all')} className="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wide transition">
                                        Ver todas as categorias
                                      </button>
                                    )}
                                </div>
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
      </div>

      {/* Editor Modal Padronizado */}
      {isModalOpen && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
          onClick={closeModal}
        >
           <div 
              className="bg-white border border-gray-200 w-[95%] md:w-full md:max-w-[1000px] max-h-[92vh] flex flex-col overflow-hidden rounded-2xl shadow-2xl animate-fade-in"
              onClick={(e) => e.stopPropagation()}
           >
              
              {/* Header Fixado */}
              <div className="sticky top-0 z-10 flex items-center justify-between p-5 bg-white border-b border-gray-200 shrink-0">
                 <h3 className="text-sm font-bold text-gray-900 uppercase flex items-center gap-3 tracking-wider">
                    <div className="bg-brand-red p-2 rounded-xl text-white shadow-lg shadow-red-900/20">
                      <Beef size={20} />
                    </div>
                    {editingId ? 'Editar Insumo / Preparo' : 'Novo Insumo / Preparo'}
                 </h3>
                 <button title="Fechar sem salvar o insumo" onClick={closeModal} className="text-gray-400 hover:text-gray-700 transition-colors p-1 rounded-lg" aria-label="Fechar">
                    <X size={20} />
                 </button>
              </div>

              {/* Corpo com Rolagem Interna */}
              <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-white">
                 <form id="ingredient-form" onSubmit={handleSubmit} className="space-y-6">
                    
                    <div className="space-y-4">
                       {/* Tipo de Insumo (Toggle) */}
                       <div className="flex items-center gap-4 bg-purple-50/50 p-4 rounded-2xl border border-purple-200/30">
                           <div className="flex-1">
                               <label className="text-[10px] font-black uppercase text-purple-900 tracking-wider">É uma Sub-receita / Preparo?</label>
                               <p className="text-[9px] text-purple-700 mt-1">Marque se este item é feito na sua cozinha (ex: Molhos ou Blends especiais) compostos de outros insumos.</p>
                           </div>
                           <label className="relative inline-flex items-center cursor-pointer shrink-0">
                               <input type="checkbox" className="sr-only peer" checked={formData.isSubRecipe} onChange={(e) => setFormData({...formData, isSubRecipe: e.target.checked, price: e.target.checked ? 0 : formData.price})} />
                               <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-purple-500"></div>
                           </label>
                       </div>

                       {/* Nome */}
                       <div>
                          <label className="text-[9px] text-gray-500 uppercase font-black tracking-widest mb-1.5 block">Nome Comercial / Descrição</label>
                          <input 
                            type="text" 
                            required
                            autoFocus
                            value={formData.name}
                            onChange={e => setFormData({...formData, name: e.target.value})}
                            className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-2xl p-4 text-base focus:ring-4 focus:ring-brand-red/10 focus:border-brand-red outline-none font-bold placeholder:opacity-25" 
                            placeholder={formData.isSubRecipe ? "Ex: Molho Especial Verde Chef" : "Ex: Hambúrguer de Frisa 120g"} 
                          />
                       </div>

                       <ImagePicker value={formData.photoUrl || ''} onChange={(v) => setFormData({ ...formData, photoUrl: v })} label="Foto do insumo (opcional)" />

                       {/* Categoria Selection Dropdown - dynamic with option fallback */}
                       <div>
                          <label className="text-[9px] text-gray-500 uppercase font-black tracking-widest mb-1.5 block">Categoria do Insumo (Organização & CMV)</label>
                          <div className="relative">
                            <select 
                                value={formData.categoryId || ''}
                                onChange={e => setFormData({...formData, categoryId: e.target.value})}
                                className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-2xl p-4 text-sm focus:ring-4 focus:ring-brand-red/10 focus:border-brand-red outline-none font-bold appearance-none cursor-pointer pr-10 uppercase"
                            >
                                <option value="">Sem Categoria (Unassigned)</option>
                                {(ingredientCategories || []).map(cat => (
                                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                                ))}
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none opacity-40 text-gray-900">
                               <ChevronDown size={14} />
                            </div>
                          </div>
                          <p className="text-[9px] text-gray-400 mt-1">Classifique este insumo na categoria correta para facilitar compras e manter seu custo estruturado.</p>
                       </div>

                       {/* Unidade e Preço */}
                       <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                             <label className="text-[9px] text-gray-500 uppercase font-black tracking-widest mb-1.5 block">Unidade de Medida</label>
                             <div className="relative">
                               <select 
                                   value={formData.unit}
                                   onChange={e => setFormData({...formData, unit: e.target.value as MeasureUnit})}
                                   className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-2xl p-4 text-sm focus:ring-4 focus:ring-brand-red/10 focus:border-brand-red outline-none font-bold appearance-none cursor-pointer pr-10"
                               >
                                   <option value={MeasureUnit.UN}>Unidade (UN)</option>
                                   <option value={MeasureUnit.G}>Gramas (G)</option>
                                   <option value={MeasureUnit.ML}>Mililitros (ML)</option>
                               </select>
                               <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none opacity-40 text-gray-900">
                                  <ChevronDown size={14} />
                               </div>
                             </div>
                          </div>
                          {!formData.isSubRecipe && (
                            <div>
                               <label className="text-[9px] text-gray-500 uppercase font-black tracking-widest mb-1.5 block">Preço de Compra</label>
                               <div className="relative">
                                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-gray-400 text-sm">R$</span>
                                  <input 
                                      type="number" 
                                      step="0.01"
                                      required={!formData.isSubRecipe}
                                      value={Number(((formData.price) || 0).toFixed(2))}
                                      onChange={e => setFormData({...formData, price: parseFloat(e.target.value) || 0})}
                                      className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-2xl py-4 pl-10 pr-4 text-sm focus:ring-4 focus:ring-brand-red/10 focus:border-brand-red outline-none font-bold font-mono"
                                  />
                               </div>
                            </div>
                          )}
                          {formData.isSubRecipe && (
                            <div>
                               <label className="text-[9px] text-gray-500 uppercase font-black tracking-widest mb-1.5 block">Rendimento Total da Receita</label>
                               <div className="relative">
                                  <input 
                                      type="number" 
                                      step="0.01"
                                      required={formData.isSubRecipe}
                                      value={Number(((formData.packageQuantity) || 0).toFixed(2))}
                                      onChange={e => setFormData({...formData, packageQuantity: parseFloat(e.target.value) || 0})}
                                      className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-2xl p-4 text-sm focus:ring-4 focus:ring-brand-red/10 focus:border-brand-red outline-none font-bold"
                                  />
                                  <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold text-gray-450 text-xs uppercase">{formData.unit}</span>
                               </div>
                            </div>
                          )}
                       </div>

                       {/* Qtd e Perda */}
                       <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {!formData.isSubRecipe && (
                            <div>
                               <label className="text-[9px] text-gray-500 uppercase font-black tracking-widest mb-1.5 block">Quantidade no Pacote</label>
                               <div className="relative">
                                 <input 
                                     type="number" 
                                     step="0.01"
                                     required={!formData.isSubRecipe}
                                     value={Number(((formData.packageQuantity) || 0).toFixed(2))}
                                     onChange={e => setFormData({...formData, packageQuantity: parseFloat(e.target.value) || 0})}
                                     className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-2xl p-4 text-sm focus:ring-4 focus:ring-brand-red/10 focus:border-brand-red outline-none font-bold"
                                 />
                                 <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold text-gray-450 text-xs uppercase">{formData.unit}</span>
                               </div>
                            </div>
                          )}
                          <div>
                             <label className="text-[9px] text-gray-500 uppercase font-black tracking-widest mb-1.5 block">Perda Estimada na Manipulação (%)</label>
                             <div className="relative">
                                <span className="absolute right-4 top-1/2 -translate-y-1/2 font-bold text-gray-405 text-sm">%</span>
                                <input 
                                    type="number" 
                                    step="0.1"
                                    max="99"
                                    min="0"
                                    required
                                    value={Number(((formData.lossPercent) || 0).toFixed(2))}
                                    onChange={e => setFormData({...formData, lossPercent: parseFloat(e.target.value) || 0})}
                                    className="w-full bg-gray-50 border border-gray-300 text-gray-900 rounded-2xl p-4 text-sm focus:ring-4 focus:ring-brand-red/10 focus:border-brand-red outline-none font-bold"
                                />
                             </div>
                          </div>
                       </div>
                    </div>

                    {formData.isSubRecipe && (
                       <div className="pt-4 border-t border-gray-100 space-y-4">
                           <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                              <h4 className="text-gray-900 font-black uppercase flex items-center gap-2 tracking-wider text-[10px]">
                                <FileText size={15} className="text-purple-500" /> 
                                Insumos Utilizados no Preparo
                              </h4>
                              <div className="relative">
                                <select 
                                  className="bg-gray-100 text-gray-950 text-[9px] font-black uppercase tracking-wider py-2 px-4 rounded-xl border-none outline-none focus:ring-2 focus:ring-purple-500 cursor-pointer appearance-none pr-8" 
                                  onChange={(e) => { if (e.target.value) { addIngredientToSubRecipe(e.target.value); e.target.value = ""; } }}
                                >
                                   <option value="">+ Adicionar Insumo</option>
                                   {(ingredients || []).filter(i => i.id !== editingId).sort((a,b) => a.name.localeCompare(b.name)).map(i => (
                                     <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                                   ))}
                                </select>
                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none opacity-40">
                                   <ChevronDown size={12} />
                                </div>
                              </div>
                           </div>

                           <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
                               <table className="w-full text-left">
                                  <thead className="bg-gray-50 text-gray-400 text-[8px] uppercase font-black tracking-wider">
                                     <tr>
                                        <th className="px-4 py-2.5">Insumo</th>
                                        <th className="px-4 py-2.5 text-center">Und.</th>
                                        <th className="px-4 py-2.5 text-center w-24">Qtd.</th>
                                        <th className="px-4 py-2.5 text-right font-semibold">Custo Compra</th>
                                        <th className="px-4 py-2.5 w-10"></th>
                                     </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100 text-xs">
                                     {(formData.ingredients || []).map((item, idx) => {
                                        const ingInfo = ingredients.find(i => i.id === item.ingredientId);
                                        if (!ingInfo) return null;
                                        const unitCost = getIngredientRealCost(ingInfo);
                                        return (
                                           <tr key={idx} className="hover:bg-gray-50 transition">
                                              <td className="px-4 py-2.5 font-bold text-gray-800 uppercase text-[10px] truncate max-w-[150px]">{ingInfo.name}</td>
                                              <td className="px-4 py-2.5 text-center text-gray-500 font-bold text-[10px]">{ingInfo.unit}</td>
                                              <td className="px-4 py-2.5 text-center">
                                                 <input 
                                                   type="number" 
                                                   step="0.001" 
                                                   value={Number(((item.quantity) || 0).toFixed(2))} 
                                                   onChange={(e) => updateSubRecipeItemQty(idx, parseFloat(e.target.value) || 0)} 
                                                   className="bg-gray-50 border border-gray-200 text-gray-900 w-20 text-center rounded-lg p-1 text-xs font-black focus:border-purple-500 outline-none" 
                                                 />
                                              </td>
                                              <td className="px-4 py-2.5 text-right font-black text-gray-900 font-mono text-[11px]">{formatMoney(unitCost * item.quantity)}</td>
                                              <td className="px-4 py-2.5 text-center">
                                                 <button title="Tirar este item da receita deste insumo" type="button" onClick={() => removeSubRecipeItem(idx)} className="text-gray-300 hover:text-red-500 transition-colors p-1" aria-label="Excluir"><Trash2 size={13} /></button>
                                              </td>
                                           </tr>
                                        );
                                     })}
                                     {(!formData.ingredients || formData.ingredients.length === 0) && (
                                         <tr><td colSpan={5} className="px-4 py-10 text-center text-gray-400 italic text-xs">Adicione insumos para compor esta sub-receita.</td></tr>
                                     )}
                                  </tbody>
                                </table>
                           </div>
                       </div>
                    )}

                    {/* Resumo de Custo */}
                    <div className="pt-4 border-t border-gray-100 space-y-4">
                       <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="bg-gray-50 p-4 rounded-2xl border border-gray-250">
                             <span className="text-[8px] text-gray-500 uppercase font-black block mb-0.5 tracking-wider">Aproveitamento Livre de Perda</span>
                             <span className="text-lg font-black text-gray-900">
                                {getRealQty().toFixed(3)} 
                                <span className="text-xs ml-1 opacity-45 font-extrabold uppercase">{formData.unit}</span>
                             </span>
                          </div>
                          <div className="bg-brand-red p-4 rounded-2xl shadow-xl shadow-red-900/10 text-white relative overflow-hidden flex flex-col justify-center">
                             <span className="text-[8px] text-white/80 uppercase font-black block tracking-wider mb-0.5">Custo Nutritivo Real por Unid.</span>
                             <span className="text-xl font-black text-white">
                                {formatMoney(getSimulatedUnitCost())}
                             </span>
                          </div>
                       </div>
                       
                       <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100 text-blue-700 text-[10px] italic flex items-center gap-2.5">
                           <div className="bg-blue-100 p-1 rounded-lg shrink-0 text-blue-600">
                               <Info size={14} />
                           </div>
                           O sistema calcula o rendimento e custo por unidade considerando a perda no pré-preparo.
                       </div>
                    </div>
                 </form>
              </div>

              {/* Rodapé Fixado */}
              <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 p-4 sm:p-5 bg-white border-t border-gray-200 shrink-0 shadow-sm">
                 <button title="Fechar sem salvar o que você preencheu" 
                    type="button"
                    onClick={closeModal} 
                    className="px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs transition"
                 >
                    Cancelar
                 </button>
                 <button title="Salvar este insumo no cadastro" 
                    form="ingredient-form" 
                    type="submit" 
                    className={`px-6 py-2.5 rounded-xl text-white font-bold text-xs shadow-lg transition ${editingId ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-brand-red hover:bg-red-700'}`}
                 >
                    {editingId ? 'Salvar Alterações' : 'Salvar Insumo'}
                 </button>
              </div>

           </div>
        </div>
      )}
    </div>
  );
};

export default Ingredients;
