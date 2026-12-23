import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  STORE_SAVE_DEBOUNCE_MS,
  createDebouncedStoreSaveQueue,
  isValidPersistenceScopeId,
  shouldEmitStatePersistence,
  PersistedStateSnapshot,
} from '../context/AppContext';
import { EMPTY_STATE } from '../constants';
import { GlobalState } from '../types';

const readFile = (relPath: string): string =>
  fs.readFileSync(path.join(process.cwd(), relPath), 'utf8');

const makeState = (name: string): GlobalState => ({
  ...EMPTY_STATE,
  storeInfo: {
    ...(EMPTY_STATE.storeInfo || { name: '' }),
    id: name,
    name,
  },
  ingredients: [
    {
      id: `ing_${name}`,
      name: `Ingrediente ${name}`,
      category: 'Carnes',
      purchasePrice: 10,
      purchaseUnit: 'kg',
      purchaseQuantity: 1,
      unit: 'g',
      correctionFactor: 1,
      stock: 0,
      minStock: 0,
      supplier: 'Fornecedor',
    } as any,
  ],
});

/**
 * Simula fielmente o ciclo de efeitos de persistência de AppProvider + App.tsx
 * com relógio controlado (timers falsos de node:test).
 */
const createPersistenceHarness = (initial: {
  userId: string | null;
  storeId: string | null;
  state: GlobalState;
}) => {
  let activeScope = { userId: initial.userId, storeId: initial.storeId };
  let persistedCalls: Array<{ userId: string; storeId: string; state: GlobalState; at: number }> = [];
  let onStateChangeCalls: Array<{ storeId?: string; state: GlobalState }> = [];
  let clock = 0;

  const queue = createDebouncedStoreSaveQueue<GlobalState>({
    debounceMs: STORE_SAVE_DEBOUNCE_MS,
    getActiveScope: () => activeScope,
    persist: async ({ userId, storeId, state }) => {
      persistedCalls.push({ userId, storeId, state, at: clock });
    },
  });

  const makeHandler = () => (nextState: GlobalState, sourceStoreId?: string) => {
    onStateChangeCalls.push({ storeId: sourceStoreId, state: nextState });
    const { userId: currentUserId, storeId: currentStoreId } = activeScope;
    if (!isValidPersistenceScopeId(currentUserId) || !isValidPersistenceScopeId(currentStoreId)) {
      return;
    }
    if (sourceStoreId !== undefined && sourceStoreId !== currentStoreId) {
      return;
    }
    queue.schedule({
      userId: currentUserId,
      storeId: currentStoreId,
      state: nextState,
    });
  };

  let onStateChangeRef: ((s: GlobalState, sourceStoreId?: string) => void) | undefined = makeHandler();
  let lastObserved: PersistedStateSnapshot<GlobalState> = {
    storeId: initial.storeId || '',
    state: initial.state,
  };

  const runPersistenceEffect = (storeId: string, state: GlobalState) => {
    if (!shouldEmitStatePersistence(lastObserved, storeId, state)) {
      if (isValidPersistenceScopeId(storeId) && lastObserved.storeId !== storeId) {
        lastObserved = { storeId, state };
      }
      return false;
    }
    lastObserved = { storeId, state };
    onStateChangeRef?.(state, storeId);
    return true;
  };

  const setActiveScope = (next: { userId: string | null; storeId: string | null }) => {
    activeScope = next;
    queue.cancelOutsideScope(next.userId, next.storeId);
  };

  const replaceOnStateChangeCallback = (
    cb: (s: GlobalState, sourceStoreId?: string) => void
  ) => {
    onStateChangeRef = cb;
  };

  const tick = async (t: any, ms: number) => {
    clock += ms;
    t.mock.timers.tick(ms);
    await Promise.resolve();
  };

  return {
    queue,
    runPersistenceEffect,
    setActiveScope,
    replaceOnStateChangeCallback,
    getPersistedCalls: () => persistedCalls,
    getOnStateChangeCalls: () => onStateChangeCalls,
    getActiveScope: () => activeScope,
    tick,
  };
};

