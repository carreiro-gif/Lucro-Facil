import { PricingChannelKey } from './pricingCalc';

export interface ChannelTheme {
  key: PricingChannelKey;
  label: string;
  /** Fundo da opção/aba selecionada */
  activeBg: string;
  /** Texto de alto contraste sobre activeBg */
  activeText: string;
  /** Borda da opção selecionada */
  activeBorder: string;
  /** Subtexto quando selecionado */
  activeSubtext: string;
  /** Classe combinada pronta para botões selecionados */
  selectedButtonClass: string;
  /** Classe combinada pronta para abas selecionadas */
  selectedTabClass: string;
  /** Badge/tint suave na cor do canal */
  softBadgeClass: string;
  /** Destaque de borda/ring no painel de configuração */
  panelAccentBorder: string;
  /** Ring de foco nos inputs */
  focusRingClass: string;
  /** Cor de texto de destaque (preço/título) */
  accentTextClass: string;
}

export const CHANNEL_THEMES: Record<PricingChannelKey, ChannelTheme> = {
  loja: {
    key: 'loja',
    label: 'Venda direta',
    activeBg: 'bg-purple-600',
    activeText: 'text-white',
    activeBorder: 'border-purple-600',
    activeSubtext: 'text-purple-100',
    selectedButtonClass:
      'bg-purple-600 text-white border-purple-600 shadow-sm shadow-purple-600/20',
    selectedTabClass:
      'bg-purple-600 text-white border-purple-600 shadow-sm',
    softBadgeClass:
      'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60',
    panelAccentBorder: 'border-purple-200 dark:border-purple-800/50',
    focusRingClass: 'focus:ring-purple-500/30 focus:border-purple-600',
    accentTextClass: 'text-purple-700 dark:text-purple-300',
  },
  ifood: {
    key: 'ifood',
    label: 'iFood',
    activeBg: 'bg-[#EA1D2C]',
    activeText: 'text-white',
    activeBorder: 'border-[#EA1D2C]',
    activeSubtext: 'text-red-100',
    selectedButtonClass:
      'bg-[#EA1D2C] text-white border-[#EA1D2C] shadow-sm shadow-red-600/20',
    selectedTabClass:
      'bg-[#EA1D2C] text-white border-[#EA1D2C] shadow-sm',
    softBadgeClass:
      'bg-red-50 dark:bg-red-950/40 text-[#C8102E] dark:text-red-300 border-red-200 dark:border-red-800/60',
    panelAccentBorder: 'border-red-200 dark:border-red-800/50',
    focusRingClass: 'focus:ring-[#EA1D2C]/30 focus:border-[#EA1D2C]',
    accentTextClass: 'text-[#C8102E] dark:text-red-400',
  },
  food99: {
    key: 'food99',
    label: '99Food',
    activeBg: 'bg-[#FFCC00]',
    activeText: 'text-slate-950',
    activeBorder: 'border-[#E5B800]',
    activeSubtext: 'text-slate-800',
    selectedButtonClass:
      'bg-[#FFCC00] text-slate-950 border-[#E5B800] shadow-sm shadow-amber-500/20',
    selectedTabClass:
      'bg-[#FFCC00] text-slate-950 border-[#E5B800] shadow-sm',
    softBadgeClass:
      'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-800/60',
    panelAccentBorder: 'border-amber-300 dark:border-amber-800/50',
    focusRingClass: 'focus:ring-amber-400/40 focus:border-amber-500',
    accentTextClass: 'text-amber-700 dark:text-amber-400',
  },
  keeta: {
    key: 'keeta',
    label: 'Keeta',
    activeBg: 'bg-emerald-600',
    activeText: 'text-white',
    activeBorder: 'border-emerald-600',
    activeSubtext: 'text-emerald-100',
    selectedButtonClass:
      'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20',
    selectedTabClass:
      'bg-emerald-600 text-white border-emerald-600 shadow-sm',
    softBadgeClass:
      'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
    panelAccentBorder: 'border-emerald-200 dark:border-emerald-800/50',
    focusRingClass: 'focus:ring-emerald-500/30 focus:border-emerald-600',
    accentTextClass: 'text-emerald-700 dark:text-emerald-400',
  },
};

export const UNSELECTED_OPTION_CLASS =
  'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800';
