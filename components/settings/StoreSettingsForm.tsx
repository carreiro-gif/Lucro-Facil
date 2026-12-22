import React, { useState, useRef, useEffect } from 'react';
import {
  Upload,
  HardDrive,
  Cloud,
  Download,
  ShieldCheck,
  RotateCcw,
  AlertTriangle,
  CheckCircle,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

export interface StoreSettingsFormProps {
  onBackup: () => void;
  onRestore: (file: File) => void;
  lastBackupDate: string | null;
  onCancel?: () => void;
  onSaved?: () => void;
  submitLabel?: string;
}

export const StoreSettingsForm: React.FC<StoreSettingsFormProps> = ({
  onBackup,
  onRestore,
  lastBackupDate,
  onCancel,
  onSaved,
  submitLabel = 'Salvar Alterações',
}) => {
  const { storeInfo, updateStoreInfo, resetSystem, updateResetPassword, resetPassword } = useApp();

  const [editName, setEditName] = useState(storeInfo.name);
  const [editAddress, setEditAddress] = useState(storeInfo.address || '');
  const [editLogo, setEditLogo] = useState(storeInfo.logo || '');
  const [lastSaved, setLastSaved] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState(false);

  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [resetPassInput, setResetPassInput] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [currentPassInput, setCurrentPassInput] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const restoreInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditName(storeInfo.name);
    setEditAddress(storeInfo.address || '');
    setEditLogo(storeInfo.logo || '');
  }, [storeInfo.id, storeInfo.name, storeInfo.address, storeInfo.logo]);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setLastSaved(
        `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`
      );
    };
    updateClock();
    const interval = setInterval(updateClock, 30000);
    return () => clearInterval(interval);
  }, []);

  const handleReset = () => {
    if (resetPassInput === resetPassword) {
      if (
        window.confirm(
          'TEM CERTEZA? Isso apagará todos os produtos, insumos, despesas e faturamentos desta loja. Esta ação não pode ser desfeita.'
        )
      ) {
        resetSystem();
        setShowResetConfirm(false);
        setResetPassInput('');
        onSaved?.();
      }
    } else {
      alert('Senha incorreta!');
    }
  };

  const handleChangePassword = () => {
    if (currentPassInput === resetPassword) {
      if (newPassword.length < 4) {
        alert('A senha deve ter pelo menos 4 caracteres.');
        return;
      }
      updateResetPassword(newPassword);
      setIsChangingPassword(false);
      setNewPassword('');
      setCurrentPassInput('');
      alert('Senha alterada com sucesso!');
    } else {
      alert('Senha atual incorreta!');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onRestore(file);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateStoreInfo({
      name: editName,
      address: editAddress,
      logo: editLogo,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
    onSaved?.();
  };

  const getBackupStatus = () => {
    if (!lastBackupDate) {
      return {
        label: 'Risco! Nunca feito',
        color: 'text-[#B45309]',
        icon: AlertTriangle,
      };
    }

    const diff = new Date().getTime() - new Date(lastBackupDate).getTime();
    const days = diff / (1000 * 60 * 60 * 24);

    if (days > 7) {
      return {
        label: `Atrasado há ${Math.floor(days)} dias`,
        color: 'text-[#B45309]',
        icon: AlertTriangle,
      };
    }

    if (days > 3) {
      return {
        label: 'Backup Antigo (>3d)',
        color: 'text-[#B45309]',
        icon: AlertTriangle,
      };
    }

    return {
      label: 'Backup em Dia',
      color: 'text-[#059669]',
      icon: ShieldCheck,
    };
  };

  const backupStatus = getBackupStatus();
  const BackupIcon = backupStatus.icon;

  return (
    <form onSubmit={handleSaveSettings} className="space-y-4">
      {savedNotice && (
        <div className="flex items-center gap-2 bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] rounded-xl px-4 py-2.5 text-xs font-semibold">
          <CheckCircle size={15} />
          Configurações da loja salvas com sucesso!
        </div>
      )}

      <div className="flex justify-center mb-2">
        <div
          className="w-24 h-24 rounded-2xl bg-[#F8FAFC] border-2 border-dashed border-[#CBD5E1] flex items-center justify-center cursor-pointer hover:border-[#2563EB] hover:bg-[#EFF6FF] transition relative overflow-hidden group"
          onClick={() => fileInputRef.current?.click()}
        >
          {editLogo ? (
            <img src={editLogo} alt="Logo" className="w-full h-full object-cover" />
          ) : (
            <div className="text-center text-[#64748B]">
              <Upload size={20} className="mx-auto mb-1" />
              <span className="text-[11px] font-semibold">Logo</span>
            </div>
          )}
          <div className="absolute inset-0 bg-[#0F172A]/55 flex items-center justify-center opacity-0 group-hover:opacity-100 transition text-xs text-white font-semibold">
            Alterar
          </div>
        </div>
        <input
          type="file"
          ref={fileInputRef}
          className="hidden"
          accept="image/*"
          onChange={handleFileChange}
        />
      </div>

      <div>
        <label className="text-xs text-[#334155] font-semibold mb-1.5 block">Nome da Loja</label>
        <input
          type="text"
          value={editName}
          onChange={(e) => setEditName(e.target.value)}
          required
          className="w-full h-10 bg-[#F8FAFC] border border-[#E2EBF0] text-[#0F172A] rounded-[10px] px-3.5 text-sm outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
        />
      </div>

      <div>
        <label className="text-xs text-[#334155] font-semibold mb-1.5 block">Endereço</label>
        <input
          type="text"
          value={editAddress}
          onChange={(e) => setEditAddress(e.target.value)}
          className="w-full h-10 bg-[#F8FAFC] border border-[#E2EBF0] text-[#0F172A] rounded-[10px] px-3.5 text-sm outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
        />
      </div>

      <div className="bg-[#F8FAFC] p-4 rounded-xl border border-[#E2EBF0] space-y-3">
        <h4 className="text-xs font-bold text-[#334155] flex items-center gap-2">
          <HardDrive size={14} className="text-[#2563EB]" /> Backup Automático & Restauração
        </h4>
        <p className="text-xs text-[#64748B] leading-relaxed">
          Seu sistema salva automaticamente neste navegador. Você pode usar os botões abaixo para{' '}
          <strong>Exportar Backup</strong> ou <strong>Restaurar Backup</strong>.
        </p>

        <div className="flex justify-between items-center bg-white border border-[#E2EBF0] rounded-lg p-2.5">
          <span className={`text-[11px] font-bold flex items-center gap-1.5 ${backupStatus.color}`}>
            <BackupIcon size={13} /> {backupStatus.label}
          </span>
          <div className="flex items-center gap-1 text-[11px] text-[#64748B]">
            <Cloud size={12} className="text-[#94A3B8]" />
            <span className="font-medium">Auto: {lastSaved}</span>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onBackup}
            className="flex-1 h-9 bg-white border border-[#E2EBF0] hover:border-[#2563EB] hover:text-[#2563EB] text-[#334155] rounded-[10px] flex items-center justify-center gap-1.5 text-xs font-semibold transition cursor-pointer"
          >
            <Download size={14} /> Exportar
          </button>
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="flex-1 h-9 bg-white border border-[#E2EBF0] hover:border-[#2563EB] hover:text-[#2563EB] text-[#334155] rounded-[10px] flex items-center justify-center gap-1.5 text-xs font-semibold transition cursor-pointer"
          >
            <Upload size={14} /> Restaurar
          </button>
          <input
            type="file"
            ref={restoreInputRef}
            className="hidden"
            accept=".json"
            onChange={handleRestoreFile}
          />
        </div>
      </div>

      <div className="bg-[#F8FAFC] p-4 rounded-xl border border-[#E2EBF0] space-y-3">
        <h4 className="text-xs font-bold text-[#334155] flex items-center gap-2">
          <ShieldCheck size={14} className="text-[#059669]" /> Segurança
        </h4>
        {!isChangingPassword ? (
          <button
            type="button"
            onClick={() => setIsChangingPassword(true)}
            className="text-xs text-[#2563EB] font-semibold hover:underline cursor-pointer"
          >
            Alterar Senha de Reset
          </button>
        ) : (
          <div className="space-y-2.5">
            <input
              type="password"
              placeholder="Senha Atual"
              value={currentPassInput}
              onChange={(e) => setCurrentPassInput(e.target.value)}
              className="w-full h-10 bg-white border border-[#E2EBF0] text-[#0F172A] rounded-[10px] px-3 text-xs outline-none focus:border-[#2563EB]"
            />
            <input
              type="password"
              placeholder="Nova Senha"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-10 bg-white border border-[#E2EBF0] text-[#0F172A] rounded-[10px] px-3 text-xs outline-none focus:border-[#2563EB]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsChangingPassword(false)}
                className="flex-1 h-9 bg-[#F1F5F9] text-[#475569] text-xs font-semibold rounded-[10px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleChangePassword}
                className="flex-1 h-9 bg-[#2563EB] text-white text-xs font-semibold rounded-[10px] cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="bg-[#FEF2F2] p-4 rounded-xl border border-[#FECACA] space-y-3">
        <h4 className="text-xs font-bold text-[#DC2626] flex items-center gap-2">
          <RotateCcw size={14} /> Zona de Perigo
        </h4>
        <p className="text-xs text-[#991B1B]/80">
          Use esta opção para zerar todos os dados desta loja e começar do zero.
        </p>

        {!showResetConfirm ? (
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="w-full h-9 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-[10px] flex items-center justify-center gap-2 text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw size={14} /> Zerar Sistema
          </button>
        ) : (
          <div className="space-y-2.5">
            <label className="text-xs text-[#B91C1C] font-semibold block">
              Digite a senha para confirmar:
            </label>
            <input
              type="password"
              value={resetPassInput}
              onChange={(e) => setResetPassInput(e.target.value)}
              className="w-full h-10 bg-white border border-[#FCA5A5] text-[#0F172A] rounded-[10px] px-3 text-xs outline-none focus:ring-2 focus:ring-[#DC2626]/20"
              placeholder="Senha de Reset"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 h-9 bg-white border border-[#E2EBF0] text-[#475569] text-xs font-semibold rounded-[10px] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="flex-1 h-9 bg-[#DC2626] text-white text-xs font-semibold rounded-[10px] cursor-pointer"
              >
                Zerar Agora
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="pt-2 flex gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 h-10 bg-white border border-[#E2EBF0] text-[#475569] font-semibold text-sm rounded-[10px] hover:bg-[#F8FAFC] transition cursor-pointer"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          className="flex-1 h-10 bg-[#2563EB] text-white font-semibold text-sm rounded-[10px] hover:bg-[#1D4ED8] transition shadow-xs cursor-pointer"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
};
