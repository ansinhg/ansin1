import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  User as FirebaseUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  collection,
  query,
  where,
  getDocs,
} from 'firebase/firestore';
import { auth, db, googleProvider } from '../firebase';
import { subscribeToAllUsers } from '../services/firestoreSync';
import { isNativeAppPlatform } from '../utils/nativeBackgroundGps';
import {
  NATIVE_AUTH_STATE_KEY,
  buildNativeBrowserAuthUrl,
  consumePendingNativeAuthUrl,
  openExternalBrowserForAuth,
  parseNativeAuthCallbackPayload,
  subscribeNativeAuthCallback,
} from '../utils/nativeAuthBridge';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'worker';
  workerNumber?: string;
  lastActiveAt?: number;
  createdAt?: number;
}

interface AuthContextType {
  user: FirebaseUser | null;
  userProfile: UserProfile;
  isAdmin: boolean;
  loading: boolean;
  isSigningIn: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  startNativeBrowserAuth: (mode?: 'shared' | 'dev') => Promise<void>;
  completeNativeAuthFromUrl: (rawInput: string, isManualPaste?: boolean) => Promise<boolean>;
  signOutUser: () => Promise<void>;
  updateWorkerProfile: (name: string, workerNumber: string) => Promise<void>;
  selectRegisteredWorker: (worker: UserProfile) => Promise<void>;
  registeredWorkers: UserProfile[];
  workerDisplayName: string;
}

const ADMIN_EMAIL = 'taizo.ansin.hg@gmail.com';
const STORAGE_KEYS = {
  WORKER_ID: 'chronolog_active_worker_id',
  WORKER_NAME: 'chronolog_local_worker_info',
  WORKER_NUMBER: 'chronolog_local_worker_number',
  WORKER_ROLE: 'chronolog_local_worker_role',
  USERS_CACHE: 'chronolog_cached_registered_users',
};

function isAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_EMAIL;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const message = err instanceof Error ? err.message : String(err || '');

  switch (code) {
    case 'auth/popup-blocked':
      return 'ポップアップ画面がブロックされました。ブラウザのポップアップ許可をオンにするか、標準ブラウザ（別タブ）で開いてログインしてください。';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Googleログイン画面が閉じられました。もう一度ログインボタンを押してください。';
    case 'auth/unauthorized-domain':
      return '現在のアクセス元ドメインはGoogle認証の許可対象外です。ネイティブアプリをご利用の場合は「ブラウザでGoogleログイン」をお使いください。';
    case 'auth/network-request-failed':
      return '通信エラーによりGoogleログインできませんでした。電波状況を確認して再試行してください。';
    case 'auth/invalid-credential':
    case 'auth/user-token-expired':
      return '認証情報の有効期限が切れているか無効です。もう一度ブラウザからログインをやり直してください。';
    case 'auth/web-storage-unsupported':
    case 'auth/operation-not-supported-in-this-environment':
      return 'このブラウザ環境では直接ポップアップ認証が制限されています。標準ブラウザ（Chrome等）で開いてログインしてください。';
    default:
      if (message.includes('disallowed_useragent')) {
        return 'アプリ内ブラウザ（WebView）からの直接Google認証はGoogle側の制限で拒否されます。「ブラウザでGoogleログイン」をご利用ください。';
      }
      return `Googleログインに失敗しました${code ? `（${code}）` : ''}。もう一度お試しください。`;
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const handledCallbackUrlsRef = useRef<Set<string>>(new Set());

  const [registeredWorkers, setRegisteredWorkers] = useState<UserProfile[]>(() => {
    try {
      const cached = localStorage.getItem(STORAGE_KEYS.USERS_CACHE);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  // 以前使用していたアカウント情報を引き出し使用する (Googleアカウントなしでも自動継続)
  // 例題・ダミー名前は勝手に作成しない
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const savedId = localStorage.getItem(STORAGE_KEYS.WORKER_ID);
      const savedName = localStorage.getItem(STORAGE_KEYS.WORKER_NAME);
      const savedNumber = localStorage.getItem(STORAGE_KEYS.WORKER_NUMBER);
      const savedRole = (localStorage.getItem(STORAGE_KEYS.WORKER_ROLE) as 'admin' | 'worker') || 'worker';

      // 過去の自動生成されたダミー値「作業員」は引き継がず空にする
      const cleanName = savedName && savedName.trim() !== '作業員' ? savedName.trim() : '';

      if (cleanName) {
        const id = savedId || `worker_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        if (!savedId) localStorage.setItem(STORAGE_KEYS.WORKER_ID, id);
        return {
          id,
          name: cleanName,
          workerNumber: savedNumber || '',
          role: savedRole,
          email: '',
          lastActiveAt: Date.now(),
          createdAt: Date.now(),
        };
      }
    } catch {}

    // 初回起動時: 例題やダミーデータは勝手に生成しない（未設定として開始）
    const initialId = `worker_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    return {
      id: initialId,
      name: '',
      workerNumber: '',
      role: 'worker',
      email: '',
      lastActiveAt: Date.now(),
      createdAt: Date.now(),
    };
  });

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  // Subscribe to all registered users from Firestore so workers can see registered accounts
  useEffect(() => {
    const unsub = subscribeToAllUsers((users) => {
      setRegisteredWorkers(users);
      // If current active worker matches one in Firestore, sync any updates (like employee number changed by admin)
      setUserProfile((curr) => {
        const match = users.find((u) => u.id === curr.id || (u.name === curr.name && u.workerNumber === curr.workerNumber));
        if (match) {
          const synced: UserProfile = {
            ...curr,
            id: match.id,
            name: match.name,
            workerNumber: match.workerNumber || curr.workerNumber,
            role: match.role || curr.role,
          };
          try {
            localStorage.setItem(STORAGE_KEYS.WORKER_ID, synced.id);
            localStorage.setItem(STORAGE_KEYS.WORKER_NAME, synced.name);
            localStorage.setItem(STORAGE_KEYS.WORKER_NUMBER, synced.workerNumber || '');
            localStorage.setItem(STORAGE_KEYS.WORKER_ROLE, synced.role);
          } catch {}
          return synced;
        }
        return curr;
      });
    });

    return () => unsub();
  }, []);

  // Googleアカウントでログインした際に、端末キャッシュを使用せずFirestoreから登録情報（氏名・社員番号）を直接引き継ぐ
  const syncGoogleUserProfileDirectly = useCallback(async (currentUser: FirebaseUser) => {
    let hasAdminDoc = false;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', currentUser.uid));
      hasAdminDoc = adminSnap.exists();
    } catch {
      // admins lookup is optional fallback alongside email check
    }

    const isTargetAdmin = isAdminEmail(currentUser.email) || hasAdminDoc;

    let resolvedProfile: UserProfile = {
      id: currentUser.uid,
      name: currentUser.displayName || '',
      email: currentUser.email || '',
      role: isTargetAdmin ? 'admin' : 'worker',
      workerNumber: '',
      lastActiveAt: Date.now(),
      createdAt: Date.now(),
    };

    try {
      const userDocRef = doc(db, 'users', currentUser.uid);
      const snap = await getDoc(userDocRef);

      if (snap.exists()) {
        const data = snap.data() as Partial<UserProfile>;
        resolvedProfile = {
          id: currentUser.uid,
          name: data.name || currentUser.displayName || '',
          email: currentUser.email || '',
          role: isTargetAdmin ? 'admin' : (data.role || 'worker'),
          workerNumber: data.workerNumber || '',
          lastActiveAt: Date.now(),
          createdAt: data.createdAt || Date.now(),
        };
        try {
          await setDoc(userDocRef, { lastActiveAt: Date.now() }, { merge: true });
        } catch (writeErr) {
          console.warn('Could not update lastActiveAt for Google user:', writeErr);
        }
      } else {
        // 管理者が事前にメールアドレスで登録していた場合、その氏名・社員番号を引き継ぐ
        let matchedByEmail: UserProfile | null = null;
        if (currentUser.email) {
          try {
            const q = query(collection(db, 'users'), where('email', '==', currentUser.email));
            const querySnap = await getDocs(q);
            if (!querySnap.empty) {
              const d = querySnap.docs[0].data() as UserProfile;
              matchedByEmail = { ...d, id: querySnap.docs[0].id };
            }
          } catch (e) {
            console.warn('Email lookup failed:', e);
          }
        }

        if (matchedByEmail) {
          resolvedProfile = {
            id: currentUser.uid,
            name: matchedByEmail.name || currentUser.displayName || '',
            email: currentUser.email || '',
            role: isTargetAdmin ? 'admin' : (matchedByEmail.role || 'worker'),
            workerNumber: matchedByEmail.workerNumber || '',
            lastActiveAt: Date.now(),
            createdAt: matchedByEmail.createdAt || Date.now(),
          };
        }

        try {
          await setDoc(userDocRef, resolvedProfile, { merge: true });
        } catch (writeErr) {
          console.warn('Could not write initial Google user profile:', writeErr);
        }
      }
    } catch (err) {
      console.error('Direct cloud sync failed for Google user:', err);
    }

    // キャッシュを介さずプロファイルを直ちにセット
    setUserProfile(resolvedProfile);

    // 最新のFirestore内容でlocalStorageを更新
    try {
      localStorage.setItem(STORAGE_KEYS.WORKER_ID, resolvedProfile.id);
      localStorage.setItem(STORAGE_KEYS.WORKER_NAME, resolvedProfile.name);
      localStorage.setItem(STORAGE_KEYS.WORKER_NUMBER, resolvedProfile.workerNumber || '');
      localStorage.setItem(STORAGE_KEYS.WORKER_ROLE, resolvedProfile.role);
    } catch {}
  }, []);

  // Track Firebase Auth state (Google Login if used)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        await syncGoogleUserProfileDirectly(currentUser);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [syncGoogleUserProfileDirectly]);

  const completeNativeAuthFromUrl = useCallback(
    async (rawInput: string, isManualPaste = false): Promise<boolean> => {
      const trimmed = (rawInput || '').trim();
      if (!trimmed) {
        if (isManualPaste) {
          setAuthError('連携リンクまたはトークンを貼り付けてください。');
        }
        return false;
      }

      if (!isManualPaste && handledCallbackUrlsRef.current.has(trimmed)) {
        return false;
      }

      const parsed = parseNativeAuthCallbackPayload(trimmed);
      if (!parsed) {
        if (isManualPaste) {
          setAuthError('連携リンクの形式が正しくありません。「jp.ahg.chronolog://auth#...」のURL全体を貼り付けてください。');
        }
        return false;
      }

      if (parsed.error) {
        handledCallbackUrlsRef.current.add(trimmed);
        setAuthError(parsed.error);
        return false;
      }

      try {
        const expectedState = localStorage.getItem(NATIVE_AUTH_STATE_KEY);
        if (!isManualPaste && expectedState && parsed.state && parsed.state !== expectedState) {
          setAuthError('認証セッションが一致しませんでした。もう一度「ブラウザでGoogleログイン」を実行してください。');
          return false;
        }
      } catch {
        // ignore storage read error
      }

      if (!parsed.idToken && !parsed.accessToken) {
        setAuthError('Google認証トークンが含まれていません。もう一度ブラウザでログインを完了してください。');
        return false;
      }

      handledCallbackUrlsRef.current.add(trimmed);
      setIsSigningIn(true);
      setAuthError(null);

      try {
        const credential = GoogleAuthProvider.credential(
          parsed.idToken || undefined,
          parsed.accessToken || undefined
        );
        const res = await signInWithCredential(auth, credential);
        if (res.user) {
          setUser(res.user);
          await syncGoogleUserProfileDirectly(res.user);
        }
        try {
          localStorage.removeItem(NATIVE_AUTH_STATE_KEY);
        } catch {}
        return true;
      } catch (err) {
        console.error('Native credential sign-in failed:', err);
        handledCallbackUrlsRef.current.delete(trimmed);
        setAuthError(mapFirebaseAuthError(err));
        return false;
      } finally {
        setIsSigningIn(false);
      }
    },
    [syncGoogleUserProfileDirectly]
  );

  // Native App: receive deep-link callback returned from external Chrome/Safari browser
  useEffect(() => {
    if (!isNativeAppPlatform()) return;

    const checkPending = async () => {
      const pendingUrl = await consumePendingNativeAuthUrl();
      if (pendingUrl) {
        await completeNativeAuthFromUrl(pendingUrl, false);
      }
    };

    void checkPending();

    let unsubscribeNative: (() => void) | null = null;
    void subscribeNativeAuthCallback((url) => {
      void completeNativeAuthFromUrl(url, false);
    }).then((unsub) => {
      unsubscribeNative = unsub;
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void checkPending();
      }
    };
    const handleFocus = () => {
      void checkPending();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      if (unsubscribeNative) unsubscribeNative();
    };
  }, [completeNativeAuthFromUrl]);

  const startNativeBrowserAuth = useCallback(async (mode: 'shared' | 'dev' = 'shared') => {
    setAuthError(null);
    try {
      const { url } = buildNativeBrowserAuthUrl(mode);
      await openExternalBrowserForAuth(url);
    } catch (err) {
      console.error('Failed to launch external browser for auth:', err);
      setAuthError('外部ブラウザを開けませんでした。端末のブラウザ設定をご確認いただくか、別のURLをお試しください。');
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);

    // Capacitor ネイティブアプリ内(WebView)ではGoogle OAuthがブロックされるため、標準ブラウザへ引き継ぐ
    if (isNativeAppPlatform()) {
      await startNativeBrowserAuth('shared');
      return;
    }

    setIsSigningIn(true);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (res.user) {
        setUser(res.user);
        await syncGoogleUserProfileDirectly(res.user);
      }
    } catch (err) {
      console.error('Google Sign in failed:', err);
      setAuthError(mapFirebaseAuthError(err));
    } finally {
      setIsSigningIn(false);
    }
  }, [startNativeBrowserAuth, syncGoogleUserProfileDirectly]);

  const signOutUser = async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      setUser(null);
      // 利用者情報の引き継ぎをリセットし、別ユーザーとの混在を防止
      const newId = `worker_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const cleanProfile: UserProfile = {
        id: newId,
        name: '',
        workerNumber: '',
        role: 'worker',
        email: '',
        lastActiveAt: Date.now(),
        createdAt: Date.now(),
      };
      setUserProfile(cleanProfile);
      try {
        localStorage.removeItem(STORAGE_KEYS.WORKER_ID);
        localStorage.removeItem(STORAGE_KEYS.WORKER_NAME);
        localStorage.removeItem(STORAGE_KEYS.WORKER_NUMBER);
        localStorage.removeItem(STORAGE_KEYS.WORKER_ROLE);
      } catch {}
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  // Switch to a registered worker profile (以前使用したアカウントまたは管理者登録作業員を選択)
  const selectRegisteredWorker = async (worker: UserProfile) => {
    const updated: UserProfile = {
      ...worker,
      lastActiveAt: Date.now(),
    };
    setUserProfile(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.WORKER_ID, updated.id);
      localStorage.setItem(STORAGE_KEYS.WORKER_NAME, updated.name);
      localStorage.setItem(STORAGE_KEYS.WORKER_NUMBER, updated.workerNumber || '');
      localStorage.setItem(STORAGE_KEYS.WORKER_ROLE, updated.role || 'worker');
    } catch {}

    // Update lastActiveAt in Firestore
    try {
      const userDocRef = doc(db, 'users', updated.id);
      await setDoc(userDocRef, { lastActiveAt: Date.now() }, { merge: true });
    } catch (e) {
      console.warn('Could not sync lastActiveAt to Firestore:', e);
    }
  };

  // Update current worker profile (名前・社員番号の登録変更)
  const updateWorkerProfile = async (name: string, workerNumber: string) => {
    const updated: UserProfile = {
      ...userProfile,
      name: name.trim(),
      workerNumber: workerNumber.trim(),
      lastActiveAt: Date.now(),
    };
    setUserProfile(updated);
    try {
      localStorage.setItem(STORAGE_KEYS.WORKER_ID, updated.id);
      localStorage.setItem(STORAGE_KEYS.WORKER_NAME, updated.name);
      localStorage.setItem(STORAGE_KEYS.WORKER_NUMBER, updated.workerNumber || '');
      localStorage.setItem(STORAGE_KEYS.WORKER_ROLE, updated.role || 'worker');
    } catch {}

    // Persist to Firestore users collection
    try {
      const userDocRef = doc(db, 'users', updated.id);
      await setDoc(userDocRef, updated, { merge: true });
    } catch (err) {
      console.warn('Could not update profile to Firestore:', err);
    }
  };

  // 管理者権限: 管理者アカウントでのGoogleログインを必須とする
  const isAdmin = Boolean(
    user && (isAdminEmail(user.email) || userProfile?.role === 'admin')
  );

  const workerDisplayName = userProfile?.name || user?.displayName || '';

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        isAdmin,
        loading,
        isSigningIn,
        authError,
        clearAuthError,
        signInWithGoogle,
        startNativeBrowserAuth,
        completeNativeAuthFromUrl,
        signOutUser,
        updateWorkerProfile,
        selectRegisteredWorker,
        registeredWorkers,
        workerDisplayName,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
