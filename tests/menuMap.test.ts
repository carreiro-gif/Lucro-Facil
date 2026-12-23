import assert from 'node:assert';
import { buildMenuMap } from '../utils/menuMap';

const products = [
  { id: 'a', name: 'Estrela', marginPercent: 25 },
  { id: 'b', name: 'Puxa', marginPercent: 8 },
  { id: 'c', name: 'Tesouro', marginPercent: 30 },
  { id: 'd', name: 'Peso', marginPercent: 5 },
];

// vendas reais: a/b vendem muito, c/d pouco; régua 15
const { items } = buildMenuMap(products, { a: 100, b: 90, c: 3, d: 2 }, 15);
assert.equal(items.find(i => i.id === 'a')?.quadrant, 'estrelas');
assert.equal(items.find(i => i.id === 'b')?.quadrant, 'puxa-publico');
assert.equal(items.find(i => i.id === 'c')?.quadrant, 'tesouros');
assert.equal(items.find(i => i.id === 'd')?.quadrant, 'peso');
assert.equal(items.find(i => i.id === 'a')?.qtySold, 100);

// sem vendas e sem marcação manual: fora do mapa, nada inventado
const semDado = buildMenuMap(products, {}, 15);
assert.ok(semDado.items.every(i => i.quadrant === null && i.popularitySource === 'sem-dado'));

// marcação manual quando não há vendas
const manual = buildMenuMap(
  [{ id: 'a', name: 'X', marginPercent: 25, isTopSeller: true }, { id: 'b', name: 'Y', marginPercent: 5, isSlowMover: true }],
  {}, 15,
);
assert.equal(manual.items[0].quadrant, 'estrelas');
assert.equal(manual.items[1].quadrant, 'peso');
assert.equal(manual.items[0].popularitySource, 'manual');

// régua 0 usa mediana das margens
const mediana = buildMenuMap(products, { a: 10, b: 10, c: 1, d: 1 }, 0);
assert.ok(mediana.marginReference > 0);

console.log('menuMap: 4 cenários OK');
