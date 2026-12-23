import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Home, CreditCard, Receipt, Info, TrendingUp, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { formatPercent } from '../constants';
import { TermExplain } from '../components/TermExplain';
import { cfiHealth } from '../utils/cfiHealth';
import { avgCardRate, paymentRate, variableTaxPercent, totalCfiPercent } from '../utils/cfiCalc';

// Tela do CFI (custos da casa): um número só que entra em todo preço.
// Conta aberta, em linguagem simples:
//   custo fixo diluído no faturamento
// + taxa média de pagamento (cartão e voucher entram na média)
// + imposto, royalties e marketing
const Dna: React.FC = () => {
  const { cfi, updateCfi, calculateFixedCostPercent, fixedCostMode, setFixedCostMode } = useApp();
  const [showHelp, setShowHelp] = useState(false);

  const fixedCostPercent = calculateFixedCostPercent();
  const cardAvg = avgCardRate(cfi);
  const payRate = paymentRate(cfi);
  const otherTaxes = variableTaxPercent(cfi) - payRate;
  const total = totalCfiPercent(cfi, fixedCostPercent);
  const health = cfiHealth(total, fixedCostPercent > 0);

  const handleChange = (key: keyof typeof cfi, value: string) => {
    updateCfi({ [key]: parseFloat(value.replace(',', '.')) || 0 });
  };

  const tone =
    health.level === 'saudavel'
      ? { bg: 'bg-emerald-600', soft: 'bg-emerald-50 border-emerald-200 text-emerald-900', icon: CheckCircle2, label: 'Saudável' }
      : health.level === 'atencao'
        ? { bg: 'bg-amber-500', soft: 'bg-amber-50 border-amber-200 text-amber-900', icon: AlertTriangle, label: 'Atenção' }
        : health.level === 'alto'
          ? { bg: 'bg-red-600', soft: 'bg-red-50 border-red-200 text-red-900', icon: AlertTriangle, label: 'Custos altos' }
          : { bg: 'bg-slate-500', soft: 'bg-slate-50 border-slate-200 text-slate-800', icon: Info, label: 'Sem base ainda' };
  const ToneIcon = tone.icon;

  // Barra proporcional: para onde vai cada pedaço do CFI.
  const parts = [
    { label: 'Custo fixo da casa', value: fixedCostPercent, color: 'bg-amber-400' },
    { label: 'Cartão e voucher (média)', value: payRate, color: 'bg-sky-500' },
    { label: 'Imposto e outras taxas', value: otherTaxes, color: 'bg-violet-500' },
  ].filter((p) => p.value > 0);
  const barTotal = Math.max(total, 0.0001);

  const field = (
    label: string,
    key: keyof typeof cfi,
    hint: string,
  ) => (
    <label className="block" title={hint}>
      <span className="text-sm font-medium text-gray-700">{label}</span>
      <span className="mt-1 flex items-center gap-1 rounded-xl border border-gray-300 bg-white px-3 py-2 focus-within:border-sky-500">
        <input
          type="number"
          step="0.01"
          min="0"
          value={cfi[key] || ''}
          placeholder="0"
          onChange={(e) => handleChange(key, e.target.value)}
          className="w-full bg-transparent text-right text-lg font-bold text-gray-900 outline-none"
          aria-label={label}
        />
        <span className="text-gray-400 font-bold">%</span>
      </span>
      <span className="mt-1 block text-xs text-gray-500">{hint}</span>
    </label>
  );

  return (
    <div className="space-y-6 pb-20 animate-fade-in">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-3xl font-bold text-gray-900 flex items-center gap-2">
          <TermExplain term="CFI" showShort={false} /> – Custos da casa
        </h2>
        <button
          onClick={() => setShowHelp(!showHelp)}
          className="text-gray-400 hover:text-sky-600 transition-colors"
          title="O que é isso? Toque para ver a explicação em linguagem simples."
          aria-label="Explicação do CFI"
        >
          <Info size={22} />
        </button>
      </div>
      <p className="text-gray-600 -mt-3 max-w-3xl">
        É o percentual que cada venda precisa carregar para pagar a casa e as taxas, antes do
        ingrediente e do lucro. Esse número entra sozinho na Precificação, nas Promoções, no
        Raio-X e na Alavanca — você preenche aqui uma vez só.
      </p>

      {showHelp && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-5 text-sky-950">
          <p className="font-bold mb-2">Como a conta é feita</p>
          <ol className="list-decimal ml-5 space-y-1 text-sm">
            <li>Suas despesas fixas do mês viram percentual do faturamento (vem da tela Despesas).</li>
            <li>Débito e crédito tiram a média do cartão. Depois essa média tira nova média com o voucher (alimentação e refeição). Ninguém paga todas as taxas na mesma venda, por isso é média, não soma.</li>
            <li>Imposto, royalties e marketing somam, porque incidem sobre toda venda.</li>
            <li>Até 33% é saudável. Acima disso, o excesso sai direto do seu lucro — a tela avisa, sem esconder o número.</li>
          </ol>
        </div>
      )}

      {/* Número principal + barra proporcional */}
      <div className={`rounded-3xl ${tone.bg} text-white p-6 shadow-lg`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="uppercase text-xs font-bold tracking-wider opacity-90" title="Percentual de cada venda que paga os custos da casa e as taxas.">
              De cada venda, a casa e as taxas levam
            </p>
            <p className="text-6xl font-extrabold leading-none mt-2">
              {total.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              <span className="text-3xl">%</span>
            </p>
            <p className="mt-2 text-sm opacity-95">
              De cada R$ 100 vendidos, <strong>R$ {health.per100.toFixed(0)}</strong> pagam a casa
              e as taxas. O resto paga ingrediente e vira lucro.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-black/20 rounded-full px-4 py-2 font-bold uppercase text-sm">
            <ToneIcon size={18} /> {tone.label}
          </div>
        </div>

        <div className="mt-6 flex h-5 w-full overflow-hidden rounded-full bg-black/25" role="img" aria-label="Composição do CFI">
          {parts.map((p) => (
            <div
              key={p.label}
              className={`${p.color} h-full`}
              style={{ width: `${Math.max(0, (p.value / barTotal) * 100)}%` }}
              title={`${p.label}: ${formatPercent(p.value)}`}
            />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {parts.map((p) => (
            <span key={p.label} className="flex items-center gap-2">
              <span className={`inline-block h-3 w-3 rounded ${p.color}`} />
              {p.label}: <strong>{formatPercent(p.value)}</strong>
            </span>
          ))}
        </div>
      </div>

      {/* Alerta de excesso / lucro real */}
      <div className={`rounded-2xl border p-5 ${tone.soft}`}>
        <p className="font-bold flex items-center gap-2">
          <TrendingUp size={18} /> {health.message}
        </p>
        {health.excessPercent > 0 && (
          <p className="mt-2 text-sm">
            Excesso acima do saudável: <strong>{health.excessPercent.toFixed(1).replace('.', ',')} ponto(s)</strong>.
            Num produto de R$ 30, isso é cerca de <strong>R$ {(30 * health.excessPercent / 100).toFixed(2).replace('.', ',')}</strong> a
            menos de lucro em cada venda. Ou o faturamento cresce, ou alguma despesa cai.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 1) Custo fixo */}
        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <Home size={20} className="text-amber-500" /> 1. Custo fixo da casa
          </h3>
          <p className="text-4xl font-extrabold text-gray-900 mt-3">{formatPercent(fixedCostPercent)}</p>
          <p className="text-sm text-gray-500 mt-1" title="Vem automático da tela Despesas: total das despesas fixas dividido pelo faturamento.">
            Automático, vem das suas Despesas. Não precisa digitar.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={() => setFixedCostMode('AVERAGE')}
              title="Usar a média dos custos fixos dos últimos 12 meses. Mais estável, recomendado."
              className={`rounded-xl border px-3 py-2 text-sm font-bold ${fixedCostMode === 'AVERAGE' ? 'border-sky-500 bg-sky-50 text-sky-800' : 'border-gray-300 text-gray-600 hover:border-gray-400'}`}
            >
              Média 12 meses
            </button>
            <button
              onClick={() => setFixedCostMode('CURRENT_MONTH')}
              title="Usar só os custos fixos do mês atual."
              className={`rounded-xl border px-3 py-2 text-sm font-bold ${fixedCostMode === 'CURRENT_MONTH' ? 'border-sky-500 bg-sky-50 text-sky-800' : 'border-gray-300 text-gray-600 hover:border-gray-400'}`}
            >
              Mês atual
            </button>
          </div>
        </section>

        {/* 2) Cartão e voucher: média */}
        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <CreditCard size={20} className="text-sky-500" /> 2. Cartão e voucher
          </h3>
          <p className="text-sm text-gray-500 mt-1">
            Preencha as taxas da sua maquininha. Elas entram na <strong>média</strong>, porque
            ninguém paga débito, crédito e voucher na mesma venda. Não aceita alguma? Deixe zero.
          </p>
          <div className="mt-4 space-y-4">
            {field('Débito', 'debitTax', 'Taxa que a maquininha cobra no débito.')}
            {field('Crédito', 'creditTax', 'Taxa que a maquininha cobra no crédito.')}
            {field('Voucher (alimentação/refeição)', 'voucherTax', 'Taxa dos vales alimentação e refeição, tipo Alelo, VR, Ticket e Pluxee.')}
          </div>
          <div className="mt-5 rounded-2xl bg-sky-50 border border-sky-100 p-4 text-sm text-sky-950">
            <p title="Primeiro a média entre débito e crédito.">
              Média do cartão: <strong>{formatPercent(cardAvg)}</strong>
            </p>
            <p className="mt-1" title="Depois a média do cartão tira nova média com o voucher.">
              Taxa de pagamento que entra no CFI: <strong className="text-lg">{formatPercent(payRate)}</strong>
            </p>
          </div>
        </section>

        {/* 3) Outras taxas */}
        <section className="rounded-3xl border border-gray-200 bg-white p-6 shadow-sm">
          <h3 className="font-bold text-gray-900 flex items-center gap-2">
            <Receipt size={20} className="text-violet-500" /> 3. Imposto e outras taxas
          </h3>
          <p className="text-sm text-gray-500 mt-1">
            Essas incidem sobre toda venda, então somam. Não tem alguma? Deixe zero.
          </p>
          <div className="mt-4 space-y-4">
            {field('Imposto', 'tax', 'Percentual de imposto sobre a venda, por exemplo Simples Nacional. Na dúvida, pergunte ao contador.')}
            {field('Royalties / franquia', 'royalties', 'Só para quem paga franquia. Não paga? Deixe zero.')}
            {field('Marketing', 'marketing', 'Percentual que você separa de cada venda para divulgação.')}
          </div>
          <div className="mt-5 rounded-2xl bg-violet-50 border border-violet-100 p-4 text-sm text-violet-950">
            Soma dessas taxas: <strong className="text-lg">{formatPercent(otherTaxes)}</strong>
          </div>
        </section>
      </div>

      <p className="text-sm text-gray-500">
        Mudou qualquer taxa aqui, Precificação, Promoções, Raio-X, Alavanca e Equilíbrio já usam o
        número novo. Nada para recadastrar em outra tela.
      </p>
    </div>
  );
};

export default Dna;
