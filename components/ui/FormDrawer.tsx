import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export interface FormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  widthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const FormDrawer: React.FC<FormDrawerProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  widthClass = 'max-w-[600px]',
  footer,
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={[
          'w-full h-full bg-white border-l border-[#E2EBF0] shadow-[-8px_0_32px_rgba(15,23,42,0.12)] flex flex-col animate-slide-in-right',
          widthClass,
        ].join(' ')}
      >
        <div className="px-5 sm:px-6 py-4 border-b border-[#E2EBF0] flex items-start justify-between gap-4 shrink-0 bg-white">
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-lg font-bold text-[#0F172A] truncate">{title}</h2>
            {subtitle && (
              <p className="text-xs text-[#64748B] leading-relaxed">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors shrink-0 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5">{children}</div>

        {footer && (
          <div className="px-5 sm:px-6 py-4 border-t border-[#E2EBF0] bg-[#F8FAFC] flex items-center justify-end gap-2.5 shrink-0">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
};

export default FormDrawer;
