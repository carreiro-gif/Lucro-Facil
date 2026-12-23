import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  AlertTriangle, Banknote, CalendarRange, Coins, CreditCard, Info, Pencil,
  Percent, Plus, Receipt, Trash2, Wallet,
} from 'lucide-react';
import { formatMoney, formatPercent } from '../constants';
import { TermExplain } from '../components/TermExplain';
import { paymentRate, cfiComposition, FIXED_COST_HEALTHY_MAX } from '../utils/cfiCalc';
import { getExpenseEffectiveMonth, isJuridicaExpense } from '../utils/expenseUtils';
import { PaymentBrandsEditor } from '../components/PaymentBrandsEditor';

// Tela do CFI (custos da casa), tudo integrado, nada digitado duas vezes:
//   faturamento  <- aba Faturamento/vendas (monthlyRevenue)
//   custo fixo   <- aba Despesas (só Jurídica, mês de competência)
//   taxas        <- cadastro daqui (bandeiras de cartão/voucher + percentuais)
//   resultado    -> Precificação, Promoções, Raio-X, Alavanca, Equilíbrio, Relatório
// A composição mostra o custo fixo até o teto saudável (33%); o que passa
// aparece como "necessidade de compor a margem". Quem precifica é o CFI
// REAL (composição + excesso), para nenhum custo sumir do preço.
const Dna: React.FC = () => {
  const {
    cfi, updateCfi, expenses, monthlyRevenue, updateMonthlyRevenue,
    fixedCostMode, setFixedCostMode,
  } = useApp();
  const [showBrands, setShowBrands] = useState(false);
  const [newTaxName, setNewTaxName] = useState('');
  const [newTaxRate, setNewTaxRate] = useState('');
  const [showNewTax, setShowNewTax] = useState(false);

  const currentMonth = new Date().toISOString().slice(0, 7);
  const selectedMonth = cfi.fixedCostMonth || currentMonth;
  const byMonth = fixedCostMode === 'CURRENT_MONTH';

  // Meses com faturamento cadastrado (aba Faturamento), mais recentes primeiro.
  const revenueMonths = useMemo(
    () => [...(monthlyRevenue || [])].filter((m) => Number(m.revenue) > 0)
      .sort((a, b) => b.month.localeCompare(a.month)),
    [monthlyRevenue],
  );
  const monthOptions = useMemo(() => {
    const set = new Set<string>([currentMonth, selectedMonth, ...revenueMonths.map((m) => m.month)]);
    return [...set].sort().reverse();
  }, [currentMonth, selectedMonth, revenueMonths]);

  const fixedCostOfMonth = (month: string) =>
    (expenses || [])
      .filter((e) => getExpenseEffectiveMonth(e) === month && isJuridicaExpense(e))
      .reduce((sum, e) => sum + (Number(e.value) || 0), 0);

  // Média: últimos 12 meses com faturamento (mesma regra do cálculo global).
  const last12 = revenueMonths.slice(0, 12);
  const avgRevenue = last12.length
    ? last12.reduce((s, m) => s + Number(m.revenue), 0) / last12.length : 0;
  const avgFixedCost = last12.length
    ? last12.reduce((s, m) => s + fixedCostOfMonth(m.month), 0) / last12.length : 0;

  const monthRevenue = Number((monthlyRevenue || []).find((m) => m.month === selectedMonth)?.revenue) || 0;
  const monthFixedCost = fixedCostOfMonth(selectedMonth);

  const revenue = byMonth ? monthRevenue : avgRevenue;
  const fixedCostValue = byMonth ? monthFixedCost : avgFixedCost;
  const fixedCostPercent = revenue > 0 ? (fixedCostValue / revenue) * 100 : 0;

  const payRate = paymentRate(cfi);
  const comp = cfiComposition(cfi, fixedCostPercent);
  const excess = comp.marginCompositionExcess;

  const monthLabel = (month: string) => {
    const [y, m] = month.split('-');
    const names = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
    return `${names[Number(m) - 1] || m}/${y}`;
  };

  const chooseMonth = (month: string) => {
    updateCfi({ fixedCostMonth: month });
    setFixedCostMode('CURRENT_MONTH');
  };

  // Editar o faturamento do mês escolhido grava na aba Faturamento (mesma fonte).
  const editMonthRevenue = (value: string) => {
    const revenueValue = parseFloat(value.replace(/\./g, '').replace(',', '.')) || 0;
    const list = [...(monthlyRevenue || [])];
    const idx = list.findIndex((m) => m.month === selectedMonth);
    if (idx >= 0) list[idx] = { ...list[idx], revenue: revenueValue };
    else list.push({ month: selectedMonth, revenue: revenueValue, isManual: true, source: 'manual' });
    updateMonthlyRevenue(list);
  };

  type RateKey = 'tax' | 'marketing' | 'royalties' | 'commission' | 'otherTaxes';
  const rateCards: Array<{ label: string; key: RateKey; hint: string }> = [
    { label: 'Imposto', key: 'tax', hint: 'Percentual de imposto sobre a venda, por exemplo Simples Nacional. Na dúvida, pergunte ao contador.' },
    { label: 'Marketing', key: 'marketing', hint: 'Percentual que você separa de cada venda para divulgação. Não separa? Deixe zero.' },
    { label: 'Royalties', key: 'royalties', hint: 'Só para quem paga franquia. Não paga? Deixe zero.' },
    { label: 'Comissão', key: 'commission', hint: 'Comissão percentual sobre a venda, fora dos aplicativos. Não paga? Deixe zero.' },
    { label: 'Outros', key: 'otherTaxes', hint: 'Outra taxa percentual sobre toda venda que não entrou nos campos ao lado. Não tem? Deixe zero.' },
  ];

  const addCustomTax = () => {
    const name = newTaxName.trim();
    const rate = parseFloat(newTaxRate.replace(',', '.')) || 0;
    if (!name) return;
    updateCfi({
      customTaxes: [...(cfi.customTaxes || []),
        { id: `taxa-${Date.now().toString(36)}`, name, rate }],
    });
    setNewTaxName(''); setNewTaxRate(''); setShowNewTax(false);
  };

  const summaryRows: Array<{ label: string; value: number; hint: string }> = [
    { label: 'Custo fixo', value: comp.fixedCostInComposition, hint: excess > 0
      ? `Na composição entra até o teto saudável de ${FIXED_COST_HEALTHY_MAX}%. O custo fixo real é ${formatPercent(comp.fixedCostReal)}; o excesso aparece na faixa abaixo.`
      : 'Vem da aba Despesas, diluído no faturamento.' },
    { label: 'Cartão e Voucher', value: payRate, hint: 'Média do cartão (débito e crédito) junto com a média do voucher, das bandeiras cadastradas.' },
    { label: 'Imposto', value: cfi.tax || 0, hint: 'Percentual sobre toda venda.' },
    { label: 'Marketing', value: cfi.marketing || 0, hint: 'Percentual sobre toda venda.' },
    { label: 'Royalties', value: cfi.royalties || 0, hint: 'Percentual sobre toda venda.' },
    { label: 'Comissão', value: cfi.commission || 0, hint: 'Percentual sobre toda venda.' },
    { label: 'Outros', value: cfi.otherTaxes || 0, hint: 'Percentual sobre toda venda.' },
    ...(cfi.customTaxes || []).map((t) => ({
      label: t.name, value: t.rate || 0, hint: 'Taxa personalizada, percentual sobre toda venda.',
    })),
  ];

  const examplePrice = 50;
  const exampleCfiValue = examplePrice * (comp.realTotal / 100);
  const exampleLeft = examplePrice - exampleCfiValue;

  const sectionTitle = (text: string, badge?: string) => (
    <h3 className="flex flex-wrap items-center gap-2 text-xl font-extrabold text-gray-900">
      {text}
      {badge && (
        <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
          {badge}
        </span>
      )}
    </h3>
  );

  return (
    <div className="space-y-8 pb-20 animate-fade-in">
      <div>
        <h2 className="flex items-center gap-2 text-3xl font-bold text-gray-900">
          <TermExplain term="CFI" showShort={false} /> – Custos da casa
        </h2>
        <p className="mt-1 max-w-3xl text-gray-600">
          Um número só, montado com o que já está nas outras abas, que entra sozinho na
          Precificação, nas Promoções, no Raio-X, na Alavanca, no Equilíbrio e no Relatório.
        </p>
      </div>

      {/* 1) O que é */}
      <section className="space-y-3">
        {sectionTitle('O que é o CFI?')}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <p className="text-sm text-gray-600">
            É o percentual do custo fixo somado com os percentuais das taxas de cartão e voucher,
            imposto, marketing, royalties e etc. Veja com um produto de {formatMoney(examplePrice)}:
          </p>
          <div className="mt-4 grid grid-cols-1 items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
            <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-center"
              title="Preço de venda do produto no exemplo.">
              <Banknote className="mx-auto text-emerald-600" size={28} />
              <p className="mt-1 text-xl font-extrabold text-gray-900">{formatMoney(examplePrice)}</p>
              <p className="text-xs text-gray-500">um produto vendido</p>
            </div>
            <div className="hidden items-center text-2xl font-bold text-gray-300 md:flex">›</div>
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-center"
              title="CFI real da sua loja hoje: custo fixo real mais as taxas. É este percentual que entra no preço, sem esconder o excesso.">
              <Receipt className="mx-auto text-red-600" size={28} />
              <p className="mt-1 text-xl font-extrabold text-red-700">
                CFI de {comp.realTotal.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
              </p>
              <p className="text-xs text-gray-500">− {formatMoney(exampleCfiValue)} para a casa e as taxas</p>
            </div>
            <div className="hidden items-center text-2xl font-bold text-gray-300 md:flex">›</div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center"
              title="O que sobra do preço para pagar os ingredientes (CMV) e virar lucro.">
              <Coins className="mx-auto text-amber-600" size={28} />
              <p className="mt-1 text-xl font-extrabold text-emerald-700">{formatMoney(exampleLeft)}</p>
              <p className="text-xs text-gray-500">sobra para ingrediente (CMV) e lucro</p>
            </div>
          </div>
        </div>
      </section>

      {/* 2) Faturamento */}
      <section className="space-y-3">
        {sectionTitle('Faturamento da empresa', 'vem do Faturamento')}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setFixedCostMode('AVERAGE')}
              title="Usar a média do faturamento dos últimos 12 meses com venda registrada. Mais estável, recomendado."
              className={`rounded-xl border px-4 py-2 text-sm font-bold ${!byMonth ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-gray-300 text-gray-600 hover:border-gray-400'}`}
            >
              Média mensal
            </button>
            <button
              onClick={() => chooseMonth(selectedMonth)}
              title="Calcular com o faturamento e as despesas de um mês escolhido."
              className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold ${byMonth ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-gray-300 text-gray-600 hover:border-gray-400'}`}
            >
              <CalendarRange size={16} /> Por mês
            </button>
            {byMonth && (
              <select
                value={selectedMonth}
                onChange={(e) => chooseMonth(e.target.value)}
                title="Escolha o mês: o sistema busca o faturamento desse mês e o custo fixo das despesas desse mês."
                aria-label="Mês do cálculo"
                className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-bold text-gray-800"
              >
                {monthOptions.map((m) => (
                  <option key={m} value={m}>{monthLabel(m)}</option>
                ))}
              </select>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-medium text-gray-800">
              Faturamento mensal
              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                {byMonth ? monthLabel(selectedMonth) : `média de ${last12.length} ${last12.length === 1 ? 'mês' : 'meses'}`}
              </span>
            </p>
            {byMonth ? (
              <label className="flex items-center gap-2 rounded-xl border border-gray-300 bg-sky-50 px-3 py-2"
                title="Faturamento do mês escolhido, vindo da aba Faturamento. Se corrigir aqui, corrige lá também, é a mesma informação.">
                <span className="text-sm font-bold text-gray-500">R$</span>
                <input
                  type="number" step="0.01" min="0"
                  value={monthRevenue || ''}
                  placeholder="0,00"
                  onChange={(e) => editMonthRevenue(e.target.value)}
                  aria-label="Faturamento do mês escolhido"
                  className="w-36 bg-transparent text-right text-lg font-extrabold text-gray-900 outline-none"
                />
                <Pencil size={14} className="text-gray-400" />
              </label>
            ) : (
              <p className="rounded-xl border border-gray-200 bg-sky-50 px-4 py-2 text-lg font-extrabold text-gray-900"
                title="Média do faturamento dos últimos 12 meses registrados na aba Faturamento. Para mudar, registre o faturamento lá.">
                {formatMoney(avgRevenue)}
              </p>
            )}
          </div>
          {revenue <= 0 && (
            <p className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <Info size={16} /> Sem faturamento {byMonth ? `em ${monthLabel(selectedMonth)}` : 'registrado ainda'}:
              registre na aba Faturamento para o percentual do custo fixo aparecer.
            </p>
          )}
        </div>
      </section>

      {/* 3) Custo fixo */}
      <section className="space-y-3">
        {sectionTitle('Custo fixo')}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-medium text-gray-800">
              Total do custo fixo
              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-800">
                vem da tela Despesas
              </span>
            </p>
            <p className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-2 text-lg font-extrabold text-gray-700"
              title={byMonth
                ? `Soma das despesas da empresa (Jurídica) de ${monthLabel(selectedMonth)}, da aba Despesas.`
                : 'Média mensal das despesas da empresa (Jurídica) dos meses da média, da aba Despesas.'}>
              {formatMoney(fixedCostValue)}{!byMonth && <span className="text-sm font-medium text-gray-500"> /mês</span>}
            </p>
          </div>

          <div className={`mt-4 flex items-center justify-between rounded-2xl border p-4 ${excess > 0 ? 'border-red-200 bg-red-50' : 'border-emerald-200 bg-emerald-50'}`}
            title="Custo fixo dividido pelo faturamento: quanto de cada venda o custo fixo leva.">
            <span className="font-bold text-gray-900">Custo fixo</span>
            <span className={`text-3xl font-extrabold ${excess > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
              {fixedCostPercent.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
            </span>
          </div>

          {excess > 0 ? (
            <>
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>
                  Custo fixo acima do limite de {FIXED_COST_HEALTHY_MAX}%. Composição de margem
                  necessária em <strong>{excess.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%</strong> para
                  compensar o excesso.
                </span>
              </p>
              <p className="mt-2 text-xs text-gray-500">
                O limite considerado saudável é até {FIXED_COST_HEALTHY_MAX}% do faturamento. Acima
                disso o sistema indica a composição de margem necessária — e o preço continua
                carregando o custo real, sem esconder nada.
              </p>
            </>
          ) : revenue > 0 && (
            <p className="mt-3 text-sm text-emerald-800">
              Dentro do limite saudável de {FIXED_COST_HEALTHY_MAX}% do faturamento. 
            </p>
          )}
        </div>
      </section>

      {/* 4) Taxas do negócio */}
      <section className="space-y-3">
        {sectionTitle('Taxas do negócio', 'informe aqui')}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          <div className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm"
            title="Média do cartão (débito e crédito) junto com a média do voucher. Clique no lápis para cadastrar cada bandeira com sua taxa.">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-bold text-gray-800">
                <CreditCard size={16} className="text-sky-600" /> Cartão e Voucher
              </p>
              <button onClick={() => setShowBrands(true)}
                title="Editar bandeiras e taxas: Visa, Mastercard, Elo, Alelo, Pluxee e outras, cada uma com sua taxa. O sistema tira as médias."
                aria-label="Editar bandeiras e taxas"
                className="rounded-lg border border-sky-200 bg-sky-50 p-1.5 text-sky-700 hover:bg-sky-100">
                <Pencil size={14} />
              </button>
            </div>
            <p className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-right text-xl font-extrabold text-gray-900">
              {payRate.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %
            </p>
            <p className="mt-1 text-[11px] text-gray-500">
              {(cfi.cardBrands?.length ?? 0) + (cfi.voucherBrands?.length ?? 0) > 0
                ? `${cfi.cardBrands?.length ?? 0} bandeira(s) de cartão e ${cfi.voucherBrands?.length ?? 0} de voucher.`
                : 'Toque no lápis e cadastre as bandeiras.'}
            </p>
          </div>

          {rateCards.map(({ label, key, hint }) => (
            <label key={key} className="block rounded-3xl border border-gray-200 bg-white p-4 shadow-sm" title={hint}>
              <span className="flex items-center gap-1.5 text-sm font-bold text-gray-800">
                <Percent size={16} className="text-violet-600" /> {label}
              </span>
              <span className="mt-3 flex items-center gap-1 rounded-xl bg-sky-50 px-3 py-2 focus-within:ring-2 focus-within:ring-sky-400">
                <input
                  type="number" step="0.01" min="0"
                  value={cfi[key] || ''} placeholder="0,00"
                  onChange={(e) => updateCfi({ [key]: parseFloat(e.target.value.replace(',', '.')) || 0 })}
                  aria-label={label}
                  className="w-full bg-transparent text-right text-xl font-extrabold text-gray-900 outline-none"
                />
                <span className="font-bold text-gray-400">%</span>
              </span>
            </label>
          ))}

          {(cfi.customTaxes || []).map((t) => (
            <div key={t.id} className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm"
              title="Taxa personalizada: percentual sobre toda venda, soma no CFI.">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-sm font-bold text-gray-800">
                  <Wallet size={16} className="text-violet-600" /> {t.name}
                </p>
                <button
                  onClick={() => updateCfi({ customTaxes: (cfi.customTaxes || []).filter((x) => x.id !== t.id) })}
                  title={`Excluir a taxa ${t.name}. Ela sai do CFI na hora.`}
                  aria-label={`Excluir taxa ${t.name}`}
                  className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100">
                  <Trash2 size={14} />
                </button>
              </div>
              <label className="mt-3 flex items-center gap-1 rounded-xl bg-sky-50 px-3 py-2 focus-within:ring-2 focus-within:ring-sky-400">
                <input
                  type="number" step="0.01" min="0"
                  value={t.rate || ''} placeholder="0,00"
                  onChange={(e) => updateCfi({
                    customTaxes: (cfi.customTaxes || []).map((x) =>
                      x.id === t.id ? { ...x, rate: parseFloat(e.target.value.replace(',', '.')) || 0 } : x),
                  })}
                  aria-label={`Taxa ${t.name}`}
                  className="w-full bg-transparent text-right text-xl font-extrabold text-gray-900 outline-none"
                />
                <span className="font-bold text-gray-400">%</span>
              </label>
            </div>
          ))}

          {!showNewTax ? (
            <button onClick={() => setShowNewTax(true)}
              title="Criar uma taxa sua, com nome e percentual sobre a venda. Ela soma no CFI e aparece no resumo abaixo."
              className="flex min-h-[104px] flex-col items-center justify-center gap-1 rounded-3xl border-2 border-dashed border-sky-300 bg-sky-50/50 p-4 font-bold text-sky-800 hover:bg-sky-50">
              <Plus size={22} /> Nova taxa
            </button>
          ) : (
            <div className="rounded-3xl border border-sky-300 bg-white p-4 shadow-sm">
              <p className="text-sm font-bold text-gray-800">Nova taxa</p>
              <input
                value={newTaxName} onChange={(e) => setNewTaxName(e.target.value)}
                placeholder="Nome, ex.: Taxa do entregador"
                title="Nome da taxa, do seu jeito."
                aria-label="Nome da nova taxa"
                className="mt-2 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm outline-none focus:border-sky-500"
              />
              <div className="mt-2 flex items-center gap-2">
                <label className="flex flex-1 items-center gap-1 rounded-xl bg-sky-50 px-3 py-2"
                  title="Percentual sobre toda venda.">
                  <input
                    type="number" step="0.01" min="0"
                    value={newTaxRate} onChange={(e) => setNewTaxRate(e.target.value)}
                    placeholder="0,00" aria-label="Percentual da nova taxa"
                    className="w-full bg-transparent text-right font-extrabold text-gray-900 outline-none"
                  />
                  <span className="font-bold text-gray-400">%</span>
                </label>
                <button onClick={addCustomTax}
                  title="Salvar a nova taxa no CFI."
                  className="rounded-xl bg-sky-700 px-3 py-2 text-sm font-extrabold text-white hover:bg-sky-800">
                  Salvar
                </button>
                <button onClick={() => setShowNewTax(false)}
                  title="Cancelar, sem criar taxa nenhuma."
                  className="rounded-xl border border-gray-300 px-3 py-2 text-sm font-bold text-gray-600">
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 5) Resumo */}
      <section className="space-y-3">
        {sectionTitle('CFI da empresa')}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <p className="text-5xl font-extrabold text-emerald-700"
              title="CFI de composição: custo fixo até o teto saudável mais as taxas. Somando o excesso da faixa abaixo, chega no CFI real que entra no preço.">
              {comp.compositionTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
            </p>
            <span className="rounded-2xl bg-sky-50 p-3 text-sky-700" title="Resumo do CFI, linha a linha.">
              <Percent size={26} />
            </span>
          </div>
          <div className="mt-4 divide-y divide-dashed divide-gray-200 border-t border-dashed border-gray-200">
            {summaryRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between py-2.5" title={row.hint}>
                <span className="text-sm font-medium text-sky-900">{row.label}</span>
                <span className="font-extrabold text-gray-900">
                  {row.value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
                </span>
              </div>
            ))}
          </div>
          <p className="mt-4 rounded-xl bg-gray-50 p-3 text-sm text-gray-700"
            title="Conta aberta: composição mais excesso é o CFI real. É o real que alimenta Precificação, Promoções, Raio-X, Alavanca, Equilíbrio e Relatório.">
            CFI real que entra no preço: <strong>{formatPercent(comp.realTotal)}</strong>
            {excess > 0 && <> = composição {formatPercent(comp.compositionTotal)} + excesso {formatPercent(excess)}</>}.
            Nada some do preço e nada é cobrado duas vezes.
          </p>
        </div>

        {excess > 0 && (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5"
            title="O custo fixo passou do teto saudável. Essa parte precisa ser composta na margem: ou o faturamento cresce, ou alguma despesa cai.">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="flex items-center gap-2 font-extrabold text-amber-950">
                <span className="rounded-xl bg-amber-500 p-2 text-white"><AlertTriangle size={18} /></span>
                Necessidade de compor a margem
              </p>
              <p className="text-2xl font-extrabold text-amber-800">
                +{excess.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
              </p>
            </div>
            <p className="mt-2 text-sm text-amber-900">
              Seu custo fixo real é {formatPercent(comp.fixedCostReal)}. Como o teto saudável
              é {FIXED_COST_HEALTHY_MAX}%, a composição ficou em {FIXED_COST_HEALTHY_MAX}% e
              os {formatPercent(excess)} que excederam precisam ser compostos na sua margem.
              O sistema já carrega esse excesso no preço pelo CFI real de {formatPercent(comp.realTotal)} —
              para ele sumir, ou o faturamento cresce, ou alguma despesa cai.
            </p>
          </div>
        )}
      </section>

      <p className="text-sm text-gray-500">
        De onde vem cada número: faturamento da aba Faturamento, custo fixo da aba Despesas,
        taxas do cadastro desta tela. Mudou qualquer um, Precificação, Promoções, Raio-X,
        Alavanca, Equilíbrio e Relatório já usam o número novo.
      </p>

      {showBrands && (
        <PaymentBrandsEditor
          cfi={cfi}
          onClose={() => setShowBrands(false)}
          onApply={(patch) => updateCfi(patch)}
        />
      )}
    </div>
  );
};

export default Dna;
