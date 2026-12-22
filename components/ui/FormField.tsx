import React from 'react';

export interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  helperText?: string;
  error?: string | null;
  className?: string;
  children: React.ReactNode;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  required = false,
  helperText,
  error,
  className = '',
  children,
}) => {
  return (
    <div className={['space-y-1.5', className].filter(Boolean).join(' ')}>
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold text-[#334155]"
      >
        {label}
        {required && <span className="text-[#DC2626] ml-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-[#DC2626]">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-xs text-[#64748B]">{helperText}</p>
      ) : null}
    </div>
  );
};

const CONTROL_BASE =
  'w-full bg-[#F8FAFC] border text-[#0F172A] placeholder:text-[#94A3B8] rounded-[10px] text-sm transition-colors outline-none focus:bg-white focus:ring-2 disabled:opacity-60 disabled:cursor-not-allowed';

const CONTROL_NORMAL = 'border-[#E2EBF0] hover:border-[#CBD5E1] focus:border-[#2563EB] focus:ring-[#2563EB]/20';
const CONTROL_ERROR = 'border-[#FCA5A5] focus:border-[#DC2626] focus:ring-[#DC2626]/20';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ hasError = false, className = '', ...rest }, ref) => (
    <input
      ref={ref}
      aria-invalid={hasError || undefined}
      className={[
        CONTROL_BASE,
        'h-10 px-3.5',
        hasError ? CONTROL_ERROR : CONTROL_NORMAL,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    />
  )
);
Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ hasError = false, className = '', children, ...rest }, ref) => (
    <select
      ref={ref}
      aria-invalid={hasError || undefined}
      className={[
        CONTROL_BASE,
        'h-10 px-3',
        hasError ? CONTROL_ERROR : CONTROL_NORMAL,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </select>
  )
);
Select.displayName = 'Select';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ hasError = false, className = '', ...rest }, ref) => (
    <textarea
      ref={ref}
      aria-invalid={hasError || undefined}
      className={[
        CONTROL_BASE,
        'min-h-[96px] p-3.5 resize-y',
        hasError ? CONTROL_ERROR : CONTROL_NORMAL,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    />
  )
);
Textarea.displayName = 'Textarea';

export default FormField;
