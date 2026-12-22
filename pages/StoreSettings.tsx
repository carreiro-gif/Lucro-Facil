import React from 'react';
import { Settings } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StoreSettingsForm } from '../components/settings/StoreSettingsForm';

interface StoreSettingsPageProps {
  onBackup: () => void;
  onRestore: (file: File) => void;
  lastBackupDate: string | null;
}

const StoreSettings: React.FC<StoreSettingsPageProps> = ({
  onBackup,
  onRestore,
  lastBackupDate,
}) => {
  const { storeInfo } = useApp();

  return (
    <div className="w-full max-w-2xl mx-auto space-y-6 animate-fade-in">
      <div className="bg-white border border-[#E2EBF0] rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center text-[#2563EB] shrink-0">
          <Settings size={22} />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-[#0F172A] tracking-tight truncate">
            Configurações da Loja
          </h1>
          <p className="text-xs text-[#64748B] truncate">
            Dados cadastrais, backup, segurança e reset de{' '}
            <strong className="text-[#334155]">{storeInfo.name}</strong>
          </p>
        </div>
      </div>

      <div className="bg-white border border-[#E2EBF0] rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <StoreSettingsForm
          onBackup={onBackup}
          onRestore={onRestore}
          lastBackupDate={lastBackupDate}
        />
      </div>
    </div>
  );
};

export default StoreSettings;
