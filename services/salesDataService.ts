import { 
  collection, 
  doc, 
  getDocs, 
  setDoc, 
  deleteDoc, 
  query, 
  where, 
  writeBatch 
} from 'firebase/firestore';
import { db } from '../firebase';
import { SalesDataRecord } from '../types';

/**
 * Service to manage the consolidated `sales_data` Firestore collection,
 * serving as the single source of truth for all sales regardless of origin.
 */

// Helper to remove undefined fields before Firestore operations
const cleanData = <T extends Record<string, any>>(obj: T): T => {
  const result: any = {};
  Object.keys(obj).forEach(key => {
    if (obj[key] !== undefined) {
      result[key] = obj[key];
    }
  });
  return result;
};

/**
 * Save a single sales record to the tenant-scoped `users/{userId}/sales_data` collection
 */
export const saveSalesDataRecord = async (record: SalesDataRecord, userId: string): Promise<void> => {
  if (!record.id || !userId) return;
  const payload = cleanData({
    ...record,
    userId,
    updatedAt: new Date().toISOString()
  });

  try {
    const userDocRef = doc(db, 'users', userId, 'sales_data', record.id);
    await setDoc(userDocRef, payload, { merge: true });
  } catch (err) {
    console.warn('[salesDataService] Warning saving to user sales_data:', err);
    throw err;
  }
};

/**
 * Save a batch of sales records to the tenant-scoped `users/{userId}/sales_data` collection
 * (batches of 400 to respect Firestore 500 limits)
 */
export const saveSalesDataBatch = async (records: SalesDataRecord[], userId: string): Promise<void> => {
  if (!records || records.length === 0 || !userId) return;

  const chunkSize = 400;
  for (let i = 0; i < records.length; i += chunkSize) {
    const chunk = records.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    chunk.forEach(record => {
      if (!record.id) return;
      const payload = cleanData({
        ...record,
        userId,
        updatedAt: new Date().toISOString()
      });

      const userRef = doc(db, 'users', userId, 'sales_data', record.id);
      batch.set(userRef, payload, { merge: true });
    });

    await batch.commit();
  }
};

/**
 * Retrieve all sales data for a specific reference month (e.g. '2026-09') scoped strictly to userId
 */
export const getSalesDataForMonth = async (userId: string, month: string): Promise<SalesDataRecord[]> => {
  const recordsMap = new Map<string, SalesDataRecord>();
  if (!userId || !month) return [];

  try {
    const userColRef = collection(db, 'users', userId, 'sales_data');
    const q = query(userColRef, where('month', '==', month));
    const snap = await getDocs(q);
    snap.forEach(docSnap => {
      recordsMap.set(docSnap.id, docSnap.data() as SalesDataRecord);
    });
  } catch (err) {
    console.warn('[salesDataService] Error querying user sales_data for month:', err);
  }

  // Legacy read-only fallback strictly filtered by userId
  if (recordsMap.size === 0) {
    try {
      const rootColRef = collection(db, 'sales_data');
      const q = query(rootColRef, where('month', '==', month), where('userId', '==', userId));
      const snap = await getDocs(q);
      snap.forEach(docSnap => {
        recordsMap.set(docSnap.id, docSnap.data() as SalesDataRecord);
      });
    } catch (err) {
      console.warn('[salesDataService] Fallback query on root sales_data:', err);
    }
  }

  return Array.from(recordsMap.values());
};

/**
 * Delete sales records for a specific month scoped strictly to userId
 */
export const deleteSalesDataByMonth = async (userId: string, month: string): Promise<number> => {
  let count = 0;
  if (!userId || !month) return count;

  try {
    const userColRef = collection(db, 'users', userId, 'sales_data');
    const q = query(userColRef, where('month', '==', month));
    const snap = await getDocs(q);

    const batch = writeBatch(db);
    let userBatchCount = 0;
    snap.forEach(d => {
      batch.delete(d.ref);
      userBatchCount++;
      count++;
    });

    if (userBatchCount > 0) {
      await batch.commit();
    }
  } catch (err) {
    console.error('[salesDataService] Error deleting user sales_data for month:', err);
  }

  // Clean up any legacy root documents owned by this user in a separate operation
  try {
    const rootColRef = collection(db, 'sales_data');
    const rootQ = query(rootColRef, where('month', '==', month), where('userId', '==', userId));
    const rootSnap = await getDocs(rootQ);
    for (const d of rootSnap.docs) {
      await deleteDoc(d.ref);
      count++;
    }
  } catch (err) {
    console.warn('[salesDataService] Warning deleting legacy root sales_data for month:', err);
  }

  return count;
};

