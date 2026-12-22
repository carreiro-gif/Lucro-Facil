import React, { useEffect } from 'react';
import { X, Info, Plus, Trash2, Check, Layers } from 'lucide-react';
import {
  Food99CampaignId,
  Food99DistanceBand,
  Food99FeeBaseMode,
  KeetaDistanceBand,
  KeetaFeeBaseMode,
  KeetaFreightMode,
  PlatformConfig,
} from '../../types';
import { IFoodLogo, Food99Logo, KeetaLogo } from '../PlatformLogos';
import {
  FOOD99_CAMPAIGN_CATALOG,
  cloneDistanceBands,
  resolveFood99EnabledCampaigns,
} from './food99Calc';
import { cloneKeetaDistanceBands } from './keetaCalc';
import { ContextualHelp } from './ContextualHelp';

interface PlatformDefaultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  platformConfig: PlatformConfig;
  updatePlatformConfig: (cfg: Partial<PlatformConfig>) => void;
  defaultProductProfitMargin?: number;
  defaultComboProfitMargin?: number;
  onUpdateDefaultMargins?: (margins: {
    productMargin?: number;
    comboMargin?: number;
  }) => void;
}

const CAMPAIGN_IDS: Array<Exclude<Food99CampaignId, 'none'>> = ['off_30', 'off_40', 'off_50'];

const KEETA_FREIGHT_MODES: Array<{
  id: KeetaFreightMode;
  label: string;
  desc: string;
}> = [
  {
    id: 'free_store',
    label: 'Frete grátis pela loja',
    desc: 'Loja absorve o frete grátis promocional definido.',
  },
  {
    id: 'charged_full',
    label: 'Frete integral ao cliente',
    desc: 'Cliente paga o frete integral da entrega.',
  },
  {
    id: 'partial_subsidy',
    label: 'Subsídio parcial',
    desc: 'Parte cobrada do cliente e parte absorvida pela loja.',
  },
  {
    id: 'delivery_discount',
    label: 'Desconto na entrega',
    desc: 'Separa desconto na taxa de entrega e participação da loja.',
  },
];

