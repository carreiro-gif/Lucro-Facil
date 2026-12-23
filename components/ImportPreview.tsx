import React, { useMemo, useState } from 'react';
import { formatMoney } from '../constants';
import { AlertTriangle, CheckCircle, Trash, X } from 'lucide-react';
import { parseImportText } from '../utils/importParser';
import { spreadsheetFileToText } from '../utils/spreadsheetText';
import {
  ImportConfirmedItem,
  ImportPreviewRow,
  ImportSaveResult,
  TipoPatrimonio,
  applySaveResults,
  buildPreviewRows,
  confirmedItems,
  isRowPendingReview,
  isRowValid,
  markDuplicates,
  removeRow,
  rowValue,
  stampImportIds,
  updateRow,
} from '../utils/importPreview';

interface ImportPreviewProps {
  existingNames: string[];
  categories: string[];
  monthLabel: string;
  monthKey: string;
  onClose: () => void;
  onConfirm: (items: ImportConfirmedItem[]) => ImportSaveResult[] | Promise<ImportSaveResult[]>;
}

/**
 * Prévia de importação de despesas por texto (Etapa 2B2).
 * Nada é gravado ao interpretar, editar ou cancelar: a gravação só acontece
 * após a confirmação expressa, via onConfirm do módulo Despesas.
 */
