import React, { useMemo, useState } from 'react';
import { CreditCard, Plus, Ticket, Trash2, X } from 'lucide-react';
import type { CardBrandRate, CfiConfig, VoucherBrandRate } from '../types';
import {
  CARD_BRAND_SHORTCUTS,
  VOUCHER_BRAND_SHORTCUTS,
  cardBrandAverage,
  newBrandId,
  seedPaymentBrands,
  summarizePaymentBrands,
} from '../utils/paymentBrands';

// Editor de taxas por bandeira (cartão e voucher), desenho próprio do
// Cardápio Blindado. Nada salva enquanto edita: só no botão
// "Usar no CFI" as médias vão para as taxas existentes e as bandeiras
// ficam guardadas no cadastro da loja.
const formatPercent = (v: number) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';

const parseRate = (v: string) => {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const RateInput: React.FC<{
  label: string;
  value: number;
  onChange: (v: number) => void;
  hint: string;
}> = ({ label, value, onChange, hint }) => (
  <label className="block" title={hint}>
    <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">{label}</span>
    <span className="mt-1 flex items-center gap-1 rounded-xl border border-gray-300 bg-white px-2 py-2 focus-within:border-sky-500">
      <input
        type="number"
        step="0.01"
        min="0"
        value={value || ''}
        placeholder="0"
        onChange={(e) => onChange(parseRate(e.target.value))}
        className="w-full min-w-0 bg-transparent text-right font-bold text-gray-900 outline-none"
        aria-label={label}
      />
      <span className="text-gray-400 font-bold text-sm">%</span>
    </span>
  </label>
);

export const PaymentBrandsEditor: React.FC<{
  cfi: CfiConfig;
  onClose: () => void;
  onApply: (patch: Partial<CfiConfig>) => void;
}> = ({ cfi, onClose, onApply }) => {
  const seed = useMemo(() => seedPaymentBrands(cfi), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [cardBrands, setCardBrands] = useState<CardBrandRate[]>(seed.cardBrands);
  const [voucherBrands, setVoucherBrands] = useState<VoucherBrandRate[]>(seed.voucherBrands);
  const summary = summarizePaymentBrands(cardBrands, voucherBrands);

  const patchCard = (id: string, patch: Partial<CardBrandRate>) =>
    setCardBrands((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const patchVoucher = (id: string, patch: Partial<VoucherBrandRate>) =>
    setVoucherBrands((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const shortcuts = (
    names: string[],
    existing: string[],
    add: (name: string) => void,
    kindLabel: string,
  ) => (
    <div className="mt-3 flex flex-wrap gap-2">
      {names
        .filter((n) => !existing.some((e) => e.trim().toLowerCase() === n.toLowerCase()))
        .map((n) => (
          <button
            key={n}
            onClick={() => add(n)}
            title={`Adicionar ${n} na lista de ${kindLabel}. Depois é só preencher a taxa.`}
            className="rounded-full border border-sky-300 bg-sky-50 px-3 py-1 text-sm font-bold text-sky-800 hover:bg-sky-100"
          >
            + {n}
          </button>
        ))}
      <button
        onClick={() => add('')}
        title={`Adicionar outra bandeira de ${kindLabel} com o nome que você quiser.`}
        className="rounded-full border border-dashed border-gray-400 px-3 py-1 text-sm font-bold text-gray-600 hover:border-gray-600"
      >
        <Plus size={14} className="inline -mt-0.5" /> Adicionar bandeira
      </button>
    </div>
  );

  const apply = () => {
    onApply({
      cardBrands,
      voucherBrands,
      debitTax: summary.debitTax,
      creditTax: summary.creditTax,
      voucherTax: summary.voucherTax,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label="Taxas de cartão e voucher por bandeira">
      <div className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between gap-3 bg-sky-700 px-5 py-4 text-white">
          <h3 className="text-lg font-extrabold">Taxas por bandeira</h3>
          <button onClick={onClose} title="Fechar sem salvar. Nada muda no CFI." aria-label="Fechar" className="rounded-full bg-white/20 p-1.5 hover:bg-white/30">
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 p-5">
          <p className="text-sm text-gray-600">
            Informe o que cada bandeira cobra. O sistema tira as médias e leva o resultado para o
            CFI. Não aceita alguma bandeira? É só não adicionar, ou deixar a taxa zero.
          </p>

          {/* Cartão */}
          <section className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-extrabold text-gray-900 flex items-center gap-2">
                <CreditCard size={18} className="text-sky-600" /> Cartão
              </h4>
              <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-900" title="Média das bandeiras de cartão cadastradas.">
                {cardBrands.length} bandeira(s) · média {formatPercent(summary.cardAverage)}
              </span>
            </div>
            <div className="mt-3 space-y-3">
              {cardBrands.map((b) => (
                <div key={b.id} className="grid grid-cols-[1fr_84px_84px_76px_36px] items-end gap-2 max-sm:grid-cols-[1fr_72px_72px_36px]">
                  <label className="block" title="Nome da bandeira do cartão.">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">Bandeira</span>
                    <input
                      value={b.name}
                      onChange={(e) => patchCard(b.id, { name: e.target.value })}
                      placeholder="Nome da bandeira"
                      className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 font-bold text-gray-900 outline-none focus:border-sky-500"
                      aria-label="Nome da bandeira de cartão"
                    />
                  </label>
                  <RateInput label="Débito" value={b.debitTax} onChange={(v) => patchCard(b.id, { debitTax: v })} hint={`Taxa de débito da ${b.name || 'bandeira'}.`} />
                  <RateInput label="Crédito" value={b.creditTax} onChange={(v) => patchCard(b.id, { creditTax: v })} hint={`Taxa de crédito da ${b.name || 'bandeira'}.`} />
                  <div className="max-sm:hidden" title="Média entre débito e crédito desta bandeira.">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">Média</span>
                    <p className="mt-1 rounded-xl bg-gray-200 px-2 py-2 text-right font-extrabold text-gray-800">
                      {formatPercent(cardBrandAverage(b))}
                    </p>
                  </div>
                  <button
                    onClick={() => setCardBrands((list) => list.filter((x) => x.id !== b.id))}
                    title={`Excluir ${b.name || 'esta bandeira'} da lista.`}
                    aria-label={`Excluir ${b.name || 'bandeira'}`}
                    className="rounded-xl border border-red-200 bg-white p-2.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              {cardBrands.length === 0 && (
                <p className="text-sm text-gray-500">Nenhuma bandeira de cartão ainda. Adicione abaixo.</p>
              )}
            </div>
            {shortcuts(
              CARD_BRAND_SHORTCUTS,
              cardBrands.map((b) => b.name),
              (name) => setCardBrands((list) => [...list, { id: newBrandId('cartao'), name, debitTax: 0, creditTax: 0 }]),
              'cartão',
            )}
          </section>

          {/* Voucher */}
          <section className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-extrabold text-gray-900 flex items-center gap-2">
                <Ticket size={18} className="text-emerald-600" /> Voucher alimentação e refeição
              </h4>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900" title="Média das bandeiras de voucher cadastradas.">
                {voucherBrands.length} bandeira(s) · média {formatPercent(summary.voucherAverage)}
              </span>
            </div>
            <div className="mt-3 space-y-3">
              {voucherBrands.map((b) => (
                <div key={b.id} className="grid grid-cols-[1fr_96px_36px] items-end gap-2">
                  <label className="block" title="Nome da bandeira do voucher.">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-gray-500">Bandeira</span>
                    <input
                      value={b.name}
                      onChange={(e) => patchVoucher(b.id, { name: e.target.value })}
                      placeholder="Nome da bandeira"
                      className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 font-bold text-gray-900 outline-none focus:border-sky-500"
                      aria-label="Nome da bandeira de voucher"
                    />
                  </label>
                  <RateInput label="Taxa" value={b.tax} onChange={(v) => patchVoucher(b.id, { tax: v })} hint={`Taxa que a ${b.name || 'bandeira'} cobra no voucher.`} />
                  <button
                    onClick={() => setVoucherBrands((list) => list.filter((x) => x.id !== b.id))}
                    title={`Excluir ${b.name || 'esta bandeira'} da lista.`}
                    aria-label={`Excluir ${b.name || 'bandeira'}`}
                    className="rounded-xl border border-red-200 bg-white p-2.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              {voucherBrands.length === 0 && (
                <p className="text-sm text-gray-500">Nenhuma bandeira de voucher ainda. Não aceita voucher? Pode deixar vazio.</p>
              )}
            </div>
            {shortcuts(
              VOUCHER_BRAND_SHORTCUTS,
              voucherBrands.map((b) => b.name),
              (name) => setVoucherBrands((list) => [...list, { id: newBrandId('voucher'), name, tax: 0 }]),
              'voucher',
            )}
          </section>

          {/* Resultado */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4" title="Média do cartão junto com a média do voucher. É esse número que entra no CFI.">
            <div>
              <p className="font-extrabold text-emerald-950">Sua taxa de cartão e voucher</p>
              <p className="text-sm text-emerald-900">
                cartão {formatPercent(summary.cardAverage)} · voucher {formatPercent(summary.voucherAverage)} — média das duas
              </p>
            </div>
            <p className="text-4xl font-extrabold text-emerald-800">{formatPercent(summary.combined)}</p>
          </div>

          <div className="flex flex-wrap justify-end gap-3">
            <button onClick={onClose} title="Fechar sem salvar. Nada muda no CFI." className="rounded-xl border border-gray-300 px-5 py-2.5 font-bold text-gray-700 hover:bg-gray-50">
              Cancelar
            </button>
            <button onClick={apply} title="Salvar as bandeiras e usar essa média no CFI. Precificação e as outras telas já usam o número novo." className="rounded-xl bg-sky-700 px-5 py-2.5 font-extrabold text-white hover:bg-sky-800">
              Usar {formatPercent(summary.combined)} no CFI
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
