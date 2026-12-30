
import React, { useState, useEffect, useLayoutEffect, useCallback, useRef, useMemo } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, useParams } from 'react-router-dom';
import {
  AppProvider,
  STORE_SAVE_DEBOUNCE_MS,
  createDebouncedStoreSaveQueue,
  isValidPersistenceScopeId,
} from './context/AppContext';
import Sidebar from './components/Sidebar';
import { CARDAPIO_BLINDADO_LOGO } from './assets/brandImages';
import Dashboard from './pages/Dashboard';
import Ingredients from './pages/Ingredients';
import Products from './pages/Products';
import CatalogCentral from './pages/CatalogCentral';
import Pricing from './pages/Pricing';
import Expenses from './pages/Expenses';
import Dna from './pages/Dna';
import FinancialCategories from './pages/FinancialCategories';
import Billing from './pages/Billing';
import Profit from './pages/Profit';
import StoreList from './pages/StoreList';
import { PricingSectionKey, resolveAppNavigationTarget } from './components/pricing/pricingNavigation';
import PurchaseEntry from './pages/PurchaseEntry';
import Help from './pages/Help';
import ShoppingList from './pages/ShoppingList';
import BreakEven from './pages/BreakEven';
import SmartCalculator from './pages/SmartCalculator';
import SmartOffers from './pages/SmartOffers';
import LeverProduct from './pages/LeverProduct';
import SmartSimulator from './pages/SmartSimulator';
import SalesImport from './pages/SalesImport';
import ConsultingReport from './pages/ConsultingReport';
import BuffetSimulator from './pages/BuffetSimulator';
import { PlansPricing } from './pages/PlansPricing';
import { MyPlan } from './pages/MyPlan';
import BackupSystem from './pages/BackupSystem';
import { Collaborators } from './pages/Collaborators';
import { AccountsReceivable } from './pages/AccountsReceivable';
import { Integrations } from './pages/Integrations';
import { VariableCosts } from './pages/VariableCosts';
import StoreSettings from './pages/StoreSettings';
import { OnboardingModal } from './components/OnboardingModal';
import { UpdateNotification } from './components/UpdateNotification';
import { StoreInfo, GlobalState } from './types';
import { INITIAL_STATE, EMPTY_STATE, BACKGROUND_PALETTE, DEFAULT_LIGHT_BG } from './constants';
import backupData from './backup_data.json';
import { useAuth, computeEffectiveProfileState } from './context/AuthContext';
import {
  parseFlexibleSubscriptionDateMs,
  formatSubscriptionDatePtBr,
  evaluateSubscriptionStateDetailed,
  resolveEffectiveTrialEndMs,
  canLoadTenantStores
} from './utils/subscriptionDates';
import { db } from './firebase';
import { collection, doc, getDoc, getDocs, runTransaction, setDoc, deleteDoc } from 'firebase/firestore';
import { AuthScreen } from './components/AuthScreen';
import { LogOut, Users, Shield, ArrowLeftRight, Loader, Menu, AlertTriangle, ShieldCheck, Trash2 } from 'lucide-react';
import { purgeAllSalesDataAndBrendiOrders } from './services/salesDataService';
import { migrateStoresData, resolveComboCategories, sanitizeGlobalState } from './utils/stateSanitizer';
import { buildReplicatedStoreData, replicatedSections } from './utils/storeIsolation';
import {
  STORES_LIST_PATH,
  SalesImportSubTab,
  buildStoreRoutePath,
  resolveRouteFromTab,
  parseStoreRoute,
  canAccessStore,
  canAccessTab,
  getDocumentTitle,
  OFFICIAL_TAB_TITLES,
} from './routes/appRoutes';

const STORAGE_KEY_DATA = 'lucro_facil_pro_data_v3';
const STORAGE_KEY_STORES = 'lucro_facil_pro_stores_v3';
const STORAGE_KEY_LAST_BACKUP = 'lucro_facil_last_backup_date';

const getApiUrl = (path: string) => {
  const origin = window.location.origin;
  if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
    const hostname = window.location.hostname;
    return `http://${hostname}:3000${path}`;
  }
  return path;
};

// --- MIGRATION & SANITIZATION UTILS ---
// Moved to utils/stateSanitizer.ts for shared validation and backward-compatible migration.

// Recursively removes undefined fields from an object or array to prevent Firestore write crashes
const cleanUndefined = (obj: any): any => {
  if (obj === undefined) return null;
  if (obj === null) return null;
  if (Array.isArray(obj)) {
    return obj.map(item => cleanUndefined(item));
  }
  if (typeof obj === 'object') {
    const cleaned: any = {};
    for (const key of Object.keys(obj)) {
      if (obj[key] !== undefined) {
        cleaned[key] = cleanUndefined(obj[key]);
      }
    }
    return cleaned;
  }
  return obj;
};
// --- END MIGRATION UTILS ---

interface AppContentProps {
  storeId: string;
  storeName?: string;
  onLogout: () => void;
  onSignOut: () => void;
  bgColor: string;
  onBgColorChange: (color: string) => void;
  bgPatternEnabled: boolean;
  onBgPatternToggle: (enabled: boolean) => void;
  sidebarBgColor: string;
  onSidebarBgColorChange: (color: string) => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  lastBackupDate: string | null;
}

import FloatingChat from './components/FloatingChat';
import { XandePanel } from './components/XandePanel';

const GlobalFooter: React.FC = () => (
  <div className="w-full py-5 flex flex-col items-center justify-center space-y-1 border-t border-[#E2EBF0] mt-5">
    <div className="text-[11px] font-semibold text-[#64748B] tracking-wide">
      Carreiro Apps · Cardápio Blindado
    </div>
    <div className="text-[10px] font-medium text-[#94A3B8]">
      Gestão Financeira para Restaurantes
    </div>
  </div>
);

