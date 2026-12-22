import React from 'react';

export type HeaderTone = 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'slate';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  kicker?: string;
  icon?: React.ReactNode;
  iconTone?: HeaderTone;
  actions?: React.ReactNode;
  className?: string;
}

const ICON_TONE_CLASSES: Record<HeaderTone, string> = {
  blue: 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]',
  green: 'bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]',
  amber: 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]',
  red: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
  violet: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
  slate: 'bg-[#F1F5F9] text-[#475569] border-[#E2EBF0]',
};

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  kicker,
  icon,
  iconTone = 'blue',
  actions,
  className = '',
}) => {
  return (
    <div
      className={[
        'flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex items-start gap-3.5 min-w-0">
        {icon && (
          <div
            className={[
              'w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 mt-0.5',
              ICON_TONE_CLASSES[iconTone],
            ].join(' ')}
          >
            {icon}
          </div>
        )}
        <div className="space-y-1 min-w-0">
          {kicker && (
            <p className="text-xs font-semibold text-[#2563EB]">{kicker}</p>
          )}
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F172A] [text-wrap:balance]">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm text-[#475569] leading-relaxed max-w-2xl">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};

export default PageHeader;
