import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Link2, Trash2, Upload } from 'lucide-react';
import { compressImageFile, estimateDataUrlBytes, formatImageSize, isEmbeddedImage, validateImageValue } from '../utils/imageLite';

// Foto opcional sem pesar no banco: link não ocupa nada; foto do aparelho
// é reduzida no navegador antes de salvar (alvo até ~90 KB).
export const ImagePicker: React.FC<{
  value: string;
  onChange: (value: string) => void;
  label?: string;
}> = ({ value, onChange, label = 'Foto (opcional)' }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const embedded = isEmbeddedImage(value);
  const linkValue = embedded ? '' : value;

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      const dataUrl = await compressImageFile(file);
      setFailed(false);
      onChange(dataUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não consegui usar essa foto. Cole um link da imagem.');
    } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  return (
    <div className="space-y-2">
      <label className="text-xs font-semibold text-slate-700 block">{label}</label>
      <div className="flex items-start gap-3">
        <div className="w-16 h-16 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center overflow-hidden shrink-0">
          {value && !failed
            ? <img src={value} alt="Foto escolhida" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="w-full h-full object-cover" />
            : <ImageIcon size={22} className="text-slate-400" />}
        </div>
        <div className="flex-1 space-y-2 min-w-0">
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => fileRef.current?.click()}
              title="Enviar foto do aparelho. Reduzimos a foto aqui mesmo, antes de salvar, para não pesar no banco de dados."
              className="inline-flex items-center gap-1.5 bg-slate-900 text-white text-xs font-bold px-3 py-2 rounded-xl disabled:opacity-50 cursor-pointer">
              <Upload size={14} /> {busy ? 'Reduzindo foto…' : 'Enviar foto'}
            </button>
            {value && (
              <button type="button" onClick={() => { onChange(''); setFailed(false); }}
                title="Remover a foto deste cadastro"
                className="inline-flex items-center gap-1.5 bg-white border border-slate-200 text-slate-600 text-xs font-bold px-3 py-2 rounded-xl cursor-pointer">
                <Trash2 size={14} /> Remover
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
          <div className="relative">
            <Link2 size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input type="url" value={linkValue} placeholder="…ou cole o link da imagem (https://)"
              title="Colar o endereço de uma imagem já publicada na internet. Link não ocupa espaço no banco de dados."
              onChange={(e) => { setFailed(false); onChange(e.target.value); }}
              onBlur={() => { const v = validateImageValue(value); setError(v.ok ? '' : (v.message || '')); }}
              className="w-full bg-[#f7fbfc] border border-[#cfe2e8] text-[#0f2e38] rounded-xl pl-9 pr-3 py-2.5 text-sm outline-none focus:border-[#0f5261]" />
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {embedded
              ? <>Foto reduzida salva no cadastro: <strong>{formatImageSize(estimateDataUrlBytes(value))}</strong>. Para muitas fotos, prefira link, que não ocupa espaço.</>
              : 'Link não ocupa espaço no banco. Foto enviada é reduzida automaticamente (máx. 640px, alvo até ~90 KB) para não sobrecarregar o plano gratuito.'}
          </p>
          {failed && value && !embedded && <p className="text-[11px] text-amber-600 font-semibold">Não consegui mostrar essa imagem pelo link. Confira o endereço.</p>}
          {error && <p className="text-[11px] text-red-600 font-semibold">{error}</p>}
        </div>
      </div>
    </div>
  );
};
