import React, { useState } from 'react';
import { ShieldAlert, Check, LogOut, Store, CreditCard, Sparkles } from 'lucide-react';
import { UserProfile } from '../context/AuthContext';

interface SubscriptionBlockScreenProps {
  profile: UserProfile | null;
  onSignOut: () => void;
  onRenew: (plan: 'starter' | 'growth' | 'pro', maxStores: number) => Promise<void>;
}

export const SubscriptionBlockScreen: React.FC<SubscriptionBlockScreenProps> = ({ profile, onSignOut, onRenew }) => {
  const [loadingPlan, setLoadingPlan] = useState<'starter' | 'growth' | 'pro' | null>(null);

  const handleSelectPlan = async (plan: 'starter' | 'growth' | 'pro', maxStores: number) => {
    setLoadingPlan(plan);
    try {
      await onRenew(plan, maxStores);
    } catch (e: any) {
      console.error(e);
      alert(e?.message || "Falha ao iniciar checkout de renovação.");
    } finally {
      setLoadingPlan(null);
    }
  };

  const planOptions = [
    {
      id: 'starter' as const,
      name: 'BLINDADO',
      price: 'R$ 49,90',
      period: 'por mês',
      stores: '1 Loja',
      dailyHighlight: 'MENOS DE R$ 1,70/DIA',
      maxStores: 1,
      features: [
        'Descubra quais produtos dão mais lucro',
        'Saiba exatamente quanto cobrar em cada canal de venda',
        'Proteja sua margem de lucro automaticamente',
        'Descubra quanto precisa faturar todos os dias',
        'Tome decisões mais lucrativas em poucos segundos',
        'Tenha seu restaurante blindado contra prejuízos',
        'Seu consultor particular (Xande) trabalhando 24h ao seu lado'
      ],
      popular: false,
      color: 'border-[#E2EBF0]'
    },
    {
      id: 'growth' as const,
      name: 'BLINDADO PLUS',
      price: 'R$ 79,90',
      period: 'por mês',
      stores: 'Até 5 Lojas',
      dailyHighlight: 'MENOS DE R$ 2,70/DIA',
      maxStores: 5,
      features: [
        'Todos os benefícios do plano Blindado',
        'Gerencie até 5 lojas e descubra qual é a mais lucrativa',
        'Replicação e sincronização de dados entre unidades',
        'Comparativo e análise de desempenho entre lojas',
        'Seu consultor particular (Xande) disponível 24h para todas as lojas'
      ],
      popular: true,
      color: 'border-[#2563EB] ring-2 ring-[#2563EB]/15 shadow-[0_8px_24px_rgba(37,99,235,0.12)]'
    },
    {
      id: 'pro' as const,
      name: 'BLINDADO PRO',
      price: 'R$ 129,90',
      period: 'por mês',
      stores: 'Lojas Ilimitadas',
      dailyHighlight: 'MENOS DE R$ 4,50/DIA',
      maxStores: 999,
      features: [
        'Todos os benefícios do plano Blindado Plus',
        'Visão completa e ilimitada de redes e múltiplos restaurantes',
        'Lojas e marcas em quantidade ilimitada',
        'Suporte prioritário e exclusivo para franqueados e gerentes',
        'Seu consultor particular (Xande) trabalhando ao lado da sua equipe 24h'
      ],
      popular: false,
      color: 'border-[#E2EBF0]'
    }
  ];

  return (
    <div className="min-h-screen bg-[#F1F6F9] text-[#0F172A] py-14 px-4 md:px-8 flex flex-col justify-between font-sans">
      <div className="max-w-6xl w-full mx-auto flex-1 flex flex-col justify-center">
        {/* Header warnings */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] px-3.5 py-1.5 rounded-lg text-xs font-semibold mb-4">
            <ShieldAlert size={15} /> Conta Bloqueada
          </div>
          <h1 className="text-3xl md:text-4xl font-bold text-[#0F172A] tracking-tight mb-3 [text-wrap:balance]">
            Sua assinatura ou trial expirou
          </h1>
          <p className="text-sm md:text-base text-[#475569] leading-relaxed">
            Não pare de crescer! Escolha um dos planos abaixo e continue gerenciando o caixa e blindando as margens da sua hamburgueria.
          </p>
          {profile && (
            <p className="text-xs text-[#64748B] mt-3">
              Conta: <span className="font-semibold text-[#0F172A]">{profile.email}</span> · Status anterior:{' '}
              <span className="font-medium capitalize text-[#475569]">{profile.status}</span>
            </p>
          )}
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto w-full mb-10">
          {planOptions.map((opt) => (
            <div
              key={opt.id}
              className={`bg-white rounded-2xl p-6 border ${opt.color} flex flex-col justify-between relative transition-all duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)] hover:shadow-[0_8px_24px_rgba(15,23,42,0.08)]`}
            >
              {opt.popular && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#D97706] text-white text-[11px] font-bold px-3 py-1 rounded-lg flex items-center gap-1 shadow-xs whitespace-nowrap">
                  <Sparkles size={12} /> Mais vendido
                </div>
              )}

              <div className="space-y-4">
                <div className="border-b border-[#E2EBF0] pb-4">
                  <h3 className="text-lg font-bold text-[#0F172A] mb-2">{opt.name}</h3>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold text-[#0F172A] tabular-nums">{opt.price}</span>
                    <span className="text-[#64748B] text-xs">{opt.period}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-[#2563EB] mt-2.5 font-semibold bg-[#EFF6FF] border border-[#BFDBFE] px-2.5 py-1 rounded-lg w-fit">
                    <Store size={13} /> {opt.stores}
                  </div>
                </div>

                <ul className="space-y-2.5 text-sm text-[#475569]">
                  {opt.features.map((feat, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <Check size={16} className="text-[#059669] mt-0.5 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                disabled={loadingPlan !== null}
                onClick={() => handleSelectPlan(opt.id, opt.maxStores)}
                className={`mt-7 w-full h-11 rounded-[10px] font-semibold text-sm transition-all flex justify-center items-center gap-2 cursor-pointer disabled:opacity-60 ${
                  opt.popular
                    ? 'bg-[#2563EB] text-white hover:bg-[#1D4ED8] shadow-xs'
                    : 'bg-[#EFF6FF] text-[#2563EB] border border-[#BFDBFE] hover:bg-[#2563EB] hover:text-white'
                }`}
              >
                {loadingPlan === opt.id ? (
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <CreditCard size={15} /> Ativar / Renovar
                  </>
                )}
              </button>
            </div>
          ))}
        </div>

        {/* Footer actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 border-t border-[#E2EBF0] pt-6">
          <p className="text-xs text-[#64748B]">
            Precisa de ajuda ou transferência bancária/Pix? Fale com nosso suporte.
          </p>
          <button
            onClick={onSignOut}
            className="flex items-center gap-1.5 h-10 bg-white hover:bg-[#F8FAFC] text-[#475569] hover:text-[#0F172A] border border-[#E2EBF0] px-4 rounded-[10px] text-xs font-semibold transition cursor-pointer"
          >
            <LogOut size={14} /> Sair da Conta
          </button>
        </div>
      </div>
    </div>
  );
};
