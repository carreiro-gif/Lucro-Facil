import test from 'node:test';
import assert from 'node:assert/strict';
import { createDebouncedStoreSaveQueue, createPersistenceConfirmationRegistry, snapshotContainsImportIds } from '../context/AppContext';

type S = { expenses: Array<{ importId?: string; description: string }> };
const wait = (ms:number)=>new Promise(r=>setTimeout(r,ms));
function harness(failFirst=false){
  const persisted: S[] = []; let calls=0;
  const queue = createDebouncedStoreSaveQueue<S>({ debounceMs: 5,
    getActiveScope: () => ({ userId:'u1', storeId:'loja1' }),
    persist: async ({state}) => { calls++; if (failFirst && calls===1) throw new Error('rede'); persisted.push(state); } });
  const registry = createPersistenceConfirmationRegistry({ timeoutMs: 80 });
  const emit = (state:S, storeId='loja1') => { const r = queue.schedule({userId:'u1',storeId,state}); registry.onEmission('u1', storeId, state, r); return r; };
  return { persisted, queue, registry, emit };
}
test('saved só quando snapshot persistido contém os importIds pedidos', async () => {
  const h=harness(); const c=h.registry.begin('u1','loja1',['imp-a','imp-b']);
  h.emit({expenses:[{importId:'imp-a',description:'A'}]}); // parcial/não relacionada completa
  await wait(20); assert.equal(h.registry.getPendingCount(),1);
  h.emit({expenses:[{importId:'imp-a',description:'A'},{importId:'imp-b',description:'B'}]});
  const r=await c.promise; assert.equal(r.status,'saved');
  assert.ok(snapshotContainsImportIds(h.persisted[h.persisted.length-1],['imp-a','imp-b']));
});
test('emissão não relacionada não confirma', async () => {
  const h=harness(); const c=h.registry.begin('u1','loja1',['imp-x']);
  h.emit({expenses:[{description:'manual'}]}); await wait(20);
  assert.equal(h.registry.getPendingCount(),1); c.cancel(); assert.equal((await c.promise).status,'cancelled');
});
test('sem emissão correspondente, promessa resolve cancelada, nunca pendente', async () => {
  const h=harness(); const c=h.registry.begin('u1','loja1',['imp-nunca']);
  const r=await c.promise; assert.equal(r.status,'cancelled');
});
test('falha resolve failed e retentativa com mesmo importId não duplica', async () => {
  const h=harness(true); const state:S={expenses:[{importId:'imp-a',description:'A'}]};
  const c1=h.registry.begin('u1','loja1',['imp-a']); h.emit(state);
  assert.equal((await c1.promise).status,'failed');
  const c2=h.registry.begin('u1','loja1',['imp-a']); h.emit(state); // mesmo estado, sem readicionar
  assert.equal((await c2.promise).status,'saved');
  assert.equal(h.persisted[h.persisted.length-1].expenses.filter(e=>e.importId==='imp-a').length,1);
});
test('troca de loja cancela confirmação pendente', async () => {
  const h=harness(); const c=h.registry.begin('u1','loja1',['imp-a']);
  h.registry.cancelOutsideStore('u1','loja2'); assert.equal((await c.promise).status,'cancelled');
});

test('usuário B com mesmo storeId não confirma importação de A; troca cancela A', async () => {
  const h=harness(); const state:S={expenses:[{importId:'imp-a',description:'A'}]};
  const cA=h.registry.begin('uA','loja1',['imp-a']);
  // B grava snapshot com mesmo importId/loja: não pode liberar A
  const rB=Promise.resolve({status:'saved',userId:'uB',storeId:'loja1'} as const);
  h.registry.onEmission('uB','loja1',state,rB); await wait(20);
  assert.equal(h.registry.getPendingCount(),1);
  // troca de usuário cancela aguardador de A
  h.registry.cancelOutsideStore('uB','loja1');
  const r=await cA.promise; assert.equal(r.status,'cancelled'); assert.equal(r.userId,'uA');
});
test('gravação correta do próprio usuário confirma; troca de loja cancela', async () => {
  const h=harness(); const state:S={expenses:[{importId:'imp-a',description:'A'}]};
  const c=h.registry.begin('uA','loja1',['imp-a']);
  const rA=Promise.resolve({status:'saved',userId:'uA',storeId:'loja1'} as const);
  h.registry.onEmission('uA','loja1',state,rA);
  assert.equal((await c.promise).status,'saved');
  const c2=h.registry.begin('uA','loja1',['imp-a']);
  h.registry.cancelOutsideStore('uA','loja2');
  assert.equal((await c2.promise).status,'cancelled');
});