const AppContent: React.FC<AppContentProps> = ({ storeId, storeName, onLogout, onSignOut, bgColor, onBgColorChange, bgPatternEnabled, onBgPatternToggle, sidebarBgColor, onSidebarBgColorChange, onBackup, onRestore, lastBackupDate }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams();
  const rawSubPath = params['*'] || '';

  const parsedRoute = useMemo(
    () => parseStoreRoute(storeId, rawSubPath, location.search),
    [storeId, rawSubPath, location.search]
  );

  const activeTab = parsedRoute.tab;
  const pricingSection: PricingSectionKey = parsedRoute.pricingSection;
  const salesSubTab: SalesImportSubTab = parsedRoute.salesSubTab;

  const [pendingComboEditId, setPendingComboEditId] = useState<string | null>(parsedRoute.comboId || null);
  const [showGlobalXande, setShowGlobalXande] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const { profile, user } = useAuth();

  // Redirecionamentos canônicos para rotas legadas ou desconhecidas dentro da loja
  useEffect(() => {
    if (parsedRoute.canonicalRedirectPath) {
      const currentFull = `${location.pathname}${location.search}`;
      if (parsedRoute.canonicalRedirectPath !== currentFull) {
        navigate(parsedRoute.canonicalRedirectPath, { replace: true });
      }
    }
  }, [parsedRoute.canonicalRedirectPath, location.pathname, location.search, navigate]);

  // Mantém pendingComboEditId sincronizado com ?comboId na URL
  useEffect(() => {
    if (parsedRoute.pricingSection === 'combos' && parsedRoute.comboId) {
      setPendingComboEditId(parsedRoute.comboId);
    } else if (parsedRoute.tab !== 'pricing' || parsedRoute.pricingSection !== 'combos') {
      setPendingComboEditId(null);
    }
  }, [parsedRoute.tab, parsedRoute.pricingSection, parsedRoute.comboId]);

  // Atualiza document.title dinamicamente conforme módulo e loja
  useEffect(() => {
    document.title = getDocumentTitle({
      mode: 'store',
      tab: activeTab,
      pricingSection,
      salesSubTab,
      storeName,
    });
  }, [activeTab, pricingSection, salesSubTab, storeName]);

  const navigateTab = useCallback((rawTab: string, subTab?: string, comboId?: string) => {
    const target = resolveAppNavigationTarget(rawTab, subTab, comboId);
    if (target.pricingSection === 'combos') {
      setPendingComboEditId(target.comboId || null);
    } else {
      setPendingComboEditId(null);
    }
    const nextPath = resolveRouteFromTab(storeId, rawTab, subTab, target.comboId);
    navigate(nextPath);
  }, [storeId, navigate]);

  const handlePricingSectionChange = useCallback((section: PricingSectionKey) => {
    if (section !== 'combos') {
      setPendingComboEditId(null);
      navigate(buildStoreRoutePath(storeId, 'precificacao'));
    } else {
      navigate(buildStoreRoutePath(storeId, 'precificacao/combos'));
    }
  }, [storeId, navigate]);

  const handleSalesSubTabChange = useCallback((nextSubTab: SalesImportSubTab) => {
    if (nextSubTab === 'brendi') {
      navigate(buildStoreRoutePath(storeId, 'vendas/brendi'));
    } else if (nextSubTab === 'paste') {
      navigate(buildStoreRoutePath(storeId, 'vendas/importar'));
    } else {
      navigate(buildStoreRoutePath(storeId, 'vendas/importar', { subTab: nextSubTab }));
    }
  }, [storeId, navigate]);

  const handleConsumePendingComboEdit = useCallback(() => {
    setPendingComboEditId(null);
    if (parsedRoute.comboId) {
      navigate(buildStoreRoutePath(storeId, 'precificacao/combos'), { replace: true });
    }
  }, [parsedRoute.comboId, storeId, navigate]);

  const diffDays = React.useMemo(() => {
    if (!profile || profile.status !== 'trial') return null;
    const endMs = resolveEffectiveTrialEndMs(profile);
    if (Number.isNaN(endMs)) return null;
    const diffTime = endMs - Date.now();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }, [profile]);

  useEffect(() => {
    const handleOpenXande = () => setShowGlobalXande(true);
    const handleChangeTab = (e: Event) => {
        const customEvent = e as CustomEvent;
        if (customEvent.detail) {
          if (typeof customEvent.detail === 'string') {
            navigateTab(customEvent.detail);
          } else if (typeof customEvent.detail === 'object') {
            const targetTab = customEvent.detail.tab;
            if (targetTab) {
              navigateTab(targetTab, customEvent.detail.subTab, customEvent.detail.comboId);
            }
          }
        }
    };
    window.addEventListener('open-global-xande', handleOpenXande);
    window.addEventListener('change-tab', handleChangeTab);
    return () => {
        window.removeEventListener('open-global-xande', handleOpenXande);
        window.removeEventListener('change-tab', handleChangeTab);
    };
  }, [navigateTab]);

  const renderContent = () => {
    if (!canAccessTab(activeTab, profile, user?.email)) {
      return (
        <div className="w-full max-w-lg mx-auto my-auto bg-white border border-[#E2EBF0] rounded-2xl p-8 shadow-[0_4px_20px_rgba(15,23,42,0.06)] text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] flex items-center justify-center">
            <ShieldCheck size={24} />
          </div>
          <h2 className="text-lg font-bold text-[#0F172A]">Acesso Restrito</h2>
          <p className="text-sm text-[#475569]">
            Esta área é exclusiva para administradores do sistema.
          </p>
          <button
            type="button"
            onClick={() => navigateTab('dashboard')}
            className="h-10 px-5 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition cursor-pointer"
          >
            Voltar ao Dashboard
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'dashboard': return <Dashboard />;
      case 'collaborators': return <Collaborators />;
      case 'expenses': return <Expenses />;
      case 'variable-costs': return <VariableCosts />;
      case 'accounts-receivable': return <AccountsReceivable />;
      case 'categories': return <FinancialCategories />;
      case 'billing': return <Billing />;
      case 'dna': return <Dna />;
      case 'ingredients': return <Ingredients />;
      case 'catalog-central': return <CatalogCentral />;
      case 'products': return <Products />;
      case 'pricing':
        return (
          <Pricing
            activeSection={pricingSection}
            onSectionChange={handlePricingSectionChange}
            initialComboEditId={pendingComboEditId}
            onInitialComboEditConsumed={handleConsumePendingComboEdit}
          />
        );
      case 'profit': return <Profit />;
      case 'xande-report': return <ConsultingReport />;
      case 'buffet-simulator': return <BuffetSimulator />;
      case 'combos':
        return (
          <Pricing
            activeSection="combos"
            onSectionChange={handlePricingSectionChange}
            initialComboEditId={pendingComboEditId}
            onInitialComboEditConsumed={handleConsumePendingComboEdit}
          />
        );
      case 'sales-import':
        return (
          <SalesImport
            initialSubTab={salesSubTab}
            onSubTabChange={handleSalesSubTabChange}
          />
        );
      case 'purchase-entry': return <PurchaseEntry />;
      case 'break-even': return <BreakEven />;
      case 'smart-offers': return <SmartOffers />;
      case 'wildcard-product': return <LeverProduct />;
      case 'smart-simulator': return <SmartSimulator />;
      case 'calculator': return <SmartCalculator />;
      case 'help': return <Help />;
      case 'shopping-list': return <ShoppingList />;
      case 'plans': return <PlansPricing />;
      case 'my-plan': return <MyPlan />;
      case 'backup-system': return <BackupSystem />;
      case 'integrations': return <Integrations setActiveTab={navigateTab} />;
      case 'store-settings':
        return (
          <StoreSettings
            onBackup={onBackup}
            onRestore={onRestore}
            lastBackupDate={lastBackupDate}
          />
        );
      default: return <Dashboard />;
    }
  };

  const getTabLabel = (tab: string) => {
    if (tab === 'pricing') {
      return pricingSection === 'combos' ? 'Precificação • Combos' : 'Precificação';
    }
    if (tab === 'sales-import' && salesSubTab === 'brendi') {
      return 'Brendi em Tempo Real';
    }
    const map: Record<string, string> = {
      ...OFFICIAL_TAB_TITLES,
      'catalog-central': 'Cardápio',
      dna: 'CFI da Empresa',
      products: 'Ficha Técnica (CMV)',
    };
    return map[tab] || 'Cardápio Blindado';
  };

  return (
    <div className="flex h-[100vh] w-full overflow-hidden bg-[#93D7B4] text-[#0F172A]">
      {/* Mobile Top Navigation Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-[#E2EBF0] flex items-center justify-between px-4 z-30 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setIsMobileSidebarOpen(true)}
            className="w-10 h-10 -ml-1 rounded-[10px] flex items-center justify-center text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors shrink-0 cursor-pointer"
            title="Abrir menu"
            aria-label="Abrir menu"
          >
            <Menu size={22} />
          </button>
          <span className="text-sm font-bold text-[#0F172A] truncate">
            {getTabLabel(activeTab)}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] px-2.5 py-0.5 rounded-lg">
            PRO
          </span>
        </div>
      </div>

      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={navigateTab} 
        onLogout={onLogout}
        onSignOut={onSignOut}
        bgColor={bgColor}
        onBgColorChange={onBgColorChange}
        bgPatternEnabled={bgPatternEnabled}
        onBgPatternToggle={onBgPatternToggle}
        sidebarBgColor={sidebarBgColor}
        onSidebarBgColorChange={onSidebarBgColorChange}
        onBackup={onBackup}
        onRestore={onRestore}
        lastBackupDate={lastBackupDate}
        isOpen={isMobileSidebarOpen}
        onClose={() => setIsMobileSidebarOpen(false)}
      />
      
      <main className="flex-1 w-full flex flex-col bg-transparent overflow-y-auto min-h-0">
        <div className="flex-1 w-full max-w-none flex flex-col p-4 md:p-6 pt-20 md:pt-6">
          {/* Trial Warning Banner */}
          {profile?.status === 'trial' && diffDays !== null && diffDays >= 0 && diffDays <= 3 && profile.email?.toLowerCase().trim() !== 'espacocarreiro@gmail.com' && activeTab !== 'plans' && (
            <div id="trial-warning-banner" className="bg-[#FFFBEB] border border-[#FDE68A] p-4 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white border border-[#FCD34D] text-[#D97706] rounded-xl shrink-0 flex items-center justify-center">
                  <AlertTriangle size={18} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#0F172A]">Seu período de teste grátis está chegando ao fim!</h4>
                  <p className="text-xs text-[#475569]">
                    Restam apenas <strong className="text-[#B45309] tabular-nums">{diffDays} {diffDays === 1 ? 'dia' : 'dias'}</strong> do seu trial de 14 dias. Assine o Cardápio Blindado hoje para blindar suas margens.
                  </p>
                </div>
              </div>
              <button
                id="btn-ver-planos"
                onClick={() => navigateTab('plans')}
                className="h-10 bg-[#D97706] hover:bg-[#B45309] text-white font-semibold px-4 rounded-[10px] text-xs shadow-xs shrink-0 transition cursor-pointer"
              >
                Ver Planos
              </button>
            </div>
          )}
          {renderContent()}
        </div>
        <GlobalFooter />
      </main>
      <FloatingChat activeTab={activeTab === 'pricing' && pricingSection === 'combos' ? 'combos' : activeTab} />
      <XandePanel isOpen={showGlobalXande} onClose={() => setShowGlobalXande(false)} />
      <OnboardingModal setActiveTab={navigateTab} />
    </div>
  );
};

interface StoreRouteEntryProps {
  userId: string | null;
  stores: StoreInfo[];
  storesData: Record<string, GlobalState>;
  storesLoaded: boolean;
  onSyncSelectedStore: (storeId: string | null) => void;
  onStateChange: (newState: GlobalState, sourceStoreId?: string) => void;
  onSwitchStore: () => void;
  onSignOut: () => void;
  bgColor: string;
  onBgColorChange: (color: string) => void;
  bgPatternEnabled: boolean;
  onBgPatternToggle: (enabled: boolean) => void;
  sidebarBgColor: string;
  onSidebarBgColorChange: (color: string) => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  lastBackupDate: string | null;
}

const StoreRouteEntry: React.FC<StoreRouteEntryProps> = ({
  userId,
  stores,
  storesData,
  storesLoaded,
  onSyncSelectedStore,
  onStateChange,
  onSwitchStore,
  onSignOut,
  bgColor,
  onBgColorChange,
  bgPatternEnabled,
  onBgPatternToggle,
  sidebarBgColor,
  onSidebarBgColorChange,
  onBackup,
  onRestore,
  lastBackupDate,
}) => {
  const { storeId } = useParams();
  const navigate = useNavigate();

  const isAuthorizedStore = storesLoaded && canAccessStore(storeId, stores);

  useEffect(() => {
    if (!storesLoaded) return;
    if (isAuthorizedStore && storeId) {
      onSyncSelectedStore(storeId);
    } else {
      onSyncSelectedStore(null);
    }
  }, [storesLoaded, isAuthorizedStore, storeId, onSyncSelectedStore]);

  if (!storesLoaded) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#93D7B4] text-[#0F172A] font-sans p-6">
        <div className="bg-white border border-[#E2EBF0] rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)] text-center space-y-4 max-w-sm w-full px-8 py-9">
          <Loader className="h-9 w-9 text-[#2563EB] animate-spin mx-auto" />
          <div className="space-y-1">
            <p className="text-base font-bold text-[#0F172A]">Validando acesso à loja</p>
            <p className="text-xs text-[#64748B]">Verificando permissões da unidade selecionada...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthorizedStore || !storeId) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#93D7B4] text-[#0F172A] font-sans p-6">
        <div className="bg-white border border-[#E2EBF0] rounded-2xl shadow-[0_4px_20px_rgba(15,23,42,0.06)] max-w-md w-full p-8 text-center space-y-5">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] flex items-center justify-center">
            <AlertTriangle size={24} />
          </div>
          <div className="space-y-2">
            <h1 className="text-lg font-bold text-[#0F172A]">Loja não encontrada ou sem permissão</h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              A unidade solicitada na URL não existe nesta conta ou você não possui autorização para acessá-la.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(STORES_LIST_PATH, { replace: true })}
            className="w-full h-10 px-5 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition cursor-pointer"
          >
            Voltar para Minhas Lojas
          </button>
        </div>
      </div>
    );
  }

  const storeInfo = stores.find((s) => s.id === storeId)!;
  const storeData = storesData[storeId] || { ...EMPTY_STATE, storeInfo };

  return (
    <AppProvider
      key={`${userId ?? ''}::${storeId}`}
      userId={userId}
      storeId={storeId}
      initialData={storeData}
      accountStoreCount={stores.length}
      onStateChange={onStateChange}
    >
      <AppContent
        storeId={storeId}
        storeName={storeInfo?.name}
        onLogout={onSwitchStore}
        onSignOut={onSignOut}
        bgColor={bgColor}
        onBgColorChange={onBgColorChange}
        bgPatternEnabled={bgPatternEnabled}
        onBgPatternToggle={onBgPatternToggle}
        sidebarBgColor={sidebarBgColor}
        onSidebarBgColorChange={onSidebarBgColorChange}
        onBackup={onBackup}
        onRestore={onRestore}
        lastBackupDate={lastBackupDate}
      />
      <UpdateNotification />
    </AppProvider>
  );
};