test('Teste A — Montagem inicial: AppProvider e efeito de persistência não disparam gravação', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const initialState = makeState('store-a');
  const h = createPersistenceHarness({
    userId: 'user-1',
    storeId: 'store-a',
    state: initialState,
  });

  // 1. Efeito na montagem inicial (inclusive dupla montagem em StrictMode)
  assert.equal(h.runPersistenceEffect('store-a', initialState), false);
  assert.equal(h.runPersistenceEffect('store-a', initialState), false);
  assert.equal(h.getOnStateChangeCalls().length, 0);
  assert.equal(h.queue.getPendingCount(), 0);

  // 2. Avança além do debounce de 1.200 ms
  t.mock.timers.tick(STORE_SAVE_DEBOUNCE_MS + 500);
  assert.equal(h.getPersistedCalls().length, 0);

  // 3. Confirma no código real que AppProvider inicializa lastObservedStateRef com o state inicial
  //    e só aciona onStateChangeRef quando shouldEmitStatePersistence retorna true.
  const appContextSrc = readFile('context/AppContext.tsx');
  assert.ok(appContextSrc.includes('const lastObservedStateRef = useRef<PersistedStateSnapshot<GlobalState>>({'));
  assert.ok(appContextSrc.includes('if (!shouldEmitStatePersistence(lastObservedStateRef.current, storeId, state)) {'));
});

test('Teste B — Sincronização da rota (selectedStoreId null -> storeId) não gera gravação', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const initialState = makeState('store-a');
  const h = createPersistenceHarness({
    userId: 'user-1',
    storeId: null, // Estado inicial em /loja/store-a/dashboard antes do efeito de StoreRouteEntry
    state: initialState,
  });

  // Montagem inicial com selectedStoreId ainda nulo
  assert.equal(h.runPersistenceEffect('store-a', initialState), false);

  // StoreRouteEntry sincroniza selectedStoreId de null para 'store-a'
  h.setActiveScope({ userId: 'user-1', storeId: 'store-a' });
  // Mesmo que uma nova função onStateChange fosse passada após a sincronização:
  h.replaceOnStateChangeCallback((s, id) => {
    h.queue.schedule({ userId: 'user-1', storeId: id ?? 'store-a', state: s });
  });

  // Re-avaliação com o mesmo objeto de estado (sem edição operacional)
  assert.equal(h.runPersistenceEffect('store-a', initialState), false);
  assert.equal(h.queue.getPendingCount(), 0);

  await h.tick(t, STORE_SAVE_DEBOUNCE_MS + 1000);
  assert.equal(h.getPersistedCalls().length, 0);
  assert.equal(h.getOnStateChangeCalls().length, 0);
});

test('Teste C — Mudança de referência de onStateChange sem alterar state não gera gravação', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const initialState = makeState('store-a');
  let callsFromNewCallback = 0;

  const h = createPersistenceHarness({
    userId: 'user-1',
    storeId: 'store-a',
    state: initialState,
  });

  // Troca a referência de onStateChange múltiplas vezes mantendo exatamente o mesmo state
  for (let i = 0; i < 5; i++) {
    h.replaceOnStateChangeCallback(() => {
      callsFromNewCallback += 1;
    });
    assert.equal(h.runPersistenceEffect('store-a', initialState), false);
  }

  await h.tick(t, STORE_SAVE_DEBOUNCE_MS * 2);
  assert.equal(callsFromNewCallback, 0);
  assert.equal(h.getPersistedCalls().length, 0);

  // Ao ocorrer uma alteração real posterior, a referência MAIS RECENTE do callback deve ser usada
  let latestCallbackState: GlobalState | null = null;
  let latestCallbackStoreId: string | undefined;
  h.replaceOnStateChangeCallback((nextState, sourceStoreId) => {
    latestCallbackState = nextState;
    latestCallbackStoreId = sourceStoreId;
  });

  const editedState = makeState('store-a-editado');
  assert.equal(h.runPersistenceEffect('store-a', editedState), true);
  assert.equal(latestCallbackState, editedState);
  assert.equal(latestCallbackStoreId, 'store-a');
});

