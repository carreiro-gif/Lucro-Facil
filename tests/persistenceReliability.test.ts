import test from 'node:test';
import assert from 'node:assert/strict';
import { createDebouncedStoreSaveQueue } from '../context/AppContext';

// Testes controlados da fila (sem Firestore real): persist é um dublê.
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

test('persistência confirmada resolve saved só após persist concluir', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const q = createDebouncedStoreSaveQueue<string>({
    debounceMs: 100,
    getActiveScope: () => ({ userId: 'u1', storeId: 's1' }),
    persist: async () => { await gate; },
  });
  let settled = false;
  const p = q.schedule({ userId: 'u1', storeId: 's1', state: 'v1' }).then((r) => { settled = true; return r; });
  t.mock.timers.tick(100);
  await flush();
  assert.equal(settled, false); // ainda gravando: sem confirmação
  release();
  assert.equal((await p).status, 'saved');
});

test('persistência rejeitada resolve failed e retentativa grava', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let attempts = 0;
  const saved: string[] = [];
  const q = createDebouncedStoreSaveQueue<string>({
    debounceMs: 100,
    getActiveScope: () => ({ userId: 'u1', storeId: 's1' }),
    persist: async ({ state }) => { attempts++; if (attempts === 1) throw new Error('rede'); saved.push(state); },
  });
  const p1 = q.schedule({ userId: 'u1', storeId: 's1', state: 'v1' });
  t.mock.timers.tick(100);
  assert.equal((await p1).status, 'failed');
  const p2 = q.schedule({ userId: 'u1', storeId: 's1', state: 'v1' });
  t.mock.timers.tick(100);
  assert.equal((await p2).status, 'saved');
  assert.deepEqual(saved, ['v1']);
});

test('coalescência no debounce: todas resolvem com o estado mais recente', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const saved: string[] = [];
  const q = createDebouncedStoreSaveQueue<string>({
    debounceMs: 100,
    getActiveScope: () => ({ userId: 'u1', storeId: 's1' }),
    persist: async ({ state }) => { saved.push(state); },
  });
  const p1 = q.schedule({ userId: 'u1', storeId: 's1', state: 'v1' });
  t.mock.timers.tick(50);
  const p2 = q.schedule({ userId: 'u1', storeId: 's1', state: 'v2' });
  t.mock.timers.tick(100);
  assert.equal((await p1).status, 'saved');
  assert.equal((await p2).status, 'saved');
  assert.deepEqual(saved, ['v2']);
});

test('atualização durante gravação serializa e não sobrescreve fora de ordem', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const saved: string[] = [];
  let releaseFirst!: () => void;
  const firstGate = new Promise<void>((r) => { releaseFirst = r; });
  let calls = 0;
  const q = createDebouncedStoreSaveQueue<string>({
    debounceMs: 100,
    getActiveScope: () => ({ userId: 'u1', storeId: 's1' }),
    persist: async ({ state }) => { calls++; if (calls === 1) await firstGate; saved.push(state); },
  });
  const p1 = q.schedule({ userId: 'u1', storeId: 's1', state: 'v1' });
  t.mock.timers.tick(100);
  await flush(); // v1 em andamento
  const p2 = q.schedule({ userId: 'u1', storeId: 's1', state: 'v2' });
  t.mock.timers.tick(100);
  await flush();
  assert.deepEqual(saved, []); // v2 espera v1 terminar
  releaseFirst();
  assert.equal((await p1).status, 'saved');
  assert.equal((await p2).status, 'saved');
  assert.deepEqual(saved, ['v1', 'v2']);
});

test('troca de escopo cancela pendente; gravação iniciada fica no escopo original', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let scope = { userId: 'u1', storeId: 's1' };
  const saved: Array<{ userId: string; storeId: string; state: string }> = [];
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  const q = createDebouncedStoreSaveQueue<string>({
    debounceMs: 100,
    getActiveScope: () => scope,
    persist: async (params) => { await gate; saved.push(params); },
  });
  const started = q.schedule({ userId: 'u1', storeId: 's1', state: 'iniciada' });
  t.mock.timers.tick(100);
  await flush(); // gravação iniciada
  const pending = q.schedule({ userId: 'u1', storeId: 's1', state: 'pendente' });
  scope = { userId: 'u2', storeId: 's2' };
  q.cancelOutsideScope('u2', 's2');
  assert.equal((await pending).status, 'cancelled');
  release();
  assert.equal((await started).status, 'saved');
  assert.deepEqual(saved, [{ userId: 'u1', storeId: 's1', state: 'iniciada' }]);
});

test('cancelAll resolve todas as promessas pendentes', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const q = createDebouncedStoreSaveQueue<string>({
    debounceMs: 100,
    getActiveScope: () => ({ userId: 'u1', storeId: 's1' }),
    persist: async () => {},
  });
  const p = q.schedule({ userId: 'u1', storeId: 's1', state: 'v1' });
  q.cancelAll();
  assert.equal((await p).status, 'cancelled');
  assert.equal(q.getPendingCount(), 0);
});
