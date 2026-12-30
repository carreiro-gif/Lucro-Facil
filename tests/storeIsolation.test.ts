import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReplicatedStoreData,
  filterBrendiOrdersForStore,
  replicatedSections,
  resolveStoreBrendiUuid,
} from '../utils/storeIsolation';
import { createDebouncedStoreSaveQueue } from '../context/AppContext';
import { sanitizeGlobalState } from '../utils/stateSanitizer';

const order = (id: string, merchantId?: string) => ({ id, merchantId }) as any;

test('isolamento: loja sem ligação Brendi enxerga zero pedidos', () => {
  const orders = [order('1', 'uuid-carreiro'), order('2', 'uuid-jk')];
  assert.deepEqual(filterBrendiOrdersForStore(orders, null), []);
});

test('isolamento: loja só enxerga pedidos do seu merchant', () => {
  const orders = [order('1', 'uuid-carreiro'), order('2', 'uuid-jk'), order('3')];
  assert.deepEqual(
    filterBrendiOrdersForStore(orders, 'uuid-jk').map((o: any) => o.id),
    ['2']
  );
});

test('resolução do UUID: ligação da loja manda; multi-loja sem ligação é null', () => {
  assert.equal(
    resolveStoreBrendiUuid({ storeInfo: { brendiStoreUuid: 'a' }, integrationStoreUuid: 'b', accountStoreCount: 3 }),
    'a'
  );
  assert.equal(
    resolveStoreBrendiUuid({ storeInfo: {}, integrationStoreUuid: 'b', accountStoreCount: 3 }),
    null
  );
  // Conta de loja única: integração pertence a ela, sem vazamento possível.
  assert.equal(
    resolveStoreBrendiUuid({ storeInfo: {}, integrationStoreUuid: 'b', accountStoreCount: 1 }),
    'b'
  );
});

test('replicação: cópia profunda, identidade e ligação do destino preservadas', () => {
  const source: any = {
    storeInfo: { id: '1', name: 'Carreiro', brendiStoreUuid: 'uuid-carreiro' },
    cfi: { cardVoucherPercent: 2.9 },
    expenses: [{ id: 'e1', value: 100 }],
  };
  const target: any = {
    storeInfo: { id: '2', name: 'JK' },
    cfi: { cardVoucherPercent: 34.13 },
    expenses: [],
  };
  const replicated = buildReplicatedStoreData(source, target, 'expenses');
  assert.deepEqual(replicated.expenses, source.expenses);
  assert.notEqual(replicated.expenses, source.expenses);
  (replicated.expenses as any)[0].value = 999;
  assert.equal(source.expenses[0].value, 100); // editar destino não vaza p/ origem
  assert.equal(replicated.storeInfo.name, 'JK');
  assert.equal(replicated.storeInfo.brendiStoreUuid, undefined);

  const all = buildReplicatedStoreData(source, target, 'all');
  assert.equal(all.storeInfo.name, 'JK');
  assert.deepEqual(replicatedSections('cfi'), ['cfi']);
  assert.throws(() => buildReplicatedStoreData(source, target, 'nada'));
});

test('fila: discardPendingAndWaitIdle descarta pendente e espera gravação em andamento', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const persisted: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const q = createDebouncedStoreSaveQueue<string>({
    debounceMs: 100,
    getActiveScope: () => ({ userId: 'u1', storeId: 'jk' }),
    persist: async ({ state }) => { await gate; persisted.push(state); },
  });
  const first = q.schedule({ userId: 'u1', storeId: 'jk', state: 'antigo-1' });
  t.mock.timers.tick(100);
  await Promise.resolve(); await Promise.resolve(); // pump iniciou, travado no gate
  const second = q.schedule({ userId: 'u1', storeId: 'jk', state: 'antigo-2' });

  let idle = false;
  const idlePromise = q.discardPendingAndWaitIdle('u1', 'jk').then(() => { idle = true; });
  await Promise.resolve();
  assert.equal(idle, false); // ainda há gravação em andamento
  assert.equal((await second).status, 'cancelled'); // pendente descartado

  release();
  await idlePromise;
  assert.equal(idle, true);
  assert.equal((await first).status, 'saved');
  assert.deepEqual(persisted, ['antigo-1']); // 'antigo-2' nunca gravou por cima
});

test('reload: sanitize preserva brendiStoreUuid (loja dona não zera)', () => {
  const reloaded = sanitizeGlobalState({
    storeInfo: { id: '1', name: 'Carreiro', brendiStoreUuid: ' uuid-carreiro ' },
  } as any);
  assert.equal(reloaded.storeInfo.brendiStoreUuid, 'uuid-carreiro');
  const linked = resolveStoreBrendiUuid({
    storeInfo: reloaded.storeInfo,
    integrationStoreUuid: 'uuid-carreiro',
    accountStoreCount: 3,
  });
  assert.deepEqual(
    filterBrendiOrdersForStore([order('1', 'UUID-CARREIRO'), order('2', 'uuid-jk')], linked).map((o: any) => o.id),
    ['1']
  );
  // Loja sem ligação continua zerada após reload.
  const jk = sanitizeGlobalState({ storeInfo: { id: '2', name: 'JK' } } as any);
  assert.equal(jk.storeInfo.brendiStoreUuid, undefined);
});