test('Teste D — Alteração legítima dispara gravação somente após debounce exato de 1.200 ms', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.equal(STORE_SAVE_DEBOUNCE_MS, 1200);

  const initialState = makeState('store-a');
  const edit1 = makeState('store-a-v1');
  const edit2 = makeState('store-a-v2');

  const h = createPersistenceHarness({
    userId: 'user-1',
    storeId: 'store-a',
    state: initialState,
  });

  // 1ª edição legítima
  assert.equal(h.runPersistenceEffect('store-a', edit1), true);
  assert.equal(h.queue.hasPending('user-1', 'store-a'), true);

  // Em 1.199 ms ainda não gravou
  await h.tick(t, 1199);
  assert.equal(h.getPersistedCalls().length, 0);

  // 2ª edição antes do vencimento reinicia o debounce (coalescência)
  assert.equal(h.runPersistenceEffect('store-a', edit2), true);
  await h.tick(t, 1199);
  assert.equal(h.getPersistedCalls().length, 0);

  // Ao completar 1.200 ms da 2ª edição, grava exatamente uma vez com o estado mais recente
  await h.tick(t, 1);
  assert.equal(h.getPersistedCalls().length, 1);
  assert.equal(h.getPersistedCalls()[0].userId, 'user-1');
  assert.equal(h.getPersistedCalls()[0].storeId, 'store-a');
  assert.equal(h.getPersistedCalls()[0].state, edit2);
});

test('Teste E — Troca de loja cancela gravação pendente e impede gravar dados da loja anterior na nova', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const storeAInitial = makeState('store-a');
  const storeAEdited = makeState('store-a-editada');
  const storeBInitial = makeState('store-b');

  const h = createPersistenceHarness({
    userId: 'user-1',
    storeId: 'store-a',
    state: storeAInitial,
  });

  // Edita loja A e agenda gravação
  assert.equal(h.runPersistenceEffect('store-a', storeAEdited), true);
  assert.equal(h.queue.hasPending('user-1', 'store-a'), true);

  // Avança apenas 500 ms e troca para a loja B
  await h.tick(t, 500);
  h.setActiveScope({ userId: 'user-1', storeId: 'store-b' });
  assert.equal(h.queue.hasPending('user-1', 'store-a'), false);
  assert.equal(h.queue.getPendingCount(), 0);

  // A troca de storeId no efeito de persistência também não deve disparar gravação
  assert.equal(h.runPersistenceEffect('store-b', storeBInitial), false);

  // Tenta emitir payload atrasado com sourceStoreId da loja antiga ('store-a') estando em 'store-b'
  const directGuardResult = await h.queue.schedule({
    userId: 'user-1',
    storeId: 'store-a',
    state: storeAEdited,
  });
  assert.equal(directGuardResult.status, 'cancelled');

  // Avança além do debounce: nada da loja A deve ser gravado em A nem em B
  await h.tick(t, STORE_SAVE_DEBOUNCE_MS + 1000);
  assert.equal(h.getPersistedCalls().length, 0);
});

test('Teste F — Troca de usuário cancela gravação pendente do usuário anterior e bloqueia gravação cruzada', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  const stateUser1 = makeState('store-1');
  const stateUser1Edited = makeState('store-1-user1-secret');

  const h = createPersistenceHarness({
    userId: 'user-1',
    storeId: 'store-1',
    state: stateUser1,
  });

  // Agenda gravação no contexto do usuário 1
  assert.equal(h.runPersistenceEffect('store-1', stateUser1Edited), true);
  assert.equal(h.queue.hasPending('user-1', 'store-1'), true);

  // Troca de usuário após 400 ms (logout / login de outro usuário / troca de emulação)
  await h.tick(t, 400);
  h.setActiveScope({ userId: 'user-2', storeId: 'store-1' });
  assert.equal(h.queue.hasPending('user-1', 'store-1'), false);
  assert.equal(h.queue.getPendingCount(), 0);

  // Rejeita tentativa de agendamento para user-1 enquanto user-2 está ativo
  assert.equal(
    (await h.queue.schedule({
      userId: 'user-1',
      storeId: 'store-1',
      state: stateUser1Edited,
    })).status,
    'cancelled'
  );

  // Rejeita identificadores nulos, vazios ou com '/'
  assert.equal(isValidPersistenceScopeId(null), false);
  assert.equal(isValidPersistenceScopeId(undefined), false);
  assert.equal(isValidPersistenceScopeId(''), false);
  assert.equal(isValidPersistenceScopeId('   '), false);
  assert.equal(isValidPersistenceScopeId('user/injected'), false);

  await h.tick(t, STORE_SAVE_DEBOUNCE_MS + 1000);
  assert.equal(h.getPersistedCalls().length, 0);
});

