import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { Rocket, Info, AlertTriangle, CheckCircle2, Lightbulb, Target, ShieldAlert } from 'lucide-react';
import { classifyLevers, simulateLever } from '../utils/leverProduct';

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%';
const parseNum = (s: string) => parseFloat(s.replace(',', '.')) || 0;
const toText = (v: number) => String(Math.round(v * 100) / 100).replace('.', ',');

const Tip: React.FC<{ text: string }> = ({ text }) => (
  <span className="relative group inline-flex" title={text}>
    <Info size={15} className="text-gray-400 cursor-help" />
    <span className="pointer-events-none absolute left-1/2 top-full z-20 mt-2 hidden w-64 -translate-x-1/2 rounded-xl bg-gray-900 px-3 py-2 text-xs font-normal leading-relaxed text-white shadow-lg group-hover:block">{text}</span>
  </span>
);

const LeverProduct: React.FC = () => {
  const { products, cfi, getProductCMV, resolveProductCostInfo, calculateTotalCfiPercent, salesTransactions = [] } = useApp();
  const [productId, setProductId] = useState('');
  const [priceText, setPriceText] = useState('');
  const [cmvText, setCmvText] = useState('');
  const [targetText, setTargetText] = useState('');

  const totalCfi = calculateTotalCfiPercent();
  const target = targetText !== '' ? parseNum(targetText) : cfi.profitMargin;

  const salesQtyByProduct = useMemo(() => {
    const vols: Record<string, number> = {};
    salesTransactions.forEach(t => { vols[t.productId] = (vols[t.productId] || 0) + t.qty; });
    return vols;
  }, [salesTransactions]);
  const hasSales = Object.values(salesQtyByProduct).some((q: number) => q > 0);

  const cmvOf = (p: typeof products[number]) => {
    const resolved = resolveProductCostInfo(p);
    return resolved?.hasValidCost ? resolved.unitCmv : getProductCMV(p);
  };

  const { levers } = useMemo(() => classifyLevers(
    products.map(p => ({
      id: p.id,
      name: p.name,
      price: p.fixedPriceStore || 0,
      cmv: cmvOf(p),
      qtySold: hasSales ? (salesQtyByProduct[p.id] || 0) : null,
      isSlowMover: p.isSlowMover,
      isLeverProduct: p.isLeverProduct,
    })),
    totalCfi,
    target,
  ), [products, salesQtyByProduct, hasSales, totalCfi, target]);

  const knownProfits = levers.map(l => l.profitPercent).filter((v): v is number => v !== null);
  const avgProfit = knownProfits.length ? knownProfits.reduce((a, b) => a + b, 0) / knownProfits.length : null;

  const product = products.find(p => p.id === productId);
  const price = parseNum(priceText);
  const cmv = parseNum(cmvText);
  const result = productId && price > 0 && cmv > 0
    ? simulateLever({ price, cmv, cfiPercent: totalCfi, targetPercent: target })
    : null;

  const choose = (id: string) => {
    setProductId(id);
    const p = products.find(x => x.id === id);
    if (!p) return;
    setPriceText(p.fixedPriceStore ? toText(p.fixedPriceStore) : '');
    const c = cmvOf(p);
    setCmvText(c > 0 ? toText(c) : '');
  };

  const indicators = [
    { label: 'Lucro alvo', value: pct(target), tip: 'Lucro que você quer deixar em cada venda. Vem do lucro cadastrado no CFI da Empresa; pode testar outro valor no simulador.' },
    { label: 'Alavancas no cardápio', value: String(levers.length), tip: 'Produtos de baixa saída com lucro a partir do lucro alvo, mais os que você marcou manualmente como Produto alavanca no cadastro.' },
    { label: 'Lucro médio das alavancas', value: avgProfit !== null ? pct(avgProfit) : '—', tip: 'Média do lucro real das alavancas que têm preço e custo cadastrados. Sem preço ou custo, o sistema não inventa número.' },
    { label: 'DNA da casa (CFI)', value: pct(totalCfi), tip: 'Custos da casa que pesam em cada venda: despesas fixas diluídas, taxas de cartão e demais percentuais do CFI da Empresa.' },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-gray-200 pb-4">
        <h2 className="text-xl font-extrabold text-gray-900 uppercase tracking-tight flex items-center gap-2">
          <Rocket className="text-brand-yellow" /> Produto Alavanca
          <Tip text="Item de custo enxuto e lucro alto que puxa a rentabilidade da operação, mesmo sem ser o campeão de vendas." />
        </h2>
        <p className="text-xs text-gray-500 mt-1">
          Encontre os produtos que vendem pouco mas lucram bem, simule preço e custo até atingir o lucro alvo
          e use essas alavancas em combos e ofertas sem sacrificar o caixa. Nada é alterado no seu cardápio: é só simulação.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {indicators.map(ind => (
          <div key={ind.label} className="bg-white border border-gray-200 rounded-2xl p-4 text-center" title={ind.tip}>
            <span className="text-[10px] uppercase font-bold text-gray-500 flex items-center justify-center gap-1">{ind.label} <Tip text={ind.tip} /></span>
            <span className="block text-2xl font-black text-gray-900 mt-1">{ind.value}</span>
          </div>
        ))}
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="font-extrabold text-gray-900 flex items-center gap-2">Simule um produto alavanca
            <Tip text="Escolha um produto e mexa no preço ou no custo para ver, na hora, se ele atinge o lucro alvo." />
          </h3>
          <p className="text-xs text-gray-600 mt-1">altere o PREÇO ou o CMV para atingir o lucro alvo</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <label className="text-[10px] uppercase font-bold text-gray-500 mb-1 flex items-center gap-1">Produto
                <Tip text="Prefira item de custo baixo e forte percepção de valor. As alavancas da lista abaixo já entram com preço e custo preenchidos." /></label>
              <select value={productId} onChange={e => choose(e.target.value)} title="Escolher o produto para simular como alavanca"
                className="w-full bg-white border border-amber-200 rounded-lg p-3 text-sm text-gray-900 outline-none focus:border-brand-yellow">
                <option value="">Selecione...</option>
                {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-gray-500 mb-1 flex items-center gap-1">Preço de venda (R$)
                <Tip text="Preço que o cliente paga. Arraste ou digite para testar um preço maior, sem mudar nada no cardápio." /></label>
              <input value={priceText} onChange={e => setPriceText(e.target.value)} inputMode="decimal" placeholder="Ex.: 24,90"
                title="Digite o preço de venda que quer testar"
                className="w-full bg-white border border-amber-200 rounded-lg p-3 text-sm text-gray-900 outline-none focus:border-brand-yellow font-bold" />
              {price > 0 && (
                <input type="range" min={Math.max(1, price * 0.5)} max={price * 1.8} step={0.1} value={price}
                  onChange={e => setPriceText(toText(parseFloat(e.target.value)))}
                  title="Arraste para alterar o preço e ver o lucro mudar"
                  className="w-full mt-2 accent-amber-500" />
              )}
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-gray-500 mb-1 flex items-center gap-1">CMV — custo dos ingredientes (R$)
                <Tip text="Quanto custa produzir uma unidade. Arraste ou digite para testar um custo menor, por exemplo trocando um ingrediente caro por outro que o cliente valoriza." /></label>
              <input value={cmvText} onChange={e => setCmvText(e.target.value)} inputMode="decimal" placeholder="Ex.: 8,50"
                title="Digite o custo dos ingredientes que quer testar"
                className="w-full bg-white border border-amber-200 rounded-lg p-3 text-sm text-gray-900 outline-none focus:border-brand-yellow font-bold" />
              {cmv > 0 && (
                <input type="range" min={Math.max(0.1, cmv * 0.4)} max={cmv * 1.6} step={0.05} value={cmv}
                  onChange={e => setCmvText(toText(parseFloat(e.target.value)))}
                  title="Arraste para alterar o custo e ver o lucro mudar"
                  className="w-full mt-2 accent-amber-500" />
              )}
            </div>
            <div>
              <label className="text-[10px] uppercase font-bold text-gray-500 mb-1 flex items-center gap-1">Lucro alvo (%)
                <Tip text="Lucro que você quer atingir em cada venda. Já vem do CFI da Empresa; altere só para testar outro cenário." /></label>
              <input value={targetText} onChange={e => setTargetText(e.target.value)} inputMode="decimal"
                placeholder={`CFI da Empresa: ${pct(cfi.profitMargin)}`}
                title="Digite o lucro alvo que quer atingir"
                className="w-full bg-white border border-amber-200 rounded-lg p-3 text-sm text-gray-900 outline-none focus:border-brand-yellow" />
            </div>
          </div>

          <div className="bg-white border border-amber-200 rounded-2xl p-5">
            {!result ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6">
                <Rocket className="text-gray-300 w-12 h-12 mb-3" />
                <p className="text-sm text-gray-400 max-w-[280px]">Escolha o produto para ver a simulação aqui. Se ele estiver sem preço ou sem custo, complete o cadastro no Cardápio.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {result.reachesTarget ? (
                  <p className="text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex gap-2" title="Este produto atinge o lucro alvo">
                    <CheckCircle2 size={18} className="shrink-0" /> Alavanca pronta: lucro de {result.profitPercent !== null ? pct(result.profitPercent) : '—'}, acima do alvo de {pct(target)}.
                  </p>
                ) : (
                  <p className="text-sm font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-3 flex gap-2" title="Este produto ainda não atinge o lucro alvo">
                    <AlertTriangle size={18} className="shrink-0" /> Falta {result.gapPercent !== null ? pct(result.gapPercent) : '—'} de lucro para atingir o alvo. Suba o preço ou baixe o custo abaixo.
                  </p>
                )}

                <div title="Como cada real do preço se divide entre custo dos ingredientes, custos da casa e lucro">
                  <div className="flex h-7 w-full overflow-hidden rounded-full border border-gray-200 text-[10px] font-black text-white">
                    <div className="bg-rose-500 flex items-center justify-center min-w-0" style={{ width: `${result.bar.cmv}%` }} title={`CMV: ${result.cmvPercent !== null ? pct(result.cmvPercent) : '—'} do preço`}>
                      {result.bar.cmv > 14 ? `CMV ${result.cmvPercent !== null ? pct(result.cmvPercent) : ''}` : ''}
                    </div>
                    <div className="bg-slate-500 flex items-center justify-center min-w-0" style={{ width: `${result.bar.dna}%` }} title={`DNA da casa (CFI): ${pct(result.dnaPercent)} do preço`}>
                      {result.bar.dna > 14 ? `DNA ${pct(result.dnaPercent)}` : ''}
                    </div>
                    <div className="bg-emerald-500 flex items-center justify-center min-w-0" style={{ width: `${result.bar.profit}%` }} title={`Lucro: ${result.profitPercent !== null ? pct(result.profitPercent) : '—'} do preço`}>
                      {result.bar.profit > 14 ? `Lucro ${result.profitPercent !== null ? pct(result.profitPercent) : ''}` : ''}
                    </div>
                  </div>
                  <div className="flex justify-between text-[10px] font-bold text-gray-500 mt-1">
                    <span>CMV {result.cmvPercent !== null ? pct(result.cmvPercent) : '—'}</span>
                    <span>DNA {pct(result.dnaPercent)}</span>
                    <span>Lucro {result.profitPercent !== null ? pct(result.profitPercent) : '—'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-3" title="Quanto sobra de lucro em cada unidade, depois do custo e dos custos da casa">
                    <span className="block text-[10px] uppercase font-bold text-gray-500">Lucro por unidade</span>
                    <span className={`text-xl font-black ${result.profitValue >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{money(result.profitValue)}</span>
                  </div>
                  <div className="bg-gray-50 border border-gray-200 rounded-xl p-3" title="Lucro como parte do preço de venda">
                    <span className="block text-[10px] uppercase font-bold text-gray-500">Lucro no preço</span>
                    <span className="text-xl font-black text-gray-900">{result.profitPercent !== null ? pct(result.profitPercent) : '—'}</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button type="button" disabled={result.requiredPrice === null}
                    onClick={() => result.requiredPrice !== null && setPriceText(toText(result.requiredPrice))}
                    title="Preenche o preço necessário para atingir o lucro alvo, mantendo o custo atual. É só simulação."
                    className="bg-white border border-amber-300 rounded-xl p-3 text-left hover:border-brand-yellow transition disabled:opacity-50">
                    <span className="block text-[10px] uppercase font-bold text-gray-500">Preço para atingir o alvo</span>
                    <span className="text-lg font-black text-gray-900">{result.requiredPrice !== null ? money(result.requiredPrice) : '—'}</span>
                    <span className="block text-[10px] text-gray-400">clique para testar esse preço</span>
                  </button>
                  <button type="button" disabled={result.requiredCmv === null || result.requiredCmv <= 0}
                    onClick={() => result.requiredCmv !== null && setCmvText(toText(result.requiredCmv))}
                    title="Preenche o custo máximo para atingir o lucro alvo, mantendo o preço atual. É só simulação."
                    className="bg-white border border-amber-300 rounded-xl p-3 text-left hover:border-brand-yellow transition disabled:opacity-50">
                    <span className="block text-[10px] uppercase font-bold text-gray-500">CMV máximo para o alvo</span>
                    <span className="text-lg font-black text-gray-900">{result.requiredCmv !== null ? money(result.requiredCmv) : '—'}</span>
                    <span className="block text-[10px] text-gray-400">clique para testar esse custo</span>
                  </button>
                </div>
                {product && <p className="text-xs text-gray-500">Simulando <strong>{product.name}</strong>. Nada muda no cadastro: para valer, ajuste preço ou ficha técnica no Cardápio.</p>}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
        <div>
          <h3 className="font-extrabold text-gray-900 flex items-center gap-2">Alavancas no seu cardápio
            <Tip text="Produtos que vendem pouco mas deixam lucro alto, mais os marcados manualmente como Produto alavanca no cadastro. Clique num item para simular." />
          </h3>
          <p className="text-xs text-gray-600 mt-1">itens de baixa saída com lucro a partir de {pct(target)} ou marcados como alavanca</p>
          {!hasSales && <p className="text-xs text-amber-700 mt-1">Sem vendas importadas, a baixa saída vem da marcação de produtos parados no Raio-X do Cardápio. O sistema não inventa venda.</p>}
        </div>
        {levers.length === 0 ? (
          <p className="text-sm text-gray-600 bg-white border border-amber-200 rounded-xl p-4">
            Nenhum produto se enquadra ainda. Um produto alavanca precisa estar entre os menos vendidos com lucro de pelo menos {pct(target)}.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {levers.map(l => (
              <button key={l.id} type="button" onClick={() => choose(l.id)}
                title={`Simular ${l.name} como produto alavanca`}
                className="bg-white border border-amber-200 rounded-2xl p-4 text-left shadow-sm hover:border-brand-yellow transition">
                <span className="flex items-center justify-between gap-2">
                  <strong className="text-sm text-gray-900">{l.name}</strong>
                  <span className="text-[9px] uppercase font-black bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">
                    {l.reason === 'automatica' ? 'Automática' : 'Marcada por você'}
                  </span>
                </span>
                <span className="block text-xs text-gray-600 mt-2">
                  {l.price > 0 ? `Preço ${money(l.price)}` : 'Sem preço cadastrado'}
                  {l.cmv > 0 ? ` · CMV ${money(l.cmv)}` : ' · sem custo cadastrado'}
                </span>
                <span className="block text-xs mt-1">
                  <strong className="text-emerald-700">{l.profitPercent !== null ? `Lucro ${pct(l.profitPercent)}` : 'Lucro a calcular'}</strong>
                  <span className="text-gray-500">
                    {l.qtySold !== null ? ` · vendeu ${l.qtySold}` : l.lowOutput ? ' · marcado como parado' : ' · saída sem dado'}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="bg-slate-900 rounded-2xl p-6 text-white space-y-5">
        <div>
          <h3 className="font-extrabold flex items-center gap-2">O que é um produto alavanca?</h3>
          <p className="text-xs text-slate-300 mt-1">CMV baixo, margem alta e forte percepção de valor</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-sm leading-relaxed">
          <div>
            <h4 className="font-bold flex items-center gap-2 mb-2"><Lightbulb size={16} className="text-brand-yellow" /> A Ideia</h4>
            <p className="text-slate-200">Item de CMV enxuto e lucro elevado, sustentado pela percepção de valor do cliente. Ele não precisa ser o campeão de vendas — a função dele é puxar a rentabilidade da operação e fazer o cardápio vender mais.</p>
            <p className="text-slate-200 mt-2">O truque é colocar algo que vale muito aos olhos do cliente, mas custa pouco para você. Exemplo: um queijo nobre, tipo camembert, no hambúrguer. O cliente não sabe quanto esse queijo custa, só percebe que o lanche ficou premium. A percepção de valor sobe, você cobra mais, o custo quase não muda e o lucro dispara.</p>
          </div>
          <div>
            <h4 className="font-bold flex items-center gap-2 mb-2"><Target size={16} className="text-brand-yellow" /> Para que serve</h4>
            <ul className="list-disc pl-5 space-y-1 text-slate-200">
              <li>Alavancar a margem e a venda dos pedidos que já saem</li>
              <li>Puxar a saída de itens de boa margem e compor combos inteligentes com itens de menor lucro</li>
              <li>Criar ofertas estratégicas, com técnica, sem sacrificar o caixa</li>
              <li>Aumentar o ticket médio sem precisar ser o mais vendido</li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold flex items-center gap-2 mb-2"><ShieldAlert size={16} className="text-brand-yellow" /> Cuidado</h4>
            <p className="text-slate-200">O cliente não pode achar que você só aumentou o preço. O segredo é construir apresentação e percepção de valor para ele acreditar, de verdade, que o produto vale cada centavo.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LeverProduct;
