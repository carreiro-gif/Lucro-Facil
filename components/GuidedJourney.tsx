import React, { useMemo, useState } from 'react';
import { formatPercent } from '../constants';
import { CheckCircle2, Circle, ArrowRight, HelpCircle, Map, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { computeGuidedJourney } from '../utils/guidedJourney';

// Jornada guiada (Etapa 2A): mapa visual somente leitura.
// Detecta etapas concluídas a partir dos dados já cadastrados,
// sem bloquear módulos e sem alterar nenhum cálculo ou dado.
const GuidedJourney: React.FC<{ onNavigateTab: (tab: string) => void }> = ({ onNavigateTab }) => {
  const { expenses, cfi, ingredients, products, monthlyRevenue } = useApp();
  const [openHelp, setOpenHelp] = useState<string | null>(null);

  const { steps, progressPercent, nextStep } = useMemo(
    () => computeGuidedJourney({ expenses, cfi, ingredients, products, monthlyRevenue }),
    [expenses, cfi, ingredients, products, monthlyRevenue],
  );

  return (
    <section className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
        <h3 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <Map size={18} className="text-blue-600" /> Jornada da sua loja
        </h3>
        <span className="text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
          {formatPercent(progressPercent)} concluído
        </span>
      </div>
      <p className="text-sm text-gray-500 mb-3">
        Siga a ordem recomendada ou acesse qualquer módulo livremente pelo menu, sem bloqueios.
      </p>
      {nextStep && progressPercent < 100 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-blue-600 text-white rounded-xl p-4 mb-4">
          <Sparkles size={22} className="shrink-0" />
          <p className="text-sm flex-1">
            <strong>{progressPercent === 0 ? 'Comece aqui:' : 'Continue por aqui:'}</strong> o próximo passo é <strong>{nextStep.label}</strong>. {nextStep.help}
          </p>
          <button type="button" onClick={() => onNavigateTab(nextStep.tab)}
            title={`Ir agora para ${nextStep.label}, o próximo passo recomendado`}
            className="bg-white text-blue-700 font-extrabold text-sm px-4 py-2.5 rounded-xl shrink-0 cursor-pointer hover:bg-blue-50">
            Ir para {nextStep.label} →
          </button>
        </div>
      )}
      {progressPercent === 100 && (
        <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 mb-4 font-semibold">
          Loja configurada! Despesas, custos da casa, insumos, cardápio, preço e equilíbrio já conversam entre si.
        </p>
      )}
      <div className="h-2 bg-gray-100 rounded-full overflow-hidden mb-4" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-blue-600 rounded-full transition-all" style={{ width: `${formatPercent(progressPercent)}` }} />
      </div>

      <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {steps.map((step, index) => {
          const isNext = nextStep?.id === step.id;
          return (
            <li key={step.id} className={`border rounded-xl p-3 ${isNext ? 'border-blue-400 bg-blue-50/60' : 'border-gray-200 bg-white'}`}>
              <div className="flex items-start justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold text-sm text-gray-900">
                  {step.done
                    ? <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                    : <Circle size={18} className="text-gray-300 shrink-0" />}
                  {index + 1}. {step.label}
                </span>
                <button
                  type="button"
                  onClick={() => setOpenHelp(openHelp === step.id ? null : step.id)}
                  className="text-gray-400 hover:text-blue-600 cursor-pointer"
                  title={`Ajuda: ${step.label}`}
                  aria-label={`Ajuda: ${step.label}`}
                >
                  <HelpCircle size={16} />
                </button>
              </div>
              <p className="text-xs text-gray-500 mt-1">{step.detail}</p>
              <p className="text-[11px] text-gray-400 mt-1">{step.prerequisite}</p>
              {openHelp === step.id && <p className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-2 mt-2">{step.help}</p>}
              <button
                type="button"
                onClick={() => onNavigateTab(step.tab)}
                className={`mt-2 inline-flex items-center gap-1 text-xs font-bold cursor-pointer ${isNext ? 'text-blue-700' : 'text-gray-500 hover:text-blue-600'}`}
              >
                {isNext ? 'Próximo passo recomendado' : step.done ? 'Revisar' : 'Abrir'} <ArrowRight size={14} />
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export default GuidedJourney;
