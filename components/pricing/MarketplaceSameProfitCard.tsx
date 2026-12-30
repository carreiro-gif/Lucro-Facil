import React from 'react';
import { formatMoney } from '../../constants';

/**
 * Marketplace sem barra de %: a venda direta é a mestra.
 * Mostra praticado, sugerido para o mesmo lucro em R$ da venda direta
 * e o lucro real no praticado. Ajuste diferente só no avançado opcional.
 */
export const MarketplaceSameProfitCard: React.FC<{
  channelLabel: string;
  practicedPrice: number | null;
  suggestedPrice: number | null;
  profitReais?: number | null;
  onUseSuggestedAsPracticed?: (price: number) => void;
}> = ({ channelLabel, practicedPrice, suggestedPrice, profitReais, onUseSuggestedAsPracticed }) => {
  const canUseSuggested =
    suggestedPrice !== null &&
    suggestedPrice > 0 &&
    onUseSuggestedAsPracticed &&
    (practicedPrice === null || Math.abs(suggestedPrice - practicedPrice) >= 0.01);
  return (
    <div
      data-testid="marketplace-same-profit-card"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-3"
    >
      <div>
        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
          Mesmo lucro da venda direta no {channelLabel}
        </h4>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Você define o lucro na venda direta. Aqui não tem barra de %: o preço sugerido já nasce
          calculado para sobrar o mesmo lucro em R$, descontando taxas, entrega, cupom e campanha
          deste canal.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 tabular-nums">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
          <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Praticado
          </span>
          <strong className="text-base font-black text-slate-900 dark:text-white">
            {practicedPrice !== null ? formatMoney(practicedPrice) : 'Sem preço praticado'}
          </strong>
        </div>
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3">
          <span className="block text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            Sugerido mesmo lucro
          </span>
          <strong className="text-base font-black text-emerald-800 dark:text-emerald-200">
            {suggestedPrice !== null ? formatMoney(suggestedPrice) : '—'}
          </strong>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3">
          <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Lucro real no praticado
          </span>
          <strong
            className={`text-base font-black ${
              profitReais !== null && profitReais !== undefined && profitReais < 0
                ? 'text-red-600'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {profitReais !== null && profitReais !== undefined ? formatMoney(profitReais) : '—'}
          </strong>
        </div>
      </div>
      {canUseSuggested && (
        <button
          type="button"
          title="Salvar o preço sugerido de mesmo lucro como preço praticado deste canal"
          onClick={() => onUseSuggestedAsPracticed(Number(suggestedPrice.toFixed(2)))}
          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
        >
          Usar sugerido como praticado
        </button>
      )}
    </div>
  );
};

/** Ajuste avançado opcional, recolhido: só para lucro diferente da venda direta. */
export const AdvancedProfitAdjustment: React.FC<{
  channelLabel: string;
  children: React.ReactNode;
}> = ({ channelLabel, children }) => (
  <details
    data-testid="advanced-profit-adjustment"
    className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/40 p-4"
  >
    <summary
      title="Abrir apenas se quiser simular um lucro diferente do da venda direta neste canal"
      className="text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
    >
      Ajuste avançado opcional — lucro diferente da venda direta no {channelLabel} (não precisa
      mexer)
    </summary>
    <div className="pt-3">{children}</div>
  </details>
);
