import React, { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  User,
  sendPasswordResetEmail
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  collection,
  getDocs,
  serverTimestamp
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  evaluateSubscriptionStateDetailed,
  parseFlexibleSubscriptionDateMs,
  type SubscriptionEvaluationInput
} from '../utils/subscriptionDates';

export const DEFAULT_ADMIN_EMAIL = 'espacocarreiro@gmail.com';

export type ProfileLoadStatus = 'loading' | 'loaded' | 'missing' | 'error';

export interface UserProfile {
  userId: string;
  email: string;
  role: 'admin' | 'client';
  createdAt: string;
  defaultStoreName?: string;
  plan?: 'admin' | 'starter' | 'growth' | 'pro';
  status?: 'active' | 'trial' | 'expired' | 'cancelled';
  trialStart?: string;
  trialEnd?: string;
  planExpiry?: string;
  maxStores?: number;
  onboardingComplete?: boolean;
  serverCreatedAt?: any;
  paymentStatus?: string;
  graceUntil?: string;
  cancelAtPeriodEnd?: boolean;
  lastPaymentAt?: string;
  lastPaymentId?: string;
  paymentProvider?: string;
  billingCycle?: string;
}

export type SafeUserProfileUpdate = Pick<UserProfile, 'defaultStoreName' | 'onboardingComplete'>;

const ALLOWED_CLIENT_PROFILE_KEYS: ReadonlyArray<keyof SafeUserProfileUpdate> = [
  'defaultStoreName',
  'onboardingComplete'
];

export function filterSafeProfileUpdates(updates: Record<string, unknown>): SafeUserProfileUpdate {
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    throw new Error('Atualização de perfil inválida.');
  }

  const keys = Object.keys(updates);
  const disallowedKeys = keys.filter(
    (k) => !ALLOWED_CLIENT_PROFILE_KEYS.includes(k as keyof SafeUserProfileUpdate)
  );
  if (disallowedKeys.length > 0) {
    throw new Error(
      `Alteração não permitida pelo cliente para os campos: ${disallowedKeys.join(', ')}.`
    );
  }

  const safe: SafeUserProfileUpdate = {};
  if (typeof updates.defaultStoreName === 'string') {
    safe.defaultStoreName = updates.defaultStoreName.trim().slice(0, 120);
  }
  if (typeof updates.onboardingComplete === 'boolean') {
    safe.onboardingComplete = updates.onboardingComplete;
  }
  return safe;
}

export function computeEffectiveProfileState(
  raw: Partial<UserProfile> | SubscriptionEvaluationInput,
  nowMs: number = Date.now()
): {
  isAdmin: boolean;
  effectiveStatus: 'active' | 'trial' | 'expired' | 'cancelled';
  isAccessActive: boolean;
} {
  const detailed = evaluateSubscriptionStateDetailed(raw, nowMs);
  return {
    isAdmin: detailed.isAdmin,
    effectiveStatus: detailed.effectiveStatus,
    isAccessActive: detailed.isAccessActive
  };
}

export interface ProfileReadResult {
  profile: UserProfile | null;
  profileStatus: ProfileLoadStatus;
  profileError: string | null;
  hasMissingUserId: boolean;
}

/**
 * Resolve o estado do perfil após tentativa de leitura no Firestore sem jamais
 * liberar um trial artificial em caso de falha de rede/leitura para contas comuns.
 */
export function resolveProfileAfterReadFailure(params: {
  uid: string;
  email: string;
  errorMessage?: string;
}): ProfileReadResult {
  const normalizedEmail = (params.email || '').toLowerCase().trim();
  if (normalizedEmail === DEFAULT_ADMIN_EMAIL) {
    return {
      profile: {
        userId: params.uid,
        email: normalizedEmail,
        role: 'admin',
        plan: 'admin',
        status: 'active',
        trialStart: '',
        trialEnd: '',
        planExpiry: '',
        maxStores: 999,
        createdAt: new Date().toISOString()
      },
      profileStatus: 'loaded',
      profileError: null,
      hasMissingUserId: false
    };
  }

  return {
    profile: null,
    profileStatus: 'error',
    profileError:
      params.errorMessage ||
      'Não foi possível carregar os dados da sua conta devido a uma falha temporária de conexão ou leitura.',
    hasMissingUserId: false
  };
}

