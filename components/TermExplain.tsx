import React from 'react';
import { ContextualHelp } from './pricing/ContextualHelp';

// Palavra difícil explicada ao lado, em linguagem de dono.
// O (i) abre ao passar o mouse e também ao tocar no celular.
export const TERMS = {
  CMV: { short: 'custo dos ingredientes', text: 'CMV é quanto os ingredientes custam em relação ao preço de venda. Ex.: lanche de R$ 20 com R$ 7 de ingredientes tem CMV de 35%. Quanto menor, mais sobra — sem perder qualidade.' },
  CFI: { short: 'custos da casa', text: 'CFI junta os custos fixos da loja (aluguel, equipe, energia) e as taxas (cartão, imposto, voucher) em uma porcentagem do faturamento. É a parte de cada venda que paga a casa antes do lucro.' },
  DNA: { short: 'custos da casa', text: 'É a mesma ideia do CFI: quanto dos custos fixos e taxas cada venda precisa carregar. Aqui chamamos de CFI, custos da casa.' },
} as const;

export const TermExplain: React.FC<{ term: keyof typeof TERMS; showShort?: boolean }> = ({ term, showShort = true }) => (
  <span className="inline-flex items-center gap-1 align-middle">
    <span>{term}</span>
    {showShort && <span className="font-normal normal-case tracking-normal text-slate-500">({TERMS[term].short})</span>}
    <ContextualHelp title={term} text={TERMS[term].text} size="sm" />
  </span>
);
