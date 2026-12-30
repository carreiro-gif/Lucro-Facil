import React from 'react';
import {
  Bike,
  Check,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Store as StoreIcon,
  Tag,
  Truck,
} from 'lucide-react';
import { KeetaDistanceBand, PlatformConfig } from '../../types';
import { formatMoney, formatPercent } from '../../constants';
import { ChannelTheme, UNSELECTED_OPTION_CLASS } from './channelTheme';
import { PricingChannelKey, ProductPricingSnapshot } from './pricingCalc';
import {
  ChannelSimOptions,
  DeliveryMode,
  FreightMode,
  PromoType,
  SimulationResult,
  applyPromoSelection,
  isPromoIncompatibleWithIfoodHits,
  resolveChannelCommissionPct,
  solvePriceForTargetProfitPercent,
  solvePriceForTargetProfitReais,
} from './pricingSimulation';
import { SyncedNumberInput } from './SyncedNumberInput';
import { IfoodHitsConsultantPanel } from './IfoodHitsConsultantPanel';
import { Food99ConsultantPanel } from './Food99ConsultantPanel';
import { KeetaConsultantPanel } from './KeetaConsultantPanel';
import { ContextualHelp } from './ContextualHelp';
import { BidirectionalMarginSlider } from './BidirectionalMarginSlider';
import { AdvancedProfitAdjustment } from './MarketplaceSameProfitCard';

interface ChannelSimulatorControlsProps {
  channel: PricingChannelKey;
  productId?: string;
  snapshot: ProductPricingSnapshot;
  platformConfig?: PlatformConfig;
  options: ChannelSimOptions;
  simulation: SimulationResult;
  theme: ChannelTheme;
  targetMarginPct: number;
  onUpdateOptions: (updater: (prev: ChannelSimOptions) => ChannelSimOptions) => void;
  onResetSimulation: () => void;
  onSavePracticedStorePrice?: (price: number) => void;
  onSavePracticedFood99Price?: (price: number) => void;
  onSavePracticedKeetaPrice?: (price: number) => void;
  onSaveGlobalKeetaBands?: (bands: KeetaDistanceBand[]) => void;
  onOpenGlobalConfig?: () => void;
}