export function isLegacyMissingOrEmptyUserId(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

/**
 * Resolve o estado quando o documento /users/{uid} realmente não existe no Firestore
 * fora do fluxo explícito de cadastro (`signUp`). Nunca cria trial automático no login/retry.
 */
export function resolveProfileWhenMissing(params: {
  uid: string;
  email: string;
}): ProfileReadResult {
  const normalizedEmail = (params.email || '').toLowerCase().trim();
  if (normalizedEmail === DEFAULT_ADMIN_EMAIL) {
    return resolveProfileAfterReadFailure({
      uid: params.uid,
      email: normalizedEmail
    });
  }

  return {
    profile: null,
    profileStatus: 'missing',
    profileError:
      'O perfil da sua conta não foi encontrado no servidor. Por segurança, novos acessos de teste não são recriados automaticamente no login. Se você já é cliente ou precisa regularizar seu cadastro, entre em contato com o suporte administrativo.',
    hasMissingUserId: false
  };
}

function normalizeIsoOrPreserve(value: unknown): string {
  if (typeof value === 'string') return value;
  const ms = parseFlexibleSubscriptionDateMs(value);
  return Number.isNaN(ms) ? '' : new Date(ms).toISOString();
}

export function normalizeLoadedProfile(uid: string, emailFallback: string, data: any): UserProfile {
  const safeData = data && typeof data === 'object' ? data : {};
  const normalizedEmail = String(safeData.email || emailFallback || '').toLowerCase().trim();
  const isDefaultAdmin = normalizedEmail === DEFAULT_ADMIN_EMAIL;
  const computed = computeEffectiveProfileState({
    ...safeData,
    email: normalizedEmail
  });

  return {
    userId: typeof safeData.userId === 'string' && safeData.userId.trim() ? safeData.userId.trim() : uid,
    email: normalizedEmail,
    role: isDefaultAdmin ? 'admin' : (safeData.role || 'client'),
    createdAt: normalizeIsoOrPreserve(safeData.createdAt),
    plan: isDefaultAdmin ? 'admin' : (safeData.plan || 'starter'),
    status: computed.effectiveStatus,
    trialStart: normalizeIsoOrPreserve(safeData.trialStart),
    trialEnd: normalizeIsoOrPreserve(safeData.trialEnd),
    planExpiry: normalizeIsoOrPreserve(safeData.planExpiry),
    maxStores: isDefaultAdmin ? 999 : (safeData.maxStores !== undefined ? safeData.maxStores : 1),
    defaultStoreName: safeData.defaultStoreName,
    onboardingComplete: safeData.onboardingComplete !== undefined ? safeData.onboardingComplete : false,
    serverCreatedAt: safeData.serverCreatedAt,
    paymentStatus: safeData.paymentStatus,
    graceUntil: safeData.graceUntil ? normalizeIsoOrPreserve(safeData.graceUntil) : undefined,
    cancelAtPeriodEnd: safeData.cancelAtPeriodEnd,
    lastPaymentAt: safeData.lastPaymentAt ? normalizeIsoOrPreserve(safeData.lastPaymentAt) : undefined,
    lastPaymentId: safeData.lastPaymentId,
    paymentProvider: safeData.paymentProvider,
    billingCycle: safeData.billingCycle
  };
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  profileStatus: ProfileLoadStatus;
  profileError: string | null;
  loading: boolean;
  emulatedUser: { userId: string; email: string } | null;
  setEmulatedUser: (user: { userId: string; email: string } | null) => void;
  clients: UserProfile[];
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, storeName: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshClients: () => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
  retryProfileLoad: () => Promise<UserProfile | null>;
  checkAccess: (currentStoreCount: number) => boolean;
  updateProfile: (updates: SafeUserProfileUpdate) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileStatus, setProfileStatus] = useState<ProfileLoadStatus>('loading');
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [emulatedUser, setEmulatedUserState] = useState<{ userId: string; email: string } | null>(null);
  const [clients, setClients] = useState<UserProfile[]>([]);
  const legacyMissingUserIdUidRef = useRef<string | null>(null);
  const signUpInFlightRef = useRef<Promise<void> | null>(null);

  const setEmulatedUser = (emu: { userId: string; email: string } | null) => {
    setEmulatedUserState(emu);
    if (emu) {
      localStorage.setItem('lucro_facil_emulated_user_id', emu.userId);
      localStorage.setItem('lucro_facil_emulated_user_email', emu.email);
    } else {
      localStorage.removeItem('lucro_facil_emulated_user_id');
      localStorage.removeItem('lucro_facil_emulated_user_email');
    }
  };

  const refreshClients = async () => {
    if (!user) return;
    try {
      const q = collection(db, 'users');
      const snap = await getDocs(q);
      const list: UserProfile[] = [];
      snap.forEach(docSnap => {
        const d = docSnap.data();
        if (d.userId || d.email) {
          list.push(normalizeLoadedProfile(docSnap.id, d.email || '', d));
        }
      });
      list.sort((a, b) => a.email.localeCompare(b.email));
      setClients(list);
    } catch (e) {
      console.error('Error listing clients (only admins allowed):', e);
    }
  };

  const loadUserProfile = useCallback(async (firebaseUser: User, preferServer = false): Promise<UserProfile | null> => {
    const userDocRef = doc(db, 'users', firebaseUser.uid);
    const normalizedEmail = (firebaseUser.email || '').toLowerCase().trim();

    setProfileStatus('loading');
    setProfileError(null);

    try {
      const getDocWithTimeout = (ref: any, ms = 15000, forceServer = preferServer) => {
        return Promise.race([
          forceServer ? getDocFromServer(ref) : getDoc(ref),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Timeout')), ms))
        ]);
      };

      let userSnap = await getDocWithTimeout(userDocRef, 15000, preferServer) as any;

      if (!userSnap.exists() && !preferServer) {
        // Confirma no servidor para não confundir cache local desatualizado com documento ausente
        userSnap = await getDocWithTimeout(userDocRef, 15000, true) as any;
      }

      if (!userSnap.exists()) {
        legacyMissingUserIdUidRef.current = null;
        const missingResult = resolveProfileWhenMissing({
          uid: firebaseUser.uid,
          email: normalizedEmail
        });
        setProfile(missingResult.profile);
        setProfileStatus(missingResult.profileStatus);
        setProfileError(missingResult.profileError);
        return missingResult.profile;
      }

      const data = userSnap.data() || {};
      legacyMissingUserIdUidRef.current = isLegacyMissingOrEmptyUserId(data.userId)
        ? firebaseUser.uid
        : null;

      const loaded = normalizeLoadedProfile(firebaseUser.uid, normalizedEmail, data);
      setProfile(loaded);
      setProfileStatus('loaded');
      setProfileError(null);
      return loaded;
    } catch (err) {
      console.error('Error reading user profile doc:', err);
      legacyMissingUserIdUidRef.current = null;
      const fallback = resolveProfileAfterReadFailure({
        uid: firebaseUser.uid,
        email: normalizedEmail
      });
      setProfile(fallback.profile);
      setProfileStatus(fallback.profileStatus);
      setProfileError(fallback.profileError);
      return fallback.profile;
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    const currentUser = auth.currentUser;
    if (!currentUser) return null;

    const userDocRef = doc(db, 'users', currentUser.uid);
    const snap = await getDocFromServer(userDocRef);
    if (!snap.exists()) {
      legacyMissingUserIdUidRef.current = null;
      const missingResult = resolveProfileWhenMissing({
        uid: currentUser.uid,
        email: currentUser.email || ''
      });
      setProfile(missingResult.profile);
      setProfileStatus(missingResult.profileStatus);
      setProfileError(missingResult.profileError);
      return missingResult.profile;
    }

    const data = snap.data() || {};
    legacyMissingUserIdUidRef.current = isLegacyMissingOrEmptyUserId(data.userId)
      ? currentUser.uid
      : null;

    const loaded = normalizeLoadedProfile(currentUser.uid, currentUser.email || '', data);
    setProfile(loaded);
    setProfileStatus('loaded');
    setProfileError(null);
    return loaded;
  }, []);

  const retryProfileLoad = useCallback(async (): Promise<UserProfile | null> => {
    const currentUser = auth.currentUser;
    if (!currentUser) return null;
    setLoading(true);
    try {
      return await loadUserProfile(currentUser, true);
    } finally {
      setLoading(false);
    }
  }, [loadUserProfile]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setLoading(true);
      if (firebaseUser) {
        setUser(firebaseUser);
        if (signUpInFlightRef.current) {
          await signUpInFlightRef.current.catch(() => undefined);
        }
        await loadUserProfile(firebaseUser, false);
      } else {
        legacyMissingUserIdUidRef.current = null;
        setUser(null);
        setProfile(null);
        setProfileStatus('loaded');
        setProfileError(null);
        setEmulatedUser(null);
        setClients([]);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, [loadUserProfile]);

  useEffect(() => {
    if (profile && profile.role === 'admin') {
      refreshClients();

      const savedEmuId = localStorage.getItem('lucro_facil_emulated_user_id');
      const savedEmuEmail = localStorage.getItem('lucro_facil_emulated_user_email');
      if (savedEmuId && savedEmuEmail) {
        setEmulatedUserState({ userId: savedEmuId, email: savedEmuEmail });
      }
    }
  }, [profile]);

  const signIn = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (e: any) {
      throw new Error(e.message || 'Email ou senha incorretos.');
    }
  };

  const signUp = async (email: string, password: string, storeName: string) => {
    const signUpTask = (async () => {
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const normalizedEmail = email.toLowerCase().trim();
        const isDefaultAdmin = normalizedEmail === DEFAULT_ADMIN_EMAIL;

        const now = new Date();
        const trialStart = now.toISOString();
        const trialEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000).toISOString();

        const newProfile: UserProfile = {
          userId: userCredential.user.uid,
          email: normalizedEmail,
          role: isDefaultAdmin ? 'admin' : 'client',
          plan: isDefaultAdmin ? 'admin' : 'starter',
          status: isDefaultAdmin ? 'active' : 'trial',
          trialStart: isDefaultAdmin ? '' : trialStart,
          trialEnd: isDefaultAdmin ? '' : trialEnd,
          planExpiry: '',
          maxStores: isDefaultAdmin ? 999 : 1,
          createdAt: now.toISOString(),
          serverCreatedAt: serverTimestamp(),
          defaultStoreName: storeName.trim().slice(0, 120),
          onboardingComplete: isDefaultAdmin ? true : false
        };

        const userDocRef = doc(db, 'users', userCredential.user.uid);
        await setDoc(userDocRef, newProfile);
        legacyMissingUserIdUidRef.current = null;
        setProfile({
          ...newProfile,
          serverCreatedAt: now.toISOString()
        });
        setProfileStatus('loaded');
        setProfileError(null);
      } catch (e: any) {
        throw new Error(e.message || 'Erro ao cadastrar usuário.');
      }
    })();

    signUpInFlightRef.current = signUpTask.catch(() => undefined);
    try {
      await signUpTask;
    } finally {
      signUpInFlightRef.current = null;
    }
  };

  const signOut = async () => {
    try {
      await firebaseSignOut(auth);
    } catch (e: any) {
      throw new Error(e.message || 'Erro ao sair.');
    }
  };

  const resetPassword = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (e: any) {
      throw new Error(e.message || 'Erro ao enviar e-mail de recuperação.');
    }
  };

  const checkAccess = (currentStoreCount: number): boolean => {
    if (user?.email?.toLowerCase().trim() === DEFAULT_ADMIN_EMAIL) {
      return true;
    }
    if (profileStatus !== 'loaded' || !profile) {
      return false;
    }
    const computed = computeEffectiveProfileState(profile);
    if (computed.isAdmin) {
      return true;
    }
    if (!computed.isAccessActive) {
      return false;
    }
    const limit = profile.maxStores ?? 1;
    return currentStoreCount < limit;
  };

  const updateProfile = async (updates: SafeUserProfileUpdate) => {
    const safeUpdates = filterSafeProfileUpdates(updates as Record<string, unknown>);
    if (Object.keys(safeUpdates).length === 0) return;

    const targetId = emulatedUser ? emulatedUser.userId : (user ? user.uid : null);
    if (!targetId) return;

    const shouldBackfillUserId =
      !emulatedUser &&
      Boolean(user) &&
      targetId === user?.uid &&
      legacyMissingUserIdUidRef.current === user?.uid;

    try {
      const userDocRef = doc(db, 'users', targetId);
      await setDoc(
        userDocRef,
        {
          ...(shouldBackfillUserId ? { userId: targetId } : {}),
          ...safeUpdates,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );

      if (shouldBackfillUserId) {
        legacyMissingUserIdUidRef.current = null;
      }

      setProfile(prev => {
        if (!prev) return null;
        return {
          ...prev,
          ...safeUpdates
        };
      });

      if (profile?.role === 'admin') {
        await refreshClients();
      }
    } catch (e) {
      console.error('Failed to update profile:', e);
      throw e;
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      profile,
      profileStatus,
      profileError,
      loading,
      emulatedUser,
      setEmulatedUser,
      clients,
      signIn,
      signUp,
      signOut,
      resetPassword,
      refreshClients,
      refreshProfile,
      retryProfileLoad,
      checkAccess,
      updateProfile
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
