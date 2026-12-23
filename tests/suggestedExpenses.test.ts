import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUGGESTED_EXPENSES,
  buildSuggestedRows,
  confirmableSuggestedItems,
  existingNamesInMonth,
  expensesDueInNextDays,
  resolveSuggestedCategory,
} from '../utils/suggestedExpenses';

const CATEGORIES = [
  'Aluguel', 'Luz', 'Água', 'Internet', 'Telefone', 'Contador',
  'Salário dos Funcionários', 'Consumo', 'Embalagens e Descartáveis',
  'Despesas Financeiras (Taxas de cartão + Aluguel Máquinas)',
  'Tecnologia e Sistemas', 'Marketing (Panfletos, Anúncios, etc)',
  'Produtos de Limpeza e Higiene', 'Manutenção de equipamentos',
  'Motoboy', 'Impostos', 'Pró-labore', 'Segurança', 'Comissões/Gorjetas', 'Outros',
];

test('lista sugerida cobre o básico de hamburgueria e resolve categorias existentes', () => {
  const names = SUGGESTED_EXPENSES.map((d) => d.name);
  for (const expected of ['Aluguel', 'Energia elétrica', 'Água', 'Internet', 'Contador',
    'Gás de cozinha', 'Embalagens e descartáveis', 'Taxas de cartão e maquininhas',
    'Sistema / tecnologia', 'Marketing e anúncios']) {
    assert.ok(names.includes(expected), expected);
  }
  assert.ok(names.some((n) => n.startsWith('Folha de pagamento')));
  const rows = buildSuggestedRows(CATEGORIES, new Set());
  assert.ok(rows.every((r) => CATEGORIES.includes(r.category)));
  assert.equal(rows.find((r) => r.id === 'energia')?.category, 'Luz');
  assert.equal(rows.find((r) => r.id === 'taxas-cartao')?.category,
    'Despesas Financeiras (Taxas de cartão + Aluguel Máquinas)');
});

test('categoria: sem a preferida cai para parcial/Outros/primeira; sem categorias fica vazia', () => {
  assert.equal(resolveSuggestedCategory(['Luz', 'Consumo'], ['Consumo', 'Outros']), 'Consumo');
  assert.equal(resolveSuggestedCategory(['Luz'], ['Outros', 'Aluguel']), 'Outros');
  assert.equal(resolveSuggestedCategory(['Luz'], ['Aluguel']), 'Aluguel');
  assert.equal(resolveSuggestedCategory(['Luz'], []), '');
});

test('duplicidade no mês: mesmo nome ou equivalente sinaliza e desmarca; outro mês não', () => {
  const expenses = [
    { description: 'Aluguel', month: '2026-12', dueDate: '' },
    { description: 'Conta de Luz', month: '2026-11', dueDate: '2026-12-10' },
    { description: 'Internet', month: '2026-11', dueDate: '2026-11-10' },
  ];
  const rows = buildSuggestedRows(CATEGORIES, existingNamesInMonth(expenses, '2026-12'));
  const aluguel = rows.find((r) => r.id === 'aluguel');
  const energia = rows.find((r) => r.id === 'energia');
  const internet = rows.find((r) => r.id === 'internet');
  assert.equal(aluguel?.alreadyExists, true);
  assert.equal(aluguel?.selected, false);
  assert.equal(energia?.alreadyExists, true);
  assert.equal(internet?.alreadyExists, false);
});

test('só grava marcado, com valor > 0 e sem duplicidade; aceita valor em pt-BR', () => {
  const rows = buildSuggestedRows(CATEGORIES, new Set(['aluguel']));
  const filled = rows.map((r) => {
    if (r.id === 'aluguel') return { ...r, selected: true, valueText: '1.800,00' };
    if (r.id === 'energia') return { ...r, valueText: '450,90' };
    if (r.id === 'agua') return { ...r, valueText: '' };
    if (r.id === 'internet') return { ...r, selected: false, valueText: '119,90' };
    if (r.id === 'telefone') return { ...r, valueText: '0' };
    if (r.id === 'contador') return { ...r, valueText: 'abc' };
    return r;
  });
  assert.deepEqual(confirmableSuggestedItems(filled), [
    { name: 'Energia elétrica', value: 450.9, category: 'Luz' },
  ]);
});

test('vencendo nos próximos 7 dias: inclui hoje e o 7º dia, exclui vencida, paga e distante', () => {
  const today = new Date(2026, 11, 23); // 23/12/2026 local
  const expenses = [
    { description: 'Hoje', dueDate: '2026-12-23', paid: false, value: 10 },
    { description: 'Sétimo dia', dueDate: '2026-12-30', paid: false, value: 20 },
    { description: 'Oitavo dia', dueDate: '2026-12-31', paid: false, value: 30 },
    { description: 'Vencida', dueDate: '2026-12-22', paid: false, value: 40 },
    { description: 'Paga', dueDate: '2026-12-24', paid: true, value: 50 },
    { description: 'Sem data', dueDate: '', paid: false, value: 60 },
  ];
  assert.deepEqual(
    expensesDueInNextDays(expenses, 7, today).map((e) => e.description),
    ['Hoje', 'Sétimo dia'],
  );
});