test('Teste G — Regressão: alterações legítimas persistem e fiação de App.tsx/AppContext.tsx mantém o fluxo seguro', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });

  // 1. Fluxo legítimo completo após entrar na loja e navegar entre módulos da mesma loja
  const initialA = makeState('store-a');
  const editedA = makeState('store-a-after-edit');
  const h = createPersistenceHarness({
    userId: 'user-1',
    storeId: 'store-a',
    state: initialA,
  });

  // Navegação dentro da mesma loja (storeId e userId não mudam) não cancela edição pendente
  assert.equal(h.runPersistenceEffect('store-a', editedA), true);
  await h.tick(t, 600);
  assert.equal(h.queue.hasPending('user-1', 'store-a'), true);
  await h.tick(t, 600);

  assert.equal(h.getPersistedCalls().length, 1);
  assert.equal(h.getPersistedCalls()[0].userId, 'user-1');
  assert.equal(h.getPersistedCalls()[0].storeId, 'store-a');
  assert.equal(h.getPersistedCalls()[0].state, editedA);

  // 2. Após trocar para loja B, alterações legítimas em B continuam salvando normalmente
  const initialB = makeState('store-b');
  const editedB = makeState('store-b-after-edit');
  h.setActiveScope({ userId: 'user-1', storeId: 'store-b' });
  assert.equal(h.runPersistenceEffect('store-b', initialB), false);
  assert.equal(h.runPersistenceEffect('store-b', editedB), true);
  await h.tick(t, STORE_SAVE_DEBOUNCE_MS);

  assert.equal(h.getPersistedCalls().length, 2);
  assert.equal(h.getPersistedCalls()[1].storeId, 'store-b');
  assert.equal(h.getPersistedCalls()[1].state, editedB);

  // 3. Contratos estruturais reais nos arquivos modificados
  const appContextSrc = readFile('context/AppContext.tsx');
  const appSrc = readFile('App.tsx');

  // AppContext não deve mais ter onStateChange nas dependências do efeito de persistência
  assert.equal(appContextSrc.includes('}, [state, onStateChange]);'), false);
  assert.ok(appContextSrc.includes('}, [state, storeId, userId]);'));
  assert.ok(appContextSrc.includes('onStateChangeRef.current = onStateChange;'));
  assert.ok(appContextSrc.includes('shouldEmitStatePersistence(lastObservedStateRef.current, storeId, state)'));
  assert.ok(appContextSrc.includes('onStateChangeRef.current?.(state, storeId);'));

  // App.tsx deve manter handleStateChange estável, validar sourceStoreId, cancelar fora do escopo e preservar doc structure
  assert.ok(appSrc.includes('const handleStateChange = useCallback((newState: GlobalState, sourceStoreId?: string) => {'));
  assert.ok(appSrc.includes('if (sourceStoreId !== undefined && sourceStoreId !== currentStoreId) {'));
  assert.ok(appSrc.includes('saveQueueRef.current?.cancelOutsideScope(activeUserId, selectedStoreId);'));
  assert.ok(appSrc.includes('saveQueueRef.current?.cancelAll();'));
  assert.ok(appSrc.includes('saveQueueRef.current?.cancelStore(activeUserId, id);'));
  assert.ok(appSrc.includes('debounceMs: STORE_SAVE_DEBOUNCE_MS'));
  assert.ok(appSrc.includes("const docRef = doc(db, 'users', userId, 'stores', storeId);"));
  assert.ok(appSrc.includes('}, []);'));
});
