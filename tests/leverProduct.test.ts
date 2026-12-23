import assert from 'node:assert/strict';
import { classifyLevers, leverProfitPercent, simulateLever } from '../utils/leverProduct';

// Lucro real: preço 25, CMV 10, DNA/CFI 20% -> sobra 10 = 40% do preço
assert.equal(leverProfitPercent(25, 10, 20), 40);
assert.equal(leverProfitPercent(0, 10, 20), null);
assert.equal(leverProfitPercent(25, 0, 20), null);

// Automática: baixa saída (venda real) + lucro >= alvo
const { levers } = classifyLevers([
  { id: 'a', name: 'Campeão', price: 25, cmv: 10, qtySold: 500 },
  { id: 'g', name: 'Outro campeão', price: 25, cmv: 10, qtySold: 400 },
  { id: 'b', name: 'Alavanca', price: 25, cmv: 10, qtySold: 20 },
  { id: 'c', name: 'Parado sem lucro', price: 15, cmv: 10, qtySold: 10 },
  { id: 'd', name: 'Sem dado', price: 25, cmv: 10, qtySold: null },
  { id: 'e', name: 'Marcado manual', price: 0, cmv: 0, qtySold: null, isLeverProduct: true },
  { id: 'f', name: 'Parado manual com lucro', price: 25, cmv: 10, qtySold: null, isSlowMover: true },
], 20, 20);
const ids = levers.map(l => l.id).sort();
assert.deepEqual(ids, ['b', 'e', 'f']);
assert.equal(levers.find(l => l.id === 'e')?.reason, 'manual');
assert.equal(levers.find(l => l.id === 'e')?.profitPercent, null); // sem preço/custo, não inventa
assert.equal(levers.find(l => l.id === 'b')?.reason, 'automatica');

// Simulador: alterar preço ou CMV para atingir o alvo de 20%
const sim = simulateLever({ price: 20, cmv: 10, cfiPercent: 20, targetPercent: 20 });
assert.equal(sim.valid, true);
assert.equal(sim.profitValue, 6); // 20*0,8-10
assert.equal(sim.profitPercent, 30);
assert.equal(sim.reachesTarget, true);
assert.ok(Math.abs((sim.requiredPrice ?? 0) - 10 / 0.6) < 1e-9);
assert.ok(Math.abs((sim.requiredCmv ?? 0) - 12) < 1e-9);
assert.ok(Math.abs(sim.bar.cmv + sim.bar.dna + sim.bar.profit - 100) < 1e-9);

const abaixo = simulateLever({ price: 14, cmv: 10, cfiPercent: 20, targetPercent: 20 });
assert.equal(abaixo.reachesTarget, false);
assert.ok((abaixo.gapPercent ?? 0) > 0);
// No preço necessário, o lucro bate exatamente o alvo
const noAlvo = simulateLever({ price: abaixo.requiredPrice ?? 0, cmv: 10, cfiPercent: 20, targetPercent: 20 });
assert.ok(Math.abs((noAlvo.profitPercent ?? 0) - 20) < 1e-9);
// No CMV máximo, idem
const cmvAlvo = simulateLever({ price: 14, cmv: abaixo.requiredCmv ?? 0, cfiPercent: 20, targetPercent: 20 });
assert.ok(Math.abs((cmvAlvo.profitPercent ?? 0) - 20) < 1e-9);

assert.equal(simulateLever({ price: 0, cmv: 10, cfiPercent: 20, targetPercent: 20 }).valid, false);

console.log('leverProduct: cenários OK');
