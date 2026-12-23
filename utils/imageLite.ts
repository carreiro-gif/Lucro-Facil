// Imagem leve para Cardápio/Insumos sem sobrecarregar o Firebase.
//
// A loja inteira é salva num único documento do Firestore (limite de 1 MB
// por documento) e reescrita a cada salvamento. Por isso foto enviada do
// aparelho é reduzida no navegador ANTES de salvar e tem teto rígido:
// no máximo ~90 KB já codificada. Link de imagem não ocupa nada no banco
// e é a opção recomendada para muitas fotos. Sem Firebase Storage novo.

export const IMAGE_MAX_DIMENSION = 640;
export const IMAGE_TARGET_DATA_URL_BYTES = 90 * 1024;
export const IMAGE_HARD_MAX_DATA_URL_BYTES = 120 * 1024;
export const IMAGE_QUALITY_STEPS = [0.7, 0.6, 0.5, 0.4];

export function scaledSize(width: number, height: number, max = IMAGE_MAX_DIMENSION): { width: number; height: number } {
  if (!width || !height) return { width: 0, height: 0 };
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function estimateDataUrlBytes(value?: string | null): number {
  if (!value) return 0;
  const comma = value.indexOf(',');
  if (!value.startsWith('data:') || comma < 0) return value.length;
  const base64 = value.slice(comma + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

export function isEmbeddedImage(value?: string | null): boolean {
  return !!value && value.startsWith('data:image/');
}

export function validateImageValue(value?: string | null): { ok: boolean; message?: string } {
  const v = (value || '').trim();
  if (!v) return { ok: true };
  if (isEmbeddedImage(v)) {
    return v.length <= IMAGE_HARD_MAX_DATA_URL_BYTES
      ? { ok: true }
      : { ok: false, message: 'Foto grande demais para salvar sem pesar no banco de dados. Envie de novo (reduzimos automaticamente) ou cole um link da imagem.' };
  }
  try {
    const url = new URL(v);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol');
    return { ok: true };
  } catch {
    return { ok: false, message: 'Link de imagem inválido. Cole um endereço começando com https:// ou envie a foto do aparelho.' };
  }
}

export function formatImageSize(bytes: number): string {
  if (!bytes) return '0 KB';
  return bytes < 1024 ? `${bytes} B` : `${Math.round(bytes / 1024)} KB`;
}

/** Soma o peso das fotos embutidas, para avisar antes de encher o documento da loja. */
export function embeddedImagesTotalBytes(values: Array<string | undefined | null>): number {
  return values.reduce((sum, v) => sum + (isEmbeddedImage(v) ? (v as string).length : 0), 0);
}

/**
 * Reduz e comprime a foto no navegador (canvas), tentando qualidades e
 * tamanhos menores até caber no alvo. Devolve data URL JPEG leve.
 */
export async function compressImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('O arquivo escolhido não é uma imagem.');
  const bitmap = await createImageBitmap(file).catch(() => null);
  let width = 0; let height = 0; let source: CanvasImageSource;
  if (bitmap) { width = bitmap.width; height = bitmap.height; source = bitmap; }
  else {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Não consegui abrir essa imagem. Tente outra foto ou cole um link.'));
        el.src = url;
      });
      width = img.naturalWidth; height = img.naturalHeight; source = img;
    } finally { /* revogado após desenhar abaixo via timeout */ setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  let maxDim = IMAGE_MAX_DIMENSION;
  for (let attempt = 0; attempt < 4; attempt++) {
    const size = scaledSize(width, height, maxDim);
    const canvas = document.createElement('canvas');
    canvas.width = size.width; canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Seu navegador não conseguiu reduzir a foto. Cole um link da imagem.');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, size.width, size.height);
    ctx.drawImage(source, 0, 0, size.width, size.height);
    for (const quality of IMAGE_QUALITY_STEPS) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= IMAGE_TARGET_DATA_URL_BYTES) return dataUrl;
    }
    maxDim = Math.round(maxDim * 0.75);
  }
  throw new Error('Essa foto continua grande mesmo reduzida. Cole um link da imagem, que não ocupa espaço no banco.');
}
