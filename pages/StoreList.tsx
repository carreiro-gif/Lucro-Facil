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
    <div className="w-12 h-12 rounded-xl bg-[#e6f2f5] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 flex items-center justify-center overflow-hidden shrink-0">
      {showImage ? (
        <img
          src={store.logo}
          alt={store.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span className="text-sm font-bold text-[#0f5261] dark:text-teal-300 tracking-wide">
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
    <div className="min-h-screen w-full flex flex-col bg-[#e8f3f6] dark:bg-slate-950 text-[#0f2e38] dark:text-slate-100 relative overflow-x-hidden">
      {bgPatternEnabled && (
        <div
          className="absolute inset-0 pointer-events-none opacity-25 dark:opacity-15 z-0"
          style={{
            backgroundImage: 'var(--app-bg-image)',
            backgroundSize: '300px',
            backgroundRepeat: 'repeat',
          }}
        />
      )}

      {/* Cabeçalho principal */}
      <header className="relative z-10 w-full border-b border-[#cfe2e8] dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#0f5261] text-white flex items-center justify-center shrink-0">
              <div className="relative flex items-center justify-center">
                <Tags size={18} strokeWidth={2} />
                <TrendingUp
                  size={10}
                  strokeWidth={2.75}
                  className="text-teal-200 absolute -bottom-0.5 -right-0.5"
                />
              </div>
            </div>
            <span className="text-base sm:text-lg font-bold tracking-tight text-[#0f2e38] dark:text-white whitespace-nowrap shrink-0">
              Cardápio Blindado
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {userEmail && (
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 min-w-0 pr-2 border-r border-[#d8e6ea] dark:border-slate-700">
                {userRoleLabel && (
                  <span className="font-semibold text-[#0f5261] dark:text-teal-300 whitespace-nowrap shrink-0">
                    {userRoleLabel}
                  </span>
                )}
                {userRoleLabel && (
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                    ·
                  </span>
                )}
                <span className="truncate max-w-[210px] font-medium" title={userEmail}>
                  {userEmail}
                </span>
              </div>
            )}

            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#cfe2e8] dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f5261]"
              >
                <LogOut size={14} />
                <span>Sair</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Conteúdo central */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 flex flex-col">
        {/* Bloco de título e ações secundárias */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-semibold text-[#0f5261] dark:text-teal-300">
              Ambiente multi-lojas
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#0f2e38] dark:text-white [text-wrap:balance]">
              Selecione uma loja para começar
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Cada loja mantém seu próprio Cardápio Central, fichas técnicas, custos, preços por canal e indicadores financeiros isolados.
            </p>
            {viewState === 'ready' && (
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1 tabular-nums">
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
              <button
                type="button"
                onClick={handleOpenReplicate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#cfe2e8] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#f2f8fa] dark:hover:bg-slate-800 text-xs font-semibold text-[#0f2e38] dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f5261]"
              >
                <Copy size={14} />
                <span>Replicar dados</span>
              </button>
            )}

            {onBgPatternToggle && (
              <button
                type="button"
                onClick={() => onBgPatternToggle(!bgPatternEnabled)}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#cfe2e8] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-[#f2f8fa] dark:hover:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f5261]"
                title="Ativar ou desativar textura de fundo"
              >
                <Wand2 size={14} />
                <span>Textura {bgPatternEnabled ? 'ativa' : 'oculta'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetCache}
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-[#cfe2e8] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-700 dark:hover:text-rose-300 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f5261]"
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
                className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl p-6 space-y-5 animate-pulse"
              >
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                  <div className="flex-1 space-y-2 pt-1">
                    <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-1/2 rounded bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                </div>
                <div className="h-11 w-full rounded-xl bg-slate-100 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        )}

        {/* Estado: Erro */}
        {viewState === 'error' && (
          <div
            data-testid="store-list-error"
            role="alert"
            className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-8 max-w-xl mx-auto text-center space-y-5 my-8 shadow-sm"
          >
            <div className="w-12 h-12 mx-auto rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertTriangle size={24} />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-[#0f2e38] dark:text-white">
                Não foi possível carregar suas lojas
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {error}
              </p>
            </div>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f5261] hover:bg-[#0b3e4a] text-white text-sm font-semibold transition-colors cursor-pointer"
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
            className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl p-10 sm:p-12 max-w-xl mx-auto text-center space-y-5 my-6 shadow-sm"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#e6f2f5] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f5261] dark:text-teal-300 flex items-center justify-center">
              <Store size={26} />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-[#0f2e38] dark:text-white">
                Nenhuma loja cadastrada ainda
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Crie sua primeira unidade para organizar produtos, fichas técnicas, combos e precificação por canal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleOpenModal()}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#9333ea] hover:from-[#6d28d9] hover:to-[#7e22ce] text-white text-sm font-semibold shadow-sm transition-all cursor-pointer"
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
                  className={`bg-white dark:bg-slate-900 rounded-2xl p-6 flex flex-col justify-between gap-6 text-left transition-all duration-150 cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f5261] ${
                    isRecent
                      ? 'border border-[#0f5261]/60 dark:border-teal-500/60 shadow-sm'
                      : 'border border-[#cfe2e8] dark:border-slate-800 hover:border-[#0f5261]/45 dark:hover:border-teal-500/45 shadow-xs hover:shadow-md'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <StoreLogoBadge store={store} />

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => handleEditClick(e, store)}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-[#0f5261] dark:hover:text-teal-300 hover:bg-[#e8f3f6] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                          title="Editar loja"
                          aria-label={`Editar ${store.name}`}
                        >
                          <Edit2 size={14} />
                        </button>
                        {onDeleteStore && (
                          <button
                            type="button"
                            onClick={(e) => handleDeleteClick(e, store)}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                            title="Excluir loja"
                            aria-label={`Excluir ${store.name}`}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <h2 className="text-lg font-bold text-[#0f2e38] dark:text-white group-hover:text-[#0f5261] dark:group-hover:text-teal-300 transition-colors truncate">
                        {store.name}
                      </h2>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                        <MapPin size={13} className="shrink-0" />
                        <span className="truncate">
                          {store.address?.trim() || 'Endereço não informado'}
                        </span>
                      </div>
                      {isRecent && (
                        <div className="flex items-center gap-1.5 text-xs font-medium text-[#0f5261] dark:text-teal-300 pt-1">
                          <Clock size={12} className="shrink-0" />
                          <span>Último acesso nesta sessão</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-2">
                    <span className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#0f5261] group-hover:bg-[#0b3e4a] text-white text-sm font-semibold transition-colors">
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
            <button
              type="button"
              onClick={() => handleOpenModal()}
              className="bg-white/60 dark:bg-slate-900/40 border border-dashed border-[#a5cbd4] dark:border-slate-700 hover:border-[#7c3aed] dark:hover:border-violet-400 hover:bg-white dark:hover:bg-slate-900 rounded-2xl p-6 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-400 hover:text-[#6d28d9] dark:hover:text-violet-300 transition-all min-h-[210px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7c3aed]"
            >
              <div className="w-12 h-12 rounded-xl bg-[#efe9fe] dark:bg-violet-950/50 text-[#7c3aed] dark:text-violet-300 flex items-center justify-center">
                <Plus size={22} />
              </div>
              <div className="text-center space-y-0.5">
                <span className="text-sm font-bold block">Adicionar nova loja</span>
                <span className="text-xs text-slate-500 dark:text-slate-400 block">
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
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="store-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#e2edf0] dark:border-slate-800 flex justify-between items-center">
              <h3
                id="store-modal-title"
                className="text-lg font-bold text-[#0f2e38] dark:text-white"
              >
                {editingStore ? 'Editar loja' : 'Nova loja'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Fechar modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-24 h-24 rounded-2xl bg-[#f2f8fa] dark:bg-slate-800 border-2 border-dashed border-[#b6d3dc] dark:border-slate-600 flex items-center justify-center cursor-pointer hover:border-[#0f5261] dark:hover:border-teal-400 transition-colors relative overflow-hidden group"
                >
                  {logo ? (
                    <img
                      src={logo}
                      alt="Logotipo da loja"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center text-slate-500 dark:text-slate-400">
                      <Upload size={20} className="mx-auto mb-1" />
                      <span className="text-xs font-medium">Logo</span>
                    </div>
                  )}
                  <span className="absolute inset-0 bg-slate-900/55 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs text-white font-semibold">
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
                <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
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
                  className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#0f5261]/30 focus:border-[#0f5261]"
                  placeholder="Ex.: Matriz Centro"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                  Endereço (opcional)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#0f5261]/30 focus:border-[#0f5261]"
                  placeholder="Ex.: Rua das Flores, 123"
                />
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2.5 px-4 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 bg-[#0f5261] hover:bg-[#0b3e4a] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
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
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setStoreToDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 rounded-2xl shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="p-6 flex items-start gap-4 border-b border-rose-100 dark:border-rose-900/30 bg-rose-50/70 dark:bg-rose-950/20">
              <div className="w-11 h-11 rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle size={22} />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-lg font-bold text-[#0f2e38] dark:text-white">
                  Excluir loja?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Esta ação é permanente e não poderá ser desfeita.
                </p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                Tem certeza que deseja excluir permanentemente{' '}
                <strong className="text-[#0f2e38] dark:text-white">
                  "{storeToDelete.name}"
                </strong>{' '}
                e todos os registros vinculados a ela?
              </p>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStoreToDelete(null)}
                  className="flex-1 py-2.5 px-4 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="flex-1 py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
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
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => setIsReplicateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-[#cfe2e8] dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden"
          >
            {showSuccess ? (
              <div className="p-10 flex flex-col items-center justify-center text-center space-y-3">
                <CheckCircle size={52} className="text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-xl font-bold text-[#0f2e38] dark:text-white">
                  Dados replicados
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  A cópia foi aplicada na loja de destino.
                </p>
              </div>
            ) : (
              <>
                <div className="px-6 py-4 border-b border-[#e2edf0] dark:border-slate-800 flex justify-between items-center">
                  <h3 className="text-lg font-bold text-[#0f2e38] dark:text-white flex items-center gap-2">
                    <Copy size={18} className="text-[#0f5261] dark:text-teal-300" />
                    Replicar dados entre lojas
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsReplicateOpen(false)}
                    aria-label="Fechar modal"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                </div>

                <form onSubmit={handleReplicateSubmit} className="p-6 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                        Loja de origem
                      </label>
                      <select
                        value={sourceId}
                        onChange={(e) => setSourceId(e.target.value)}
                        className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-[#0f5261]"
                      >
                        {stores.map((s) => (
                          <option key={s.id} value={s.id} disabled={s.id === targetId}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="hidden sm:flex items-center justify-center pb-2.5 text-slate-400">
                      <ArrowRight size={18} />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                        Loja de destino
                      </label>
                      <select
                        value={targetId}
                        onChange={(e) => setTargetId(e.target.value)}
                        className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2.5 text-sm outline-none focus:border-[#0f5261]"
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
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
                      O que copiar
                    </label>
                    <select
                      value={replicationType}
                      onChange={(e) => setReplicationType(e.target.value)}
                      className="w-full bg-[#f7fbfc] dark:bg-slate-800 border border-[#cfe2e8] dark:border-slate-700 text-[#0f2e38] dark:text-white rounded-xl px-3 py-2.5 text-sm font-medium outline-none focus:border-[#0f5261]"
                    >
                      {REPLICATION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-slate-500 dark:text-slate-400 bg-[#f2f8fa] dark:bg-slate-800/70 rounded-xl px-3 py-2 leading-relaxed">
                      Atenção: esta ação substitui os dados existentes na loja de destino apenas para a seção escolhida.
                    </p>
                  </div>

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsReplicateOpen(false)}
                      className="flex-1 py-2.5 px-4 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 px-4 bg-[#0f5261] hover:bg-[#0b3e4a] text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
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
