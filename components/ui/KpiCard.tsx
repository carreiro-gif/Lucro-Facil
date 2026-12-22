import React from 'react';

export type KpiTone = 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'slate';

export interface KpiCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: KpiTone;
  trend?: {
    label: string;
    direction?: 'up' | 'down' | 'neutral';
  };
  loading?: boolean;
  className?: string;
}

const ICON_CLASSES: Record<KpiTone, string> = {
  blue: 'bg-[#EFF6FF] text-[#2563EB]',
  green: 'bg-[#ECFDF5] text-[#059669]',
  amber: 'bg-[#FFFBEB] text-[#D97706]',
  red: 'bg-[#FEF2F2] text-[#DC2626]',
  violet: 'bg-[#F5F3FF] text-[#7C3AED]',
  slate: 'bg-[#F1F5F9] text-[#475569]',
};

const TREND_CLASSES = {
  up: 'text-[#047857]',
  down: 'text-[#B91C1C]',
  neutral: 'text-[#475569]',
};

export const KpiCard: React.FC<KpiCardProps> = ({
  label,
  value,
  hint,
  icon,
  tone = 'blue',
  trend,
  loading = false,
  className = '',
}) => {
  if (loading) {
    return (
      <div
        aria-busy="true"
        className={[
          'bg-white border border-[#E2EBF0] rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] animate-pulse space-y-3',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="flex items-center justify-between">
          <div className="h-3.5 w-24 bg-slate-200 rounded" />
          <div className="w-9 h-9 bg-slate-100 rounded-xl" />
        </div>
        <div className="h-7 w-32 bg-slate-200 rounded" />
        <div className="h-3 w-20 bg-slate-100 rounded" />
      </div>
    );
  }

  return (
    <div
      className={[
        'bg-white border border-[#E2EBF0] rounded-2xl p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)]',
        'flex flex-col justify-between gap-3 transition-shadow duration-150 hover:shadow-[0_4px_16px_rgba(15,23,42,0.07)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold text-[#64748B] leading-snug">
          {label}
        </span>
        {icon && (
          <div
            className={[
              'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
              ICON_CLASSES[tone],
            ].join(' ')}
          >
            {icon}
          </div>
        )}
      </div>

      <div className="space-y-1">
        <div className="text-2xl font-bold tracking-tight text-[#0F172A] tabular-nums metric-value leading-tight">
          {value}
        </div>

        {(hint || trend) && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            {trend && (
              <span
                className={[
                  'font-semibold tabular-nums',
                  TREND_CLASSES[trend.direction || 'neutral'],
                ].join(' ')}
              >
                {trend.label}
              </span>
            )}
            {hint && <span className="text-[#64748B]">{hint}</span>}
          </div>
        )}
      </div>
    </div>
  );
};

export default KpiCard;
