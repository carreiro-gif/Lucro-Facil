import React, { useState } from 'react';

interface SyncedNumberInputProps {
  value: number;
  onChangeValue: (val: number) => void;
  step?: string;
  min?: number;
  max?: number;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  focusRingClass?: string;
  /** Força superfície clara com alto contraste quando inserido em cartões semânticos claros */
  lightSurface?: boolean;
  ariaLabel?: string;
}

export const SyncedNumberInput: React.FC<SyncedNumberInputProps> = ({
  value,
  onChangeValue,
  step = '0.1',
  min = 0,
  max,
  prefix,
  suffix,
  placeholder = '0',
  className = '',
  inputClassName = '',
  focusRingClass = 'focus:ring-brand-red/30 focus:border-brand-red',
  lightSurface = false,
  ariaLabel,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const formattedNumber = Number.isFinite(value)
    ? value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '0,00';

  const displayValue = isFocused ? draft : formattedNumber;

  const clampValue = (v: number) => {
    let res = v;
    if (min !== undefined && res < min) res = min;
    if (max !== undefined && res > max) res = max;
    return res;
  };

  const surfaceClass = lightSurface
    ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400'
    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400';

  const affixColorClass = lightSurface ? 'text-slate-400' : 'text-slate-400 dark:text-slate-500';

  return (
    <div className={`relative flex items-center ${className}`}>
      {prefix && (
        <span
          className={`absolute left-3 text-xs font-semibold pointer-events-none select-none ${affixColorClass}`}
        >
          {prefix}
        </span>
      )}
      <input
        type="text"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        aria-label={ariaLabel}
        placeholder={placeholder}
        value={displayValue}
        onFocus={(e) => {
          setIsFocused(true);
          setDraft(formattedNumber);
          e.target.select();
        }}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const parsed = parseFloat(raw.replace(/\./g, '').replace(',', '.'));
          if (!Number.isNaN(parsed)) {
            onChangeValue(clampValue(parsed));
          } else if (raw === '') {
            onChangeValue(clampValue(0));
          }
        }}
        onBlur={() => {
          setIsFocused(false);
          const parsed = parseFloat(draft.replace(/\./g, '').replace(',', '.'));
          if (Number.isNaN(parsed)) {
            onChangeValue(clampValue(0));
          } else {
            onChangeValue(clampValue(parsed));
          }
        }}
        className={`w-full border rounded-xl py-2.5 text-sm font-bold tabular-nums focus:outline-none focus:ring-2 transition-colors ${surfaceClass} ${focusRingClass} ${
          prefix ? 'pl-9' : 'pl-3.5'
        } ${suffix ? 'pr-9' : 'pr-3.5'} ${inputClassName}`}
      />
      {suffix && (
        <span
          className={`absolute right-3 text-xs font-semibold pointer-events-none select-none ${affixColorClass}`}
        >
          {suffix}
        </span>
      )}
    </div>
  );
};
