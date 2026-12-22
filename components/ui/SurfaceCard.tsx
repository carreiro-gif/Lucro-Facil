import React from 'react';

export interface SurfaceCardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
  subtle?: boolean;
}

const PADDING_CLASSES: Record<NonNullable<SurfaceCardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-8',
};

export const SurfaceCard: React.FC<SurfaceCardProps> = ({
  padding = 'md',
  interactive = false,
  subtle = false,
  className = '',
  children,
  ...rest
}) => {
  return (
    <div
      className={[
        'border border-[#E2EBF0] rounded-2xl',
        subtle ? 'bg-[#F8FAFC]' : 'bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)]',
        interactive ? 'transition-all duration-150 hover:border-[#BFDBFE] hover:shadow-[0_4px_16px_rgba(15,23,42,0.08)]' : '',
        PADDING_CLASSES[padding],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
};

export default SurfaceCard;
