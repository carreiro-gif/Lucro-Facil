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

interface ChannelSimulatorControlsProps {
  channel: PricingChannelKey;
  snapshot: ProductPricingSnapshot;
  options: ChannelSimOptions;
  simulation: SimulationResult;
  theme: ChannelTheme;
  targetMarginPct: number;
  onUpdateOptions: (updater: (prev: ChannelSimOptions) => ChannelSimOptions) => void;
  onResetSimulation: () => void;
  onSavePracticedStorePrice?: (price: number) => void;
}

export const ChannelSimulatorControls: React.FC<ChannelSimulatorControlsProps> = ({
  channel,
  snapshot,
  options,
  simulation,
  theme,
  targetMarginPct,
  onUpdateOptions,
  onResetSimulation,
  onSavePracticedStorePrice,
}) => {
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

  const deliveryChoices: Array<{ id: DeliveryMode; label: string; sub?: string }> =
    channel === 'loja'
      ? [
          { id: 'none', label: 'Sem entrega / Balcão', sub: 'Retirada ou salão' },
          { id: 'own', label: 'Entrega própria', sub: 'Motoboy da loja' },
        ]
      : channel === 'ifood'
      ? [
          {
            id: 'own',
            label: 'Entrega própria',
            sub: `Comissão ${formatPercent(snapshot.ifood.fee)}`,
          },
          {
            id: 'partner',
            label: 'Entrega parceira',
            sub: `Comissão ${formatPercent(Math.max(snapshot.ifood.fee, 23))}`,
          },
        ]
      : channel === 'food99'
      ? [
          {
            id: 'own',
            label: 'Logística própria',
            sub: `Comissão ${formatPercent(snapshot.food99.fee)}`,
          },
          {
            id: 'platform',
            label: 'Logística 99Food',
            sub: `Comissão ${formatPercent(Math.max(snapshot.food99.fee, 10.9))}`,
          },
        ]
      : [
          {
            id: 'own',
            label: 'Logística própria',
            sub: `Comissão ${formatPercent(snapshot.keeta.fee)}`,
          },
          {
            id: 'platform',
            label: 'Logística Keeta',
            sub: `Comissão ${formatPercent(snapshot.keeta.fee)} + taxa fixa`,
          },
        ];

  const promoChoices: Array<{ id: PromoType; label: string; hint: string }> =
    channel === 'loja'
      ? [
          { id: 'none', label: 'Sem promoção', hint: 'Preço integral' },
          { id: 'store_coupon', label: 'Cupom da loja', hint: 'Subsídio da loja' },
        ]
      : channel === 'ifood'
      ? [
          { id: 'none', label: 'Sem promoção', hint: 'Preço integral' },
          { id: 'store_coupon', label: 'Cupom da loja', hint: '100% loja' },
          { id: 'smart_campaign', label: 'Campanha inteligente', hint: 'Investimento CI' },
          { id: 'ifood_coupon', label: 'Cupom do iFood', hint: '100% iFood' },
          { id: 'ifood_hits', label: 'iFood Hits', hint: 'Desconto + frete' },
        ]
      : channel === 'food99'
      ? [
          { id: 'none', label: 'Sem promoção', hint: 'Preço integral' },
          { id: 'store_coupon', label: 'Cupom da loja', hint: '100% loja' },
          { id: 'platform_coupon', label: 'Cupom 99Food', hint: '100% 99Food' },
          { id: 'promo_campaign', label: 'Campanha promocional', hint: 'Divisão configurável' },
        ]
      : [
          { id: 'none', label: 'Sem promoção', hint: 'Preço integral' },
          { id: 'store_coupon', label: 'Cupom da loja', hint: '100% loja' },
          { id: 'platform_coupon', label: 'Cupom Keeta', hint: 'Subsídio configurável' },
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
          <h4 className="text-base font-bold text-slate-900 dark:text-white">
            Simulação de venda
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Ajustes feitos aqui simulam cenários no canal <strong>{theme.label}</strong> sem alterar automaticamente o preço salvo no cardápio.
          </p>
        </div>

        {isModifiedFromDefault && (
          <button
            type="button"
            onClick={onResetSimulation}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw size={12} />
            <span>Limpar simulação</span>
          </button>
        )}
      </div>

      {/* 1. PREÇO SIMULADO VS PREÇO PRATICADO SALVO (APENAS MODO CONVENCIONAL) */}
      {!isHitsActive && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Preço simulado */}
        <div className="lg:col-span-7 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {isHitsActive
                ? 'Preço de cadastro no iFood Hits'
                : `Preço simulado (${theme.label})`}
            </label>
            {hasCustomSimulatedPrice && (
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
            <span>
              Sugerido tabela:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {formatMoney(simulation.officialChannelPrice)}
              </strong>
            </span>

            {Math.abs(simulation.requiredPriceForConfiguredMargin - simulation.productPrice) >=
              0.05 && (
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
                className={`ml-auto px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1 ${theme.softBadgeClass}`}
                title="Simular o preço necessário para manter a meta configurada"
              >
                <Sparkles size={12} />
                <span>
                  Simular meta ({formatPercent(targetMarginPct)}):{' '}
                  {formatMoney(simulation.requiredPriceForConfiguredMargin)}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Preço praticado salvo (separado visualmente) */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3.5 flex flex-col justify-between space-y-2.5">
          <div>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 block">
              Preço praticado salvo no cardápio
            </span>
            <div className="text-xl font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {simulation.practicedStorePrice > 0
                ? formatMoney(simulation.practicedStorePrice)
                : 'Não definido'}
            </div>
          </div>

          <div className="space-y-1.5">
            {simulation.practicedStorePrice > 0 &&
              Math.abs(simulation.productPrice - simulation.practicedStorePrice) >= 0.01 && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOptions((prev) => ({
                      ...prev,
                      simulatedProductPrice: simulation.practicedStorePrice,
                    }))
                  }
                  className="w-full py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
                >
                  Simular com preço salvo
                </button>
              )}

            {canSaveAsPracticedStore && (
              <button
                type="button"
                onClick={() =>
                  onSavePracticedStorePrice?.(Number(simulation.productPrice.toFixed(2)))
                }
                className="w-full py-2 px-3 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Save size={13} />
                <span>Salvar {formatMoney(simulation.productPrice)} no cardápio</span>
              </button>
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
      )}

      {/* 2. MODALIDADE DE ENTREGA */}
      <div className="space-y-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
          {options.deliveryMode === 'none' ? (
            <StoreIcon size={14} className={theme.accentTextClass} />
          ) : (
            <Bike size={14} className={theme.accentTextClass} />
          )}
          <span>Modalidade de entrega</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {deliveryChoices.map((choice) => {
            const selected = options.deliveryMode === choice.id;
            return (
              <button
                key={choice.id}
                type="button"
                onClick={() => handleSelectDelivery(choice.id)}
                className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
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
          </div>

          {options.deliveryMode === 'own' ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSelectFreight('free')}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    options.freightMode === 'free'
                      ? theme.selectedButtonClass
                      : UNSELECTED_OPTION_CLASS
                  }`}
                >
                  Frete grátis p/ cliente
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectFreight('charged')}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    options.freightMode === 'charged'
                      ? theme.selectedButtonClass
                      : UNSELECTED_OPTION_CLASS
                  }`}
                >
                  Frete cobrado do cliente
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                    Custo pago ao entregador
                  </label>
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
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                      Frete cobrado do cliente
                    </label>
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
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Na <strong>Entrega Parceira iFood</strong>, a logística é operada pela plataforma dentro da comissão de{' '}
              <strong className="tabular-nums">
                {formatPercent(
                  options.commissionPctOverride ??
                    resolveChannelCommissionPct('ifood', 'partner', snapshot)
                )}
              </strong>{' '}
              (sem taxa fixa adicional ao entregador).
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Taxa logística fixa da plataforma
                </label>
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
              <button
                key={promo.id}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectPromo(promo.id)}
                title={
                  disabled
                    ? 'Desabilitado enquanto o iFood Hits está ativo. Saia do Hits para usar promoções convencionais.'
                    : undefined
                }
                className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-all ${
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
            );
          })}
        </div>

        {options.promoType === 'store_coupon' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Valor do cupom da loja
              </label>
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Investimento na Campanha Inteligente
              </label>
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Valor do cupom da plataforma
              </label>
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
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Participação da loja no subsídio (%)
                </label>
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Desconto total da campanha
              </label>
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
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                Parte subsidiada pela loja (%)
              </label>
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

      {/* 5. SIMULAÇÃO POR LUCRO DESEJADO (R$ E % — MODO CONVENCIONAL) */}
      {!isHitsActive && (
      <div
        data-testid="desired-profit-controls"
        className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Simular por lucro desejado
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Calcula o preço necessário na simulação sem alterar sua meta salva
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Lucro desejado em reais (R$)
            </label>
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
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              Lucro desejado em percentual (%)
            </label>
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
      )}
    </section>
  );
};
