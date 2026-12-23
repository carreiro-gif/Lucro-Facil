export interface ParsedImportItem { name: string; value: number | null; unit: string | null; quantity: number | null; raw: string; duplicate: boolean; }
const UNITS = ['kg','g','l','ml','un','unidade','unidades','cx','caixa','pct','pacote','dz','duzia','dúzia'];
export function parseBrazilianNumber(s: string): number | null {
  const t = s.replace(/R\$\s?/gi,'').trim();
  if (!t) return null;
  let n: string;
  if (t.includes(',')) n = t.replace(/\./g,'').replace(',','.');
  else n = t;
  const v = Number(n);
  return Number.isFinite(v) ? v : null;
}
export function normalizeName(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
}
export function parseImportText(text: string, existingNames: string[] = []): ParsedImportItem[] {
  const existing = new Set(existingNames.map(normalizeName));
  const seen = new Set<string>();
  return text.split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(raw=>{
    const valueMatch = raw.match(/R\$\s?[\d.,]+|[\d]{1,3}(?:\.\d{3})*,\d{2}|\d+[.,]\d+/);
    const value = valueMatch ? parseBrazilianNumber(valueMatch[0]) : null;
    const unitMatch = raw.toLowerCase().match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(${UNITS.join('|')})\\b`));
    const quantity = unitMatch ? parseBrazilianNumber(unitMatch[1]) : null;
    const unit = unitMatch ? unitMatch[2] : null;
    let name = raw.replace(valueMatch?.[0]||'','').replace(unitMatch?.[0]||'','').replace(/[-–—:;|]+/g,' ').replace(/\s+/g,' ').trim();
    const key = normalizeName(name);
    const duplicate = !!key && (existing.has(key) || seen.has(key));
    if (key) seen.add(key);
    return { name, value, unit, quantity, raw, duplicate };
  });
}
