
import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { CARDAPIO_BLINDADO_MASCOTE } from '../assets/brandImages';
import { resolveEffectiveTrialEndMs } from '../utils/subscriptionDates';
import { 
  LayoutDashboard, 
  Receipt, 
  DollarSign, 
  Dna, 
  Beef, 
  UtensilsCrossed, 
  ScrollText, 
  Calculator, 
  Tags,
  LogOut,
  ArrowLeftRight,
  Settings,
  Upload,
  X,
  Palette,
  HelpCircle,
  HardDrive,
  ShieldCheck,
  ShoppingCart,
  Target,
  FileText,
  Zap,
  Percent,
  Sparkles,
  ChevronUp,
  ChevronDown,
  Users,
  Coins,
  Plug,
  TrendingDown,
  BookOpen,
  Rocket
} from 'lucide-react';
import { migrateSavedMenuSections } from './pricing/pricingNavigation';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onLogout?: () => void;
  onSignOut?: () => void;
  bgColor: string;
  onBgColorChange: (color: string) => void;
  bgPatternEnabled?: boolean;
  onBgPatternToggle?: (enabled: boolean) => void;
  sidebarBgColor: string;
  onSidebarBgColorChange: (color: string) => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  lastBackupDate: string | null;
  isOpen?: boolean;
  onClose?: () => void;
}

const DEFAULT_MENU_SECTIONS = [
  {
    title: 'INÍCIO',
    ids: ['dashboard']
  },
  {
    title: 'PRECIFICAÇÃO E CARDÁPIO',
    ids: ['catalog-central', 'ingredients', 'pricing', 'buffet-simulator']
  },
  {
    title: 'VENDAS E OFERTAS',
    ids: ['sales-import', 'smart-offers', 'wildcard-product', 'smart-simulator', 'calculator']
  },
  {
    title: 'RESULTADOS',
    ids: ['billing', 'profit', 'break-even', 'xande-report', 'dna']
  },
  {
    title: 'OPERAÇÃO',
    ids: ['expenses', 'variable-costs', 'accounts-receivable', 'purchase-entry', 'shopping-list', 'collaborators', 'categories']
  },
  {
    title: 'SISTEMA',
    ids: ['integrations', 'store-settings', 'help', 'my-plan', 'backup-system']
  }
];

const SECTION_SHORT_LABELS: Record<string, string> = {
  'INÍCIO': 'Início',
  'PRECIFICAÇÃO E CARDÁPIO': 'Prec.',
  'VENDAS E OFERTAS': 'Vend.',
  'RESULTADOS': 'Res.',
  'OPERAÇÃO': 'Oper.',
  'SISTEMA': 'Sist.',
  'VISÃO GERAL': 'Visão',
  'CARDÁPIO E PRECIFICAÇÃO': 'Card.',
  'FINANCEIRO E RESULTADOS': 'Fin.',
  'OPERAÇÃO E COMPRAS': 'Oper.',
  'FERRAMENTAS E SIMULAÇÕES': 'Ferr.',
  'INTEGRAÇÕES': 'Integ.',
  'SUPORTE': 'Sup.',
  'ADMINISTRATIVO': 'Adm.',
  'GERAL': 'Ger.',
  'OPERACIONAL': 'Oper.',
  'ESTRATÉGICO': 'Estr.'
};

const getSectionShortLabel = (title: string): string => {
  return SECTION_SHORT_LABELS[title] || (title.length > 5 ? `${title.slice(0, 4)}.` : title);
};

const MENU_ITEM_MAP: Record<string, { label: string; icon: React.ComponentType<{ size?: number; className?: string }>; adminOnly?: boolean }> = {
  dashboard: { label: 'Dashboard', icon: LayoutDashboard },
  billing: { label: 'Faturamento', icon: DollarSign },
  'sales-import': { label: 'Integrar Vendas', icon: Upload },
  profit: { label: 'Lucro Atual', icon: ScrollText },
  'xande-report': { label: 'Relatório Xande', icon: Sparkles },
  collaborators: { label: 'Colaboradores', icon: Users },
  expenses: { label: 'Despesas', icon: Receipt },
  'variable-costs': { label: 'Custos Variáveis', icon: TrendingDown },
  'accounts-receivable': { label: 'Contas a Receber', icon: Coins },
  categories: { label: 'Categorias', icon: Tags },
  dna: { label: 'CUSTOS FIXOS (CFI)', icon: Dna },
  'purchase-entry': { label: 'Entrada de Compras', icon: FileText },
  ingredients: { label: 'Insumos / Sub-receitas', icon: Beef },
  'catalog-central': { label: 'Cardápio', icon: BookOpen },
  'shopping-list': { label: 'Lista de Compras', icon: ShoppingCart },
  integrations: { label: 'Integrações', icon: Plug },
  'store-settings': { label: 'Configurações da Loja', icon: Settings },
  'buffet-simulator': { label: 'Buffet', icon: UtensilsCrossed },
  'smart-offers': { label: 'Raio-X do Cardápio', icon: Zap },
  'wildcard-product': { label: 'Produto Alavanca', icon: Rocket },
  'smart-simulator': { label: 'Simulador Inteligente', icon: Percent },
  pricing: { label: 'Precificação', icon: Calculator },
  calculator: { label: 'Calculadora', icon: Calculator },
  'break-even': { label: 'Ponto de Equilíbrio', icon: Target },
  help: { label: 'Ajuda', icon: HelpCircle },
  'my-plan': { label: 'Meu Plano', icon: ShieldCheck },
  'backup-system': { label: 'Backup do Sistema', icon: HardDrive, adminOnly: true },
};