export const PlatformDefaultsModal: React.FC<PlatformDefaultsModalProps> = ({
  isOpen,
  onClose,
  platformConfig,
  updatePlatformConfig,
  defaultProductProfitMargin = 20,
  defaultComboProfitMargin = 15,
  onUpdateDefaultMargins,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const parseNum = (val: string, decimals = 2) => {
    const parsed = parseFloat(val.replace(',', '.'));
    return Number.isFinite(parsed) && parsed >= 0 ? Number(parsed.toFixed(decimals)) : 0;
  };

  const parseNullableNum = (val: string, decimals = 2): number | null => {
    const trimmed = val.trim();
    if (trimmed === '') return null;
    const parsed = parseFloat(trimmed.replace(',', '.'));
    return Number.isFinite(parsed) && parsed >= 0 ? Number(parsed.toFixed(decimals)) : null;
  };

  const food99Cfg = platformConfig.food99;
  const enabledCampaigns = resolveFood99EnabledCampaigns(food99Cfg);
  const distanceBands = cloneDistanceBands(food99Cfg.distanceBands);
  const feeBaseMode: Food99FeeBaseMode = food99Cfg.feeBaseMode ?? 'after_store_promo';
  const defaultLogisticsSelection = food99Cfg.defaultLogisticsSelection ?? 'band';
  const defaultBandId = food99Cfg.defaultDistanceBandId ?? distanceBands[0]?.id ?? 'band_0_3';
  const defaultFreeDeliveryActive = Boolean(food99Cfg.defaultFreeDeliveryActive);

  const keetaCfg = platformConfig.keeta;
  const keetaBands = cloneKeetaDistanceBands(keetaCfg.distanceBands);
  const keetaFeeBaseMode: KeetaFeeBaseMode = keetaCfg.feeBaseMode ?? 'after_store_promo';
  const keetaDefaultLogisticsSelection = keetaCfg.defaultLogisticsSelection ?? 'band';
  const keetaDefaultBandId =
    keetaCfg.defaultDistanceBandId ?? keetaBands[0]?.id ?? 'keeta_band_0_3';
  const keetaDefaultFreightMode: KeetaFreightMode = keetaCfg.defaultFreightMode ?? 'free_store';
  const keetaDefaultConfirmedPlatform = Boolean(
    keetaCfg.defaultDeliveryDiscountConfirmedPlatformReimbursed
  );

  const patchFood99 = (patch: Partial<PlatformConfig['food99']>) => {
    updatePlatformConfig({
      food99: {
        ...food99Cfg,
        ...patch,
      },
    });
  };

  const patchKeeta = (patch: Partial<PlatformConfig['keeta']>) => {
    updatePlatformConfig({
      keeta: {
        ...keetaCfg,
        ...patch,
      },
    });
  };

  const handleToggleCampaign = (id: Exclude<Food99CampaignId, 'none'>) => {
    patchFood99({
      enabledCampaigns: {
        ...enabledCampaigns,
        [id]: !enabledCampaigns[id],
      },
    });
  };

  const handleBandCostChange = (bandId: string, raw: string) => {
    patchFood99({
      distanceBands: distanceBands.map((b) =>
        b.id === bandId ? { ...b, cost: parseNullableNum(raw) } : b
      ),
    });
  };

  const handleBandLabelChange = (bandId: string, label: string) => {
    patchFood99({
      distanceBands: distanceBands.map((b) => (b.id === bandId ? { ...b, label } : b)),
    });
  };

  const handleAddBand = () => {
    const nextIdx = distanceBands.length + 1;
    const newBand: Food99DistanceBand = {
      id: `band_${Date.now()}_${nextIdx}`,
      label: `Faixa ${nextIdx}`,
      cost: null,
    };
    patchFood99({
      distanceBands: [...distanceBands, newBand],
    });
  };

  const handleRemoveBand = (bandId: string) => {
    if (distanceBands.length <= 1) return;
    const nextBands = distanceBands.filter((b) => b.id !== bandId);
    patchFood99({
      distanceBands: nextBands,
      defaultDistanceBandId:
        defaultBandId === bandId ? nextBands[0]?.id : defaultBandId,
    });
  };

  const handleKeetaBandChange = (
    bandId: string,
    patch: Partial<KeetaDistanceBand>
  ) => {
    patchKeeta({
      distanceBands: keetaBands.map((b) => (b.id === bandId ? { ...b, ...patch } : b)),
    });
  };

  const handleAddKeetaBand = () => {
    const nextIdx = keetaBands.length + 1;
    const lastBand = keetaBands[keetaBands.length - 1];
    const startKm = lastBand?.maxKm ?? null;
    const newBand: KeetaDistanceBand = {
      id: `keeta_band_${Date.now()}_${nextIdx}`,
      label: startKm !== null ? `${startKm} a ${startKm + 2} km` : `Faixa ${nextIdx}`,
      minKm: startKm,
      maxKm: startKm !== null ? startKm + 2 : null,
      logisticsCost: null,
      customerFreight: null,
      deliveryDiscount: null,
    };
    patchKeeta({
      distanceBands: [...keetaBands, newBand],
    });
  };

  const handleRemoveKeetaBand = (bandId: string) => {
    if (keetaBands.length <= 1) return;
    const nextBands = keetaBands.filter((b) => b.id !== bandId);
    patchKeeta({
      distanceBands: nextBands,
      defaultDistanceBandId:
        keetaDefaultBandId === bandId ? nextBands[0]?.id : keetaDefaultBandId,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="platform-defaults-title"
    >
      <div
        className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#0f111a]">
          <div>
            <div className="flex items-center gap-1.5">
              <h3
                id="platform-defaults-title"
                className="text-base font-bold text-gray-900 dark:text-white tracking-tight"
              >
                Configuração Global dos Marketplaces
              </h3>
              <ContextualHelp
                testId="global-modal-help-header"
                title="Padrões globais da loja"
                text="Define as taxas contratuais padrão de iFood, 99Food e Keeta para a loja ativa. Produtos sem ajuste individual herdam automaticamente esses parâmetros."
              />
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Taxas padrão e contrato desta loja aplicados aos produtos sem ajuste individual.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-200/60 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 text-xs text-gray-600 dark:text-gray-300">
            <Info size={16} className="text-brand-red shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Alterações nas taxas de marketplace atualizam automaticamente os itens que herdam o padrão global da loja. Já as margens padrão valem exclusivamente para novos cadastros, sem sobrescrever produtos ou combos existentes.
            </p>
          </div>

          {onUpdateDefaultMargins && (
            <div
              data-testid="global-default-margins-section"
              className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950/60 p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-gray-800">
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                      Margens Padrão de Novos Cadastros
                    </h4>
                    <ContextualHelp
                      testId="global-modal-help-default-margins"
                      title="Margens padrão iniciais"
                      text="Define a meta de lucro inicial sugerida ao cadastrar um novo produto ou combo nesta loja. Itens já cadastrados preservam suas margens e preços praticados."
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                    Aplicadas somente a novos produtos e combos criados a partir de agora.
                  </p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 shrink-0">
                  Não altera itens já cadastrados
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <label
                      htmlFor="global-default-product-margin-input"
                      className="text-xs font-medium text-gray-600 dark:text-gray-400"
                    >
                      Margem padrão de Produtos novos (%)
                    </label>
                    <ContextualHelp
                      testId="global-margin-help-product"
                      title="Margem padrão de Produtos novos"
                      text="Valor inicial preenchido ao criar um novo produto na Ficha Técnica (padrão inicial: 20%). Não altera produtos já existentes."
                    />
                  </div>
                  <input
                    id="global-default-product-margin-input"
                    data-testid="global-default-product-margin"
                    type="number"
                    step="0.5"
                    min="0"
                    max="95"
                    value={
                      Number.isFinite(defaultProductProfitMargin)
                        ? defaultProductProfitMargin
                        : 20
                    }
                    onChange={(e) =>
                      onUpdateDefaultMargins({
                        productMargin: Math.min(95, parseNum(e.target.value)),
                      })
                    }
                    className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-red/30 focus:border-brand-red transition-colors"
                  />
                </div>

                <div>
                  <div className="flex items-center gap-1 mb-1">
                    <label
                      htmlFor="global-default-combo-margin-input"
                      className="text-xs font-medium text-gray-600 dark:text-gray-400"
                    >
                      Margem padrão de Combos novos (%)
                    </label>
                    <ContextualHelp
                      testId="global-margin-help-combo"
                      title="Margem padrão de Combos novos"
                      text="Valor inicial preenchido ao montar um novo combo na Precificação (padrão inicial: 15%). Não altera combos já existentes."
                    />
                  </div>
                  <input
                    id="global-default-combo-margin-input"
                    data-testid="global-default-combo-margin"
                    type="number"
                    step="0.5"
                    min="0"
                    max="95"
                    value={
                      Number.isFinite(defaultComboProfitMargin)
                        ? defaultComboProfitMargin
                        : 15
                    }
                    onChange={(e) =>
                      onUpdateDefaultMargins({
                        comboMargin: Math.min(95, parseNum(e.target.value)),
                      })
                    }
                    className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-red/30 focus:border-brand-red transition-colors"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* iFood */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950/60 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-gray-800">
                <div className="flex items-center gap-2.5">
                  <IFoodLogo className="w-6 h-6 shrink-0" />
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">iFood</h4>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">Padrão global da loja</p>
                  </div>
                </div>
                <ContextualHelp
                  testId="global-modal-help-ifood"
                  title="Padrão global do iFood"
                  text="Taxas padrão aplicadas aos produtos no canal iFood que não possuem edição individual."
                />
              </div>
              <div className="space-y-3">
                <FieldNumber
                  label="Comissão Base (%)"
                  value={platformConfig.ifood.fee}
                  helpTestId="global-ifood-help-fee"
                  helpTitle="Comissão base iFood"
                  helpText="Percentual cobrado pelo iFood conforme seu plano contratual (ex.: Plano Básico ou Plano Entrega)."
                  onChange={(v) => updatePlatformConfig({ ifood: { ...platformConfig.ifood, fee: parseNum(v) } })}
                />
                <FieldNumber
                  label="Pagamento Online (%)"
                  value={platformConfig.ifood.onlinePayment}
                  helpTestId="global-ifood-help-online"
                  helpTitle="Pagamento online iFood"
                  helpText="Taxa adicional cobrada nos pedidos pagos pelo aplicativo ou carteira digital."
                  onChange={(v) =>
                    updatePlatformConfig({ ifood: { ...platformConfig.ifood, onlinePayment: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Antecipação (%)"
                  value={platformConfig.ifood.anticipation}
                  helpTestId="global-ifood-help-anticipation"
                  helpTitle="Antecipação iFood"
                  helpText="Percentual cobrado caso o repasse semanal antecipado esteja ativo no contrato."
                  onChange={(v) =>
                    updatePlatformConfig({ ifood: { ...platformConfig.ifood, anticipation: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Entrega Padrão (R$)"
                  value={platformConfig.ifood.delivery}
                  helpTestId="global-ifood-help-delivery"
                  helpTitle="Entrega padrão iFood"
                  helpText="Valor padrão de entrega utilizado na precificação base dos produtos no iFood."
                  onChange={(v) =>
                    updatePlatformConfig({ ifood: { ...platformConfig.ifood, delivery: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Cupom Inteligente / CI (R$)"
                  value={platformConfig.ifood.ciValue}
                  helpTestId="global-ifood-help-ci"
                  helpTitle="Cupom Inteligente / CI"
                  helpText="Valor de subsídio utilizado na coluna PV CI da tabela para simular preços com Cupom Inteligente."
                  onChange={(v) =>
                    updatePlatformConfig({ ifood: { ...platformConfig.ifood, ciValue: parseNum(v) } })
                  }
                />
              </div>
            </div>

            {/* 99Food */}
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-gray-950/60 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-gray-800">
                <div className="flex items-center gap-2.5">
                  <Food99Logo className="w-6 h-6 shrink-0" />
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">99Food</h4>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">Taxas contratuais da loja</p>
                  </div>
                </div>
                <ContextualHelp
                  testId="global-modal-help-food99"
                  title="Taxas contratuais da 99Food"
                  text="Taxas reais do seu contrato na 99Food por modalidade logística. Aceita 0% quando aplicável."
                />
              </div>
              <div className="space-y-3">
                <FieldNumber
                  label="Comissão Logística 99Food (%)"
                  step="0.01"
                  value={food99Cfg.platformDeliveryFee ?? food99Cfg.fee}
                  helpTestId="global-food99-help-platform-fee"
                  helpTitle="Comissão com Logística 99Food"
                  helpText="Comissão contratual usada quando a entrega é feita pela logística da 99Food."
                  onChange={(v) => patchFood99({ platformDeliveryFee: parseNum(v) })}
                />
                <FieldNumber
                  label="Comissão Logística Própria (%)"
                  step="0.01"
                  value={food99Cfg.fee}
                  helpTestId="global-food99-help-own-fee"
                  helpTitle="Comissão com Logística própria"
                  helpText="Comissão contratual usada quando a entrega é feita com entregador da loja."
                  onChange={(v) => patchFood99({ fee: parseNum(v) })}
                />
                <FieldNumber
                  label="Pagamento Online (%)"
                  step="0.01"
                  value={food99Cfg.onlinePayment}
                  helpTestId="global-food99-help-online"
                  helpTitle="Pagamento online 99Food"
                  helpText="Taxa de processamento financeiro cobrada por pedido pago no aplicativo (inclusive vale-refeição)."
                  onChange={(v) => patchFood99({ onlinePayment: parseNum(v) })}
                />
                <FieldNumber
                  label="Antecipação (%) — padrão 0%"
                  step="0.01"
                  value={food99Cfg.anticipation}
                  helpTestId="global-food99-help-anticipation"
                  helpTitle="Antecipação 99Food"
                  helpText="Taxa de antecipação semanal quando contratada. Informe 0% se não utilizar."
                  onChange={(v) => patchFood99({ anticipation: parseNum(v) })}
                />
                <FieldNumber
                  label="Entrega Própria Padrão (R$)"
                  step="0.01"
                  value={food99Cfg.delivery}
                  helpTestId="global-food99-help-delivery"
                  helpTitle="Entrega própria padrão"
                  helpText="Valor de referência do entregador próprio quando operando na modalidade de logística própria."
                  onChange={(v) => patchFood99({ delivery: parseNum(v) })}
                />
              </div>
            </div>

            {/* Keeta */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-white dark:bg-gray-950/60 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-gray-800">
                <div className="flex items-center gap-2.5">
                  <KeetaLogo className="w-6 h-6 shrink-0" />
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">Keeta</h4>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">Taxas contratuais da loja</p>
                  </div>
                </div>
                <ContextualHelp
                  testId="global-modal-help-keeta"
                  title="Taxas contratuais da Keeta"
                  text="Taxas reais do seu contrato na Keeta separando Logística Keeta e Logística própria. Aceita 0% explicitamente sem pisos ocultos."
                />
              </div>
              <div className="space-y-3">
                <FieldNumber
                  label="Comissão Logística Keeta (%)"
                  step="0.01"
                  value={keetaCfg.platformDeliveryFee ?? keetaCfg.fee}
                  helpTestId="global-keeta-help-platform-fee"
                  helpTitle="Comissão com Logística Keeta"
                  helpText="Percentual cobrado pela Keeta quando a entrega é operada pela logística da plataforma. Aceita 0%."
                  onChange={(v) => patchKeeta({ platformDeliveryFee: parseNum(v) })}
                />
                <FieldNumber
                  label="Comissão Logística Própria (%)"
                  step="0.01"
                  value={keetaCfg.fee}
                  helpTestId="global-keeta-help-own-fee"
                  helpTitle="Comissão com Logística própria"
                  helpText="Percentual cobrado pela Keeta quando a entrega é realizada pelo entregador da loja. Aceita 0%."
                  onChange={(v) => patchKeeta({ fee: parseNum(v) })}
                />
                <FieldNumber
                  label="Pagamento Online (%)"
                  step="0.01"
                  value={keetaCfg.onlinePayment}
                  helpTestId="global-keeta-help-online"
                  helpTitle="Pagamento online Keeta"
                  helpText="Taxa percentual de processamento online configurada para os pedidos da Keeta (aceita 0%)."
                  onChange={(v) => patchKeeta({ onlinePayment: parseNum(v) })}
                />
                <FieldNumber
                  label="Antecipação (%) — padrão 0%"
                  step="0.01"
                  value={keetaCfg.anticipation}
                  helpTestId="global-keeta-help-anticipation"
                  helpTitle="Antecipação Keeta"
                  helpText="Informe 0% se não houver taxa de antecipação no seu contrato ou o percentual contratado."
                  onChange={(v) => patchKeeta({ anticipation: parseNum(v) })}
                />
                <FieldNumber
                  label="Entrega Própria Padrão (R$)"
                  step="0.01"
                  value={keetaCfg.delivery}
                  helpTestId="global-keeta-help-delivery"
                  helpTitle="Entrega própria padrão Keeta"
                  helpText="Custo padrão pago ao entregador próprio quando operando na modalidade Logística própria."
                  onChange={(v) => patchKeeta({ delivery: parseNum(v) })}
                />
              </div>
            </div>
          </div>

          {/* Configurações avançadas por loja — 99Food */}
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/15 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-amber-200/70 dark:border-amber-800/40">
              <div className="flex items-center gap-2.5">
                <Food99Logo className="w-6 h-6 shrink-0" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                      Contrato e Logística 99Food — Padrões da Loja
                    </h4>
                    <ContextualHelp
                      testId="global-food99-help-section"
                      title="Contrato e Logística 99Food"
                      text="Parametriza faixas de distância, campanhas habilitadas, base das taxas, sobretaxa, rateio e frete padrão salvos para esta loja."
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Campanhas habilitadas, faixas de distância da Logística 99Food e parâmetros operacionais salvos por unidade.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Faixas de distância */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        Faixas de distância (Logística 99Food)
                      </p>
                      <ContextualHelp
                        testId="global-food99-help-bands"
                        title="Faixas de distância 99Food"
                        text="Informe os custos reais por faixa de km do seu contrato. Campos vazios ficam sem valor e não entram no cálculo da média."
                      />
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Preencha apenas os valores reais do seu contrato. Campos vazios não inventam custo.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleAddBand}
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-gray-900 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Plus size={12} />
                      <span>Nova faixa</span>
                    </button>
                    <ContextualHelp
                      testId="global-food99-help-add-band"
                      title="Adicionar faixa 99Food"
                      text="Cria uma nova linha de faixa de distância para registrar o custo logístico correspondente."
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  {distanceBands.map((band) => (
                    <div
                      key={band.id}
                      className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800"
                    >
                      <input
                        type="text"
                        value={band.label}
                        onChange={(e) => handleBandLabelChange(band.id, e.target.value)}
                        aria-label={`Nome da faixa ${band.label}`}
                        className="flex-1 min-w-0 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md px-2.5 py-1.5 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                      />
                      <div className="relative w-28 shrink-0">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-gray-400">
                          R$
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="Não inf."
                          value={band.cost === null ? '' : band.cost}
                          onChange={(e) => handleBandCostChange(band.id, e.target.value)}
                          aria-label={`Valor da faixa ${band.label}`}
                          className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md pl-7 pr-2 py-1.5 text-xs font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                        />
                      </div>
                      {distanceBands.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveBand(band.id)}
                          aria-label={`Remover faixa ${band.label}`}
                          className="p-1.5 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="flex items-center gap-1 mb-1">
                      <label className="text-xs font-medium text-gray-600 dark:text-gray-400">
                        Seleção padrão na simulação
                      </label>
                      <ContextualHelp
                        testId="global-food99-help-selection"
                        title="Seleção padrão de logística"
                        text="Define se a simulação na 99Food inicia usando uma faixa específica ou a média automática das faixas preenchidas."
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => patchFood99({ defaultLogisticsSelection: 'band' })}
                        className={`px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          defaultLogisticsSelection === 'band'
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        Por faixa
                      </button>
                      <button
                        type="button"
                        onClick={() => patchFood99({ defaultLogisticsSelection: 'average' })}
                        className={`px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          defaultLogisticsSelection === 'average'
                            ? 'bg-amber-500 text-slate-950 border-amber-500'
                            : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        Média faixas
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-1 mb-1">
                      <label className="text-xs font-medium text-gray-600 dark:text-gray-400">
                        Faixa padrão inicial
                      </label>
                      <ContextualHelp
                        testId="global-food99-help-default-band"
                        title="Faixa padrão inicial"
                        text="Faixa pré-selecionada ao abrir uma nova simulação na 99Food no modo Por faixa."
                      />
                    </div>
                    <select
                      value={defaultBandId}
                      onChange={(e) => patchFood99({ defaultDistanceBandId: e.target.value })}
                      className="w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    >
                      {distanceBands.map((band) => (
                        <option key={band.id} value={band.id}>
                          {band.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Campanhas + Operação padrão */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                      Campanhas promocionais habilitadas no contrato
                    </p>
                    <ContextualHelp
                      testId="global-food99-help-campaigns"
                      title="Campanhas habilitadas 99Food"
                      text="Habilite apenas as campanhas oficiais que esta unidade participa para evitar uso acidental de coparticipações inexistentes."
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Ative apenas as campanhas que esta loja realmente participa na 99Food.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {CAMPAIGN_IDS.map((id) => {
                      const meta = FOOD99_CAMPAIGN_CATALOG[id];
                      const active = enabledCampaigns[id];
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => handleToggleCampaign(id)}
                          aria-pressed={active}
                          className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-amber-500 text-slate-950 border-amber-500'
                              : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold">{meta.shortLabel}</span>
                            {active && <Check size={13} />}
                          </div>
                          <span
                            className={`block text-[10px] mt-0.5 ${
                              active ? 'text-slate-900' : 'text-gray-400'
                            }`}
                          >
                            99 devolve {meta.platformShareOfDiscountPct}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                      Base de cálculo das taxas sobre promoções
                    </p>
                    <ContextualHelp
                      testId="global-food99-help-feebase"
                      title="Base de cálculo das taxas 99Food"
                      text="Define se comissão e processamento incidem sobre o ganho após coparticipação (padrão) ou sobre o valor pago pelo cliente após o desconto total."
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => patchFood99({ feeBaseMode: 'after_store_promo' })}
                      className={`px-3 py-2 rounded-lg border text-left text-xs font-semibold transition-colors cursor-pointer ${
                        feeBaseMode === 'after_store_promo'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      Ganhos da loja (após coparticipação)
                    </button>
                    <button
                      type="button"
                      onClick={() => patchFood99({ feeBaseMode: 'after_customer_discount' })}
                      className={`px-3 py-2 rounded-lg border text-left text-xs font-semibold transition-colors cursor-pointer ${
                        feeBaseMode === 'after_customer_discount'
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      Valor pago pelo cliente (após desconto)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <FieldNumber
                    label="Sobretaxa padrão (R$)"
                    step="0.01"
                    value={food99Cfg.defaultSurcharge ?? 0}
                    helpTestId="global-food99-help-surcharge"
                    helpTitle="Sobretaxa padrão 99Food"
                    helpText="Valor extra de sobretaxa operacional aplicado por padrão nas simulações desta loja."
                    onChange={(v) => patchFood99({ defaultSurcharge: parseNum(v) })}
                  />
                  <div>
                    <div className="flex items-center gap-1 mb-1">
                      <label className="text-xs font-medium text-gray-600 dark:text-gray-400 flex items-center gap-1">
                        <Layers size={12} />
                        <span>Itens por pedido (rateio)</span>
                      </label>
                      <ContextualHelp
                        testId="global-food99-help-rateio"
                        title="Itens por pedido (rateio 99Food)"
                        text="Quantidade média de itens no carrinho para diluir custos fixos do pedido (logística, sobretaxa e frete grátis)."
                      />
                    </div>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      placeholder="1 (sem rateio)"
                      value={
                        food99Cfg.defaultItemsPerOrder && food99Cfg.defaultItemsPerOrder > 1
                          ? food99Cfg.defaultItemsPerOrder
                          : ''
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          patchFood99({ defaultItemsPerOrder: null });
                          return;
                        }
                        const n = parseFloat(raw.replace(',', '.'));
                        patchFood99({
                          defaultItemsPerOrder: Number.isFinite(n) && n > 1 ? Number(n.toFixed(2)) : null,
                        });
                      }}
                      className="w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1">
                        <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                          Entrega grátis padrão na 99Food
                        </p>
                        <ContextualHelp
                          testId="global-food99-help-freedelivery"
                          title="Entrega grátis padrão 99Food"
                          text="Define se as simulações da loja iniciam com frete grátis bancado pela loja ou frete cobrado do cliente."
                        />
                      </div>
                      <p className="text-[11px] text-gray-500 dark:text-gray-400">
                        {defaultFreeDeliveryActive
                          ? 'Ativa: informe quanto a loja banca por pedido.'
                          : 'Desativada: frete padrão pago pelo cliente.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        patchFood99({ defaultFreeDeliveryActive: !defaultFreeDeliveryActive })
                      }
                      aria-pressed={defaultFreeDeliveryActive}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        defaultFreeDeliveryActive
                          ? 'bg-amber-500 text-slate-950 border-amber-500'
                          : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                      }`}
                    >
                      {defaultFreeDeliveryActive ? 'Ativa' : 'Inativa'}
                    </button>
                  </div>

                  {defaultFreeDeliveryActive ? (
                    <FieldNumber
                      label="Frete grátis que a loja banca (R$)"
                      step="0.01"
                      value={food99Cfg.defaultFreeDeliveryStoreCost ?? 0}
                      helpTestId="global-food99-help-freedelivery-cost"
                      helpTitle="Custo do frete grátis na 99Food"
                      helpText="Valor de frete grátis assumido pela loja por pedido na modalidade padrão."
                      onChange={(v) => patchFood99({ defaultFreeDeliveryStoreCost: parseNum(v) })}
                    />
                  ) : (
                    <FieldNumber
                      label="Frete cobrado do cliente padrão (R$)"
                      step="0.01"
                      value={food99Cfg.defaultCustomerFreight ?? 0}
                      helpTestId="global-food99-help-customer-freight"
                      helpTitle="Frete pago pelo cliente na 99Food"
                      helpText="Valor exibido ao cliente no recibo quando a entrega grátis não está ativa."
                      onChange={(v) => patchFood99({ defaultCustomerFreight: parseNum(v) })}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Configurações avançadas por loja — Keeta */}
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/15 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-200/70 dark:border-emerald-800/40">
              <div className="flex items-center gap-2.5">
                <KeetaLogo className="w-6 h-6 shrink-0" />
                <div>
                  <div className="flex items-center gap-1.5">
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                      Contrato e Logística Keeta — Padrões da Loja
                    </h4>
                    <ContextualHelp
                      testId="global-keeta-help-section"
                      title="Contrato e Logística Keeta"
                      text="Faixas de distância editáveis e persistentes por loja, modo de frete padrão, confirmação de subsídio da plataforma e base de incidência das taxas."
                    />
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    Faixas de km (custo logístico, frete ao cliente e desconto na entrega), base de taxas e padrão operacional da unidade.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Faixas de distância Keeta */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                        Faixas de distância (Logística Keeta)
                      </p>
                      <ContextualHelp
                        testId="global-keeta-help-bands"
                        title="Faixas de distância da Keeta"
                        text="Cadastre as faixas reais de km do seu contrato. Campos em branco permanecem não informados e não entram no cálculo da média das faixas."
                      />
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400">
                      Preencha apenas valores reais do contrato. Campos vazios não inventam custo.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleAddKeetaBand}
                      className="px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-gray-900 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Plus size={12} />
                      <span>Nova faixa</span>
                    </button>
                    <ContextualHelp
                      testId="global-keeta-help-add-band"
                      title="Adicionar faixa Keeta"
                      text="Adiciona uma nova faixa de quilometragem com custo logístico, frete ao cliente e desconto na entrega opcionais."
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  {keetaBands.map((band) => (
                    <div
                      key={band.id}
                      className="p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={band.label}
                          onChange={(e) =>
                            handleKeetaBandChange(band.id, { label: e.target.value })
                          }
                          aria-label={`Nome da faixa Keeta ${band.label}`}
                          className="flex-1 min-w-0 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md px-2.5 py-1.5 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                        />
                        <div className="w-20 shrink-0">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            placeholder="Min km"
                            value={band.minKm ?? ''}
                            onChange={(e) =>
                              handleKeetaBandChange(band.id, {
                                minKm: parseNullableNum(e.target.value, 1),
                              })
                            }
                            aria-label={`Km mínimo ${band.label}`}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md px-2 py-1.5 text-xs font-semibold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          />
                        </div>
                        <div className="w-20 shrink-0">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            placeholder="Máx km"
                            value={band.maxKm ?? ''}
                            onChange={(e) =>
                              handleKeetaBandChange(band.id, {
                                maxKm: parseNullableNum(e.target.value, 1),
                              })
                            }
                            aria-label={`Km máximo ${band.label}`}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md px-2 py-1.5 text-xs font-semibold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          />
                        </div>
                        {keetaBands.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveKeetaBand(band.id)}
                            aria-label={`Remover faixa Keeta ${band.label}`}
                            className="p-1.5 rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-gray-500 dark:text-gray-400 mb-0.5">
                            Custo logístico (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Não inf."
                            value={band.logisticsCost ?? ''}
                            onChange={(e) =>
                              handleKeetaBandChange(band.id, {
                                logisticsCost: parseNullableNum(e.target.value),
                              })
                            }
                            aria-label={`Custo logístico Keeta ${band.label}`}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md px-2 py-1.5 text-xs font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-gray-500 dark:text-gray-400 mb-0.5">
                            Frete cliente (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Não inf."
                            value={band.customerFreight ?? ''}
                            onChange={(e) =>
                              handleKeetaBandChange(band.id, {
                                customerFreight: parseNullableNum(e.target.value),
                              })
                            }
                            aria-label={`Frete cliente Keeta ${band.label}`}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md px-2 py-1.5 text-xs font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-gray-500 dark:text-gray-400 mb-0.5">
                            Desc. entrega (R$)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="Não inf."
                            value={band.deliveryDiscount ?? ''}
                            onChange={(e) =>
                              handleKeetaBandChange(band.id, {
                                deliveryDiscount: parseNullableNum(e.target.value),
                              })
                            }
                            aria-label={`Desconto entrega Keeta ${band.label}`}
                            className="w-full bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-md px-2 py-1.5 text-xs font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="flex items-center gap-1 mb-1">
                      <label className="text-xs font-medium text-gray-600 dark:text-gray-400">
                        Seleção padrão na simulação
                      </label>
                      <ContextualHelp
                        testId="global-keeta-help-selection"
                        title="Seleção padrão de faixa Keeta"
                        text="Escolha se a simulação na Keeta abre por faixa selecionada ou pela média automática apenas das faixas preenchidas."
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => patchKeeta({ defaultLogisticsSelection: 'band' })}
                        className={`px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          keetaDefaultLogisticsSelection === 'band'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        Por faixa
                      </button>
                      <button
                        type="button"
                        onClick={() => patchKeeta({ defaultLogisticsSelection: 'average' })}
                        className={`px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                          keetaDefaultLogisticsSelection === 'average'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        Média faixas
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center gap-1 mb-1">
                      <label className="text-xs font-medium text-gray-600 dark:text-gray-400">
                        Faixa padrão inicial
                      </label>
                      <ContextualHelp
                        testId="global-keeta-help-default-band"
                        title="Faixa padrão inicial Keeta"
                        text="Faixa de distância selecionada inicialmente ao abrir a simulação da Keeta."
                      />
                    </div>
                    <select
                      value={keetaDefaultBandId}
                      onChange={(e) => patchKeeta({ defaultDistanceBandId: e.target.value })}
                      className="w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-xs font-bold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    >
                      {keetaBands.map((band) => (
                        <option key={band.id} value={band.id}>
                          {band.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Base de taxas + Frete + Rateio Keeta */}
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                      Base de cálculo das taxas da Keeta
                    </p>
                    <ContextualHelp
                      testId="global-keeta-help-feebase"
                      title="Base de incidência das taxas Keeta"
                      text="Define se comissão, pagamento online e antecipação incidem após a promoção da loja (padrão), após o desconto total ao cliente ou sobre o preço cheio."
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { id: 'after_store_promo' as const, label: 'Após promo da loja' },
                      { id: 'after_customer_discount' as const, label: 'Pago pelo cliente' },
                      { id: 'before_discount' as const, label: 'Preço cheio' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => patchKeeta({ feeBaseMode: opt.id })}
                        className={`px-3 py-2 rounded-lg border text-left text-xs font-semibold transition-colors cursor-pointer ${
                          keetaFeeBaseMode === opt.id
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-bold text-gray-800 dark:text-gray-200">
                      Modalidade padrão de frete na Keeta
                    </p>
                    <ContextualHelp
                      testId="global-keeta-help-freight-mode"
                      title="Modalidade de frete padrão Keeta"
                      text="Define o comportamento inicial do frete ao simular na Keeta: frete grátis bancado pela loja, integral ao cliente, subsídio parcial ou desconto na entrega."
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {KEETA_FREIGHT_MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => patchKeeta({ defaultFreightMode: m.id })}
                        className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          keetaDefaultFreightMode === m.id
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        <span className="block text-xs font-bold">{m.label}</span>
                        <span
                          className={`block text-[10px] mt-0.5 ${
                            keetaDefaultFreightMode === m.id
                              ? 'text-emerald-100'
                              : 'text-gray-400'
                          }`}
                        >
                          {m.desc}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <FieldNumber
                    label="Frete ao cliente padrão (R$)"
                    step="0.01"
                    value={keetaCfg.defaultCustomerFreight ?? 0}
                    helpTestId="global-keeta-help-customer-freight"
                    helpTitle="Frete padrão ao cliente Keeta"
                    helpText="Valor base de frete antes de descontos ou subsídios na entrega."
                    onChange={(v) => patchKeeta({ defaultCustomerFreight: parseNum(v) })}
                  />
                  <FieldNumber
                    label="Frete grátis bancado pela loja (R$)"
                    step="0.01"
                    value={keetaCfg.defaultFreeDeliveryStoreCost ?? 0}
                    helpTestId="global-keeta-help-free-store"
                    helpTitle="Frete grátis bancado pela loja"
                    helpText="Valor de frete promocional absorvido pela loja no modo Frete grátis."
                    onChange={(v) => patchKeeta({ defaultFreeDeliveryStoreCost: parseNum(v) })}
                  />
                  <FieldNumber
                    label="Desconto na entrega padrão (R$)"
                    step="0.01"
                    value={keetaCfg.defaultDeliveryDiscount ?? 0}
                    helpTestId="global-keeta-help-delivery-discount"
                    helpTitle="Desconto padrão na entrega"
                    helpText="Desconto concedido sobre a taxa de entrega ao consumidor antes da apuração de reembolso."
                    onChange={(v) => patchKeeta({ defaultDeliveryDiscount: parseNum(v) })}
                  />
                  <div>
                    <div className="flex items-center gap-1 mb-1">
                      <label className="text-xs font-medium text-gray-600 dark:text-gray-400 flex items-center gap-1">
                        <Layers size={12} />
                        <span>Itens por pedido (rateio)</span>
                      </label>
                      <ContextualHelp
                        testId="global-keeta-help-rateio"
                        title="Itens por pedido (rateio Keeta)"
                        text="Quantidade média de itens por pedido na Keeta para ratear custo logístico e frete entre os itens."
                      />
                    </div>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      placeholder="1 (sem rateio)"
                      value={
                        keetaCfg.defaultItemsPerOrder && keetaCfg.defaultItemsPerOrder > 1
                          ? keetaCfg.defaultItemsPerOrder
                          : ''
                      }
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          patchKeeta({ defaultItemsPerOrder: null });
                          return;
                        }
                        const n = parseFloat(raw.replace(',', '.'));
                        patchKeeta({
                          defaultItemsPerOrder:
                            Number.isFinite(n) && n > 1 ? Number(n.toFixed(2)) : null,
                        });
                      }}
                      className="w-full bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <FieldNumber
                      label="% do desconto de entrega assumido pela loja"
                      step="1"
                      value={keetaCfg.defaultDeliveryDiscountStoreSharePct ?? 100}
                      helpTestId="global-keeta-help-discount-share"
                      helpTitle="Parte da loja no desconto de entrega"
                      helpText="Percentual do desconto de entrega que sai do bolso da loja (0% a 100%). O restante só abate o custo se o reembolso Keeta estiver confirmado."
                      onChange={(v) =>
                        patchKeeta({
                          defaultDeliveryDiscountStoreSharePct: Math.min(100, parseNum(v)),
                        })
                      }
                    />
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200">
                          Reembolso Keeta confirmado?
                        </span>
                        <ContextualHelp
                          testId="global-keeta-help-confirm-subsidy"
                          title="Confirmação de reembolso na entrega"
                          text="Por segurança, o sistema nunca assume que a Keeta reembolsa desconto de entrega sem confirmação explícita."
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          patchKeeta({
                            defaultDeliveryDiscountConfirmedPlatformReimbursed:
                              !keetaDefaultConfirmedPlatform,
                          })
                        }
                        aria-pressed={keetaDefaultConfirmedPlatform}
                        className={`w-full px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                          keetaDefaultConfirmedPlatform
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                        }`}
                      >
                        {keetaDefaultConfirmedPlatform
                          ? 'Sim — reembolso Keeta confirmado'
                          : 'Não confirmado (conservador)'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#0f111a] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};

const FieldNumber: React.FC<{
  label: string;
  value: number;
  step?: string;
  helpTestId?: string;
  helpTitle?: string;
  helpText?: string;
  onChange: (value: string) => void;
}> = ({ label, value, step = '0.1', helpTestId, helpTitle, helpText, onChange }) => (
  <div>
    <div className="flex items-center gap-1 mb-1">
      <label className="text-xs font-medium text-gray-600 dark:text-gray-400">
        {label}
      </label>
      {helpText && (
        <ContextualHelp
          testId={helpTestId}
          title={helpTitle || label}
          text={helpText}
        />
      )}
    </div>
    <input
      type="number"
      step={step}
      min="0"
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-red/30 focus:border-brand-red transition-colors"
    />
  </div>
);

