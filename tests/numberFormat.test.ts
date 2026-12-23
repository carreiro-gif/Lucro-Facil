import assert from 'node:assert/strict';
import { formatMoney, formatPercent } from '../constants';
import { formatNumber2, parseFormattedNumber } from '../components/FormattedNumberInput';

// O caso relatado: média por mês vazando ponto flutuante cru
assert.equal(formatNumber2(5886.7999999999965), '5.886,80');
assert.equal(formatMoney(5886.7999999999965), 'R$ 5.886,80');
// Percentuais sempre com 2 casas no padrão brasileiro
assert.equal(formatPercent(2.9), '2,90%');
assert.equal(formatPercent(51.189999999), '51,19%');
assert.equal(formatPercent(33), '33,00%');
assert.equal(formatPercent(undefined), '0,00%');
assert.equal(formatMoney(undefined), 'R$ 0,00');
// Ida e volta do campo formatado, sem mudar o valor
assert.equal(parseFormattedNumber('5.886,80'), 5886.8);
assert.equal(parseFormattedNumber('2,90'), 2.9);
assert.equal(parseFormattedNumber(''), 0);
console.log('numberFormat ok');