const App: React.FC = () => {
  const {
    user,
    profile,
    profileStatus,
    profileError,
    loading: authLoading,
    emulatedUser,
    setEmulatedUser,
    clients,
    signOut,
    refreshProfile,
    retryProfileLoad
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);

  // Sincroniza document.title para telas fora de loja (/auth e /lojas)
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      document.title = getDocumentTitle({ mode: 'auth' });
    } else if (location.pathname === STORES_LIST_PATH || location.pathname === '/') {
      document.title = getDocumentTitle({ mode: 'stores' });
    }
  }, [authLoading, user, location.pathname]);
  const [dbLoading, setDbLoading] = useState(false);
  const [stores, setStores] = useState<StoreInfo[]>([]);
  const [storesData, setStoresData] = useState<Record<string, GlobalState>>({});
  const [showOfflineFallback, setShowOfflineFallback] = useState(false);
  const [isPurgingSales, setIsPurgingSales] = useState(false);
  const [isRetryingProfile, setIsRetryingProfile] = useState(false);

  // Payment return verification state (never trusts ?payment_status=success alone)
  const [pendingPaymentReturn, setPendingPaymentReturn] = useState(false);
  const [paymentVerificationMessage, setPaymentVerificationMessage] = useState<string | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [renewingPlanId, setRenewingPlanId] = useState<string | null>(null);
  const [renewError, setRenewError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const paymentStatus = params.get('payment_status');
      const simulated = params.get('simulated_checkout');

      if (paymentStatus === 'success') {
        setPendingPaymentReturn(true);
        window.history.replaceState({}, document.title, window.location.pathname);
      } else if (simulated === 'true') {
        // Ignore legacy client-side simulated checkout URL params and clean URL
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, []);

  useEffect(() => {
    if (!pendingPaymentReturn || !user) return;
    let cancelled = false;

    const verifyPaymentWithServer = async () => {
      const checkOnce = async (): Promise<boolean> => {
        try {
          const token = await user.getIdToken();
          const res = await fetch('/api/subscription-status', {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            if (data.verifiedByServer && data.status === 'active' && data.isAccessActive) {
              await refreshProfile();
              return true;
            }
          }
        } catch {
          // Fall back to direct server Firestore read below
        }

        try {
          const latest = await refreshProfile();
          if (latest) {
            const state = computeEffectiveProfileState(latest);
            if (latest.status === 'active' && state.isAccessActive) {
              return true;
            }
          }
        } catch {
          // Keep polling briefly
        }
        return false;
      };

      for (let attempt = 0; attempt < 4; attempt++) {
        if (cancelled) return;
        const confirmed = await checkOnce();
        if (confirmed) {
          if (!cancelled) {
            setPendingPaymentReturn(false);
            setPaymentVerificationMessage(null);
            setShowSuccessModal(true);
          }
          return;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }

      if (!cancelled) {
        setPendingPaymentReturn(false);
        setPaymentVerificationMessage(
          'Pagamento ainda não confirmado pelo gateway. Assim que a Stone/Pagar.me concluir o processamento do webhook, seu acesso será liberado automaticamente.'
        );
      }
    };

    verifyPaymentWithServer();
    return () => {
      cancelled = true;
    };
  }, [pendingPaymentReturn, user, refreshProfile]);
  
  const [bgColor, setBgColor] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('app_bg_color');
      if (saved && BACKGROUND_PALETTE.some(p => p.color === saved)) {
          if ((saved === '#050505' || saved === '#0f172a' || saved === '#1e293b') && !localStorage.getItem('migrated_bg_v5')) {
              localStorage.setItem('migrated_bg_v5', 'true');
              return BACKGROUND_PALETTE[0].color;
          }
          return saved;
      }
      return BACKGROUND_PALETTE[0].color;
    }
    return BACKGROUND_PALETTE[0].color;
  });

  const [sidebarBgColor, setSidebarBgColor] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('app_sidebar_bg_color');
      if (saved && BACKGROUND_PALETTE.some(p => p.color === saved)) {
          return saved;
      }
      return '#F8FAFC'; // Default light mode tailwind base color
    }
    return '#F8FAFC';
  });

  const [lastBackupDate, setLastBackupDate] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(STORAGE_KEY_LAST_BACKUP);
    }
    return null;
  });

  const [bgPatternEnabled, setBgPatternEnabled] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('app_bg_pattern_v2');
      if (saved !== null) return saved === 'true';
    }
    return true;
  });

  useLayoutEffect(() => {
    const root = window.document.documentElement;
    // Fundação Visual Etapa 1: tema claro oficial único.
    // As preferências visuais antigas do localStorage não são apagadas, mas não ativam mais tema escuro.
    root.classList.remove('dark');
    root.style.setProperty('--app-bg', DEFAULT_LIGHT_BG);
    root.style.setProperty('--app-bg-image', 'none');
  }, [bgColor, bgPatternEnabled]);

  const handleBgColorChange = (color: string) => {
    setBgColor(color);
  };

  const handleBgPatternToggle = (enabled: boolean) => {
    setBgPatternEnabled(enabled);
  };

  const handleSidebarBgColorChange = (color: string) => {
    setSidebarBgColor(color);
  };

  const activeUserId = emulatedUser ? emulatedUser.userId : (user ? user.uid : null);
  const canLoadStores = canLoadTenantStores({
    authLoading,
    hasUser: Boolean(user),
    activeUserId,
    userEmail: user?.email,
    profileStatus,
    profile
  });
  const loadedStoresKeyRef = useRef<string | null>(null);

  // Load stores from Firestore only when authenticated, profile resolved, and access active
  useEffect(() => {
    if (!activeUserId) {
      loadedStoresKeyRef.current = null;
      setStores([]);
      setStoresData({});
      setSelectedStoreId(null);
      setDbLoading(false);
      setShowOfflineFallback(false);
      return;
    }

    if (profileStatus === 'error' || profileStatus === 'missing') {
      loadedStoresKeyRef.current = null;
      setStores([]);
      setStoresData({});
      setSelectedStoreId(null);
      setDbLoading(false);
      setShowOfflineFallback(false);
      return;
    }

    if (!canLoadStores) {
      setDbLoading(false);
      return;
    }

    if (loadedStoresKeyRef.current === activeUserId) {
      return;
    }

    let isMounted = true;
    setShowOfflineFallback(false);

    // Show manual fallback offer after 4 seconds
    const fallbackTimer = setTimeout(() => {
      if (isMounted) setShowOfflineFallback(true);
    }, 4000);

    const loadData = async () => {
      setDbLoading(true);
      try {
        const storesColl = collection(db, 'users', activeUserId, 'stores');
        
        // Wrap getDocs with a 15-second timeout
        const getDocsWithTimeout = (ref: any, ms = 15000) => {
          return Promise.race([
            getDocs(ref),
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Timeout")), ms))
          ]);
        };

        const querySnapshot = await getDocsWithTimeout(storesColl) as any;

        if (isMounted) {
          if (!querySnapshot.empty) {
            // Found stores in Firestore
            const loadedStores: StoreInfo[] = [];
            const loadedStoresData: Record<string, GlobalState> = {};
            
            querySnapshot.forEach((docSnap: any) => {
              const data = docSnap.data() as GlobalState;
              const sInfo = data.storeInfo || { id: docSnap.id, name: 'Nova Loja' };
              loadedStores.push(sInfo);
              loadedStoresData[docSnap.id] = sanitizeGlobalState(data);
            });

            setStores(loadedStores);
            setStoresData(loadedStoresData);
            
            // Mirror to localStorage instantly as local cache
            try {
              localStorage.setItem(STORAGE_KEY_STORES, JSON.stringify(loadedStores));
              localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(loadedStoresData));
            } catch (storageErr) {
              console.warn("Storage caching went wrong:", storageErr);
            }
          } else {
            // No stores in Firestore for this user. Let's see if they have existing local storage data
            const savedStores = localStorage.getItem(STORAGE_KEY_STORES);
            const savedData = localStorage.getItem(STORAGE_KEY_DATA);

            if (savedStores && savedData) {
              try {
                // Migrate local storage data up to Firestore!
                const localStores = JSON.parse(savedStores) as StoreInfo[];
                const localData = migrateStoresData(JSON.parse(savedData));

                const migratedStores: StoreInfo[] = [];
                const migratedData: Record<string, GlobalState> = {};

                for (const store of localStores) {
                  if (store.id) {
                    const sData = localData[store.id] || { ...EMPTY_STATE, storeInfo: store };
                    const storeRef = doc(db, 'users', activeUserId, 'stores', store.id);
                    await setDoc(storeRef, cleanUndefined({
                      ...sData,
                      userId: activeUserId,
                      updatedAt: new Date().toISOString()
                    }));
                    migratedStores.push(store);
                    migratedData[store.id] = sData;
                  }
                }

                setStores(migratedStores);
                setStoresData(migratedData);
                try {
                  localStorage.setItem(STORAGE_KEY_STORES, JSON.stringify(migratedStores));
                  localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(migratedData));
                } catch (stErr) {
                  console.warn("Writing storage cache on migrate:", stErr);
                }
                alert("Seus dados anteriores persistidos neste navegador foram sincronizados com sucesso na nuvem cadastrados na sua conta PRO!");
              } catch (migError) {
                console.error("Migration error: ", migError);
                await createDefaultStore();
              }
            } else {
              // Brand new user with no local storage either
              await createDefaultStore();
            }
          }
        }
      } catch (err) {
        console.error("Failed to load stores from Firestore, falling back to local cache:", err);
        if (isMounted) {
          // Attempt offline cache recovery immediately
          const savedStores = localStorage.getItem(STORAGE_KEY_STORES);
          const savedData = localStorage.getItem(STORAGE_KEY_DATA);
          if (savedStores && savedData) {
            try {
              const parsedStores = JSON.parse(savedStores);
              const parsedData = migrateStoresData(JSON.parse(savedData));
              setStores(parsedStores);
              setStoresData(parsedData);
              console.log("Offline cache loaded successfully.");
            } catch (fallbackParseErr) {
              console.error("Failed parsing offline cache:", fallbackParseErr);
              await createDefaultStore();
            }
          } else {
            await createDefaultStore();
          }
        }
      } finally {
        if (isMounted) {
          loadedStoresKeyRef.current = activeUserId;
          setDbLoading(false);
          clearTimeout(fallbackTimer);
        }
      }
    };

    const createDefaultStore = async () => {
      const defaultId = '1';
      const defaultStore: StoreInfo = { id: defaultId, name: profile?.defaultStoreName || 'Nova Hamburgueria' };
      
      const isDefaultAdmin = user?.email?.toLowerCase().trim() === 'espacocarreiro@gmail.com';
      const defaultState = {
        ...(isDefaultAdmin ? INITIAL_STATE : EMPTY_STATE),
        storeInfo: defaultStore
      };

      try {
        const storeRef = doc(db, 'users', activeUserId, 'stores', defaultId);
        await setDoc(storeRef, cleanUndefined({
          ...defaultState,
          userId: activeUserId,
          updatedAt: new Date().toISOString()
        }));
        if (isMounted) {
          setStores([defaultStore]);
          setStoresData({ [defaultId]: defaultState });
          try {
            localStorage.setItem(STORAGE_KEY_STORES, JSON.stringify([defaultStore]));
            localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify({ [defaultId]: defaultState }));
          } catch (stE) {
            console.warn("Storage caching write in default store creation:", stE);
          }
        }
      } catch (error) {
        console.error("Failed to create default initial store in Firestore:", error);
        // Ensure some state is populated even if Firestore completely rejected user writes
        if (isMounted) {
          setStores([defaultStore]);
          setStoresData({ [defaultId]: defaultState });
        }
      }
    };

    loadData();

    return () => {
      isMounted = false;
      clearTimeout(fallbackTimer);
    };
  }, [activeUserId, canLoadStores, profileStatus]);

  // Firestore background real-time synchronization queue (Debounced write isolated by user/store)
  const activeScopeRef = useRef<{ userId: string | null; storeId: string | null }>({
    userId: activeUserId,
    storeId: selectedStoreId,
  });
  const storesRef = useRef<StoreInfo[]>(stores);

  useLayoutEffect(() => {
    activeScopeRef.current = { userId: activeUserId, storeId: selectedStoreId };
    storesRef.current = stores;
  }, [activeUserId, selectedStoreId, stores]);

  const saveQueueRef = useRef<ReturnType<typeof createDebouncedStoreSaveQueue<GlobalState>> | null>(null);
  if (!saveQueueRef.current) {
    saveQueueRef.current = createDebouncedStoreSaveQueue<GlobalState>({
      debounceMs: STORE_SAVE_DEBOUNCE_MS,
      getActiveScope: () => activeScopeRef.current,
      persist: async ({ userId, storeId, state: stateToSave }) => {
        const docRef = doc(db, 'users', userId, 'stores', storeId);
        await setDoc(docRef, cleanUndefined({
          ...stateToSave,
          userId,
          updatedAt: new Date().toISOString()
        }));
        console.log(`[Firestore Sync] Store ${storeId} synchronized successfully`);
      },
      onError: ({ storeId, error }) => {
        console.error(`[Firestore Sync Error] Failed to sync ${storeId}:`, error);
      },
    });
  }

  useEffect(() => {
    saveQueueRef.current?.cancelOutsideScope(activeUserId, selectedStoreId);
  }, [activeUserId, selectedStoreId]);

  useEffect(() => {
    return () => {
      saveQueueRef.current?.cancelAll();
    };
  }, []);

  const handleStateChange = useCallback((newState: GlobalState, sourceStoreId?: string) => {
    const { userId: currentUserId, storeId: currentStoreId } = activeScopeRef.current;
    if (!isValidPersistenceScopeId(currentUserId) || !isValidPersistenceScopeId(currentStoreId)) {
      return Promise.resolve({ status: 'cancelled' as const, userId: currentUserId, storeId: currentStoreId, reason: 'invalid-scope' });
    }
    if (sourceStoreId !== undefined && sourceStoreId !== currentStoreId) {
      return Promise.resolve({ status: 'cancelled' as const, userId: currentUserId, storeId: currentStoreId, reason: 'outside-active-scope' });
    }

    // React state reflects instantly (fast interface response)
    setStoresData(prev => {
      const nextData = {
        ...prev,
        [currentStoreId]: newState
      };
      
      // Mirror update instantly to local storage cache
      try {
        localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(nextData));
        // Update stores array with latest info as well
        const updatedStores = storesRef.current.map(s => s.id === currentStoreId ? (newState.storeInfo || s) : s);
        localStorage.setItem(STORAGE_KEY_STORES, JSON.stringify(updatedStores));
      } catch (storageErr) {
        console.warn("LocalStorage caching sync warning:", storageErr);
      }
      return nextData;
    });

    // Schedule debounced Firestore write isolated by active (userId, storeId).
    // A Promise só resolve 'saved' após a confirmação do setDoc.
    if (!saveQueueRef.current) {
      return Promise.resolve({ status: 'cancelled' as const, userId: currentUserId, storeId: currentStoreId, reason: 'no-save-queue' });
    }
    return saveQueueRef.current.schedule({
      userId: currentUserId,
      storeId: currentStoreId,
      state: newState,
    });

  }, []);

  const handleBackup = () => {
    const cleanStoresData = migrateStoresData(storesData);
    const backupData = {
      version: '3.0',
      date: new Date().toISOString(),
      stores,
      storesData: cleanStoresData
    };
    
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_LucroFacil_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const nowISO = new Date().toISOString();
    setLastBackupDate(nowISO);
    localStorage.setItem(STORAGE_KEY_LAST_BACKUP, nowISO);
  };

  const handleRestore = async (file: File) => {
    if (!activeUserId) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        const parsed = JSON.parse(content);
        
        if (parsed.stores && parsed.storesData) {
          if (window.confirm('Isso irá substituir TODOS os dados salvos em nuvem para essa conta. Deseja continuar?')) {
            setDbLoading(true);
            const migrated = migrateStoresData(parsed.storesData);

            // Colocar todos os combos importados na categoria 'Dados Importados'
            Object.keys(migrated).forEach((storeId) => {
              const storeData = migrated[storeId];
              if (storeData && Array.isArray(storeData.combos)) {
                storeData.combos = storeData.combos.map((combo) => ({
                  ...combo,
                  category: 'Dados Importados'
                }));
              }
            });

            // Upload each restore store configuration to Firestore
            for (const store of parsed.stores) {
              if (store.id) {
                const sData = migrated[store.id] || { ...EMPTY_STATE, storeInfo: store };
                const docRef = doc(db, 'users', activeUserId, 'stores', store.id);
                await setDoc(docRef, cleanUndefined({
                  ...sData,
                  userId: activeUserId,
                  updatedAt: new Date().toISOString()
                }));
              }
            }

            setStores(parsed.stores);
            setStoresData(migrated);
            setDbLoading(false);

            alert('Dados restaurados e sincronizados na nuvem com sucesso!');
          }
        } else {
          alert('Arquivo de backup inválido.');
        }
      } catch (err) {
        alert('Erro ao processar arquivo de backup.');
        setDbLoading(false);
      }
    };
    reader.readAsText(file);
  };

  const handleAddStore = async (store: StoreInfo) => {
    if (!activeUserId) return;
    const newId = Date.now().toString();
    const newStore = { ...store, id: newId };
    
    setDbLoading(true);
    try {
      const storeRef = doc(db, 'users', activeUserId, 'stores', newId);
      const defaultState = { ...EMPTY_STATE, storeInfo: newStore };
      await setDoc(storeRef, cleanUndefined({
        ...defaultState,
        userId: activeUserId,
        updatedAt: new Date().toISOString()
      }));

      setStores([...stores, newStore]);
      setStoresData(prev => ({
        ...prev,
        [newId]: defaultState
      }));
    } catch (e) {
      console.error("Failed to add store to Firestore: ", e);
    } finally {
      setDbLoading(false);
    }
  };

  const handleUpdateStore = async (store: StoreInfo) => {
    if (!activeUserId || !store.id) return;
    setStores(stores.map(s => s.id === store.id ? store : s));
    
    const existingStoreData = storesData[store.id];
    if (existingStoreData) {
      const updatedData = { ...existingStoreData, storeInfo: store };
      setStoresData(prev => ({
        ...prev,
        [store.id!]: updatedData
      }));

      try {
        const docRef = doc(db, 'users', activeUserId, 'stores', store.id);
        await setDoc(docRef, cleanUndefined({
          ...updatedData,
          userId: activeUserId,
          updatedAt: new Date().toISOString()
        }));
      } catch (e) {
        console.error("Failed to update store info in Firestore: ", e);
      }
    }
  };

  const handleDeleteStore = async (id: string) => {
    if (!activeUserId) return;
    if (!window.confirm("Você tem certeza que deseja excluir esta loja? Todos os dados em nuvem serão permanentemente removidos.")) return;

    setDbLoading(true);
    try {
      saveQueueRef.current?.cancelStore(activeUserId, id);
      const docRef = doc(db, 'users', activeUserId, 'stores', id);
      await deleteDoc(docRef);

      setStores(prev => prev.filter(s => s.id !== id));
      setStoresData(prev => {
        const newData = { ...prev };
        delete newData[id];
        return newData;
      });
    } catch (e) {
      console.error("Failed to delete store from Firestore: ", e);
    } finally {
      setDbLoading(false);
    }
  };

  const handleReplicate = async (sourceId: string, targetId: string, type: string): Promise<boolean> => {
    if (!activeUserId || sourceId === targetId) return false;
    setDbLoading(true);
    try {
      // 1) Nenhuma gravação antiga da loja de destino pode sobrescrever a
      // replicação depois (causa da replicação perdida em 2026-12-30).
      await saveQueueRef.current?.discardPendingAndWaitIdle(activeUserId, targetId);

      const sourceRef = doc(db, 'users', activeUserId, 'stores', sourceId);
      const targetRef = doc(db, 'users', activeUserId, 'stores', targetId);

      // 2) Lê origem e destino frescos do servidor dentro de transação —
      // nunca do estado local, que pode estar velho.
      const newData = await runTransaction(db, async (tx) => {
        const [sourceSnap, targetSnap] = await Promise.all([tx.get(sourceRef), tx.get(targetRef)]);
        if (!sourceSnap.exists()) throw new Error('Loja de origem não encontrada no servidor.');
        const source = sanitizeGlobalState(sourceSnap.data() as GlobalState);
        const target = targetSnap.exists()
          ? sanitizeGlobalState(targetSnap.data() as GlobalState)
          : { ...EMPTY_STATE, storeInfo: stores.find(s => s.id === targetId)! };
        const replicated = buildReplicatedStoreData(source, target, type);
        tx.set(targetRef, cleanUndefined({
          ...replicated,
          userId: activeUserId,
          updatedAt: new Date().toISOString()
        }));
        return replicated;
      });

      // 3) Confere no servidor que as seções replicadas persistiram.
      const verifySnap = await getDoc(targetRef);
      const persisted = verifySnap.exists() ? (verifySnap.data() as any) : null;
      const sectionsOk = replicatedSections(type).every(
        (section) => JSON.stringify(persisted?.[section] ?? null) === JSON.stringify((newData as any)[section] ?? null)
      );
      if (!sectionsOk) {
        throw new Error('A replicação não persistiu no servidor. Nada foi dado como concluído.');
      }

      setStoresData(prev => {
        const nextData = { ...prev, [targetId]: newData };
        try {
          localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(nextData));
        } catch (storageErr) {
          console.warn("LocalStorage caching sync warning:", storageErr);
        }
        return nextData;
      });
      return true;
    } catch (err) {
      console.error("Replication error: ", err);
      alert('A replicação NÃO foi concluída: ' + ((err as Error)?.message || 'erro ao gravar no servidor.'));
      return false;
    } finally {
      setDbLoading(false);
    }
  };

  // 1. Loading Splash Screen while checking authentications and database connection
  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#93D7B4] text-[#0F172A] font-sans">
        <div className="bg-white border border-[#E2EBF0] rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)] px-10 py-8 text-center space-y-4">
          <img src={CARDAPIO_BLINDADO_LOGO} alt="Cardápio Blindado — Preço certo. Lucro blindado." className="w-52 max-w-full rounded-3xl object-cover mx-auto shadow-md" />
          <div className="h-8 w-8 border-3 border-[#0B7A55] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-[#64748B]">Iniciando ambiente seguro...</p>
        </div>
      </div>
    );
  }

  // 2. Authentication Block
  if (!user) {
    return <AuthScreen />;
  }

  // 2.4 Profile Read / Connectivity Failure Screen (never fail-open as trial and never falsely claim expired/cancelled)
  const isDefaultAdmin = user.email?.toLowerCase().trim() === 'espacocarreiro@gmail.com';
  if (!isDefaultAdmin && (profileStatus === 'error' || profileStatus === 'missing' || !profile)) {
    const handleRetryProfile = async () => {
      setIsRetryingProfile(true);
      try {
        await retryProfileLoad();
      } finally {
        setIsRetryingProfile(false);
      }
    };

    return (
      <div className="min-h-screen w-full bg-[#93D7B4] text-[#0F172A] flex flex-col justify-between p-6 md:p-12 font-sans">
        <div className="max-w-lg w-full mx-auto my-auto bg-white border border-[#E2EBF0] rounded-2xl p-8 shadow-[0_4px_20px_rgba(15,23,42,0.06)] space-y-6 text-center">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center text-[#D97706]">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-[#0F172A]">
              {profileStatus === 'missing'
                ? 'Perfil da conta não localizado'
                : 'Instabilidade temporária ao validar acesso'}
            </h1>
            <p className="text-sm text-[#475569] leading-relaxed">
              {profileError ||
                'Não foi possível confirmar os dados da sua assinatura neste momento por uma falha temporária de leitura ou conexão. Sua conta não foi marcada como cancelada ou expirada.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={handleRetryProfile}
              disabled={isRetryingProfile}
              className="flex-1 h-10 px-5 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-sm transition disabled:opacity-60 cursor-pointer"
            >
              {isRetryingProfile ? 'Verificando novamente...' : 'Tentar Novamente'}
            </button>
            <button
              onClick={() => signOut()}
              className="h-10 px-5 rounded-[10px] bg-white hover:bg-[#F8FAFC] border border-[#E2EBF0] text-[#475569] font-semibold text-sm transition cursor-pointer"
            >
              Sair da Conta
            </button>
          </div>
        </div>
        <div className="text-center text-xs text-[#64748B]">
          Cardápio Blindado © 2026
        </div>
      </div>
    );
  }

  // 2.5 Subscription Expired/Cancelled Interception
  const detailedSub = profile
    ? evaluateSubscriptionStateDetailed(profile)
    : { isAdmin: isDefaultAdmin, effectiveStatus: 'expired' as const, isAccessActive: false, reason: 'unknown_status' as const };
  const effectiveSub = profile
    ? computeEffectiveProfileState(profile)
    : { isAdmin: isDefaultAdmin, effectiveStatus: 'expired' as const, isAccessActive: false };

  if (!isDefaultAdmin && !effectiveSub.isAdmin && !effectiveSub.isAccessActive) {
    const handleRenew = async (plan: 'starter' | 'growth' | 'pro') => {
      setRenewError(null);
      setRenewingPlanId(plan);
      try {
        const idToken = await user.getIdToken();
        const response = await fetch('/api/create-payment', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${idToken}`
          },
          body: JSON.stringify({
            plan,
            billingCycle: 'monthly'
          })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || 'Não foi possível iniciar o checkout com a Stone/Pagar.me.');
        }
        if (typeof data.checkout_url === 'string' && /^https?:\/\//i.test(data.checkout_url)) {
          window.location.href = data.checkout_url;
        } else {
          throw new Error('Link de checkout inválido recebido do servidor.');
        }
      } catch (err: any) {
        setRenewError(err?.message || 'Erro ao iniciar pagamento.');
      } finally {
        setRenewingPlanId(null);
      }
    };
    
    return (
      <div className="min-h-screen w-full bg-[#93D7B4] text-[#0F172A] flex flex-col justify-between p-6 md:p-12 font-sans">
        <div className="max-w-4xl w-full mx-auto my-auto space-y-8 py-8">
          <div className="bg-white rounded-2xl p-6 sm:p-10 border border-[#E2EBF0] shadow-[0_4px_20px_rgba(15,23,42,0.06)] space-y-8">
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="w-14 h-14 bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] rounded-2xl flex items-center justify-center">
                <AlertTriangle size={28} />
              </div>

              <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#0F172A]">
                Acesso Suspenso — <span className="text-[#D97706]">Blindagem Inativa</span>
              </h1>

              <p className="text-sm md:text-base text-[#475569] leading-relaxed max-w-2xl">
                Detectamos que a assinatura do seu restaurante venceu ou não foi identificada. Para continuar utilizando as ferramentas de precificação, CMV e controle de lucros, escolha um plano abaixo para renovar com segurança via Stone.
              </p>

              {renewError && (
                <div className="w-full max-w-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs font-semibold px-4 py-3 rounded-xl">
                  {renewError}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              {[
                { id: 'starter' as const, name: 'BLINDADO', price: 'R$ 49,90/mês', desc: '1 Restaurante', highlight: false },
                { id: 'growth' as const, name: 'BLINDADO PLUS', price: 'R$ 79,90/mês', desc: 'Até 5 Filiais', highlight: true },
                { id: 'pro' as const, name: 'BLINDADO PRO', price: 'R$ 129,90/mês', desc: 'Filiais Ilimitadas', highlight: false },
              ].map((p) => (
                <button
                  key={p.id}
                  disabled={renewingPlanId !== null}
                  onClick={() => handleRenew(p.id)}
                  className={`rounded-2xl p-5 text-left transition duration-150 flex flex-col justify-between min-h-[160px] disabled:opacity-50 cursor-pointer border ${
                    p.highlight
                      ? 'bg-[#EFF6FF] border-[#93C5FD] hover:border-[#2563EB]'
                      : 'bg-[#F8FAFC] border-[#E2EBF0] hover:border-[#93C5FD] hover:bg-white'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-xs font-bold text-[#2563EB]">{p.name}</span>
                      <span className="text-[11px] font-semibold text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded-lg">
                        Stone
                      </span>
                    </div>
                    <div className="text-xl font-bold text-[#0F172A] tabular-nums">{p.price}</div>
                    <p className="text-xs text-[#64748B]">{p.desc}</p>
                  </div>
                  <div className={`w-full h-10 flex items-center justify-center rounded-[10px] font-semibold text-xs transition-colors ${
                    p.highlight
                      ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                      : 'bg-white border border-[#E2EBF0] text-[#0F172A] hover:border-[#2563EB] hover:text-[#2563EB]'
                  }`}>
                    {renewingPlanId === p.id ? 'Abrindo Checkout...' : 'Renovar Agora'}
                  </div>
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between border-t border-[#E2EBF0] pt-6 gap-4">
              <div className="text-left space-y-1">
                <p className="text-xs text-[#64748B]">
                  Logado como: <strong className="text-[#0F172A]">{user.email}</strong>
                </p>
                {profile?.planExpiry && (
                  <p className="text-xs text-[#64748B]">
                    Expiração registrada: {formatSubscriptionDatePtBr(profile.planExpiry, 'Data inválida')}
                  </p>
                )}
                {!profile?.planExpiry && detailedSub.reason === 'trial_missing_or_invalid_date' && (
                  <p className="text-xs text-[#B45309]">
                    Período de teste sem data de validade confirmada. Selecione um plano ou contate o suporte.
                  </p>
                )}
              </div>

              <button
                onClick={() => signOut()}
                className="w-full sm:w-auto h-10 px-5 rounded-[10px] bg-white hover:bg-[#F8FAFC] border border-[#E2EBF0] text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition cursor-pointer"
              >
                Sair da Conta
              </button>
            </div>
          </div>
        </div>

        <div className="text-center text-xs text-[#64748B]">
          Cardápio Blindado © 2026 · Gestão Financeira para Restaurantes
        </div>
      </div>
    );
  }

  // 3. Database Syncing Splash
  if (dbLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#93D7B4] text-[#0F172A] font-sans p-6">
        <div className="bg-white border border-[#E2EBF0] rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)] text-center space-y-5 max-w-sm w-full px-8 py-9">
          <Loader className="h-10 w-10 text-[#2563EB] animate-spin mx-auto" />
          <div className="space-y-1">
            <p className="text-base font-bold text-[#0F172A]">Sincronizando Nuvem</p>
            <p className="text-xs text-[#64748B]">Conectando ao banco e carregando fichas técnicas...</p>
          </div>

          {showOfflineFallback && (
            <div className="pt-2 animate-fade-in">
              <button
                onClick={() => {
                  const savedStores = localStorage.getItem(STORAGE_KEY_STORES);
                  const savedData = localStorage.getItem(STORAGE_KEY_DATA);
                  if (savedStores && savedData) {
                    try {
                      setStores(JSON.parse(savedStores));
                      setStoresData(migrateStoresData(JSON.parse(savedData)));
                      console.log("Recovered store data via user request.");
                    } catch (e) {
                      setStores([{ id: '1', name: 'Hamburgueria Local' }]);
                      setStoresData({ '1': { ...EMPTY_STATE, storeInfo: { id: '1', name: 'Hamburgueria Local' } } });
                    }
                  } else {
                    setStores([{ id: '1', name: 'Hamburgueria Local' }]);
                    setStoresData({ '1': { ...EMPTY_STATE, storeInfo: { id: '1', name: 'Hamburgueria Local' } } });
                  }
                  setDbLoading(false);
                }}
                className="w-full h-10 bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#2563EB] font-semibold px-4 rounded-[10px] border border-[#BFDBFE] transition text-xs cursor-pointer"
              >
                Entrar em Modo Offline (Carregar Cache)
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const selectedStoreInfo = stores.find(s => s.id === selectedStoreId);
  const currentStoreData = selectedStoreId 
    ? (storesData[selectedStoreId] || { ...EMPTY_STATE, storeInfo: selectedStoreInfo! })
    : undefined;

  const handlePurgeAllSalesData = async () => {
    const isTargetAdmin = user?.email?.toLowerCase().trim() === 'espacocarreiro@gmail.com';
    if (!isTargetAdmin && profile?.role !== 'admin') {
      alert("Acesso restrito: Apenas o administrador espacocarreiro@gmail.com tem permissão para esta operação.");
      return;
    }

    const confirmMsg = 
      "⚠️ AVISO CRÍTICO - ZERAR DADOS DE VENDAS:\n\n" +
      "Você está prestes a apagar completamente:\n" +
      "• Todos os pedidos da coleção 'brendi_orders' no Firestore;\n" +
      "• Todos os dados consolidados da coleção 'sales_data' no Firestore;\n" +
      "• Todos os dados de vendas salvas em 'Integrar Vendas';\n" +
      "• Os faturamentos gerados automaticamente pelas integrações.\n\n" +
      "🛡️ DADOS PRESERVADOS:\n" +
      "Fichas técnicas, ingredientes, despesas, combos, CFI e configurações permanecerão 100% INTACTOS.\n\n" +
      "Deseja realmente ZERAR todos os dados de vendas agora?";

    if (!window.confirm(confirmMsg)) return;

    try {
      setIsPurgingSales(true);
      const activeUid = emulatedUser ? emulatedUser.userId : (user ? user.uid : '');

      // 1. Purge Firestore brendi_orders & sales_data collections + local cache
      const { brendiCount, salesCount } = await purgeAllSalesDataAndBrendiOrders(activeUid);

      // 2. Clear salesTransactions and reset auto monthly revenue in current state for all stores
      setStoresData(prev => {
        const updated: Record<string, GlobalState> = {};
        Object.entries(prev).forEach(([sId, data]) => {
          const storeData = data as GlobalState;
          // Preserve only months that were manually entered by the user
          const filteredRevenue = (storeData.monthlyRevenue || []).filter(m => m.isManual === true);
          updated[sId] = {
            ...storeData,
            salesTransactions: [],
            monthlyRevenue: filteredRevenue
          };

          // Persist store update in Firestore
          if (activeUid) {
            const storeRef = doc(db, 'users', activeUid, 'stores', sId);
            setDoc(storeRef, cleanUndefined({
              ...updated[sId],
              id: sId,
              userId: activeUid,
              updatedAt: new Date().toISOString()
            }), { merge: true }).catch(err => console.warn("Error updating store in firestore:", err));
          }
        });

        try {
          localStorage.setItem(STORAGE_KEY_DATA, JSON.stringify(updated));
        } catch (e) {}

        return updated;
      });

      alert(`✅ Limpeza concluída com sucesso!\n\nDados zerados:\n• ${brendiCount} pedidos da Brendi excluídos\n• ${salesCount} registros de vendas excluídos\n• Vendas integradas e faturamentos automáticos zerados.\n\nSuas fichas técnicas, ingredientes, despesas e configurações permanecem 100% preservados.`);
    } catch (err: any) {
      console.error("Erro ao zerar dados de vendas:", err);
      alert("Ocorreu um erro ao tentar zerar os dados de vendas: " + (err.message || 'Erro desconhecido'));
    } finally {
      setIsPurgingSales(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen">
      {/* PROFESSIONAL ADMIN HUD EMULATOR FLOATING BAR */}
      {profile?.role === 'admin' && (
        <div className="fixed top-0 left-0 w-full z-50 group transition-transform duration-200 -translate-y-full hover:translate-y-0">
          <div className="bg-white text-[#0F172A] text-xs px-4 sm:px-6 py-2.5 font-medium flex flex-wrap items-center justify-between gap-2 border-b border-[#E2EBF0] shadow-[0_6px_20px_rgba(15,23,42,0.08)]">
            <div className="flex items-center gap-2.5">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#7C3AED] bg-[#F5F3FF] border border-[#DDD6FE] px-2.5 py-0.5 rounded-lg">
                <Shield className="h-3.5 w-3.5" /> ADMIN HUD
              </span>
              <span className="text-[#64748B] hidden sm:inline">
                Logado como: <strong className="text-[#0F172A]">{user.email}</strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Botão Zerar Dados de Vendas para o Administrador espacocarreiro@gmail.com */}
              {user?.email?.toLowerCase().trim() === 'espacocarreiro@gmail.com' && (
                <button
                  onClick={handlePurgeAllSalesData}
                  disabled={isPurgingSales}
                  className="flex items-center gap-1.5 bg-[#FEF2F2] hover:bg-[#DC2626] text-[#DC2626] hover:text-white text-xs font-semibold px-3 py-1.5 rounded-[10px] transition duration-150 border border-[#FECACA] disabled:opacity-50 cursor-pointer"
                  title="Apaga a coleção brendi_orders, zera sales_data e faturamentos automáticos gerados"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {isPurgingSales ? 'Limpando...' : 'Zerar Dados de Vendas'}
                </button>
              )}

              <div className="flex items-center gap-1.5 bg-[#F8FAFC] border border-[#E2EBF0] px-3 py-1.5 rounded-[10px]">
                <Users className="h-3.5 w-3.5 text-[#2563EB]" />
                <label className="text-xs font-semibold text-[#64748B]">Painel Cliente:</label>
                <select
                  value={emulatedUser?.userId || ''}
                  onChange={e => {
                    const val = e.target.value;
                    if (!val) {
                      setEmulatedUser(null);
                      setSelectedStoreId(null);
                      navigate(STORES_LIST_PATH);
                    } else {
                      const found = clients.find(c => c.userId === val);
                      if (found) {
                        setEmulatedUser({ userId: found.userId, email: found.email });
                        setSelectedStoreId(null); // Return to client store selector
                        navigate(STORES_LIST_PATH);
                      }
                    }
                  }}
                  className="bg-transparent border-none text-[#0F172A] focus:outline-none text-xs font-semibold cursor-pointer pr-2"
                >
                  <option value="">-- Minha Conta Própria --</option>
                  {clients.map(c => (
                    <option key={c.userId} value={c.userId}>
                      {c.email} {c.userId === user.uid ? '(Sua)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {emulatedUser && (
                <button
                  onClick={() => {
                    setEmulatedUser(null);
                    setSelectedStoreId(null);
                    navigate(STORES_LIST_PATH);
                  }}
                  className="flex items-center gap-1 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold px-3 py-1.5 rounded-[10px] transition duration-150 cursor-pointer"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" /> Voltar
                </button>
              )}

              <button
                onClick={() => signOut()}
                className="flex items-center gap-1 bg-[#F1F5F9] hover:bg-[#E2EBF0] text-[#334155] text-xs font-semibold px-3 py-1.5 rounded-[10px] transition duration-150 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Sair
              </button>
            </div>
          </div>
          {/* Dropdown Handle */}
          <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 bg-white text-[#7C3AED] text-[10px] font-bold px-3.5 py-1 rounded-b-xl border-b border-l border-r border-[#DDD6FE] flex items-center gap-1.5 shadow-sm cursor-pointer group-hover:opacity-0 transition-opacity">
            <Shield className="h-3 w-3" /> ADMIN HUD
          </div>
        </div>
      )}

      {/* RENDER CHANNELS VIA REACT ROUTER */}
      <Routes>
        <Route
          path={STORES_LIST_PATH}
          element={
            <div className="flex flex-col min-h-screen">
              <div className="flex-1">
                <StoreList 
                  stores={stores}
                  onSelectStore={(id) => {
                    try {
                      localStorage.setItem('cb_last_selected_store_id', id);
                    } catch {}
                    setSelectedStoreId(id);
                    navigate(buildStoreRoutePath(id, 'dashboard'));
                  }} 
                  onAddStore={handleAddStore}
                  onUpdateStore={handleUpdateStore}
                  onDeleteStore={handleDeleteStore}
                  onReplicate={handleReplicate}
                  bgPatternEnabled={bgPatternEnabled}
                  onBgPatternToggle={handleBgPatternToggle}
                  userEmail={user.email}
                  userRoleLabel={profile?.role === 'admin' ? 'Admin' : 'PRO'}
                  onSignOut={() => signOut()}
                  lastSelectedStoreId={(() => {
                    try {
                      return localStorage.getItem('cb_last_selected_store_id');
                    } catch {
                      return null;
                    }
                  })()}
                />
              </div>
              <div className="bg-[#93D7B4]">
                <GlobalFooter />
              </div>
              <UpdateNotification />
            </div>
          }
        />

        <Route
          path="/loja/:storeId/*"
          element={
            <StoreRouteEntry
              userId={activeUserId}
              stores={stores}
              storesData={storesData}
              storesLoaded={loadedStoresKeyRef.current === activeUserId}
              onSyncSelectedStore={setSelectedStoreId}
              onStateChange={handleStateChange}
              onSwitchStore={() => {
                setSelectedStoreId(null);
                navigate(STORES_LIST_PATH);
              }}
              onSignOut={() => signOut()}
              bgColor={bgColor}
              onBgColorChange={handleBgColorChange}
              bgPatternEnabled={bgPatternEnabled}
              onBgPatternToggle={handleBgPatternToggle}
              sidebarBgColor={sidebarBgColor}
              onSidebarBgColorChange={handleSidebarBgColorChange}
              onBackup={handleBackup}
              onRestore={handleRestore}
              lastBackupDate={lastBackupDate}
            />
          }
        />

        <Route path="/" element={<Navigate to={STORES_LIST_PATH} replace />} />
        <Route path="*" element={<Navigate to={STORES_LIST_PATH} replace />} />
      </Routes>

      {/* VERIFICAÇÃO DE RETORNO DE PAGAMENTO (SOMENTE VIA SERVIDOR) */}
      {(pendingPaymentReturn || paymentVerificationMessage) && (
        <div className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px] z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2EBF0] rounded-2xl max-w-md w-full p-6 shadow-[0_20px_50px_rgba(15,23,42,0.18)] text-center space-y-4 font-sans">
            <div className="mx-auto w-12 h-12 bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] rounded-2xl flex items-center justify-center">
              {pendingPaymentReturn ? <Loader className="animate-spin text-[#2563EB]" size={22} /> : <AlertTriangle size={22} />}
            </div>
            <h3 className="text-lg font-bold text-[#0F172A]">
              {pendingPaymentReturn ? 'Confirmando pagamento no servidor...' : 'Pagamento em processamento'}
            </h3>
            <p className="text-sm text-[#475569] leading-relaxed">
              {pendingPaymentReturn
                ? 'Aguarde enquanto validamos a confirmação oficial da Stone/Pagar.me.'
                : paymentVerificationMessage}
            </p>
            {!pendingPaymentReturn && (
              <button
                onClick={() => setPaymentVerificationMessage(null)}
                className="w-full h-10 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-[10px] font-semibold text-sm transition cursor-pointer"
              >
                Entendido
              </button>
            )}
          </div>
        </div>
      )}

      {showSuccessModal && (
        <div className="fixed inset-0 bg-[#0F172A]/45 backdrop-blur-[2px] z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#A7F3D0] rounded-2xl max-w-md w-full p-6 shadow-[0_20px_50px_rgba(15,23,42,0.18)] text-center space-y-5 font-sans">
            <div className="mx-auto w-14 h-14 bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] rounded-2xl flex items-center justify-center">
              <ShieldCheck size={30} />
            </div>

            <div className="space-y-2">
              <h3 className="text-xl font-bold text-[#0F172A] tracking-tight">Assinatura Ativada com Sucesso!</h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Parabéns! Sua conta foi atualizada com sucesso. Agora suas margens estão blindadas e seu faturamento está pronto para crescer!
              </p>
            </div>

            <div className="bg-[#F8FAFC] rounded-xl p-4 border border-[#E2EBF0] text-xs text-left space-y-2.5">
              <div className="flex items-center gap-2 text-[#0F172A]">
                <span className="text-[#059669] font-bold">✓</span>
                <span>Acesso total liberado</span>
              </div>
              <div className="flex items-center gap-2 text-[#0F172A]">
                <span className="text-[#059669] font-bold">✓</span>
                <span>Consultor Financeiro Xande ativo</span>
              </div>
              <div className="flex items-center gap-2 text-[#0F172A]">
                <span className="text-[#059669] font-bold">✓</span>
                <span>Sincronização em nuvem robusta</span>
              </div>
            </div>

            <button
              onClick={() => {
                setShowSuccessModal(false);
                const newUrl = window.location.pathname;
                window.history.replaceState({}, document.title, newUrl);
              }}
              className="w-full h-11 bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition rounded-[10px] font-semibold text-sm shadow-xs cursor-pointer"
            >
              Começar a Lucrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
