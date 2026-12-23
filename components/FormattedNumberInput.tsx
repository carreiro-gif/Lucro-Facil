import React, { useState } from 'react';

// Campo numérico que mostra sempre 2 casas decimais no padrão brasileiro
// (ex.: 5.886,80), sem nunca vazar o número cru de ponto flutuante
// (ex.: 5886.7999999999965). Só formatação: o valor guardado não muda.
export const formatNumber2 = (value: number | undefined | null) => {
  const val = value ?? 0;
  if (!Number.isFinite(val)) return '0,00';
  return val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const parseFormattedNumber = (text: string) => {
  const n = parseFloat(text.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const FormattedNumberInput: React.FC<{
  value: number;
  onChange: (value: number) => void;
  ariaLabel: string;
  className?: string;
  placeholder?: string;
}> = ({ value, onChange, ariaLabel, className, placeholder = '0,00' }) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft ?? (value ? formatNumber2(value) : '')}
      placeholder={placeholder}
      onFocus={() => setDraft(value ? formatNumber2(value) : '')}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(parseFormattedNumber(e.target.value));
      }}
      onBlur={() => setDraft(null)}
      aria-label={ariaLabel}
      className={className}
    />
  );
};
