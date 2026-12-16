/**
 * Utilitário seguro e idempotente para migração de dados legados das coleções raiz
 * (`/brendi_orders` e `/sales_data`) para as subcoleções isoladas por tenant
 * (`/users/{userId}/brendi_orders` e `/users/{userId}/sales_data`).
 *
 * IMPORTANTE:
 * - Por padrão executa em modo `dryRun: true` (somente leitura e relatório).
 * - Exige `--apply` explícito via CLI para gravar no Firestore.
 * - Valida explicitamente a existência de `/users/{userId}` antes de considerar migrável.
 * - Nunca infere dono por `merchantId` ou outro campo secundário.
 * - Nunca remove documentos da coleção raiz automaticamente.
 * - Verifica duplicidade no destino para garantir idempotência e retomada segura.
 */

export interface MigrationDocSnapshot {
  id: string;
  data: () => Record<string, any> | undefined;
}

export interface MigrationExistingSnapshot {
  exists: boolean | (() => boolean);
  data?: () => Record<string, any> | undefined;
}

export interface MigrationDocRef {
  get?: () => Promise<MigrationExistingSnapshot>;
  set: (data: Record<string, any>, options?: { merge?: boolean }) => Promise<any>;
}

export interface MigrationUserDocRef {
  get: () => Promise<MigrationExistingSnapshot>;
  collection: (sub: string) => {
    doc: (docId: string) => MigrationDocRef;
  };
}

export interface MigrationFirestoreLike {
  collection: (name: string) => {
    get: () => Promise<{ docs: MigrationDocSnapshot[] }>;
    doc: (id: string) => MigrationUserDocRef;
  };
}

export interface LegacyMigrationOptions {
  dryRun?: boolean;
  collections?: Array<'brendi_orders' | 'sales_data'>;
  onLog?: (message: string) => void;
}

export interface OrphanedLegacyRecord {
  collection: 'brendi_orders' | 'sales_data';
  docId: string;
  userId?: string;
  reason: string;
}

export interface LegacyMigrationSummary {
  dryRun: boolean;
  scanned: Record<'brendi_orders' | 'sales_data', number>;
  migrated: Record<'brendi_orders' | 'sales_data', number>;
  alreadyInTarget: Record<'brendi_orders' | 'sales_data', number>;
  skippedOrphaned: number;
  orphanedRecords: OrphanedLegacyRecord[];
}

const VALID_UID_REGEX = /^[A-Za-z0-9_-]{6,128}$/;

export function isValidLegacyUserId(value: unknown): value is string {
  return typeof value === 'string' && VALID_UID_REGEX.test(value.trim());
}

function readSnapExists(snap: MigrationExistingSnapshot | null | undefined): boolean {
  if (!snap) return false;
  return typeof snap.exists === 'function' ? Boolean(snap.exists()) : Boolean(snap.exists);
}

export async function runLegacyTenantMigration(
  db: MigrationFirestoreLike,
  options: LegacyMigrationOptions = {}
): Promise<LegacyMigrationSummary> {
  const dryRun = options.dryRun !== false; // default true
  const collectionsToScan = options.collections ?? ['brendi_orders', 'sales_data'];
  const log = options.onLog ?? ((msg: string) => console.info(msg));

  const summary: LegacyMigrationSummary = {
    dryRun,
    scanned: { brendi_orders: 0, sales_data: 0 },
    migrated: { brendi_orders: 0, sales_data: 0 },
    alreadyInTarget: { brendi_orders: 0, sales_data: 0 },
    skippedOrphaned: 0,
    orphanedRecords: []
  };

  const userExistsCache = new Map<string, boolean>();
  const usersCollection = db.collection('users');

  async function doesUserExist(uid: string): Promise<boolean> {
    if (userExistsCache.has(uid)) {
      return userExistsCache.get(uid)!;
    }
    const userDocRef = usersCollection.doc(uid);
    if (!userDocRef || typeof userDocRef.get !== 'function') {
      throw new Error(`USER_LOOKUP_UNSUPPORTED:${uid}`);
    }
    const userSnap = await userDocRef.get();
    const exists = readSnapExists(userSnap);
    userExistsCache.set(uid, exists);
    return exists;
  }

  for (const colName of collectionsToScan) {
    const rootSnap = await db.collection(colName).get();
    for (const docSnap of rootSnap.docs) {
      summary.scanned[colName]++;
      const data = docSnap.data() || {};
      const rawUserId = data.userId;

      if (!isValidLegacyUserId(rawUserId)) {
        const reason = rawUserId ? 'userId inválido' : 'userId ausente';
        summary.skippedOrphaned++;
        summary.orphanedRecords.push({
          collection: colName,
          docId: docSnap.id,
          reason
        });
        log(`[migrateLegacyTenantData] Ignorado (${reason}): ${colName}/${docSnap.id}`);
        continue;
      }

      const targetUserId = rawUserId.trim();
      const ownerExists = await doesUserExist(targetUserId);
      if (!ownerExists) {
        summary.skippedOrphaned++;
        summary.orphanedRecords.push({
          collection: colName,
          docId: docSnap.id,
          userId: targetUserId,
          reason: 'usuário inexistente em /users'
        });
        log(
          `[migrateLegacyTenantData] Ignorado (órfão — /users/${targetUserId} inexistente): ${colName}/${docSnap.id}`
        );
        continue;
      }

      const targetRef = usersCollection
        .doc(targetUserId)
        .collection(colName)
        .doc(docSnap.id);

      if (typeof targetRef.get === 'function') {
        const existingTargetSnap = await targetRef.get();
        if (readSnapExists(existingTargetSnap)) {
          summary.alreadyInTarget[colName]++;
          log(
            `[migrateLegacyTenantData] Já existente no destino (idempotente): users/${targetUserId}/${colName}/${docSnap.id}`
          );
          continue;
        }
      }

      if (!dryRun) {
        await targetRef.set(
          {
            ...data,
            userId: targetUserId,
            migratedFromLegacyRootAt: new Date().toISOString()
          },
          { merge: true }
        );
      }

      summary.migrated[colName]++;
    }
  }

  return summary;
}

// Execução manual explícita via CLI apenas quando executado diretamente; grava somente com --apply
const isDirectCliExecution =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.includes('migrateLegacyTenantData');

if (isDirectCliExecution) {
  (async () => {
    const applyChanges = process.argv.includes('--apply');
    const { getAdminDb } = await import('../api/firebaseAdmin');
    const adminDb = getAdminDb();
    const result = await runLegacyTenantMigration(adminDb as unknown as MigrationFirestoreLike, {
      dryRun: !applyChanges
    });
    console.log(JSON.stringify(result, null, 2));
  })().catch((err) => {
    console.error('[migrateLegacyTenantData] Erro na execução:', err);
    process.exit(1);
  });
}
