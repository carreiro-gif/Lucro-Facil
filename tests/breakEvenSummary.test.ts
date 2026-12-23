import assert from 'node:assert/strict';
import { buildBreakEvenSummary } from '../utils/breakEvenSummary';

// Abaixo da meta, com pedidos reais: faltam X pedidos
const abaixo = buildBreakEvenSummary({
  breakEvenValue: 30000,
  breakEvenUnits: 1000, // ticket R$ 30
  gapToBe: 12000,
  progressPct: 60,
  revenue: 18000,
  effectiveOrders: 600,
  ticketMedio: 30,
  ticketIsAssumed: false,
  fixedCosts: 15000,
  mcPct: 0.5,
});
assert.equal(abaixo.status, 'abaixo');
assert.equal(abaixo.ordersPerMonth, 1000);
assert.ok(Math.abs((abaixo.ordersPerDay ?? 0) - 1000 / 30) < 1e-9);
assert.equal(abaixo.missingOrders, 400);
assert.equal(abaixo.missingValue, 12000); // R$ acompanha, como apoio
assert.equal(abaixo.progressBarPct, 60);
assert.deepEqual(abaixo.missingData, []);

// Meta batida: barra limitada a 100%, % real preservado no texto
const batida = buildBreakEvenSummary({
  breakEvenValue: 30000,
  breakEvenUnits: 1000,
  gapToBe: 0,
  progressPct: 120,
  revenue: 36000,
  effectiveOrders: 1200,
  ticketMedio: 30,
  ticketIsAssumed: false,
  fixedCosts: 15000,
  mcPct: 0.5,
});
assert.equal(batida.status, 'batida');
assert.equal(batida.progressPct, 120);
assert.equal(batida.progressBarPct, 100);
assert.equal(batida.missingOrders, null);
assert.equal(batida.missingValue, null);

// Sem vendas registradas: não inventa venda nem faltante
const semVendas = buildBreakEvenSummary({
  breakEvenValue: 30000,
  breakEvenUnits: 30000 / 35,
  gapToBe: 30000,
  progressPct: 0,
  revenue: 0,
  effectiveOrders: 0,
  ticketMedio: 35,
  ticketIsAssumed: true,
  fixedCosts: 15000,
  mcPct: 0.5,
});
assert.equal(semVendas.status, 'sem-vendas');
assert.equal(semVendas.currentRevenue, null);
assert.equal(semVendas.currentOrders, null);
assert.equal(semVendas.missingOrders, null);
assert.equal(semVendas.missingValue, null);
assert.equal(semVendas.ordersPerMonth, Math.ceil(30000 / 35)); // meta continua visível
assert.ok(semVendas.missingData.some(m => m.includes('vendas do mês')));

// Ticket presumido: pedidos viram estimativa rotulada
assert.equal(semVendas.ticketIsAssumed, true);
const estimado = buildBreakEvenSummary({
  breakEvenValue: 35000,
  breakEvenUnits: 1000, // 35000 / 35 presumido
  gapToBe: 17500,
  progressPct: 50,
  revenue: 17500,
  effectiveOrders: 500,
  ticketMedio: 35,
  ticketIsAssumed: true,
  fixedCosts: 17500,
  mcPct: 0.5,
});
assert.equal(estimado.ticketIsAssumed, true);
assert.equal(estimado.missingOrders, 500);

// Faturamento sem número de pedidos: faltante em R$, nunca em pedidos
const semPedidos = buildBreakEvenSummary({
  breakEvenValue: 30000,
  breakEvenUnits: 1000,
  gapToBe: 12000,
  progressPct: 60,
  revenue: 18000,
  effectiveOrders: 0,
  ticketMedio: 30,
  ticketIsAssumed: false,
  fixedCosts: 15000,
  mcPct: 0.5,
});
assert.equal(semPedidos.status, 'abaixo');
assert.equal(semPedidos.missingOrders, null);
assert.equal(semPedidos.missingValue, 12000);
assert.ok(semPedidos.missingData.some(m => m.includes('número de pedidos')));

// Pedidos já passaram da conta, mas o R$ não bateu: faltante em R$, não "0 pedidos"
const ticketMenor = buildBreakEvenSummary({
  breakEvenValue: 30000,
  breakEvenUnits: 1000,
  gapToBe: 3000,
  progressPct: 90,
  revenue: 27000,
  effectiveOrders: 1100,
  ticketMedio: 30,
  ticketIsAssumed: false,
  fixedCosts: 15000,
  mcPct: 0.5,
});
assert.equal(ticketMenor.missingOrders, null);
assert.equal(ticketMenor.missingValue, 3000);

// Sem despesas fixas: sem meta, diz o que falta cadastrar
const semMeta = buildBreakEvenSummary({
  breakEvenValue: 0,
  breakEvenUnits: 0,
  gapToBe: 0,
  progressPct: 100, // a tela marca 100 quando não há despesa; o resumo não finge meta batida
  revenue: 10000,
  effectiveOrders: 300,
  ticketMedio: 33.33,
  ticketIsAssumed: false,
  fixedCosts: 0,
  mcPct: 1,
});
assert.equal(semMeta.status, 'sem-meta');
assert.equal(semMeta.goalValue, null);
assert.equal(semMeta.ordersPerMonth, null);
assert.equal(semMeta.progressBarPct, 0);
assert.ok(semMeta.missingData.some(m => m.includes('despesas fixas')));

console.log('breakEvenSummary: cenários OK');