/**
 * Complete purge of sales data and brendi orders scoped strictly to userId
 */
export const purgeAllSalesDataAndBrendiOrders = async (userId: string): Promise<{
  brendiCount: number;
  salesCount: number;
}> => {
  let brendiCount = 0;
  let salesCount = 0;
  if (!userId) return { brendiCount, salesCount };

  // 1. Purge user brendi_orders
  try {
    const brendiCol = collection(db, 'users', userId, 'brendi_orders');
    const snap = await getDocs(brendiCol);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
      brendiCount++;
    }
  } catch (e) {
    console.warn('Error deleting user brendi_orders:', e);
  }

  // 2. Purge legacy root brendi_orders owned by this userId
  try {
    const rootBrendiCol = collection(db, 'brendi_orders');
    const rootBrendiQ = query(rootBrendiCol, where('userId', '==', userId));
    const snap = await getDocs(rootBrendiQ);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
      brendiCount++;
    }
  } catch (e) {
    console.warn('Error deleting root brendi_orders:', e);
  }

  // 3. Purge user sales_data
  try {
    const salesCol = collection(db, 'users', userId, 'sales_data');
    const snap = await getDocs(salesCol);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
      salesCount++;
    }
  } catch (e) {
    console.warn('Error deleting user sales_data:', e);
  }

  // 4. Purge legacy root sales_data owned by this userId
  try {
    const rootSalesCol = collection(db, 'sales_data');
    const rootSalesQ = query(rootSalesCol, where('userId', '==', userId));
    const snap = await getDocs(rootSalesQ);
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
      salesCount++;
    }
  } catch (e) {
    console.warn('Error deleting root sales_data:', e);
  }

  // 5. Clean localStorage caching keys for sales and brendi
  try {
    localStorage.removeItem('lucro_facil_brendi_orders_v1');
    localStorage.removeItem('lucro_facil_be_monthly_orders_v1');
    localStorage.removeItem('brendi_cached_orders');
  } catch (e) {}

  return { brendiCount, salesCount };
};

/**
 * Alias to purge all sales data for user
 */
export const clearAllSalesData = async (userId: string): Promise<void> => {
  await purgeAllSalesDataAndBrendiOrders(userId);
};

/**
 * Remove cirurgicamente apenas os registros corrompidos da importação incorreta do Brendi
 * NUNCA remove pedidos reais da Brendi ou registros manuais legítimos.
 */
export const deleteCorruptedImportRecords = async (userId: string, targetMonth = '2026-09'): Promise<number> => {
  let count = 0;
  if (!userId) return count;

  const isCorruptedTitleOrItem = (data: any): boolean => {
    const rawStr = JSON.stringify(data).toLowerCase();
    return (
      rawStr.includes('metricas gerais') ||
      rawStr.includes('total de pedidos') ||
      rawStr.includes('vendas totais') ||
      rawStr.includes('investimento em cupons') ||
      rawStr.includes('investimento patrocinado') ||
      rawStr.includes('ticket medio') ||
      rawStr.includes('vendas diarias') ||
      rawStr.includes('vendas semanais') ||
      rawStr.includes('distribuicao por plataforma') ||
      rawStr.includes('cupons utilizados') ||
      (data.id && data.id.startsWith('planilha_') && (data.totalAmount > 20000 || data.totalAmount === 741556))
    );
  };

  try {
    const userColRef = collection(db, 'users', userId, 'sales_data');
    const q = query(userColRef, where('month', '==', targetMonth));
    const snap = await getDocs(q);

    const batch = writeBatch(db);
    let userBatchCount = 0;
    snap.forEach(d => {
      const data = d.data();
      if (isCorruptedTitleOrItem(data)) {
        batch.delete(d.ref);
        userBatchCount++;
        count++;
      }
    });

    if (userBatchCount > 0) {
      await batch.commit();
    }
  } catch (err) {
    console.error('[salesDataService] Error deleting corrupted user sales records:', err);
  }

  try {
    const rootColRef = collection(db, 'sales_data');
    const rootQ = query(rootColRef, where('month', '==', targetMonth), where('userId', '==', userId));
    const rootSnap = await getDocs(rootQ);
    for (const d of rootSnap.docs) {
      if (isCorruptedTitleOrItem(d.data())) {
        await deleteDoc(d.ref);
        count++;
      }
    }
  } catch (err) {
    console.warn('[salesDataService] Warning deleting corrupted legacy root sales records:', err);
  }

  return count;
};

