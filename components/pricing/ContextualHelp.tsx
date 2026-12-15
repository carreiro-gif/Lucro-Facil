import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';

export interface TooltipTriggerRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
}

export interface TooltipViewport {
  width: number;
  height: number;
}

export interface TooltipSize {
  width: number;
  height: number;
}

export interface TooltipPosition {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
  width: number;
}

/**
 * Calcula a posição do popover em coordenadas fixas de viewport,
 * evitando cortes nas bordas da tela e alternando entre abaixo/acima conforme espaço disponível.
 */
export function computeTooltipPosition(
  triggerRect: TooltipTriggerRect,
  viewport: TooltipViewport,
  popoverSize: TooltipSize,
  gap = 8,
  padding = 12
): TooltipPosition {
  const maxWidth = Math.max(200, viewport.width - padding * 2);
  const width = Math.min(popoverSize.width, maxWidth);
  const height = Math.max(40, popoverSize.height);

  const centerX = triggerRect.left + triggerRect.width / 2;
  const rawLeft = centerX - width / 2;
  const maxLeft = Math.max(padding, viewport.width - width - padding);
  const left = Math.max(padding, Math.min(rawLeft, maxLeft));

  const spaceBelow = viewport.height - padding - triggerRect.bottom;
  const spaceAbove = triggerRect.top - padding;
  const placement: 'top' | 'bottom' =
    spaceBelow >= height + gap || spaceBelow >= spaceAbove ? 'bottom' : 'top';

  const rawTop =
    placement === 'bottom'
      ? triggerRect.bottom + gap
      : triggerRect.top - gap - height;

  const maxTop = Math.max(padding, viewport.height - height - padding);
  const top = Math.max(padding, Math.min(rawTop, maxTop));

  return { top, left, placement, width };
}

interface ContextualHelpProps {
  title?: string;
  text: string;
  ariaLabel?: string;
  testId?: string;
  size?: 'sm' | 'md';
  tone?: 'neutral' | 'onActive';
  className?: string;
}

const DEFAULT_POPOVER_WIDTH = 288;

export const ContextualHelp: React.FC<ContextualHelpProps> = ({
  title,
  text,
  ariaLabel,
  testId,
  size = 'sm',
  tone = 'neutral',
  className = '',
}) => {
  const tooltipId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');

  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);

  const isOpen = pinnedOpen || hoverOpen || focusOpen;

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeAll = useCallback(() => {
    clearCloseTimer();
    setPinnedOpen(false);
    setHoverOpen(false);
    setFocusOpen(false);
  }, [clearCloseTimer]);

  const scheduleHoverClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHoverOpen(false);
    }, 120);
  }, [clearCloseTimer]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const measuredWidth = popoverRef.current?.offsetWidth || DEFAULT_POPOVER_WIDTH;
    const measuredHeight = popoverRef.current?.offsetHeight || 132;
    const next = computeTooltipPosition(
      {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
      },
      {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      {
        width: Math.min(DEFAULT_POPOVER_WIDTH, measuredWidth || DEFAULT_POPOVER_WIDTH),
        height: measuredHeight,
      }
    );
    setPosition(next);
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, text, title, updatePosition]);

  useEffect(() => {
    if (!isOpen) return;

    const handleScrollOrResize = () => updatePosition();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeAll();
        triggerRef.current?.focus();
      }
    };
    const handlePointerDownOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      closeAll();
    };

    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDownOutside);

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDownOutside);
    };
  }, [isOpen, closeAll, updatePosition]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  const iconSize = size === 'sm' ? 13 : 14;
  const btnSizeClass = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';
  const toneClass =
    tone === 'onActive'
      ? 'text-current opacity-80 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10'
      : 'text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800';

  const resolvedAriaLabel =
    ariaLabel || (title ? `Explicação sobre ${title}` : 'Mais informações');

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        aria-label={resolvedAriaLabel}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? tooltipId : undefined}
        onPointerDown={(e) => {
          lastPointerTypeRef.current = e.pointerType || 'mouse';
          e.stopPropagation();
        }}
        onMouseDown={(e) => {
          e.stopPropagation();
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          clearCloseTimer();
          if (pinnedOpen) {
            closeAll();
          } else {
            setPinnedOpen(true);
            setHoverOpen(false);
          }
        }}
        onMouseEnter={() => {
          if (lastPointerTypeRef.current === 'touch') return;
          clearCloseTimer();
          setHoverOpen(true);
        }}
        onMouseLeave={() => {
          if (lastPointerTypeRef.current === 'touch') return;
          scheduleHoverClose();
        }}
        onFocus={() => {
          if (lastPointerTypeRef.current === 'touch') return;
          setFocusOpen(true);
        }}
        onBlur={(e) => {
          const nextTarget = e.relatedTarget as Node | null;
          if (nextTarget && popoverRef.current?.contains(nextTarget)) return;
          setFocusOpen(false);
        }}
        className={`inline-flex items-center justify-center rounded-full transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60 ${btnSizeClass} ${toneClass} ${className}`}
      >
        <Info size={iconSize} aria-hidden="true" />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            id={tooltipId}
            role="tooltip"
            data-testid={testId ? `${testId}-popover` : undefined}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={() => {
              clearCloseTimer();
              setHoverOpen(true);
            }}
            onMouseLeave={() => {
              if (!pinnedOpen) scheduleHoverClose();
            }}
            style={{
              position: 'fixed',
              top: position ? `${position.top}px` : '-9999px',
              left: position ? `${position.left}px` : '-9999px',
              width: position ? `${position.width}px` : `${DEFAULT_POPOVER_WIDTH}px`,
              zIndex: 9999,
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 shadow-lg p-3.5 text-xs leading-relaxed"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1 min-w-0 flex-1">
                {title && (
                  <p className="font-bold text-slate-900 dark:text-white leading-snug">
                    {title}
                  </p>
                )}
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{text}</p>
              </div>
              <button
                type="button"
                aria-label="Fechar explicação"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  closeAll();
                }}
                className="p-0.5 rounded-md text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60"
              >
                <X size={13} aria-hidden="true" />
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
