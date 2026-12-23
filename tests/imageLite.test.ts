import assert from 'node:assert';
import { scaledSize, estimateDataUrlBytes, validateImageValue, embeddedImagesTotalBytes, IMAGE_HARD_MAX_DATA_URL_BYTES } from '../utils/imageLite';
import { cfiHealth, realProfitPercent } from '../utils/cfiHealth';
import { rowsToImportText } from '../utils/spreadsheetText';

// redução proporcional, nunca amplia
assert.deepEqual(scaledSize(4000, 3000), { width: 640, height: 480 });
assert.deepEqual(scaledSize(300, 200), { width: 300, height: 200 });

// peso estimado e teto rígido protegem o documento único da loja
const small = 'data:image/jpeg;base64,' + 'A'.repeat(40000);
assert.ok(estimateDataUrlBytes(small) < 31000);
assert.equal(validateImageValue(small).ok, true);
assert.equal(validateImageValue('data:image/jpeg;base64,' + 'A'.repeat(IMAGE_HARD_MAX_DATA_URL_BYTES)).ok, false);
assert.equal(validateImageValue('https://exemplo.com/lanche.jpg').ok, true);
assert.equal(validateImageValue('nao-e-link').ok, false);
assert.equal(validateImageValue('').ok, true);
assert.equal(embeddedImagesTotalBytes([small, 'https://x/y.jpg', undefined]), small.length);

// excesso dos custos da casa sem mudar fórmula
assert.equal(cfiHealth(28, true).level, 'saudavel');
assert.equal(cfiHealth(36, true).excessPercent, 3);
assert.equal(cfiHealth(51.2, true).level, 'alto');
assert.equal(cfiHealth(0, false).level, 'sem-dado');
assert.equal(realProfitPercent(35, 33), 32);

// planilha vira linhas para a prévia existente
assert.equal(rowsToImportText([['Aluguel', '1800'], [], ['Energia', 450.9]]), 'Aluguel 1800\nEnergia 450.9');

console.log('imageLite/cfiHealth/planilha: cenários OK');