export const ChannelSimulatorControls: React.FC<ChannelSimulatorControlsProps> = ({
  channel,
  productId,
  snapshot,
  platformConfig,
  options,
  simulation,
  theme,
  targetMarginPct,
  onUpdateOptions,
  onResetSimulation,
  onSavePracticedStorePrice,
  onSavePracticedFood99Price,
  onSavePracticedKeetaPrice,
  onSaveGlobalKeetaBands,
  onOpenGlobalConfig,
}) => {
  if (channel === 'food99' && simulation.food99) {
    return (
      <Food99ConsultantPanel
        snapshot={snapshot}
        platformConfig={platformConfig}
        options={options}
        simulation={simulation}
        theme={theme}
        targetMarginPct={targetMarginPct}
        onUpdateOptions={onUpdateOptions}
        onResetSimulation={onResetSimulation}
        onSavePracticedFood99Price={onSavePracticedFood99Price}
        onOpenGlobalConfig={onOpenGlobalConfig}
      />
    );
  }

  if (channel === 'keeta' && simulation.keeta) {
    const resolvedPlatformConfig: PlatformConfig = platformConfig ?? {
      ifood: snapshot.ifood,
      food99: snapshot.food99,
      keeta: snapshot.keeta,
    };
    return (
      <KeetaConsultantPanel
        snapshot={snapshot}
        platformConfig={resolvedPlatformConfig}
        options={options}
        simulation={simulation}
        theme={theme}
        targetMarginPct={targetMarginPct}
        onUpdateOptions={onUpdateOptions}
        onSavePracticedKeetaPrice={onSavePracticedKeetaPrice}
        onSaveGlobalKeetaBands={onSaveGlobalKeetaBands}
        onOpenGlobalConfig={onOpenGlobalConfig}
      />
    );
  }

  const hasCustomSimulatedPrice = options.simulatedProductPrice !== null;
  const isModifiedFromDefault =
    options.promoType !== 'none' ||
    hasCustomSimulatedPrice ||
    options.freightMode !== 'free';

  const handleStepPrice = (delta: number) => {
    const next = Math.max(0, Number((simulation.productPrice + delta).toFixed(2)));
    onUpdateOptions((prev) => ({ ...prev, simulatedProductPrice: next }));
  };

  const handleTargetProfitReaisChange = (desiredReais: number) => {
    const solved = solvePriceForTargetProfitReais(simulation, desiredReais);
    if (solved !== null) {
      onUpdateOptions((prev) => ({
        ...prev,
        simulatedProductPrice: Number(solved.toFixed(2)),
      }));
    }
  };

  const handleTargetProfitPctChange = (desiredPct: number) => {
    const solved = solvePriceForTargetProfitPercent(simulation, desiredPct);
    if (solved !== null) {
      onUpdateOptions((prev) => ({
        ...prev,
        simulatedProductPrice: Number(solved.toFixed(2)),
      }));
    }
  };

  const handleSelectDelivery = (mode: DeliveryMode) => {
    onUpdateOptions((prev) => {
      const next: ChannelSimOptions = { ...prev, deliveryMode: mode };

      if (mode === 'none') {
        next.freightMode = 'free';
        next.freightChargedToCustomer = 0;
        next.deliveryCostPaid = 0;
        next.commissionPctOverride = undefined;
        return next;
      }

      if (channel === 'loja') {
        next.commissionPctOverride = undefined;
        if (prev.deliveryMode === 'none') {
          next.freightMode = 'free';
          next.freightChargedToCustomer = 0;
        }
        return next;
      }

      if (channel === 'ifood') {
        next.commissionPctOverride =
          mode === 'partner'
            ? resolveChannelCommissionPct('ifood', 'partner', snapshot)
            : undefined;
        if (mode === 'partner') {
          next.freightMode = 'free';
          next.freightChargedToCustomer = 0;
          next.deliveryCostPaid = 0;
        } else {
          next.deliveryCostPaid = snapshot.ifood.delivery;
          next.freightChargedToCustomer = snapshot.ifood.delivery;
        }
        return next;
      }

      if (channel === 'food99') {
        next.commissionPctOverride =
          mode === 'platform'
            ? resolveChannelCommissionPct('food99', 'platform', snapshot)
            : undefined;
        if (mode === 'platform') {
          next.freightMode = 'free';
          next.freightChargedToCustomer = 0;
        } else if (prev.deliveryCostPaid === 0) {
          next.deliveryCostPaid = snapshot.food99.delivery;
          next.freightChargedToCustomer = snapshot.food99.delivery;
        }
        return next;
      }

      next.commissionPctOverride = undefined;
      if (mode === 'platform') {
        next.freightMode = 'free';
        next.freightChargedToCustomer = 0;
      } else if (prev.deliveryCostPaid === 0) {
        next.deliveryCostPaid = snapshot.keeta.delivery;
        next.freightChargedToCustomer = snapshot.keeta.delivery;
      }
      return next;
    });
  };

  const handleSelectFreight = (freightMode: FreightMode) => {
    onUpdateOptions((prev) => {
      const defaultCharged =
        prev.freightChargedToCustomer > 0
          ? prev.freightChargedToCustomer
          : prev.deliveryCostPaid > 0
          ? prev.deliveryCostPaid
          : channel === 'ifood'
          ? snapshot.ifood.delivery
          : channel === 'food99'
          ? snapshot.food99.delivery
          : channel === 'keeta'
          ? snapshot.keeta.delivery
          : 0;
      return {
        ...prev,
        freightMode,
        freightChargedToCustomer: freightMode === 'charged' ? defaultCharged : 0,
      };
    });
  };

  const handleSelectPromo = (promoType: PromoType) => {
    onUpdateOptions((prev) => applyPromoSelection(prev, promoType));
  };

  const canSaveAsPracticedStore =
    channel === 'loja' &&
    Boolean(onSavePracticedStorePrice) &&
    simulation.productPrice > 0 &&
    Math.abs(simulation.productPrice - simulation.practicedStorePrice) >= 0.01;

  const isAlreadyPracticed =
    channel === 'loja' &&
    simulation.practicedStorePrice > 0 &&
    Math.abs(simulation.productPrice - simulation.practicedStorePrice) < 0.01;

  const deliveryChoices: Array<{
    id: DeliveryMode;
    label: string;
    sub?: string;
    helpText: string;
  }> =
    channel === 'loja'
      ? [
          {
            id: 'none',
            label: 'Sem entrega / Balcão',
            sub: 'Retirada ou salão',
            helpText: 'Venda presencial no balcão ou retirada sem custo de motoboy nem cobrança de frete.',
          },
          {
            id: 'own',
            label: 'Entrega própria',
            sub: 'Motoboy da loja',
            helpText: 'Entrega feita por entregador próprio. Permite simular frete grátis ou frete cobrado do cliente.',
          },
        ]
      : channel === 'ifood'
      ? [
          {
            id: 'own',
            label: 'Entrega própria',
            sub: `Comissão ${formatPercent(snapshot.ifood.fee)}`,
            helpText: 'A loja realiza a entrega com motoboy próprio (Plano Básico iFood, comissão menor e gestão direta do frete).',
          },
          {
            id: 'partner',
            label: 'Entrega parceira',
            sub: `Comissão ${formatPercent(Math.max(snapshot.ifood.fee, 23))}`,
            helpText: 'Logística operada pelos entregadores do iFood (Plano Entrega, comissão contratual maior e sem taxa paga diretamente ao motoboy).',
          },
        ]
      : channel === 'food99'
      ? [
          {
            id: 'own',
            label: 'Logística própria',
            sub: `Comissão ${formatPercent(snapshot.food99.fee)}`,
            helpText: 'Entrega com motoboy próprio na 99Food.',
          },
          {
            id: 'platform',
            label: 'Logística 99Food',
            sub: `Comissão ${formatPercent(
              platformConfig?.food99?.platformDeliveryFee ?? snapshot.food99.fee
            )}`,
            helpText: 'Entrega operada pela frota da 99Food.',
          },
        ]
      : [
          {
            id: 'own',
            label: 'Logística própria',
            sub: `Comissão ${formatPercent(snapshot.keeta.fee)}`,
            helpText: 'Entrega com motoboy próprio na Keeta.',
          },
          {
            id: 'platform',
            label: 'Logística Keeta',
            sub: `Comissão ${formatPercent(snapshot.keeta.fee)} + taxa fixa`,
            helpText: 'Entrega operada pela frota da Keeta.',
          },
        ];

  const promoChoices: Array<{ id: PromoType; label: string; hint: string; helpText: string }> =
    channel === 'loja'
      ? [
          {
            id: 'none',
            label: 'Sem promoção',
            hint: 'Preço integral',
            helpText: 'Simula a venda direta pelo valor cheio sem desconto promocional.',
          },
          {
            id: 'store_coupon',
            label: 'Cupom da loja',
            hint: 'Subsídio da loja',
            helpText: 'Desconto em reais bancado 100% pela sua loja sobre o preço do item.',
          },
        ]
      : channel === 'ifood'
      ? [
          {
            id: 'none',
            label: 'Sem promoção',
            hint: 'Preço integral',
            helpText: 'Simula a venda no iFood sem cupom promocional ativo.',
          },
          {
            id: 'store_coupon',
            label: 'Cupom da loja',
            hint: '100% loja',
            helpText: 'Cupom custeado integralmente pelo restaurante. A comissão do iFood continua incidindo conforme a regra do contrato.',
          },
          {
            id: 'smart_campaign',
            label: 'Campanha inteligente',
            hint: 'Investimento CI',
            helpText: 'Investimento fixo por pedido descontado do seu repasse na Campanha Inteligente (CI) do iFood.',
          },
          {
            id: 'ifood_coupon',
            label: 'Cupom do iFood',
            hint: '100% iFood',
            helpText: 'Cupom bancado 100% pelo iFood: reduz quanto o cliente paga no app, mas o iFood reembolsa esse desconto no repasse.',
          },
          {
            id: 'ifood_hits',
            label: 'iFood Hits',
            hint: 'Desconto + frete',
            helpText: 'Ativa o consultor específico do programa iFood Hits com cupons automáticos por faixa de preço e regras de teto de frete.',
          },
        ]
      : channel === 'food99'
      ? [
          {
            id: 'none',
            label: 'Sem promoção',
            hint: 'Preço integral',
            helpText: 'Sem campanha ativa.',
          },
          {
            id: 'store_coupon',
            label: 'Cupom da loja',
            hint: '100% loja',
            helpText: 'Desconto 100% custeado pela loja.',
          },
          {
            id: 'platform_coupon',
            label: 'Cupom 99Food',
            hint: '100% 99Food',
            helpText: 'Desconto 100% subsidiado pela 99Food.',
          },
          {
            id: 'promo_campaign',
            label: 'Campanha promocional',
            hint: 'Divisão configurável',
            helpText: 'Campanha com coparticipação entre loja e plataforma.',
          },
        ]
      : [
          {
            id: 'none',
            label: 'Sem promoção',
            hint: 'Preço integral',
            helpText: 'Sem cupom aplicado.',
          },
          {
            id: 'store_coupon',
            label: 'Cupom da loja',
            hint: '100% loja',
            helpText: 'Desconto 100% bancado pela loja.',
          },
          {
            id: 'platform_coupon',
            label: 'Cupom Keeta',
            hint: 'Subsídio configurável',
            helpText: 'Cupom com coparticipação configurável entre loja e Keeta.',
          },
        ];

  const isHitsActive = channel === 'ifood' && options.promoType === 'ifood_hits';

  return (
    <section
      aria-label="Simulação de venda"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-6"
    >
      {/* CABEÇALHO DA SEÇÃO SIMULAÇÃO DE VENDA */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-1.5">
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              Simulação de venda
            </h4>
            <ContextualHelp
              testId={`${channel}-help-simulation-header`}
              title="Simulação de venda"
              text="Teste preços, entregas e promoções em tempo real sem sobrescrever automaticamente o preço salvo no cardápio."
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Ajustes feitos aqui simulam cenários no canal <strong>{theme.label}</strong> sem alterar automaticamente o preço salvo no cardápio.
          </p>
        </div>

        {isModifiedFromDefault && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onResetSimulation}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw size={12} />
              <span>Limpar simulação</span>
            </button>
            <ContextualHelp
              testId={`${channel}-help-reset-simulation`}
              title="Limpar simulação"
              text="Restaura todos os controles de simulação deste canal para a configuração padrão do produto."
            />
          </div>
        )}
      </div>

      {/* 1. CONTROLE BIDIRECIONAL NA VENDA DIRETA OU PREÇO SIMULADO CONVENCIONAL */}
      {!isHitsActive && channel === 'loja' ? (
        <BidirectionalMarginSlider
          channel="loja"
          productId={productId}
          simulation={simulation}
          theme={theme}
          targetMarginPct={targetMarginPct}
          hasCustomSimulatedPrice={hasCustomSimulatedPrice}
          marginBasis="sale_price"
          onChangeSimulatedPrice={(nextPrice) =>
            onUpdateOptions((prev) => ({
              ...prev,
              simulatedProductPrice: nextPrice,
            }))
          }
          onSavePracticedStorePrice={onSavePracticedStorePrice}
        />
      ) : !isHitsActive ? (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Preço simulado */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {`Preço simulado (${theme.label})`}
              </label>
              <ContextualHelp
                testId={`${channel}-help-simulated-price`}
                title={`Preço simulado (${theme.label})`}
                text="Valor de venda testado para este produto neste canal. Alterar aqui recalcula imediatamente taxas, repasse, CFI e lucro líquido."
              />
            </div>
            {hasCustomSimulatedPrice && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOptions((prev) => ({ ...prev, simulatedProductPrice: null }))
                  }
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw size={11} />
                  <span>Voltar ao base</span>
                </button>
                <ContextualHelp
                  testId={`${channel}-help-back-to-base`}
                  title="Voltar ao preço base"
                  text="Descarta o preço digitado manualmente na simulação e retorna ao preço sugerido oficial da tabela."
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleStepPrice(-0.5)}
              className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Diminuir preço simulado em R$ 0,50"
            >
              <Minus size={17} />
            </button>
            <SyncedNumberInput
              value={simulation.productPrice}
              step="0.50"
              min={0}
              prefix="R$"
              focusRingClass={theme.focusRingClass}
              onChangeValue={(val) =>
                onUpdateOptions((prev) => ({ ...prev, simulatedProductPrice: val }))
              }
              className="flex-1"
              inputClassName="text-lg font-bold text-center"
              ariaLabel="Preço simulado (R$)"
            />
            <button
              type="button"
              onClick={() => handleStepPrice(0.5)}
              className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white transition-colors cursor-pointer shrink-0"
              aria-label="Aumentar preço simulado em R$ 0,50"
            >
              <Plus size={17} />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span>
                Sugerido tabela:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {formatMoney(simulation.officialChannelPrice)}
                </strong>
              </span>
              <ContextualHelp
                testId={`${channel}-help-official-table-price`}
                title="Sugerido pela tabela"
                text="Preço oficial calculado pela tabela padrão do sistema considerando CMV, CFI da Empresa e as taxas configuradas para o produto."
              />
            </span>

            {Math.abs(simulation.requiredPriceForConfiguredMargin - simulation.productPrice) >=
              0.05 && (
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      simulatedProductPrice: Number(
                        simulation.requiredPriceForConfiguredMargin.toFixed(2)
                      ),
                    }))
                  }
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 ${theme.softBadgeClass}`}
                  title="Simular o preço necessário para manter a meta configurada"
                >
                  <Sparkles size={12} />
                  <span>
                    Simular meta ({formatPercent(targetMarginPct)}):{' '}
                    {formatMoney(simulation.requiredPriceForConfiguredMargin)}
                  </span>
                </button>
                <ContextualHelp
                  testId={`${channel}-help-simulate-target-margin`}
                  title="Simular preço para a meta"
                  text="Preenche automaticamente o preço exato necessário para atingir a margem de lucro configurada mesmo com as entregas e cupons ativos agora."
                />
              </div>
            )}
          </div>
        </div>

        {/* Preço praticado salvo (separado visualmente) */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 flex flex-col justify-between space-y-2.5">
          <div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Preço praticado salvo no cardápio
              </span>
              <ContextualHelp
                testId={`${channel}-help-practiced-saved`}
                title="Preço praticado no cardápio"
                text="Valor oficial que sua loja efetivamente cobra hoje na venda direta. Serve de base para comparar a margem nos marketplaces."
              />
            </div>
            <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {simulation.practicedStorePrice > 0
                ? formatMoney(simulation.practicedStorePrice)
                : 'Não definido'}
            </div>
          </div>

          <div className="space-y-1.5">
            {simulation.practicedStorePrice > 0 &&
              Math.abs(simulation.productPrice - simulation.practicedStorePrice) >= 0.01 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateOptions((prev) => ({
                        ...prev,
                        simulatedProductPrice: simulation.practicedStorePrice,
                      }))
                    }
                    className="flex-1 py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                  >
                    Simular com preço salvo
                  </button>
                  <ContextualHelp
                    testId={`${channel}-help-load-practiced`}
                    title="Simular com preço salvo"
                    text="Carrega o preço praticado da loja para verificar qual é o lucro real se você vender por esse mesmo valor neste canal."
                  />
                </div>
              )}

            {canSaveAsPracticedStore && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onSavePracticedStorePrice?.(Number(simulation.productPrice.toFixed(2)))
                  }
                  className="flex-1 py-2 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Save size={13} />
                  <span>Salvar {formatMoney(simulation.productPrice)} no cardápio</span>
                </button>
                <ContextualHelp
                  testId={`${channel}-help-save-practiced`}
                  title="Salvar no cardápio"
                  text="Grava o preço simulado como preço praticado oficial deste produto na venda direta."
                />
              </div>
            )}

            {isAlreadyPracticed && (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                <Check size={13} />
                <span>Simulação igual ao preço salvo</span>
              </div>
            )}
          </div>
        </div>
      </div>
      ) : null}

      {/* 2. MODALIDADE DE ENTREGA */}
      <div className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          {options.deliveryMode === 'none' ? (
            <StoreIcon size={14} className={theme.accentTextClass} />
          ) : (
            <Bike size={14} className={theme.accentTextClass} />
          )}
          <span>Modalidade de entrega</span>
          <ContextualHelp
            testId={`${channel}-help-delivery-mode`}
            title="Modalidade de entrega"
            text="Escolha quem faz a entrega do pedido neste canal. Isso altera a comissão aplicada e os custos de frete considerados."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {deliveryChoices.map((choice) => {
            const selected = options.deliveryMode === choice.id;
            return (
              <div key={choice.id} className="relative">
                <button
                  type="button"
                  onClick={() => handleSelectDelivery(choice.id)}
                  className={`w-full min-h-[48px] px-4 py-2.5 pr-9 rounded-xl border text-left transition-all cursor-pointer ${
                    selected ? theme.selectedButtonClass : UNSELECTED_OPTION_CLASS
                  }`}
                >
                  <div className="text-xs font-bold leading-snug">{choice.label}</div>
                  {choice.sub && (
                    <div
                      className={`text-[11px] mt-0.5 tabular-nums ${
                        selected ? theme.activeSubtext : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {choice.sub}
                    </div>
                  )}
                </button>
                <div className="absolute top-2.5 right-2.5 z-10">
                  <ContextualHelp
                    testId={`${channel}-help-delivery-${choice.id}`}
                    tone={selected ? 'onActive' : 'neutral'}
                    title={choice.label}
                    text={choice.helpText}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. FRETE E LOGÍSTICA (MODO CONVENCIONAL QUANDO HÁ ENTREGA) */}
      {!isHitsActive && options.deliveryMode !== 'none' && (
        <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Truck size={14} className={theme.accentTextClass} />
            <span>Frete e custo logístico</span>
            <ContextualHelp
              testId={`${channel}-help-freight-section`}
              title="Frete e custo logístico"
              text="Define quem paga pelo transporte (loja no frete grátis ou cliente no frete cobrado) e quanto custa o entregador."
            />
          </div>

          {options.deliveryMode === 'own' ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => handleSelectFreight('free')}
                    className={`w-full min-h-[42px] px-3.5 py-2 pr-8 rounded-xl border text-xs font-bold text-left transition-all cursor-pointer ${
                      options.freightMode === 'free'
                        ? theme.selectedButtonClass
                        : UNSELECTED_OPTION_CLASS
                    }`}
                  >
                    Frete grátis p/ cliente
                  </button>
                  <div className="absolute top-2 right-2 z-10">
                    <ContextualHelp
                      testId={`${channel}-help-freight-free`}
                      tone={options.freightMode === 'free' ? 'onActive' : 'neutral'}
                      title="Frete grátis para o cliente"
                      text="O cliente não paga taxa de entrega no pedido. O custo do entregador sai integralmente da margem da loja."
                    />
                  </div>
                </div>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => handleSelectFreight('charged')}
                    className={`w-full min-h-[42px] px-3.5 py-2 pr-8 rounded-xl border text-xs font-bold text-left transition-all cursor-pointer ${
                      options.freightMode === 'charged'
                        ? theme.selectedButtonClass
                        : UNSELECTED_OPTION_CLASS
                    }`}
                  >
                    Frete cobrado do cliente
                  </button>
                  <div className="absolute top-2 right-2 z-10">
                    <ContextualHelp
                      testId={`${channel}-help-freight-charged`}
                      tone={options.freightMode === 'charged' ? 'onActive' : 'neutral'}
                      title="Frete cobrado do cliente"
                      text="O consumidor paga a taxa de entrega informada. Atenção: nos marketplaces e maquininhas, taxas percentuais também incidem sobre esse frete."
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                <div>
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Custo pago ao entregador
                    </label>
                    <ContextualHelp
                      testId={`${channel}-help-courier-cost`}
                      title="Custo pago ao entregador"
                      text="Valor real pago ao motoboy pela entrega deste pedido."
                    />
                  </div>
                  <SyncedNumberInput
                    value={options.deliveryCostPaid}
                    step="0.50"
                    min={0}
                    prefix="R$"
                    focusRingClass={theme.focusRingClass}
                    onChangeValue={(val) =>
                      onUpdateOptions((prev) => ({ ...prev, deliveryCostPaid: val }))
                    }
                    ariaLabel="Custo pago ao entregador (R$)"
                  />
                </div>

                {options.freightMode === 'charged' && (
                  <div>
                    <div className="flex items-center gap-1.5 mb-1.5">
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                        Frete cobrado do cliente
                      </label>
                      <ContextualHelp
                        testId={`${channel}-help-customer-freight`}
                        title="Frete cobrado do cliente"
                        text="Valor de entrega pago pelo comprador. Diferenças entre o valor cobrado, as taxas sobre o frete e o custo do entregador entram no cálculo."
                      />
                    </div>
                    <SyncedNumberInput
                      value={options.freightChargedToCustomer}
                      step="0.50"
                      min={0}
                      prefix="R$"
                      focusRingClass={theme.focusRingClass}
                      onChangeValue={(val) =>
                        onUpdateOptions((prev) => ({
                          ...prev,
                          freightChargedToCustomer: val,
                        }))
                      }
                      ariaLabel="Valor do frete cobrado do cliente (R$)"
                    />
                  </div>
                )}
              </div>
            </>
          ) : channel === 'ifood' ? (
            <div className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed flex-1">
                Na <strong>Entrega Parceira iFood</strong>, a logística é operada pela plataforma dentro da comissão de{' '}
                <strong className="tabular-nums">
                  {formatPercent(
                    options.commissionPctOverride ??
                      resolveChannelCommissionPct('ifood', 'partner', snapshot)
                  )}
                </strong>{' '}
                (sem taxa fixa adicional ao entregador).
              </p>
              <ContextualHelp
                testId="ifood-help-partner-delivery-info"
                title="Entrega Parceira iFood"
                text="O iFood assume a coleta e entrega com seus parceiros logísticos cobrando a comissão contratual do Plano Entrega, sem custo de motoboy próprio."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Taxa logística fixa da plataforma
                  </label>
                  <ContextualHelp
                    testId={`${channel}-help-platform-logistics-fee`}
                    title="Taxa logística da plataforma"
                    text="Valor fixo descontado pelo aplicativo por entrega realizada pela logística da plataforma."
                  />
                </div>
                <SyncedNumberInput
                  value={options.deliveryCostPaid}
                  step="0.50"
                  min={0}
                  prefix="R$"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) =>
                    onUpdateOptions((prev) => ({ ...prev, deliveryCostPaid: val }))
                  }
                  ariaLabel="Taxa logística da plataforma (R$)"
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Informe a taxa fixa descontada pelo app nesta faixa de distância/ticket.
              </p>
            </div>
          )}
        </div>
      )}

      {/* 4. PROMOÇÕES E CUPONS */}
      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <Tag size={14} className={theme.accentTextClass} />
            <span>Promoções e cupons</span>
            <ContextualHelp
              testId={`${channel}-help-promos-section`}
              title="Promoções e cupons"
              text="Simula ações promocionais no canal para verificar se o desconto cabe na margem sem comprometer o lucro mínimo."
            />
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Seleção única
          </span>
        </div>

        <div
          className={`grid gap-2 ${
            promoChoices.length === 2
              ? 'grid-cols-2'
              : promoChoices.length === 3
              ? 'grid-cols-1 sm:grid-cols-3'
              : promoChoices.length >= 5
              ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
              : 'grid-cols-2 sm:grid-cols-4'
          }`}
        >
          {promoChoices.map((promo) => {
            const selected = options.promoType === promo.id;
            const disabled = isHitsActive && isPromoIncompatibleWithIfoodHits(promo.id);
            return (
              <div key={promo.id} className="relative">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleSelectPromo(promo.id)}
                  title={
                    disabled
                      ? 'Desabilitado enquanto o iFood Hits está ativo. Saia do Hits para usar promoções convencionais.'
                      : undefined
                  }
                  className={`w-full min-h-[48px] px-3 py-2 pr-8 rounded-xl border text-left transition-all ${
                    disabled
                      ? 'bg-slate-100 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-60 cursor-not-allowed'
                      : selected
                      ? `${theme.selectedButtonClass} cursor-pointer`
                      : `${UNSELECTED_OPTION_CLASS} cursor-pointer`
                  }`}
                >
                  <div className="text-xs font-bold leading-tight">{promo.label}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      disabled
                        ? 'text-slate-400 dark:text-slate-500'
                        : selected
                        ? theme.activeSubtext
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {disabled ? 'Incompatível c/ Hits' : promo.hint}
                  </div>
                </button>
                <div className="absolute top-2 right-2 z-10">
                  <ContextualHelp
                    testId={`${channel}-help-promo-${promo.id}`}
                    tone={selected && !disabled ? 'onActive' : 'neutral'}
                    title={promo.label}
                    text={
                      disabled
                        ? 'Enquanto o iFood Hits estiver ativo, outras promoções convencionais ficam bloqueadas para evitar acúmulo de descontos.'
                        : promo.helpText
                    }
                  />
                </div>
              </div>
            );
          })}
        </div>

        {options.promoType === 'store_coupon' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Valor do cupom da loja
                </label>
                <ContextualHelp
                  testId={`${channel}-help-store-coupon-value`}
                  title="Valor do cupom da loja"
                  text="Desconto fixo em reais concedido ao cliente e descontado integralmente do repasse da loja."
                />
              </div>
              <SyncedNumberInput
                value={options.storeCouponValue}
                step="0.50"
                min={0}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({ ...prev, storeCouponValue: val }))
                }
                ariaLabel="Valor do cupom da loja (R$)"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              <strong>100% subsidiado pela loja.</strong> O cliente paga com desconto;
              {channel === 'loja'
                ? ' o repasse líquido diminui no mesmo valor.'
                : ' a comissão do aplicativo incide sobre o valor bruto original.'}
            </p>
          </div>
        )}

        {options.promoType === 'smart_campaign' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Investimento na Campanha Inteligente
                </label>
                <ContextualHelp
                  testId={`${channel}-help-smart-campaign-value`}
                  title="Campanha Inteligente (CI)"
                  text="Valor de participação descontado do repasse da loja nesta campanha do iFood, mantendo as taxas sobre o valor original."
                />
              </div>
              <SyncedNumberInput
                value={options.smartCampaignValue}
                step="0.50"
                min={0}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({ ...prev, smartCampaignValue: val }))
                }
                ariaLabel="Investimento da Campanha Inteligente (R$)"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Iniciado em {formatMoney(options.smartCampaignValue)} (editável). Descontado do seu repasse com comissão sobre o preço original.
            </p>
          </div>
        )}

        {(options.promoType === 'ifood_coupon' || options.promoType === 'platform_coupon') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Valor do cupom da plataforma
                </label>
                <ContextualHelp
                  testId={`${channel}-help-platform-coupon-value`}
                  title="Cupom da plataforma"
                  text="Valor do desconto concedido ao comprador pelo aplicativo. Quando subsidiado pela plataforma, ela devolve esse valor no fechamento."
                />
              </div>
              <SyncedNumberInput
                value={options.platformCouponValue}
                step="0.50"
                min={0}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({ ...prev, platformCouponValue: val }))
                }
                ariaLabel="Valor do cupom da plataforma (R$)"
              />
            </div>

            {channel === 'keeta' ? (
              <div>
                <div className="flex items-center gap-1.5 mb-1.5">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Participação da loja no subsídio (%)
                  </label>
                  <ContextualHelp
                    testId="keeta-help-platform-coupon-share"
                    title="Participação da loja no subsídio"
                    text="Percentual do cupom custeado pela loja na campanha."
                  />
                </div>
                <SyncedNumberInput
                  value={options.campaignStoreSharePct}
                  step="5"
                  min={0}
                  max={100}
                  suffix="%"
                  focusRingClass={theme.focusRingClass}
                  onChangeValue={(val) =>
                    onUpdateOptions((prev) => ({ ...prev, campaignStoreSharePct: val }))
                  }
                  ariaLabel="Participação da loja no cupom Keeta (%)"
                />
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                <strong>100% subsidiado pela plataforma.</strong> O cliente paga com desconto e o marketplace devolve o cupom no fechamento.
              </p>
            )}
          </div>
        )}

        {options.promoType === 'promo_campaign' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Desconto total da campanha
                </label>
                <ContextualHelp
                  testId={`${channel}-help-promo-campaign-discount`}
                  title="Desconto total da campanha"
                  text="Valor total de abatimento aplicado ao cliente nesta campanha promocional."
                />
              </div>
              <SyncedNumberInput
                value={options.campaignDiscountValue}
                step="0.50"
                min={0}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({ ...prev, campaignDiscountValue: val }))
                }
                ariaLabel="Desconto total da campanha promocional (R$)"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5 mb-1.5">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Parte subsidiada pela loja (%)
                </label>
                <ContextualHelp
                  testId={`${channel}-help-promo-campaign-share`}
                  title="Parte subsidiada pela loja"
                  text="Percentual do desconto que sai do bolso do restaurante."
                />
              </div>
              <SyncedNumberInput
                value={options.campaignStoreSharePct}
                step="5"
                min={0}
                max={100}
                suffix="%"
                focusRingClass={theme.focusRingClass}
                onChangeValue={(val) =>
                  onUpdateOptions((prev) => ({ ...prev, campaignStoreSharePct: val }))
                }
                ariaLabel="Participação da loja na campanha (%)"
              />
            </div>
          </div>
        )}
        {isHitsActive && simulation.hits && (
          <IfoodHitsConsultantPanel
            snapshot={snapshot}
            options={options}
            simulation={simulation}
            theme={theme}
            targetMarginPct={targetMarginPct}
            onUpdateOptions={onUpdateOptions}
            onExitHits={() => handleSelectPromo('none')}
          />
        )}
      </div>

      {/* 5. AJUSTE AVANÇADO OPCIONAL: lucro diferente da venda direta.
          Padrão do marketplace é derivar o mesmo lucro da venda direta mestra. */}
      {!isHitsActive && channel !== 'loja' && (
      <AdvancedProfitAdjustment channelLabel={theme.label}>
      <div
        data-testid="desired-profit-controls"
        className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Simular por lucro desejado
            </span>
            <ContextualHelp
              testId={`${channel}-help-desired-profit-section`}
              title="Simular por lucro desejado"
              text="Permite informar quanto você quer lucrar em reais ou em percentual para descobrir o preço exato na simulação sem alterar sua meta global salva."
            />
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Calcula o preço necessário na simulação sem alterar sua meta salva
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Lucro desejado em reais (R$)
              </label>
              <ContextualHelp
                testId={`${channel}-help-target-profit-reais`}
                title="Lucro desejado em reais"
                text="Digite quantos reais líquidos deseja ganhar por unidade vendida neste canal para calcular o preço simulado correspondente."
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  handleTargetProfitReaisChange(
                    Number((simulation.profitReais - 1).toFixed(2))
                  )
                }
                className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Diminuir lucro desejado em R$ 1,00"
              >
                <Minus size={16} />
              </button>
              <SyncedNumberInput
                value={Number(simulation.profitReais.toFixed(2))}
                step="0.50"
                min={-999}
                prefix="R$"
                focusRingClass={theme.focusRingClass}
                onChangeValue={handleTargetProfitReaisChange}
                className="flex-1"
                inputClassName="text-center"
                ariaLabel="Lucro desejado em reais (R$)"
              />
              <button
                type="button"
                onClick={() =>
                  handleTargetProfitReaisChange(
                    Number((simulation.profitReais + 1).toFixed(2))
                  )
                }
                className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Aumentar lucro desejado em R$ 1,00"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Lucro desejado em percentual (%)
              </label>
              <ContextualHelp
                testId={`${channel}-help-target-profit-pct`}
                title="Lucro desejado em percentual"
                text="Informe a margem percentual desejada sobre o preço de venda para calcular automaticamente o preço necessário."
              />
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  handleTargetProfitPctChange(
                    Number((simulation.profitPctOnPrice - 1).toFixed(1))
                  )
                }
                className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Diminuir lucro desejado em 1%"
              >
                <Minus size={16} />
              </button>
              <SyncedNumberInput
                value={Number(simulation.profitPctOnPrice.toFixed(1))}
                step="0.5"
                min={-90}
                max={95}
                suffix="%"
                focusRingClass={theme.focusRingClass}
                onChangeValue={handleTargetProfitPctChange}
                className="flex-1"
                inputClassName="text-center"
                ariaLabel="Lucro desejado em percentual (%)"
              />
              <button
                type="button"
                onClick={() =>
                  handleTargetProfitPctChange(
                    Number((simulation.profitPctOnPrice + 1).toFixed(1))
                  )
                }
                className="h-11 w-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-800 dark:text-white cursor-pointer shrink-0"
                aria-label="Aumentar lucro desejado em 1%"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
      </AdvancedProfitAdjustment>
      )}
    </section>
  );
};
