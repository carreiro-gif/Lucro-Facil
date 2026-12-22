import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'success'
  | 'warning'
  | 'ai';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#2563EB] hover:bg-[#1D4ED8] text-white border border-transparent shadow-xs focus-visible:ring-[#2563EB]/35',
  secondary:
    'bg-white hover:bg-[#F8FAFC] text-[#0F172A] border border-[#E2EBF0] hover:border-[#CBD5E1] shadow-xs focus-visible:ring-[#2563EB]/25',
  ghost:
    'bg-transparent hover:bg-[#EFF6FF] text-[#475569] hover:text-[#2563EB] border border-transparent focus-visible:ring-[#2563EB]/25',
  danger:
    'bg-[#DC2626] hover:bg-[#B91C1C] text-white border border-transparent shadow-xs focus-visible:ring-[#DC2626]/30',
  success:
    'bg-[#059669] hover:bg-[#047857] text-white border border-transparent shadow-xs focus-visible:ring-[#059669]/30',
  warning:
    'bg-[#D97706] hover:bg-[#B45309] text-white border border-transparent shadow-xs focus-visible:ring-[#D97706]/30',
  ai:
    'bg-[#7C3AED] hover:bg-[#6D28D9] text-white border border-transparent shadow-xs focus-visible:ring-[#7C3AED]/30',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-[34px] px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  type = 'button',
  className = '',
  children,
  ...rest
}) => {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center rounded-[10px] font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-2',
        'disabled:opacity-55 disabled:cursor-not-allowed disabled:pointer-events-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading ? <Loader2 size={size === 'sm' ? 14 : 16} className="animate-spin shrink-0" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
};

export default Button;
