import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BRENDI_RECOVERY_SIMULATION_BODY,
  summarizeBrendiRecoverySimulation,
} from '../utils/brendiRecoverySimulation.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('Botão Simular recuperação Brendi', () => {
  it('envia somente dryRun true, sem confirmação de execução real', () => {
    assert.deepEqual(BRENDI_RECOVERY_SIMULATION_BODY, { dryRun: true });
  });

  it('resume contagens em linguagem leiga e dinheiro pt-BR com 2 casas', () => {
    const lines = summarizeBrendiRecoverySimulation({
      ok: true,
      dryRun: true,
      queue: {
        eventsSeen: 100,
        distinctOrdersSeen: 80,
        existingOrdersInBatch: 30,
        newOrdersInBatch: 50,
        queueMayHaveMore: true,
      },
      snapshotBefore: {
        brendiOrders: {
          december2026Count: 207,
          december2026TotalSum: 5886.8,
          incompleteZeroTotalCount: 4,
        },
      },
    });
    const text = lines.join('\n');
    assert.match(text, /Eventos esperando.*100/);
    assert.match(text, /ainda não estão no sistema: 50/);
    assert.match(text, /R\$\s?5\.886,80/);
    assert.match(text, /nada foi gravado, apagado ou confirmado/);
  });

  it('botão fica em Integrações, só admin, com hover e sem execução real', () => {
    const page = fs.readFileSync(path.join(root, 'pages/Integrations.tsx'), 'utf8');
    assert.match(page, /Simular recuperação Brendi/);
    assert.match(page, /canSimulateBrendiRecovery/);
    assert.match(page, /\/api\/admin\/brendi-recovery/);
    assert.match(page, /BRENDI_RECOVERY_SIMULATION_BODY/);
    assert.match(page, /title="Só conta quantos pedidos/);
    assert.doesNotMatch(page, /RECUPERAR_BRENDI_DEZEMBRO|dryRun:\s*false/);
  });
});
