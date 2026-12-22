import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  iconTone?: 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'slate';
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

const TONE_CLASSES = {
  blue: 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]',
  green: 'bg-[#ECFDF5] text-[#059669] border-[#A7F3D0]',
  amber: 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]',
  red: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
  violet: 'bg-[#F5F3FF] text-[#7C3AED] border-[#DDD6FE]',
  slate: 'bg-[#F1F5F9] text-[#475569] border-[#E2EBF0]',
};

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  iconTone = 'blue',
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <div
      className={[
        'flex flex-col items-center justify-center text-center px-6 py-10 sm:py-12 gap-4',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon && (
        <div
          className={[
            'w-14 h-14 rounded-2xl border flex items-center justify-center shrink-0',
            TONE_CLASSES[iconTone],
          ].join(' ')}
        >
          {icon}
        </div>
      )}
      <div className="space-y-1.5 max-w-md">
        <h3 className="text-base sm:text-lg font-bold text-[#0F172A]">{title}</h3>
        {description && (
          <p className="text-sm text-[#64748B] leading-relaxed">{description}</p>
        )}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
};

export default EmptyState;
