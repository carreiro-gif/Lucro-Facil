import React, { useState, useRef } from 'react';
import {
  Plus,
  ArrowRight,
  MapPin,
  Edit2,
  Upload,
  X,
  Copy,
  CheckCircle,
  Trash2,
  AlertTriangle,
  Tags,
  TrendingUp,
  RotateCcw,
  Wand2,
  LogOut,
  Store,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { StoreInfo } from '../types';
import { useAuth } from '../context/AuthContext';
import {
  getStoreInitials,
  resolveStoreSelectionState,
} from '../components/catalog/catalogCentralModel';

export interface StoreListProps {
  stores: StoreInfo[];
  onSelectStore: (storeId: string) => void;
  onAddStore: (store: StoreInfo) => void;
  onUpdateStore: (store: StoreInfo) => void;
  onDeleteStore?: (storeId: string) => void;
  onReplicate?: (sourceId: string, targetId: string, type: string) => void;
  bgPatternEnabled?: boolean;
  onBgPatternToggle?: (enabled: boolean) => void;
  userEmail?: string | null;
  userRoleLabel?: string | null;
  onSignOut?: () => void;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  lastSelectedStoreId?: string | null;
}

const REPLICATION_OPTIONS = [
  { value: 'all', label: 'Tudo (Clonar Loja)' },
  { value: 'ingredients', label: 'Aba Insumos' },
  { value: 'products', label: 'Aba Cardápio & Fichas' },
  { value: 'combos', label: 'Aba Combos' },
  { value: 'cfi', label: 'Aba CFI & Taxas' },
  { value: 'platform', label: 'Config. Marketplaces' },
  { value: 'expenses', label: 'Aba Despesas Fixas' },
  { value: 'categories', label: 'Categorias & Fornecedores' },
];

const StoreLogoBadge: React.FC<{ store: StoreInfo }> = ({ store }) => {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(store.logo) && !imgError;

  return (
    <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center overflow-hidden shrink-0">
      {showImage ? (
        <img
          src={store.logo}
          alt={store.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="text-sm font-bold text-[#2563EB] tracking-wide">
          {getStoreInitials(store.name)}
        </span>
      )}
    </div>
  );
};

const StoreList: React.FC<StoreListProps> = ({
  stores,
  onSelectStore,
  onAddStore,
  onUpdateStore,
  onDeleteStore,
  onReplicate,
  bgPatternEnabled = false,
  onBgPatternToggle,
  userEmail,
  userRoleLabel,
  onSignOut,
  isLoading = false,
  error = null,
  onRetry,
  lastSelectedStoreId = null,
}) => {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStore, setEditingStore] = useState<StoreInfo | null>(null);

  const [isReplicateOpen, setIsReplicateOpen] = useState(false);
  const [sourceId, setSourceId] = useState('');
  const [targetId, setTargetId] = useState('');
  const [replicationType, setReplicationType] = useState('products');
  const [showSuccess, setShowSuccess] = useState(false);

  const [storeToDelete, setStoreToDelete] = useState<StoreInfo | null>(null);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [logo, setLogo] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { checkAccess } = useAuth();

  const viewState = resolveStoreSelectionState({
    storesCount: stores.length,
    isLoading,
    error,
  });

  const handleOpenModal = (store?: StoreInfo) => {
    setFormError(null);
    if (store) {
      setEditingStore(store);
      setName(store.name);
      setAddress(store.address || '');
      setLogo(store.logo || '');
    } else {
      if (checkAccess && !checkAccess(stores.length)) {
        alert(
          'Atingiu o limite de lojas do seu plano atual! Altere ou renove o seu plano para poder gerenciar mais lojas.'
        );
        return;
      }
      setEditingStore(null);
      setName('');
      setAddress('');
      setLogo('');
    }
    setIsModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError('Informe o nome da loja.');
      return;
    }

    const storeData: StoreInfo = {
      id: editingStore?.id,
      name: trimmedName,
      address: address.trim(),
      logo,
    };

    if (editingStore) {
      onUpdateStore(storeData);
    } else {
      onAddStore(storeData);
    }
    setIsModalOpen(false);
  };

  const handleEditClick = (e: React.MouseEvent, store: StoreInfo) => {
    e.stopPropagation();
    handleOpenModal(store);
  };

  const handleDeleteClick = (e: React.MouseEvent, store: StoreInfo) => {
    e.stopPropagation();
    setStoreToDelete(store);
  };

  const confirmDelete = () => {
    if (storeToDelete && onDeleteStore && storeToDelete.id) {
      onDeleteStore(storeToDelete.id);
      setStoreToDelete(null);
    }
  };

  const handleOpenReplicate = () => {
    if (stores.length > 0) setSourceId(stores[0].id || '');
    if (stores.length > 1) setTargetId(stores[1].id || '');
    setIsReplicateOpen(true);
    setShowSuccess(false);
  };

  const handleReplicateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceId || !targetId || !onReplicate) return;
    if (sourceId === targetId) {
      alert('A loja de origem e destino não podem ser a mesma.');
      return;
    }
    onReplicate(sourceId, targetId, replicationType);
    setShowSuccess(true);
    setTimeout(() => {
      setIsReplicateOpen(false);
      setShowSuccess(false);
    }, 1500);
  };

  const handleResetCache = () => {
    if (
      window.confirm(
        'Isso irá limpar o cache local deste navegador e recarregar os dados sincronizados da sua conta. Deseja continuar?'
      )
    ) {
      localStorage.removeItem('lucro_facil_pro_data_v3');
      localStorage.removeItem('lucro_facil_pro_stores_v3');
      window.location.reload();
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F1F6F9] text-[#0F172A] relative overflow-x-hidden">
      {/* Cabeçalho principal */}
      <header className="relative z-10 w-full border-b border-[#E2EBF0] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-xs">
              <div className="relative flex items-center justify-center">
                <Tags size={18} strokeWidth={2} />
                <TrendingUp
                  size={10}
                  strokeWidth={2.75}
                  className="text-blue-200 absolute -bottom-0.5 -right-0.5"
                />
              </div>
            </div>
            <span className="text-base sm:text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0">
              Cardápio Blindado
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {userEmail && (
              <div className="hidden sm:flex items-center gap-2 text-xs text-[#475569] min-w-0 pr-3 border-r border-[#E2EBF0]">
                {userRoleLabel && (
                  <span className="font-semibold text-[#2563EB] whitespace-nowrap shrink-0">
                    {userRoleLabel}
                  </span>
                )}
                {userRoleLabel && (
                  <span aria-hidden="true" className="text-[#CBD5E1]">
                    ·
                  </span>
                )}
                <span className="truncate max-w-[210px] font-medium" title={userEmail}>
                  {userEmail}
                </span>
              </div>
            )}

            {onSignOut && (
              <button title="Sair da sua conta neste aparelho"
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[10px] border border-[#E2EBF0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
              >
                <LogOut size={14} />
                <span>Sair</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Conteúdo central */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 flex flex-col">
        {/* Bloco de título e ações secundárias */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-9">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[#2563EB]">
              Ambiente multi-lojas
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0F172A] [text-wrap:balance]">
              Selecione uma loja para começar
            </h1>
            <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
              Cada loja mantém seu próprio Cardápio Central, fichas técnicas, custos, preços por canal e indicadores financeiros isolados.
            </p>
            {viewState === 'ready' && (
              <p className="text-xs text-[#64748B] pt-1 tabular-nums">
                {stores.length} {stores.length === 1 ? 'loja disponível' : 'lojas disponíveis'}
                {userEmail && (
                  <span className="sm:hidden">
                    {' '}
                    · {userEmail}
                  </span>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onReplicate && stores.length > 1 && (
              <button title="Copiar os dados de uma loja para outra"
                type="button"
                onClick={handleOpenReplicate}
                className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[10px] border border-[#E2EBF0] bg-white hover:bg-[#EFF6FF] hover:border-[#BFDBFE] text-xs font-semibold text-[#0F172A] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
              >
                <Copy size={14} />
                <span>Replicar dados</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetCache}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-[10px] border border-[#E2EBF0] bg-white hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] text-xs font-medium text-[#475569] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
              title="Limpar cache local e recarregar"
            >
              <RotateCcw size={14} />
              <span>Limpar cache</span>
            </button>
          </div>
        </div>

        {/* Estado: Carregando */}
        {viewState === 'loading' && (
          <div
            data-testid="store-list-loading"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
            aria-busy="true"
            aria-label="Carregando lojas"
          >
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-[#E2EBF0] rounded-2xl p-6 space-y-5 animate-pulse shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-slate-200 shrink-0" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-4 w-2/3 rounded bg-slate-200" />
                    <div className="h-3 w-1/2 rounded bg-slate-100" />
                  </div>
                </div>
                <div className="h-10 w-full rounded-[10px] bg-slate-100" />
              </div>
            ))}
          </div>
        )}

        {/* Estado: Erro */}
        {viewState === 'error' && (
          <div
            data-testid="store-list-error"
            role="alert"
            className="bg-white border border-[#FECACA] rounded-2xl p-8 max-w-xl mx-auto text-center space-y-5 my-8 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
          >
            <div className="w-12 h-12 mx-auto rounded-xl bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center">
              <AlertTriangle size={24} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-[#0F172A]">
                Não foi possível carregar suas lojas
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                {error}
              </p>
            </div>
            {onRetry && (
              <button title="Tentar carregar as lojas de novo"
                type="button"
                onClick={onRetry}
                className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw size={15} />
                <span>Tentar novamente</span>
              </button>
            )}
          </div>
        )}

        {/* Estado: Vazio */}
        {viewState === 'empty' && (
          <div
            data-testid="store-list-empty"
            className="bg-white border border-[#E2EBF0] rounded-2xl p-10 sm:p-12 max-w-xl mx-auto text-center space-y-5 my-6 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)]"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] flex items-center justify-center">
              <Store size={26} />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-[#0F172A]">
                Nenhuma loja cadastrada ainda
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                Crie sua primeira unidade para organizar produtos, fichas técnicas, combos e precificação por canal.
              </p>
            </div>
            <button title="Cadastrar a primeira loja da sua conta"
              type="button"
              onClick={() => handleOpenModal()}
              className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Plus size={18} />
              <span>Cadastrar primeira loja</span>
            </button>
          </div>
        )}

        {/* Estado: Lojas carregadas */}
        {viewState === 'ready' && (
          <div
            data-testid="store-list-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {stores.map((store) => {
              const isRecent =
                Boolean(lastSelectedStoreId) && store.id === lastSelectedStoreId;
              return (
                <article
                  key={store.id}
                  onClick={() => store.id && onSelectStore(store.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && store.id) {
                      e.preventDefault();
                      onSelectStore(store.id);
                    }
                  }}
                  className={`bg-white rounded-2xl p-6 flex flex-col justify-between gap-6 text-left transition-all duration-150 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 ${
                    isRecent
                      ? 'border border-[#2563EB]/60 shadow-[0_4px_16px_rgba(37,99,235,0.10)]'
                      : 'border border-[#E2EBF0] hover:border-[#93C5FD] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)] hover:shadow-[0_4px_16px_rgba(15,23,42,0.08)]'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <StoreLogoBadge store={store} />

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleEditClick(e, store)}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
                          title="Editar loja"
                          aria-label={`Editar ${store.name}`}
                        >
                          <Edit2 size={14} />
                        </button>
                        {onDeleteStore && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteClick(e, store)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                            title="Excluir loja"
                            aria-label={`Excluir ${store.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <h2 className="text-lg font-bold text-[#0F172A] group-hover:text-[#2563EB] transition-colors truncate">
                        {store.name}
                      </h2>
                      <div className="flex items-center gap-1.5 text-xs text-[#64748B] min-w-0">
                        <MapPin size={13} className="shrink-0" />
                        <span className="truncate">
                          {store.address?.trim() || 'Endereço não informado'}
                        </span>
                      </div>
                      {isRecent && (
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] pt-1">
                          <Clock size={12} className="shrink-0" />
                          <span>Último acesso nesta sessão</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2">
                    <span className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 rounded-[10px] bg-[#2563EB] group-hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors">
                      <span>Acessar loja</span>
                      <ArrowRight
                        size={15}
                        className="transition-transform group-hover:translate-x-0.5"
                      />
                    </span>
                  </div>
                </article>
              );
            })}

            {/* Card de adicionar nova loja */}
            <button title="Cadastrar uma nova loja, com dados separados das outras"
              type="button"
              onClick={() => handleOpenModal()}
              className="bg-white/70 border border-dashed border-[#CBD5E1] hover:border-[#7C3AED] hover:bg-white rounded-2xl p-6 flex flex-col items-center justify-center gap-3 text-[#475569] hover:text-[#7C3AED] transition-all min-h-[210px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED]/30"
            >
              <div className="w-12 h-12 rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] text-[#7C3AED] flex items-center justify-center">
                <Plus size={22} />
              </div>
              <div className="text-center space-y-0.5">
                <span className="text-sm font-bold block text-[#0F172A]">Adicionar nova loja</span>
                <span className="text-xs text-[#64748B] block">
                  Ambiente independente com dados isolados
                </span>
              </div>
            </button>
          </div>
        )}
      </main>

      {/* Modal: Criar / Editar Loja */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center z-50 p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="store-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#E2EBF0] rounded-2xl shadow-[0_20px_50px_rgba(15,23,42,0.18)] w-full max-w-md overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E2EBF0] flex justify-between items-center">
              <h3
                id="store-modal-title"
                className="text-lg font-bold text-[#0F172A]"
              >
                {editingStore ? 'Editar loja' : 'Nova loja'}
              </h3>
              <button title="Fechar sem salvar a loja"
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fechar modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              <div className="flex flex-col items-center gap-2">
                <button title="Enviar ou trocar a foto/logo da loja"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-24 h-24 rounded-2xl bg-[#F8FAFC] border-2 border-dashed border-[#CBD5E1] flex items-center justify-center cursor-pointer hover:border-[#2563EB] hover:bg-[#EFF6FF] transition-colors relative overflow-hidden group"
                >
                  {logo ? (
                    <img
                      src={logo}
                      alt="Logotipo da loja"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center text-[#64748B]">
                      <Upload size={20} className="mx-auto mb-1" />
                      <span className="text-xs font-medium">Logo</span>
                    </div>
                  )}
                  <span className="absolute inset-0 bg-[#0F172A]/55 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs text-white font-semibold">
                    Alterar
                  </span>
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handleFileChange}
                />
              </div>

              {formError && (
                <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-[10px] px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#334155] block">
                  Nome da loja
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  required
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E2EBF0] text-[#0F172A] rounded-[10px] px-3.5 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  placeholder="Ex.: Matriz Centro"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#334155] block">
                  Endereço (opcional)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full h-10 bg-[#F8FAFC] border border-[#E2EBF0] text-[#0F172A] rounded-[10px] px-3.5 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  placeholder="Ex.: Rua das Flores, 123"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button title="Fechar sem salvar o que você preencheu"
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 h-10 px-4 bg-white border border-[#E2EBF0] text-[#475569] text-sm font-semibold rounded-[10px] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button title="Salvar os dados desta loja"
                  type="submit"
                  className="flex-1 h-10 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-[10px] transition-colors cursor-pointer"
                >
                  Salvar loja
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Excluir Loja */}
      {storeToDelete && (
        <div
          className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center z-50 p-4"
          onClick={() => setStoreToDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#FECACA] rounded-2xl shadow-[0_20px_50px_rgba(15,23,42,0.18)] w-full max-w-md overflow-hidden"
          >
            <div className="p-6 flex items-start gap-4 border-b border-[#FECACA] bg-[#FEF2F2]">
              <div className="w-11 h-11 rounded-xl bg-white border border-[#FCA5A5] text-[#DC2626] flex items-center justify-center shrink-0">
                <AlertTriangle size={22} />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-lg font-bold text-[#0F172A]">
                  Excluir loja?
                </h3>
                <p className="text-xs text-[#64748B]">
                  Esta ação é permanente e não poderá ser desfeita.
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-[#475569] leading-relaxed">
                Tem certeza que deseja excluir permanentemente{' '}
                <strong className="text-[#0F172A]">
                  "{storeToDelete.name}"
                </strong>{' '}
                e todos os registros vinculados a ela?
              </p>
              <div className="flex gap-3 pt-2">
                <button title="Voltar sem excluir a loja"
                  type="button"
                  onClick={() => setStoreToDelete(null)}
                  className="flex-1 h-10 px-4 bg-white border border-[#E2EBF0] text-[#475569] text-sm font-semibold rounded-[10px] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button title="Confirmar a exclusão definitiva desta loja"
                  type="button"
                  onClick={confirmDelete}
                  className="flex-1 h-10 px-4 bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold rounded-[10px] transition-colors cursor-pointer"
                >
                  Confirmar exclusão
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Replicar Dados */}
      {isReplicateOpen && (
        <div
          className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px] flex items-center justify-center z-50 p-4"
          onClick={() => setIsReplicateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#E2EBF0] rounded-2xl shadow-[0_20px_50px_rgba(15,23,42,0.18)] w-full max-w-lg overflow-hidden"
          >
            {showSuccess ? (
              <div className="p-10 flex flex-col items-center justify-center text-center space-y-3">
                <CheckCircle size={52} className="text-[#059669]" />
                <h3 className="text-xl font-bold text-[#0F172A]">
                  Dados replicados
                </h3>
                <p className="text-sm text-[#475569]">
                  A cópia foi aplicada na loja de destino.
                </p>
              </div>
            ) : (
              <>
                <div className="px-6 py-4 border-b border-[#E2EBF0] flex justify-between items-center">
                  <h3 className="text-lg font-bold text-[#0F172A] flex items-center gap-2">
                    <Copy size={18} className="text-[#2563EB]" />
                    Replicar dados entre lojas
                  </h3>
                  <button title="Fechar sem copiar os dados"
                    type="button"
                    onClick={() => setIsReplicateOpen(false)}
                    aria-label="Fechar modal"
                    className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                </div>

                <form onSubmit={handleReplicateSubmit} className="p-6 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#334155] block">
                        Loja de origem
                      </label>
                      <select
                        value={sourceId}
                        onChange={(e) => setSourceId(e.target.value)}
                        className="w-full h-10 bg-[#F8FAFC] border border-[#E2EBF0] text-[#0F172A] rounded-[10px] px-3 text-sm outline-none focus:bg-white focus:border-[#2563EB]"
                      >
                        {stores.map((s) => (
                          <option key={s.id} value={s.id} disabled={s.id === targetId}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="hidden sm:flex items-center justify-center pb-2.5 text-[#94A3B8]">
                      <ArrowRight size={18} />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#334155] block">
                        Loja de destino
                      </label>
                      <select
                        value={targetId}
                        onChange={(e) => setTargetId(e.target.value)}
                        className="w-full h-10 bg-[#F8FAFC] border border-[#E2EBF0] text-[#0F172A] rounded-[10px] px-3 text-sm outline-none focus:bg-white focus:border-[#2563EB]"
                      >
                        {stores.map((s) => (
                          <option key={s.id} value={s.id} disabled={s.id === sourceId}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#334155] block">
                      O que copiar
                    </label>
                    <select
                      value={replicationType}
                      onChange={(e) => setReplicationType(e.target.value)}
                      className="w-full h-10 bg-[#F8FAFC] border border-[#E2EBF0] text-[#0F172A] rounded-[10px] px-3 text-sm font-medium outline-none focus:bg-white focus:border-[#2563EB]"
                    >
                      {REPLICATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-[#64748B] bg-[#F8FAFC] border border-[#E2EBF0] rounded-[10px] px-3 py-2 leading-relaxed">
                      Atenção: esta ação substitui os dados existentes na loja de destino apenas para a seção escolhida.
                    </p>
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button title="Voltar sem copiar os dados"
                      type="button"
                      onClick={() => setIsReplicateOpen(false)}
                      className="flex-1 h-10 px-4 bg-white border border-[#E2EBF0] text-[#475569] text-sm font-semibold rounded-[10px] hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button title="Confirmar a cópia dos dados para a outra loja"
                      type="submit"
                      className="flex-1 h-10 px-4 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold rounded-[10px] transition-colors cursor-pointer"
                    >
                      Confirmar cópia
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default StoreList;
