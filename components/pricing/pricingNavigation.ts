export type PricingSectionKey = 'products' | 'combos';

export interface MenuSectionConfig {
  title: string;
  ids: string[];
}

export interface AppNavigationTarget {
  activeTab: string;
  pricingSection?: PricingSectionKey;
  subTab?: string;
  comboId?: string;
}

/**
 * Extrai e normaliza um ID de combo opcional vindo de eventos de navegação.
 */
export const resolveRequestedComboId = (rawComboId: unknown): string | undefined => {
  if (typeof rawComboId !== 'string') return undefined;
  const trimmed = rawComboId.trim();
  return trimmed ? trimmed : undefined;
};

/**
 * Normaliza destinos de navegação mantendo 100% de compatibilidade com a rota legada 'combos'.
 * Qualquer atalho para 'combos' passa a abrir a tela unificada de Precificação já na aba 'Combos'.
 */
export const resolveAppNavigationTarget = (
  rawTab: string,
  subTab?: string,
  comboId?: string
): AppNavigationTarget => {
  const normalizedTab = typeof rawTab === 'string' ? rawTab.trim() : 'dashboard';
  const normalizedSubTab = typeof subTab === 'string' ? subTab.trim() : undefined;
  const normalizedComboId = resolveRequestedComboId(comboId);

  if (normalizedTab === 'combos') {
    return {
      activeTab: 'pricing',
      pricingSection: 'combos',
      ...(normalizedComboId ? { comboId: normalizedComboId } : {}),
    };
  }

  if (normalizedTab === 'pricing') {
    if (normalizedSubTab === 'combos' || normalizedSubTab === 'products') {
      return {
        activeTab: 'pricing',
        pricingSection: normalizedSubTab,
        ...(normalizedSubTab === 'combos' && normalizedComboId
          ? { comboId: normalizedComboId }
          : {}),
      };
    }
    return {
      activeTab: 'pricing',
    };
  }

  return {
    activeTab: normalizedTab || 'dashboard',
    ...(normalizedSubTab ? { subTab: normalizedSubTab } : {}),
  };
};

/**
 * Valida e migra configurações personalizadas da sidebar ('lucro_facil_menu_sections')
 * preservando títulos e ordem escolhidos pelo usuário e tratando a unificação de 'combos' em 'pricing'.
 */
export const migrateSavedMenuSections = (
  sections: unknown,
  validIds: string[],
  defaultSections: MenuSectionConfig[]
): MenuSectionConfig[] => {
  if (!Array.isArray(sections) || sections.length === 0) {
    return defaultSections.map((sec) => ({ title: sec.title, ids: [...sec.ids] }));
  }

  const validIdSet = new Set(validIds);
  const foundIds = new Set<string>();
  const seenTitles = new Set<string>();

  const hasExplicitPricing = sections.some(
    (sec: any) =>
      sec &&
      typeof sec === 'object' &&
      Array.isArray(sec.ids) &&
      sec.ids.includes('pricing')
  );

  const hasExplicitCatalog = sections.some(
    (sec: any) =>
      sec &&
      typeof sec === 'object' &&
      Array.isArray(sec.ids) &&
      sec.ids.includes('catalog-central')
  );

  const getDefaultSectionTitle = (id: string): string => {
    const found = defaultSections.find((sec) => sec.ids.includes(id));
    return found ? found.title : 'SUPORTE';
  };

  const validated = sections
    .map((sec: any) => {
      if (!sec || typeof sec !== 'object' || !sec.title || !Array.isArray(sec.ids)) {
        return null;
      }
      const normalizedTitle = String(sec.title).trim().toUpperCase();
      if (!normalizedTitle || seenTitles.has(normalizedTitle)) {
        return null;
      }
      seenTitles.add(normalizedTitle);

      const cleanIds: string[] = [];
      for (const rawId of sec.ids) {
        if (typeof rawId !== 'string') continue;

        if (rawId === 'combos' && !validIdSet.has('combos')) {
          if (validIdSet.has('pricing') && !foundIds.has('pricing') && !hasExplicitPricing) {
            foundIds.add('pricing');
            cleanIds.push('pricing');
          }
          continue;
        }

        if (rawId === 'products' && !validIdSet.has('products')) {
          if (
            validIdSet.has('catalog-central') &&
            !foundIds.has('catalog-central') &&
            !hasExplicitCatalog
          ) {
            foundIds.add('catalog-central');
            cleanIds.push('catalog-central');
          }
          continue;
        }

        if (validIdSet.has(rawId) && !foundIds.has(rawId)) {
          foundIds.add(rawId);
          cleanIds.push(rawId);
        }
      }

      return {
        title: normalizedTitle,
        ids: cleanIds,
      };
    })
    .filter(Boolean) as MenuSectionConfig[];

  if (validated.length === 0) {
    return defaultSections.map((sec) => ({ title: sec.title, ids: [...sec.ids] }));
  }

  for (const id of validIds) {
    if (!foundIds.has(id)) {
      const defTitle = getDefaultSectionTitle(id);
      const targetSec = validated.find((v) => v.title === defTitle);
      if (targetSec) {
        targetSec.ids.push(id);
      } else {
        validated.push({ title: defTitle, ids: [id] });
      }
      foundIds.add(id);
    }
  }

  return validated;
};