const MENU_ICON_COLOR: Record<string, string> = {
  dashboard: 'text-[#2563EB]',
  'catalog-central': 'text-[#2563EB]',
  ingredients: 'text-[#EA580C]',
  pricing: 'text-[#059669]',
  categories: 'text-[#64748B]',
  'smart-offers': 'text-[#D97706]',
  'wildcard-product': 'text-[#DC2626]',
  'buffet-simulator': 'text-[#EA580C]',
  billing: 'text-[#059669]',
  profit: 'text-[#059669]',
  dna: 'text-[#7C3AED]',
  expenses: 'text-[#DC2626]',
  'variable-costs': 'text-[#DC2626]',
  'break-even': 'text-[#2563EB]',
  'accounts-receivable': 'text-[#059669]',
  'xande-report': 'text-[#7C3AED]',
  'sales-import': 'text-[#2563EB]',
  'purchase-entry': 'text-[#EA580C]',
  'shopping-list': 'text-[#059669]',
  collaborators: 'text-[#2563EB]',
  'smart-simulator': 'text-[#D97706]',
  calculator: 'text-[#7C3AED]',
  integrations: 'text-[#2563EB]',
  'store-settings': 'text-[#475569]',
  help: 'text-[#64748B]',
  'my-plan': 'text-[#2563EB]',
  'backup-system': 'text-[#7C3AED]',
};

const validateMenuSections = (sections: any[]): { title: string; ids: string[] }[] => {
  return migrateSavedMenuSections(sections, Object.keys(MENU_ITEM_MAP), DEFAULT_MENU_SECTIONS);
};

