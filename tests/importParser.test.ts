import test from 'node:test';
import assert from 'node:assert/strict';
import { parseImportText, parseBrazilianNumber } from '../utils/importParser';
test('valores brasileiros',()=>{assert.equal(parseBrazilianNumber('1.234,56'),1234.56);assert.equal(parseBrazilianNumber('12.50'),12.5);assert.equal(parseBrazilianNumber('R$ 45,90'),45.9);});
test('despesa simples',()=>{const [i]=parseImportText('Aluguel - R$ 1.800,00');assert.equal(i.name,'Aluguel');assert.equal(i.value,1800);});
test('insumo com unidade',()=>{const [i]=parseImportText('Carne bovina 5 kg R$ 189,50');assert.equal(i.quantity,5);assert.equal(i.unit,'kg');assert.equal(i.value,189.5);});
test('campo ausente',()=>{const [i]=parseImportText('Energia elétrica');assert.equal(i.value,null);});
test('duplicidade existente e repetida',()=>{const r=parseImportText('Aluguel 100,00\nAluguel 100,00',['Aluguel']);assert.equal(r[0].duplicate,true);assert.equal(r[1].duplicate,true);});
