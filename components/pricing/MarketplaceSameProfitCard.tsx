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
  const [manual, setManual] = React.useState('');
  const manualPrice = Number(manual.replace(',', '.'));
  const canSaveManual = onUseSuggestedAsPracticed && manualPrice > 0;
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
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
          Preço praticado manual no {channelLabel} (R$)
          <input data-testid="manual-practiced-price" inputMode="decimal" value={manual} onChange={e=>setManual(e.target.value)} placeholder="Ex.: 22,90" className="mt-1 block w-36 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
        </label>
        <button type="button" disabled={!canSaveManual} title="Salvar o valor digitado como preço praticado oficial deste canal" onClick={()=>canSaveManual && onUseSuggestedAsPracticed(Number(manualPrice.toFixed(2)))} className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold disabled:opacity-40">Salvar praticado manual</button>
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