const Sidebar: React.FC<SidebarProps> = ({ 
  activeTab, 
  setActiveTab, 
  onLogout,
  onSignOut,
  isOpen = false,
  onClose
}) => {
  const { storeInfo } = useApp();
  const { profile } = useAuth();

  const diffDays = React.useMemo(() => {
    if (!profile || profile.status !== 'trial') return null;
    const endMs = resolveEffectiveTrialEndMs(profile);
    if (Number.isNaN(endMs)) return null;
    const diffTime = endMs - Date.now();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }, [profile]);

  const [isPaletteOpen, setIsPaletteOpen] = useState(false);
  
  const [isOrganizing, setIsOrganizing] = useState(false);
  const [menuSections, setMenuSections] = useState<{ title: string; ids: string[] }[]>(() => {
    const saved = localStorage.getItem('lucro_facil_menu_sections');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return validateMenuSections(parsed);
      } catch (e) {
        // Safe fallback
      }
    }
    return DEFAULT_MENU_SECTIONS;
  });

  const isAdmin = profile?.role === 'admin';

  const isItemVisible = (itemId: string): boolean => {
    const itemConfig = MENU_ITEM_MAP[itemId];
    if (!itemConfig) return false;
    if (itemConfig.adminOnly && !isAdmin) return false;
    return true;
  };

  const handleResetMenu = () => {
    if (window.confirm('Deseja restaurar a ordem padrão dos menus?')) {
      setMenuSections(DEFAULT_MENU_SECTIONS);
      localStorage.setItem('lucro_facil_menu_sections', JSON.stringify(DEFAULT_MENU_SECTIONS));
    }
  };

  const handleMoveItemToSection = (itemId: string, targetSection: string) => {
    if (!isItemVisible(itemId)) return;

    setMenuSections(prev => {
      if (!prev.some(sec => sec.title === targetSection)) return prev;

      let foundItem: string | null = null;
      const cleanSections = prev.map(section => {
        if (section.ids.includes(itemId)) {
          foundItem = itemId;
          return {
            ...section,
            ids: section.ids.filter(id => id !== itemId)
          };
        }
        return section;
      });

      if (!foundItem) return prev;

      const updated = cleanSections.map(section => {
        if (section.title === targetSection) {
          return {
            ...section,
            ids: [...section.ids, itemId]
          };
        }
        return section;
      });

      localStorage.setItem('lucro_facil_menu_sections', JSON.stringify(updated));
      return updated;
    });
  };

  const handleReorderItem = (itemId: string, direction: 'up' | 'down') => {
    if (!isItemVisible(itemId)) return;

    setMenuSections(prev => {
      const sectionIndex = prev.findIndex(section => section.ids.includes(itemId));
      if (sectionIndex === -1) return prev;

      const section = prev[sectionIndex];
      const index = section.ids.indexOf(itemId);
      const visibleIndices = section.ids
        .map((id, i) => (isItemVisible(id) ? i : -1))
        .filter(i => i !== -1);
      const posInVisible = visibleIndices.indexOf(index);
      if (posInVisible === -1) return prev;

      const isSectionAccessible = (sec: { title: string; ids: string[] }) =>
        sec.ids.length === 0 || sec.ids.some(isItemVisible);

      if (direction === 'up' && posInVisible === 0) {
        let prevIdx = sectionIndex - 1;
        while (prevIdx >= 0 && !isSectionAccessible(prev[prevIdx])) {
          prevIdx--;
        }
        if (prevIdx >= 0) {
          const prevSection = prev[prevIdx];
          const newPrevIds = [...prevSection.ids, itemId];
          const newCurrIds = section.ids.filter(id => id !== itemId);

          const updated = prev.map((sec, idx) => {
            if (idx === prevIdx) return { ...sec, ids: newPrevIds };
            if (idx === sectionIndex) return { ...sec, ids: newCurrIds };
            return sec;
          });
          localStorage.setItem('lucro_facil_menu_sections', JSON.stringify(updated));
          return updated;
        }
        return prev;
      }

      if (direction === 'down' && posInVisible === visibleIndices.length - 1) {
        let nextIdx = sectionIndex + 1;
        while (nextIdx < prev.length && !isSectionAccessible(prev[nextIdx])) {
          nextIdx++;
        }
        if (nextIdx < prev.length) {
          const nextSection = prev[nextIdx];
          const newNextIds = [itemId, ...nextSection.ids];
          const newCurrIds = section.ids.filter(id => id !== itemId);

          const updated = prev.map((sec, idx) => {
            if (idx === nextIdx) return { ...sec, ids: newNextIds };
            if (idx === sectionIndex) return { ...sec, ids: newCurrIds };
            return sec;
          });
          localStorage.setItem('lucro_facil_menu_sections', JSON.stringify(updated));
          return updated;
        }
        return prev;
      }

      const newIds = [...section.ids];
      const targetIndex = direction === 'up'
        ? visibleIndices[posInVisible - 1]
        : visibleIndices[posInVisible + 1];

      const temp = newIds[index];
      newIds[index] = newIds[targetIndex];
      newIds[targetIndex] = temp;

      const updated = prev.map((sec, idx) => {
        if (idx === sectionIndex) {
          return { ...sec, ids: newIds };
        }
        return sec;
      });

      localStorage.setItem('lucro_facil_menu_sections', JSON.stringify(updated));
      return updated;
    });
  };
  
  const openSettings = () => {
    setActiveTab('store-settings');
    onClose?.();
  };

  return (
    <>
      {/* Backdrop overlay underneath sidebar when open on mobile */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px] z-30 md:hidden"
        />
      )}

      <div
        className={`sidebar-v2-modern w-64 bg-white border-r border-[#E2EBF0] text-[#0F172A] h-full flex flex-col fixed md:relative left-0 top-0 z-40 transition-transform duration-200 md:translate-x-0 ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'} shadow-[1px_0_3px_rgba(15,23,42,0.03)] font-sans shrink-0 overflow-hidden`}
      >
        <div className="relative z-10 px-5 py-4 border-b border-[#E2EBF0] flex items-center justify-between gap-2 shrink-0 bg-white">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <img src={CARDAPIO_BLINDADO_MASCOTE} alt="Mascote cofre do Cardápio Blindado" className="w-14 h-14 rounded-2xl object-cover shrink-0 shadow-md" />
            <div className="flex-1 min-w-0">
              <p className="text-base font-black text-[#0B3D2A] leading-tight">Cardápio Blindado</p>
              <h1 className="text-xs font-semibold text-[#475569] truncate leading-tight mt-0.5 flex items-center gap-1.5">
                {storeInfo.logo ? <img src={storeInfo.logo} alt="" className="w-4 h-4 rounded object-cover shrink-0" /> : null}
                <span className="truncate">{storeInfo.name}</span>
              </h1>
              <button title="Abrir as configurações da loja (nome, logo e dados)"
                onClick={openSettings}
                className="text-[11px] text-[#64748B] hover:text-[#2563EB] flex items-center gap-1 transition-colors mt-0.5 font-semibold truncate cursor-pointer"
              >
                <Settings size={11} className="shrink-0" /> Configurar
              </button>
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              aria-label="Fechar menu"
              className="md:hidden w-9 h-9 rounded-lg hover:bg-[#F1F5F9] text-[#64748B] hover:text-[#0F172A] flex items-center justify-center cursor-pointer"
              title="Fechar menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav className="relative z-10 flex-1 px-3 py-5 space-y-5 overflow-y-auto sidebar-v2-modern-scroll">
          {menuSections.map((section) => {
            const visibleIds = section.ids.filter(isItemVisible);
            const hasHiddenOnlyItems = section.ids.length > 0 && visibleIds.length === 0;
            if (hasHiddenOnlyItems) return null;
            if (visibleIds.length === 0 && !isOrganizing) return null;

            return (
              <div key={section.title} className="space-y-1">
                <h3 className="px-3 text-[11px] font-bold text-[#94A3B8] uppercase tracking-wider mb-1.5 flex items-center justify-between">
                  <span>{section.title}</span>
                  {isOrganizing && (
                    <span className="text-[10px] lowercase font-normal italic text-[#64748B]">
                      ({visibleIds.length} {visibleIds.length === 1 ? 'item' : 'itens'})
                    </span>
                  )}
                </h3>
                {visibleIds.map((itemId) => {
                  const itemConfig = MENU_ITEM_MAP[itemId];
                  if (!itemConfig) return null;
                  if (itemConfig.adminOnly && !isAdmin) return null;

                  const Icon = itemConfig.icon;
                  const isActive = activeTab === itemId;
                  const iconColor = MENU_ICON_COLOR[itemId] || 'text-[#64748B]';

                  return (
                    <div
                      key={itemId}
                      className="w-full flex items-center gap-1 rounded-[10px] transition-all duration-150 relative group"
                    >
                      {isActive && !isOrganizing && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-[#2563EB] rounded-r-full" />
                      )}

                      <button title={`Abrir a tela ${itemConfig.label}`}
                        disabled={isOrganizing}
                        onClick={() => {
                          if (itemConfig.adminOnly && !isAdmin) return;
                          setActiveTab(itemId);
                          onClose?.();
                        }}
                        className={`flex-1 flex items-center gap-2.5 px-3 py-2 rounded-[10px] transition-all duration-150 text-left cursor-pointer ${
                          isOrganizing
                            ? 'cursor-default opacity-85 text-[#475569]'
                            : isActive
                              ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                              : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] font-medium'
                        }`}
                      >
                        <Icon
                          size={18}
                          className={`shrink-0 transition-colors ${isActive && !isOrganizing ? 'text-[#2563EB]' : iconColor}`}
                        />
                        <span className="text-[13.5px] truncate">{itemConfig.label}</span>
                      </button>

                      {isOrganizing && (
                        <div className="flex items-center bg-[#F8FAFC] rounded-lg p-0.5 border border-[#E2EBF0] space-x-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReorderItem(itemId, 'up')}
                            title="Subir"
                            className="p-1 text-[#64748B] hover:text-[#2563EB] hover:bg-white rounded transition-colors cursor-pointer"
                          >
                            <ChevronUp size={12} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleReorderItem(itemId, 'down')}
                            title="Descer"
                            className="p-1 text-[#64748B] hover:text-[#2563EB] hover:bg-white rounded transition-colors cursor-pointer"
                          >
                            <ChevronDown size={12} />
                          </button>

                          <select
                            value={section.title}
                            onChange={(e) => handleMoveItemToSection(itemId, e.target.value)}
                            title="Mover de Seção"
                            className="text-[10px] font-semibold bg-transparent border-0 text-[#475569] hover:text-[#2563EB] cursor-pointer outline-none max-w-[58px] p-0 pr-1 select-none leading-none"
                          >
                            {menuSections
                              .filter(sec => sec.ids.length === 0 || sec.ids.some(isItemVisible))
                              .map(sec => (
                                <option
                                  key={sec.title}
                                  value={sec.title}
                                  className="bg-white text-[#0F172A]"
                                >
                                  {getSectionShortLabel(sec.title)}
                                </option>
                              ))}
                          </select>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="relative z-10 p-3.5 border-t border-[#E2EBF0] bg-[#F8FAFC]/60 space-y-2.5 shrink-0">
          <div className="px-1.5 space-y-2">
            {/* Organize Menu Toggle */}
            <div className="flex items-center justify-between pb-2 border-b border-dashed border-[#E2EBF0]">
              <button title="Reorganizar a ordem e as seções do menu lateral; clique de novo para salvar"
                type="button"
                onClick={() => setIsOrganizing(!isOrganizing)}
                className={`text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isOrganizing ? 'text-[#2563EB]' : 'text-[#64748B] hover:text-[#2563EB]'
                }`}
              >
                <Settings size={13} />
                {isOrganizing ? 'Salvar Menu' : 'Organizar Menu'}
              </button>
              {isOrganizing && (
                <button title="Voltar o menu lateral à ordem original"
                  type="button"
                  onClick={handleResetMenu}
                  className="text-[11px] text-[#DC2626] hover:underline font-semibold cursor-pointer"
                >
                  Restaurar
                </button>
              )}
            </div>

            <button title="Mostrar ou ocultar os detalhes da aparência do sistema"
              type="button"
              onClick={() => setIsPaletteOpen(!isPaletteOpen)}
              className="w-full flex items-center justify-between text-xs font-medium text-[#64748B] hover:text-[#2563EB] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Palette size={13} /> Aparência
              </span>
              <span className="text-[11px] text-[#94A3B8]">{isPaletteOpen ? 'Ocultar' : 'Detalhes'}</span>
            </button>

            {isPaletteOpen && (
              <div className="bg-white rounded-xl p-3 space-y-2 border border-[#E2EBF0] text-xs text-[#475569] animate-fade-in">
                <p className="font-semibold text-[#0F172A]">Tema Claro Oficial</p>
                <p className="text-[11px] leading-relaxed text-[#64748B]">
                  A identidade visual agora é padronizada em tema claro para facilitar a leitura dos números.
                </p>
              </div>
            )}
          </div>

          {/* Subscription/Plans widget in sidebar */}
          {profile && profile.email?.toLowerCase().trim() !== 'espacocarreiro@gmail.com' && (
            <div className="mx-1 bg-[#EFF6FF] border border-[#BFDBFE] p-3 rounded-xl space-y-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-semibold text-[#64748B] block">
                    Seu Plano Atual
                  </span>
                  <span className="text-sm font-bold text-[#0F172A] capitalize truncate block">
                    {profile.plan || 'Trial'}
                  </span>
                </div>
                {profile.status === 'trial' && diffDays !== null && diffDays >= 0 && (
                  <span className="text-[11px] bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] px-2 py-0.5 rounded-lg font-semibold tabular-nums shrink-0">
                    {diffDays} {diffDays === 1 ? 'dia' : 'dias'}
                  </span>
                )}
              </div>

              {profile.plan !== 'pro' && (
                <button title="Ver os planos e assinar ou melhorar o seu plano atual"
                  id="sidebar-upgrade-btn"
                  onClick={() => {
                    setActiveTab('plans');
                    onClose?.();
                  }}
                  className="w-full h-9 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-xs rounded-[10px] transition text-center shadow-xs cursor-pointer"
                >
                  {profile.status === 'trial' ? 'Assinar Agora' : 'Fazer Upgrade'}
                </button>
              )}
            </div>
          )}

          <div className="space-y-1">
            {onLogout && (
              <button title="Voltar à lista de lojas para escolher outra loja"
                onClick={() => {
                  onLogout();
                  onClose?.();
                }}
                className="w-full h-9 flex items-center gap-2.5 px-3 rounded-[10px] text-[#475569] hover:bg-white hover:text-[#2563EB] border border-transparent hover:border-[#E2EBF0] transition-all duration-150 text-xs font-semibold cursor-pointer"
              >
                <ArrowLeftRight size={15} />
                <span>Trocar Loja</span>
              </button>
            )}
            {onSignOut && (
              <button title="Sair da sua conta neste aparelho"
                onClick={() => {
                  onSignOut();
                  onClose?.();
                }}
                className="w-full h-9 flex items-center gap-2.5 px-3 rounded-[10px] text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] border border-transparent hover:border-[#FECACA] transition-all duration-150 text-xs font-semibold cursor-pointer"
              >
                <LogOut size={15} />
                <span>Sair da Conta</span>
              </button>
            )}
          </div>
          <div className="text-[10px] text-[#94A3B8] text-center pt-0.5">
            v3.0 · Cardápio Blindado
          </div>
        </div>
      </div>

    </>
  );
};

export default Sidebar;
