import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export interface DataTableShellProps {
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  loading?: boolean;
  skeletonRows?: number;
  error?: string | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyState?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

export const DataTableShell: React.FC<DataTableShellProps> = ({
  toolbar,
  footer,
  loading = false,
  skeletonRows = 5,
  error = null,
  onRetry,
  isEmpty = false,
  emptyState,
  className = '',
  children,
}) => {
  return (
    <div
      className={[
        'bg-white border border-[#E2EBF0] rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {toolbar && (
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2EBF0] bg-[#F8FAFC]/70 flex flex-wrap items-center justify-between gap-3">
          {toolbar}
        </div>
      )}

      {error ? (
        <div role="alert" className="p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] flex items-center justify-center mx-auto">
            <AlertTriangle size={20} />
          </div>
          <p className="text-sm font-medium text-[#0F172A] max-w-md mx-auto">{error}</p>
          {onRetry && (
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RefreshCw size={14} />}
              onClick={onRetry}
            >
              Tentar novamente
            </Button>
          )}
        </div>
      ) : loading ? (
        <div aria-busy="true" className="p-4 sm:p-5 space-y-3 animate-pulse">
          <div className="h-9 w-full bg-slate-100 rounded-lg" />
          {Array.from({ length: skeletonRows }).map((_, i) => (
            <div key={i} className="h-11 w-full bg-slate-50 border border-slate-100 rounded-lg" />
          ))}
        </div>
      ) : isEmpty && emptyState ? (
        emptyState
      ) : (
        <div className="w-full overflow-x-auto">{children}</div>
      )}

      {footer && !error && !loading && (
        <div className="px-4 sm:px-5 py-3 border-t border-[#E2EBF0] bg-[#F8FAFC]/60 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B]">
          {footer}
        </div>
      )}
    </div>
  );
};

export default DataTableShell;
