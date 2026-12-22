import React, { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { Button } from './Button';

export type ConfirmTone = 'primary' | 'danger' | 'warning' | 'success';

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  loading?: boolean;
}

const TONE_META: Record<
  ConfirmTone,
  { headerBg: string; iconBg: string; icon: React.ReactNode; buttonVariant: 'primary' | 'danger' | 'warning' | 'success' }
> = {
  primary: {
    headerBg: 'bg-[#EFF6FF] border-[#DBEAFE]',
    iconBg: 'bg-white text-[#2563EB] border-[#BFDBFE]',
    icon: <Info size={20} />,
    buttonVariant: 'primary',
  },
  danger: {
    headerBg: 'bg-[#FEF2F2] border-[#FECACA]',
    iconBg: 'bg-white text-[#DC2626] border-[#FCA5A5]',
    icon: <AlertTriangle size={20} />,
    buttonVariant: 'danger',
  },
  warning: {
    headerBg: 'bg-[#FFFBEB] border-[#FDE68A]',
    iconBg: 'bg-white text-[#D97706] border-[#FCD34D]',
    icon: <AlertTriangle size={20} />,
    buttonVariant: 'warning',
  },
  success: {
    headerBg: 'bg-[#ECFDF5] border-[#A7F3D0]',
    iconBg: 'bg-white text-[#059669] border-[#6EE7B7]',
    icon: <CheckCircle2 size={20} />,
    buttonVariant: 'success',
  },
};

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'primary',
  loading = false,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const meta = TONE_META[tone];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45 backdrop-blur-[2px] animate-fade-in"
      onClick={() => !loading && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cb-confirm-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white border border-[#E2EBF0] rounded-2xl shadow-[0_20px_50px_rgba(15,23,42,0.18)] overflow-hidden"
      >
        <div className={['px-5 py-4 border-b flex items-start justify-between gap-3', meta.headerBg].join(' ')}>
          <div className="flex items-start gap-3">
            <div className={['w-10 h-10 rounded-xl border flex items-center justify-center shrink-0', meta.iconBg].join(' ')}>
              {meta.icon}
            </div>
            <h2 id="cb-confirm-dialog-title" className="text-base font-bold text-[#0F172A] pt-1.5">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Fechar diálogo"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-white/70 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="text-sm text-[#475569] leading-relaxed">{description}</div>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <Button variant="secondary" onClick={onClose} disabled={loading}>
              {cancelLabel}
            </Button>
            <Button variant={meta.buttonVariant} onClick={onConfirm} loading={loading}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
