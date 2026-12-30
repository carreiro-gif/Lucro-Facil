import React from 'react';
import { formatMoney, formatPercent } from '../constants';
import {
  PracticedChannelKey,
  PracticedChannelProfit,
  SmartCampaignStatus,
} from '../utils/practicedChannelProfit';

export const SmartCampaignBadge: React.FC<{
  status: SmartCampaignStatus;
  campaignValueReais?: number;
  onToggle?: (next: boolean) => void;
}> = ({ status, campaignValueReais, onToggle }) => {
  const label =
    status === 'yes'
      ? `Campanha Inteligente: SIM${campaignValueReais ? ` (−${formatMoney(campaignValueReais)})` : ''}`
      : status === 'no'
      ? 'Campanha Inteligente: NÃO'
      : 'Campanha Inteligente: não definida';
  const tone =
    status === 'yes'
      ? 'bg-red-600 text-white border-red-600'
      : status === 'no'
      ? 'bg-slate-100 text-slate-600 border-slate-300'
      : 'bg-amber-100 text-amber-800 border-amber-300';
  if (!onToggle) {
    return (
      <span
        data-testid="smart-campaign-badge"
        title="Participação deste item na Campanha Inteligente do iFood. O lucro praticado já desconta a campanha quando participa."
        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${tone}`}
      >
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1">
      <span
        data-testid="smart-campaign-badge"
        title="Participação deste item na Campanha Inteligente do iFood. O lucro praticado já desconta a campanha quando participa."
        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${tone}`}
      >
        {label}
      </span>
      <button
        type="button"
        data-testid="smart-campaign-toggle"
        title="Marcar se este item participa ou não da Campanha Inteligente do iFood"
        onClick={(e) => {
          e.stopPropagation();
          onToggle(status !== 'yes');
        }}
        className="rounded-full border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
      >
        {status === 'yes' ? 'Tirar da campanha' : 'Colocar na campanha'}
      </button>
    </span>
  );
};

const CHANNEL_ORDER: PracticedChannelKey[] = ['loja', 'ifood', 'ifoodHits', 'food99', 'keeta'];

/** Destaque: lucro obtido vendendo pelo preço praticado salvo, canal a canal. */
export const PracticedProfitPanel: React.FC<{
  profits: Record<PracticedChannelKey, PracticedChannelProfit>;
  onToggleSmartCampaign?: (next: boolean) => void;
}> = ({ profits, onToggleSmartCampaign }) => (
  <section
    data-testid="practiced-profit-panel"
    className="rounded-2xl border-2 border-emerald-600/60 bg-emerald-50/60 dark:bg-emerald-950/30 dark:border-emerald-500/50 p-4 sm:p-5 space-y-3"
  >
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="text-sm font-black uppercase tracking-wide text-emerald-900 dark:text-emerald-200">
        Lucro no preço praticado — quanto sobra de verdade em cada canal
      </h4>
      <SmartCampaignBadge
        status={profits.ifood.smartCampaign || 'unknown'}
        campaignValueReais={profits.ifood.campaignReais}
        onToggle={onToggleSmartCampaign}
      />
    </div>
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5">
      {CHANNEL_ORDER.map((key) => {
        const p = profits[key];
        const negative = p.profitReais !== null && p.profitReais < 0;
        return (
          <div
            key={key}
            data-testid={`practiced-profit-${key}`}
            className="rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 p-3 min-w-0"
          >
            <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
              {p.label}
            </span>
            {p.isConfigured && p.practicedPrice !== null ? (
              <>
                <span className="block text-xs text-slate-500 tabular-nums">
                  Praticado {formatMoney(p.practicedPrice)}
                </span>
                {p.suggestedPrice !== null && (
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    Sugerido mesmo lucro {formatMoney(p.suggestedPrice)}
                  </span>
                )}
                <span
                  className={`block text-lg font-black tabular-nums ${
                    negative ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {p.profitReais !== null ? formatMoney(p.profitReais) : '—'}
                </span>
                <span className="block text-[11px] text-slate-500 tabular-nums">
                  {p.profitPct !== null ? `${formatPercent(p.profitPct)} de lucro` : ''}
                  {key === 'ifood' && p.smartCampaign === 'yes'
                    ? ' · já sem a campanha'
                    : key === 'ifood' && p.smartCampaign === 'no'
                    ? ' · sem campanha'
                    : key === 'ifood'
                    ? ' · campanha não definida'
                    : ''}
                </span>
              </>
            ) : (
              <>
                <span className="block text-sm font-semibold text-slate-400">Sem preço praticado</span>
                {p.suggestedPrice !== null && (
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    Sugerido mesmo lucro {formatMoney(p.suggestedPrice)}
                  </span>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
    <p className="text-[11px] text-emerald-900/70 dark:text-emerald-200/70">
      A venda direta manda: você define o lucro nela (barra de % só na venda direta) e o sugerido de
      cada marketplace é o preço para ganhar o mesmo lucro em R$, já com taxas, entrega, cupom e
      Campanha Inteligente (só nos itens marcados SIM). Lucro real: praticado − taxas − entrega −
      cupom − campanha − CMV − CFI. É o mesmo preço praticado do Cardápio e da Precificação.
    </p>
  </section>
);
