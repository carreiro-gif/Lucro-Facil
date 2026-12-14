import React, { useEffect } from 'react';
import { X, Info } from 'lucide-react';
import { PlatformConfig } from '../../types';
import { IFoodLogo, Food99Logo, KeetaLogo } from '../PlatformLogos';

interface PlatformDefaultsModalProps {
  isOpen: boolean;
  onClose: () => void;
  platformConfig: PlatformConfig;
  updatePlatformConfig: (cfg: Partial<PlatformConfig>) => void;
}

export const PlatformDefaultsModal: React.FC<PlatformDefaultsModalProps> = ({
  isOpen,
  onClose,
  platformConfig,
  updatePlatformConfig,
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

  const parseNum = (val: string) => {
    const parsed = parseFloat(val);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="platform-defaults-title"
    >
      <div
        className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#0f111a]">
          <div>
            <h3
              id="platform-defaults-title"
              className="text-base font-bold text-gray-900 dark:text-white tracking-tight"
            >
              Configuração Global dos Marketplaces
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Taxas padrão aplicadas aos produtos que não possuem ajuste individual.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-white hover:bg-gray-200/60 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-800 text-xs text-gray-600 dark:text-gray-300">
            <Info size={16} className="text-brand-red shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Alterações aqui atualizam automaticamente os produtos que herdam o padrão global. Produtos com taxa editada individualmente mantêm seu próprio valor até serem restaurados.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* iFood */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950/60 p-5 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100 dark:border-gray-800">
                <IFoodLogo className="w-6 h-6 shrink-0" />
                <div>
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white">iFood</h4>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Padrão global da loja</p>
                </div>
              </div>
              <div className="space-y-3">
                <FieldNumber
                  label="Comissão Base (%)"
                  value={platformConfig.ifood.fee}
                  onChange={(v) => updatePlatformConfig({ ifood: { ...platformConfig.ifood, fee: parseNum(v) } })}
                />
                <FieldNumber
                  label="Pagamento Online (%)"
                  value={platformConfig.ifood.onlinePayment}
                  onChange={(v) =>
                    updatePlatformConfig({ ifood: { ...platformConfig.ifood, onlinePayment: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Antecipação (%)"
                  value={platformConfig.ifood.anticipation}
                  onChange={(v) =>
                    updatePlatformConfig({ ifood: { ...platformConfig.ifood, anticipation: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Entrega Padrão (R$)"
                  value={platformConfig.ifood.delivery}
                  onChange={(v) =>
                    updatePlatformConfig({ ifood: { ...platformConfig.ifood, delivery: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Cupom Inteligente / CI (R$)"
                  value={platformConfig.ifood.ciValue}
                  onChange={(v) =>
                    updatePlatformConfig({ ifood: { ...platformConfig.ifood, ciValue: parseNum(v) } })
                  }
                />
              </div>
            </div>

            {/* 99Food */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950/60 p-5 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100 dark:border-gray-800">
                <Food99Logo className="w-6 h-6 shrink-0" />
                <div>
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white">99Food</h4>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Padrão global da loja</p>
                </div>
              </div>
              <div className="space-y-3">
                <FieldNumber
                  label="Comissão Base (%)"
                  value={platformConfig.food99.fee}
                  onChange={(v) =>
                    updatePlatformConfig({ food99: { ...platformConfig.food99, fee: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Pagamento Online (%)"
                  value={platformConfig.food99.onlinePayment}
                  onChange={(v) =>
                    updatePlatformConfig({ food99: { ...platformConfig.food99, onlinePayment: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Antecipação (%)"
                  value={platformConfig.food99.anticipation}
                  onChange={(v) =>
                    updatePlatformConfig({ food99: { ...platformConfig.food99, anticipation: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Entrega Padrão (R$)"
                  value={platformConfig.food99.delivery}
                  onChange={(v) =>
                    updatePlatformConfig({ food99: { ...platformConfig.food99, delivery: parseNum(v) } })
                  }
                />
              </div>
            </div>

            {/* Keeta */}
            <div className="rounded-xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950/60 p-5 space-y-4">
              <div className="flex items-center gap-2.5 pb-3 border-b border-gray-100 dark:border-gray-800">
                <KeetaLogo className="w-6 h-6 shrink-0" />
                <div>
                  <h4 className="text-sm font-bold text-gray-900 dark:text-white">Keeta</h4>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">Padrão global da loja</p>
                </div>
              </div>
              <div className="space-y-3">
                <FieldNumber
                  label="Comissão Base (%)"
                  value={platformConfig.keeta.fee}
                  onChange={(v) =>
                    updatePlatformConfig({ keeta: { ...platformConfig.keeta, fee: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Pagamento Online (%)"
                  value={platformConfig.keeta.onlinePayment}
                  onChange={(v) =>
                    updatePlatformConfig({ keeta: { ...platformConfig.keeta, onlinePayment: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Antecipação (%)"
                  value={platformConfig.keeta.anticipation}
                  onChange={(v) =>
                    updatePlatformConfig({ keeta: { ...platformConfig.keeta, anticipation: parseNum(v) } })
                  }
                />
                <FieldNumber
                  label="Entrega Padrão (R$)"
                  value={platformConfig.keeta.delivery}
                  onChange={(v) =>
                    updatePlatformConfig({ keeta: { ...platformConfig.keeta, delivery: parseNum(v) } })
                  }
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-[#0f111a] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};

const FieldNumber: React.FC<{
  label: string;
  value: number;
  onChange: (value: string) => void;
}> = ({ label, value, onChange }) => (
  <div>
    <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">
      {label}
    </label>
    <input
      type="number"
      step="0.1"
      min="0"
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(e.target.value)}
      className="w-full bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg px-3 py-2 text-sm font-bold tabular-nums text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-red/30 focus:border-brand-red transition-colors"
    />
  </div>
);