const ImportPreview: React.FC<ImportPreviewProps> = ({ existingNames, categories, monthLabel, monthKey, onClose, onConfirm }) => {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<ImportPreviewRow[]>([]);
  const [processed, setProcessed] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSummary, setSaveSummary] = useState<string | null>(null);
  const [sheetMessage, setSheetMessage] = useState('');

  const validItems = useMemo(() => confirmedItems(rows, monthKey), [rows, monthKey]);
  const savedCount = rows.filter((r) => r.saveStatus === 'saved').length;
  const failedCount = rows.filter((r) => r.saveStatus === 'failed').length;
  const pendingReviewCount = rows.filter(isRowPendingReview).length;
  const invalidCount = rows.length - validItems.length - savedCount;
  const total = validItems.reduce((sum, item) => sum + item.value, 0);

  const handleProcess = () => {
    const parsed = parseImportText(text, existingNames);
    setRows(markDuplicates(buildPreviewRows(parsed, categories[0] || ''), existingNames));
    setProcessed(true);
    setAwaitingConfirmation(false);
    setSaveSummary(null);
  };

  const handleEdit = (id: string, patch: Partial<ImportPreviewRow>) => {
    setRows((prev) => markDuplicates(updateRow(prev, id, patch), existingNames));
    setAwaitingConfirmation(false);
  };

  const handleSave = async () => {
    if (saving || validItems.length === 0) return;
    setSaving(true);
    try {
      // Congela a identidade de cada linha antes da tentativa: se falhar, a nova
      // tentativa reusa exatamente o mesmo importId.
      setRows((prev) => stampImportIds(prev, validItems));
      const results = await onConfirm(validItems);
      setRows((prev) => applySaveResults(prev, results));
      const ok = results.filter((r) => r.success).length;
      const fail = results.length - ok;
      setSaveSummary(
        fail === 0
          ? `${ok} despesa(s) registrada(s) e confirmada(s) no servidor.`
          : `${ok} despesa(s) confirmada(s) no servidor; ${fail} não foi(ram) confirmada(s) e permanece(m) na prévia para nova tentativa segura, sem duplicidade.`,
      );
    } catch (err: any) {
      setSaveSummary(`Falha ao gravar: ${err?.message || 'erro inesperado'}. Nenhuma linha foi marcada como registrada; confira antes de tentar novamente.`);
    } finally {
      setSaving(false);
      setAwaitingConfirmation(false);
    }
  };

  const handleRemove = (id: string) => {
    setRows((prev) => markDuplicates(removeRow(prev, id), existingNames));
    setAwaitingConfirmation(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-[95%] max-w-4xl max-h-[92vh] overflow-y-auto p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-extrabold text-gray-950">Importar despesas por texto</h3>
            <p className="text-xs text-gray-500 mt-1">
              Cole uma despesa por linha (ex.: <em>Aluguel - R$ 1.800,00</em>). Confira a prévia, edite o que precisar
              e só grave após confirmar. Nada é salvo automaticamente. Mês de lançamento: <strong>{monthLabel}</strong>.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700" title="Fechar sem salvar">
            <X size={20} />
          </button>
        </div>

        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder={'Aluguel - R$ 1.800,00\nEnergia elétrica 450,90\nInternet 119,90'}
          className="w-full border border-gray-200 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-300"
        />

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleProcess}
            disabled={!text.trim()}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition"
          >
            Processar texto
          </button>
          <label title="Escolher planilha .xlsx, .xls ou .csv. Ela vira texto na caixa acima para você processar e conferir a prévia antes de salvar" className="px-4 py-2.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-800 rounded-xl text-xs font-extrabold uppercase tracking-wider transition cursor-pointer">
            Ou enviar planilha
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value=''; if (!f) return; try { setText(await spreadsheetFileToText(f)); setSheetMessage('Planilha lida! Confira o texto e clique em Processar texto. Nada foi salvo ainda.'); } catch (err:any) { setSheetMessage(err?.message || 'Não consegui ler essa planilha.'); } }} />
          </label>
          {sheetMessage && <span className="text-xs text-blue-700 font-semibold">{sheetMessage}</span>}
          {processed && (
            <span className="text-xs text-gray-500">
              {rows.length} linha(s) na prévia · {validItems.length} válida(s)
              {invalidCount > 0 ? ` · ${invalidCount} não pronta(s) (não serão salvas)` : ''}{pendingReviewCount > 0 ? ` · ${pendingReviewCount} aguardando revisão de categoria/patrimônio` : ''}{savedCount > 0 ? ` · ${savedCount} já registrada(s)` : ''}
            </span>
          )}
        </div>

        {processed && rows.length === 0 && (
          <p className="text-sm text-gray-500">Nenhuma linha identificada. Confira o texto colado.</p>
        )}

        {rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-gray-500 border-b border-gray-200">
                  <th className="py-2 pr-2">Descrição</th>
                  <th className="py-2 pr-2 w-36">Valor (R$)</th>
                  <th className="py-2 pr-2 w-52">Categoria</th>
                  <th className="py-2 pr-2 w-44">Tipo patrimonial</th>
                  <th className="py-2 pr-2">Avisos</th>
                  <th className="py-2 w-10" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const value = rowValue(row);
                  const missingValue = value === null || value <= 0;
                  const saved = row.saveStatus === 'saved';
                  return (
                    <tr key={row.id} className={`border-b border-gray-100 ${saved ? 'bg-emerald-50 opacity-70' : missingValue ? 'bg-amber-50' : ''}`}>
                      <td className="py-2 pr-2">
                        <input
                          value={row.name}
                          disabled={saved}
                          onChange={(e) => handleEdit(row.id, { name: e.target.value })}
                          className="w-full border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-300"
                        />
                        <div className="text-[11px] text-gray-400 mt-0.5 truncate" title={row.raw}>{row.raw}</div>
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          value={row.valueText}
                          disabled={saved}
                          onChange={(e) => handleEdit(row.id, { valueText: e.target.value })}
                          placeholder="0,00"
                          className={`w-full border rounded-lg px-2 py-1.5 text-right focus:outline-none focus:ring-2 focus:ring-blue-300 ${missingValue ? 'border-amber-400 bg-amber-50' : 'border-gray-200'}`}
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <select
                          value={row.category}
                          disabled={saved}
                          onChange={(e) => handleEdit(row.id, { category: e.target.value, categoryConfirmed: true })}
                          className={`w-full border rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-300 ${row.categoryConfirmed ? 'border-gray-200' : 'border-amber-400 bg-amber-50'}`}
                        >
                          {categories.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                        {!row.categoryConfirmed && !saved && (
                          <div className="mt-1 flex items-center gap-2">
                            <span className="text-[11px] font-bold text-amber-800">Categoria sugerida — revise</span>
                            <button
                              onClick={() => handleEdit(row.id, { categoryConfirmed: true })}
                              className="text-[11px] font-extrabold text-blue-700 hover:underline"
                            >
                              Confirmar
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-2">
                        <select
                          value={row.tipoPatrimonio ?? ''}
                          disabled={saved}
                          onChange={(e) => handleEdit(row.id, { tipoPatrimonio: (e.target.value || null) as TipoPatrimonio | null })}
                          className={`w-full border rounded-lg px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-300 ${row.tipoPatrimonio ? 'border-gray-200' : 'border-amber-400 bg-amber-50'}`}
                        >
                          <option value="">Selecione…</option>
                          <option value="Jurídica">Jurídica (Empresa)</option>
                          <option value="Física">Física (Pessoal)</option>
                        </select>
                        {!row.tipoPatrimonio && !saved && (
                          <div className="text-[11px] font-bold text-amber-800 mt-1">Escolha obrigatória</div>
                        )}
                      </td>
                      <td className="py-2 pr-2">
                        <div className="flex flex-wrap gap-1">
                          {missingValue && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200 rounded-full px-2 py-0.5">
                              <AlertTriangle size={12} /> Sem valor
                            </span>
                          )}
                          {row.duplicate && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-orange-100 text-orange-800 border border-orange-200 rounded-full px-2 py-0.5">
                              <AlertTriangle size={12} /> Possível duplicidade
                            </span>
                          )}
                          {saved && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-full px-2 py-0.5">
                              <CheckCircle size={12} /> Registrada
                            </span>
                          )}
                          {row.saveStatus === 'failed' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-red-100 text-red-800 border border-red-200 rounded-full px-2 py-0.5" title={row.saveError}>
                              <AlertTriangle size={12} /> Falhou ao gravar
                            </span>
                          )}
                          {isRowValid(row) && !row.duplicate && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-full px-2 py-0.5">
                              <CheckCircle size={12} /> OK
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2">
                        <button disabled={saved} onClick={() => handleRemove(row.id)} className="text-gray-400 hover:text-red-600" title="Excluir linha da prévia">
                          <Trash size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {saveSummary && (
          <div className={`rounded-xl p-4 text-sm border ${failedCount > 0 ? 'bg-red-50 border-red-200 text-red-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
            {saveSummary}
          </div>
        )}

        {awaitingConfirmation ? (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-3">
            <p className="text-sm text-blue-900">
              Confirmar a gravação de <strong>{validItems.length} despesa(s)</strong> em {monthLabel}, total de{' '}
              <strong>{formatMoney(total)}</strong>?
              {invalidCount > 0 && ` ${invalidCount} linha(s) não pronta(s) não serão salvas.`}{savedCount > 0 && ` ${savedCount} já registrada(s) não serão duplicadas.`}
              {' '}Duplicidades sinalizadas serão salvas se você mantiver as linhas.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={saving}
                onClick={handleSave}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition"
              >
                {saving ? 'Gravando…' : 'Sim, gravar despesas'}
              </button>
              <button
                onClick={() => setAwaitingConfirmation(false)}
                className="px-4 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-xl text-xs font-bold transition"
              >
                Voltar à prévia
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              onClick={onClose}
              className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition"
            >
              Cancelar sem salvar
            </button>
            <button
              onClick={() => setAwaitingConfirmation(true)}
              disabled={validItems.length === 0}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition"
            >
              Revisar e salvar {validItems.length > 0 ? `(${validItems.length})` : ''}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ImportPreview;
