import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  reload,
  updatePassword,
  updateProfile,
  reauthenticateWithCredential,
  EmailAuthProvider,
  User
} from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  collection,
  getDocs,
  getDoc,
  getDocFromServer,
  setDoc,
  doc,
  onSnapshot,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  orderBy,
  limit
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  Vehicle,
  Booking,
  AppNotification,
  UserProfile,
  AppRole,
  EmailNotificationLog,
  EmailSettings,
  StaffRoleDoc,
  StaffCacheItem
} from '../types';
import { INITIAL_VEHICLES, INITIAL_BOOKINGS } from '../mockData';

// Initialize Primary Firebase App & Services
const app = getApps().find((a) => a.name === '[DEFAULT]') || initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Initialize Firestore with IndexedDB persistent multi-tab cache (fallback to memory cache in restricted contexts)
export const db = (() => {
  try {
    return initializeFirestore(
      app,
      {
        ignoreUndefinedProperties: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch (err) {
    console.warn('Persistent Firestore cache unavailable, falling back to memory cache:', err);
    return initializeFirestore(
      app,
      {
        ignoreUndefinedProperties: true,
        localCache: memoryLocalCache(),
      },
      firebaseConfig.firestoreDatabaseId
    );
  }
})();

export const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'operasional.scb@gmail.com';
const SECONDARY_PROVISIONER_APP_NAME = 'scb-staff-provisioner';
const STAFF_CACHE_STORAGE_KEY = 'scb_staff_directory_cache_v1';
const PENDING_SIGNUP_PREFIX = 'scb_pending_signup_';
const META_SYNC_STORAGE_PREFIX = 'scb_meta_synced_v1_';
const LEGACY_ROLES_SYNCED_KEY = 'scb_synced_staff_emails_v1';
const EMAIL_CONFIG_CACHE_KEY = 'scb_email_config_cache_v1';
const EMAIL_CONFIG_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CONN_CHECK_SESSION_KEY = 'scb_firestore_conn_checked';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo?: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isFirestoreQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string })?.code || '';
  return code === 'resource-exhausted' || msg.toLowerCase().includes('quota exceeded');
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const currentUser = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo: currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Non-blocking startup connection check (once per browser session to save server reads)
async function testConnection() {
  try {
    if (typeof window !== 'undefined' && sessionStorage.getItem(CONN_CHECK_SESSION_KEY) === 'true') {
      return;
    }
    await getDocFromServer(doc(db, 'test', 'connection'));
    if (typeof window !== 'undefined') {
      sessionStorage.setItem(CONN_CHECK_SESSION_KEY, 'true');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: the client is offline.');
    }
  }
}
void testConnection();

// ------------------- Key, Password & Staff Cache Helpers -------------------

export function toEmailKey(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
}

export function generateSecureTempPassword(length = 16): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%&*_-';
  const allChars = upper + lower + digits + symbols;

  const array = new Uint32Array(length);
  crypto.getRandomValues(array);

  const chars: string[] = [
    upper[array[0] % upper.length],
    lower[array[1] % lower.length],
    digits[array[2] % digits.length],
    symbols[array[3] % symbols.length],
  ];

  for (let i = 4; i < length; i++) {
    chars.push(allChars[array[i] % allChars.length]);
  }

  // Fisher-Yates shuffle using CSPRNG values
  const shuffleBytes = new Uint32Array(chars.length);
  crypto.getRandomValues(shuffleBytes);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function getCachedStaffDirectory(): StaffCacheItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STAFF_CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function updateCachedStaffDirectory(users: UserProfile[]): void {
  if (typeof window === 'undefined') return;
  try {
    const cacheItems: StaffCacheItem[] = users
      .filter((u) => Boolean(u.email))
      .map((u) => {
        const cleanEmail = u.email.trim().toLowerCase();
        const username = cleanEmail.split('@')[0] || cleanEmail;
        return {
          email: cleanEmail,
          username,
          nama: u.nama,
        };
      });
    localStorage.setItem(STAFF_CACHE_STORAGE_KEY, JSON.stringify(cacheItems));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveLoginIdentifier(identifier: string): { email: string | null; matchedFromCache: boolean } {
  const cleaned = identifier.trim().toLowerCase();
  if (!cleaned) return { email: null, matchedFromCache: false };
  if (cleaned.includes('@')) {
    return { email: cleaned, matchedFromCache: false };
  }

  const cached = getCachedStaffDirectory();
  const exactUsernameMatch = cached.find((item) => item.username === cleaned);
  if (exactUsernameMatch) {
    return { email: exactUsernameMatch.email, matchedFromCache: true };
  }

  const nameMatch = cached.find((item) => item.nama.toLowerCase() === cleaned);
  if (nameMatch) {
    return { email: nameMatch.email, matchedFromCache: true };
  }

  return { email: null, matchedFromCache: false };
}

export function savePendingSelfSignupMetadata(uid: string, payload: { email: string; nama: string; jabatan: string }): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${PENDING_SIGNUP_PREFIX}${uid}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function getPendingSelfSignupMetadata(uid: string): { email: string; nama: string; jabatan: string } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${PENDING_SIGNUP_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearPendingSelfSignupMetadata(uid: string): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(`${PENDING_SIGNUP_PREFIX}${uid}`);
}

export function clearAuthLocalCache(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('scb_active_user');
  localStorage.removeItem('scb_role');
  localStorage.removeItem(STAFF_CACHE_STORAGE_KEY);
}

// ------------------- Firebase Auth Actions -------------------

export function subscribeAuthState(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function loginWithEmailPassword(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
}

export async function registerWithEmailPassword(email: string, password: string, nama: string) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  if (nama.trim()) {
    await updateProfile(cred.user, { displayName: nama.trim() }).catch(console.error);
  }
  return cred;
}

export async function sendVerificationEmailToUser(user: User) {
  return sendEmailVerification(user);
}

const inflightTokenRefreshes = new Map<string, Promise<boolean>>();

export function reloadAndRefreshUserToken(user: User): Promise<boolean> {
  const existing = inflightTokenRefreshes.get(user.uid);
  if (existing) {
    return existing;
  }

  const run = (async () => {
    if (user.emailVerified) {
      return true;
    }
    await reload(user);
    if (user.emailVerified) {
      await user.getIdToken(true);
      return true;
    }
    return false;
  })().finally(() => {
    inflightTokenRefreshes.delete(user.uid);
  });

  inflightTokenRefreshes.set(user.uid, run);
  return run;
}

export async function sendResetPasswordEmail(email: string) {
  return sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

export async function logoutFirebaseSession() {
  await signOut(auth);
  clearAuthLocalCache();
}

export async function updateCurrentUserAuthPassword(currentPassword: string, newPassword: string) {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Sesi autentikasi Firebase tidak ditemukan.');
  }
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

// ------------------- Secondary App Pattern (Admin Provisioning) -------------------

function getOrInitSecondaryProvisionerApp() {
  const existing = getApps().find((a) => a.name === SECONDARY_PROVISIONER_APP_NAME);
  return existing || initializeApp(firebaseConfig, SECONDARY_PROVISIONER_APP_NAME);
}

export interface ProvisionStaffParams {
  email: string;
  nama: string;
  jabatan: string;
  role: AppRole;
  status: 'Menunggu Persetujuan' | 'Disetujui' | 'Ditolak';
  permissions: string[];
}

export interface ProvisionStaffResult {
  user: UserProfile;
  tempPassword: string | null;
  verificationSent: boolean;
  alreadyInAuth: boolean;
}

export async function provisionStaffWithSecondaryApp(
  params: ProvisionStaffParams
): Promise<ProvisionStaffResult> {
  const cleanEmail = params.email.trim().toLowerCase();
  const isActive = params.status === 'Disetujui';
  const nowIso = new Date().toISOString();

  const secondaryApp = getOrInitSecondaryProvisionerApp();
  const secondaryAuth = getAuth(secondaryApp);

  let provisionedUid: string | undefined;
  let tempPassword: string | null = generateSecureTempPassword(16);
  let verificationSent = false;
  let alreadyInAuth = false;

  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, tempPassword);
    provisionedUid = cred.user.uid;
    await updateProfile(cred.user, { displayName: params.nama.trim() }).catch(console.error);
    try {
      await sendEmailVerification(cred.user);
      verificationSent = true;
    } catch (verifyErr) {
      console.error('Gagal mengirim email verifikasi dari secondary app:', verifyErr);
    }
  } catch (err: any) {
    if (err?.code === 'auth/email-already-in-use') {
      alreadyInAuth = true;
      tempPassword = null;
    } else {
      throw err;
    }
  } finally {
    await signOut(secondaryAuth).catch(console.error);
  }

  const newUserProfile: UserProfile = {
    ...(provisionedUid ? { uid: provisionedUid } : {}),
    email: cleanEmail,
    nama: params.nama.trim(),
    jabatan: params.jabatan.trim(),
    role: params.role,
    status: params.status,
    isActive,
    permissions: params.permissions,
    updatedAt: nowIso,
  };

  await saveUserWithRoleAndAdmin(newUserProfile);

  return {
    user: newUserProfile,
    tempPassword,
    verificationSent,
    alreadyInAuth,
  };
}

// ------------------- Profile Sync & Active Status Verification -------------------

export interface ProfileSyncResult {
  status: 'ok' | 'not_found' | 'pending_approval' | 'inactive';
  profile: UserProfile | null;
  justRegistered?: boolean;
}

const inflightProfileSyncs = new Map<string, Promise<ProfileSyncResult>>();

export function syncVerifiedUserProfile(firebaseUser: User): Promise<ProfileSyncResult> {
  const existing = inflightProfileSyncs.get(firebaseUser.uid);
  if (existing) {
    return existing;
  }

  const run = performSyncVerifiedUserProfile(firebaseUser).finally(() => {
    inflightProfileSyncs.delete(firebaseUser.uid);
  });
  inflightProfileSyncs.set(firebaseUser.uid, run);
  return run;
}

async function performSyncVerifiedUserProfile(firebaseUser: User): Promise<ProfileSyncResult> {
  const verifiedEmail = (firebaseUser.email || '').trim().toLowerCase();
  if (!verifiedEmail || !firebaseUser.emailVerified) {
    return { status: 'not_found', profile: null };
  }

  const usersCol = collection(db, 'users');
  let profile: UserProfile | null = null;
  let profileDocId: string = verifiedEmail;

  try {
    // Point read first (1-doc key lookup, leverages IndexedDB cache); fallback to query for legacy random-ID docs
    const directSnap = await getDoc(doc(db, 'users', verifiedEmail));
    if (directSnap.exists()) {
      profile = directSnap.data() as UserProfile;
      profileDocId = directSnap.id;
    } else {
      const q = query(usersCol, where('email', '==', verifiedEmail), limit(1));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const firstDoc = snap.docs[0];
        profile = firstDoc.data() as UserProfile;
        profileDocId = firstDoc.id;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${verifiedEmail}`);
  }

  // Handle brand-new verified user from self-signup ("Daftar Akun") or bootstrapped Super Admin
  if (!profile) {
    const pendingMeta = getPendingSelfSignupMetadata(firebaseUser.uid);
    const isBootstrapAdmin = verifiedEmail === BOOTSTRAPPED_SUPER_ADMIN_EMAIL;

    if (pendingMeta || isBootstrapAdmin) {
      const nowIso = new Date().toISOString();
      const determinedRole: AppRole = isBootstrapAdmin ? 'Super Admin' : 'Pemohon';
      const determinedStatus: 'Disetujui' | 'Menunggu Persetujuan' = isBootstrapAdmin
        ? 'Disetujui'
        : 'Menunggu Persetujuan';
      const isActive = isBootstrapAdmin;

      const createdProfile: UserProfile = {
        uid: firebaseUser.uid,
        email: verifiedEmail,
        nama: pendingMeta?.nama || firebaseUser.displayName || (isBootstrapAdmin ? 'Super Admin Sarpras' : 'Pegawai SCB'),
        jabatan: pendingMeta?.jabatan || (isBootstrapAdmin ? 'Kepala Bagian Sarpras' : 'Pegawai Sekolah'),
        role: determinedRole,
        status: determinedStatus,
        isActive,
        updatedAt: nowIso,
      };

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', verifiedEmail), createdProfile);
        const roleDoc: StaffRoleDoc = {
          email: verifiedEmail,
          role: determinedRole,
          isActive,
          status: determinedStatus,
          uid: firebaseUser.uid,
          updatedAt: nowIso,
        };
        batch.set(doc(db, 'staff_roles', toEmailKey(verifiedEmail)), roleDoc);
        if (isBootstrapAdmin) {
          batch.set(doc(db, 'admins', firebaseUser.uid), {
            uid: firebaseUser.uid,
            email: verifiedEmail,
            createdAt: nowIso,
          });
        }
        await batch.commit();
        clearPendingSelfSignupMetadata(firebaseUser.uid);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `users/${verifiedEmail}`);
      }

      if (!isBootstrapAdmin) {
        return { status: 'pending_approval', profile: createdProfile, justRegistered: true };
      }
      return { status: 'ok', profile: createdProfile, justRegistered: true };
    }

    return { status: 'not_found', profile: null };
  }

  clearPendingSelfSignupMetadata(firebaseUser.uid);

  const normalizedStatus = profile.status || 'Disetujui';
  const normalizedRole: AppRole =
    (profile.role as string) === 'Admin' ? 'Super Admin' : profile.role;
  profile = { ...profile, role: normalizedRole };
  const isUserActive = profile.isActive !== false && normalizedStatus === 'Disetujui';

  if (!isUserActive) {
    if (normalizedStatus === 'Menunggu Persetujuan') {
      return { status: 'pending_approval', profile };
    }
    return { status: 'inactive', profile };
  }

  // User is approved and active: ensure UID, staff_roles, and admins docs are synced (cached to avoid repeat reads on reload)
  const emailKey = toEmailKey(verifiedEmail);
  const nowIso = new Date().toISOString();
  const syncStorageKey = `${META_SYNC_STORAGE_PREFIX}${firebaseUser.uid}`;
  const expectedSyncToken = `${emailKey}|${profile.role}|${profile.uid || firebaseUser.uid}`;
  const alreadySyncedMeta =
    typeof window !== 'undefined' && localStorage.getItem(syncStorageKey) === expectedSyncToken;

  if (!alreadySyncedMeta || !profile.uid) {
    try {
      if (!profile.uid) {
        await updateDoc(doc(db, 'users', profileDocId), {
          uid: firebaseUser.uid,
          updatedAt: nowIso,
        });
        profile = { ...profile, uid: firebaseUser.uid };
      }

      const staffRoleRef = doc(db, 'staff_roles', emailKey);
      const staffRoleSnap = await getDoc(staffRoleRef);
      if (!staffRoleSnap.exists()) {
        const syncedRole: StaffRoleDoc = {
          email: verifiedEmail,
          role: normalizedRole,
          isActive: true,
          status: 'Disetujui',
          uid: firebaseUser.uid,
          updatedAt: nowIso,
        };
        await setDoc(staffRoleRef, syncedRole);
      }

      if (profile.role === 'Super Admin') {
        const adminRef = doc(db, 'admins', firebaseUser.uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            uid: firebaseUser.uid,
            email: verifiedEmail,
            createdAt: nowIso,
          });
        }
      }

      if (typeof window !== 'undefined') {
        localStorage.setItem(syncStorageKey, `${emailKey}|${profile.role}|${profile.uid || firebaseUser.uid}`);
      }
    } catch (err) {
      console.warn('Sinkronisasi metadata peran tambahan tertunda:', err);
    }
  }

  return {
    status: 'ok',
    profile: {
      ...profile,
      email: verifiedEmail,
      uid: profile.uid || firebaseUser.uid,
      isActive: true,
      status: 'Disetujui',
    },
  };
}

// ------------------- Seed Initial Data (Verified Authenticated Session Only) -------------------

const SEED_MARKER_STORAGE_KEY = 'scb_firestore_seeded_v1';

export async function seedInitialData() {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return;
  }

  try {
    if (typeof window !== 'undefined' && localStorage.getItem(SEED_MARKER_STORAGE_KEY) === 'true') {
      return;
    }

    const markerRef = doc(db, 'settings', 'seed_status');
    const markerSnap = await getDoc(markerRef);
    if (markerSnap.exists()) {
      if (typeof window !== 'undefined') {
        localStorage.setItem(SEED_MARKER_STORAGE_KEY, 'true');
      }
      return;
    }

    const [vehiclesSnapshot, bookingsSnapshot, usersSnapshot, notifsSnapshot] = await Promise.all([
      getDocs(query(collection(db, 'vehicles'), limit(1))),
      getDocs(query(collection(db, 'bookings'), limit(1))),
      getDocs(query(collection(db, 'users'), limit(1))),
      getDocs(query(collection(db, 'notifications'), limit(1))),
    ]);

    const batch = writeBatch(db);
    let hasWrites = false;

    if (vehiclesSnapshot.empty) {
      INITIAL_VEHICLES.forEach((v) => {
        batch.set(doc(db, 'vehicles', v.id), v);
      });
      hasWrites = true;
    }

    if (bookingsSnapshot.empty) {
      INITIAL_BOOKINGS.forEach((b) => {
        batch.set(doc(db, 'bookings', b.id), b);
      });
      hasWrites = true;
    }

    if (usersSnapshot.empty) {
      const nowIso = new Date().toISOString();
      const presets: UserProfile[] = [
        {
          email: 'operasional.scb@gmail.com',
          nama: 'Super Admin Sarpras',
          jabatan: 'Kepala Bagian Sarpras',
          role: 'Super Admin' as AppRole,
          status: 'Disetujui',
          isActive: true,
          updatedAt: nowIso,
        },
        {
          email: 'operator.scb@gmail.com',
          nama: 'Ust. Operator Sarpras',
          jabatan: 'Staf Operasional Sarpras',
          role: 'Operator' as AppRole,
          status: 'Disetujui',
          isActive: true,
          updatedAt: nowIso,
        },
        {
          email: 'kesiswaan.cendekia@baznas.sch.id',
          nama: 'Ust. Ahmad Fauzi',
          jabatan: 'Wakasek Kesiswaan',
          role: 'Pemohon' as AppRole,
          status: 'Disetujui',
          isActive: true,
          updatedAt: nowIso,
        },
        {
          email: 'humas.cendekia@baznas.sch.id',
          nama: 'Ustz. Rahma Wardani',
          jabatan: 'Koordinator Humas',
          role: 'Pemohon' as AppRole,
          status: 'Disetujui',
          isActive: true,
          updatedAt: nowIso,
        },
      ];
      presets.forEach((u) => {
        const cleanEmail = u.email.toLowerCase();
        batch.set(doc(db, 'users', cleanEmail), u);
        batch.set(doc(db, 'staff_roles', toEmailKey(cleanEmail)), {
          email: cleanEmail,
          role: u.role,
          isActive: true,
          status: 'Disetujui',
          updatedAt: nowIso,
        });
      });
      hasWrites = true;
    }

    if (notifsSnapshot.empty) {
      const initialNotifs: AppNotification[] = [
        {
          id: 'N-001',
          title: 'Selamat Datang di SCB-GO!',
          message: 'Aplikasi manajemen peminjaman kendaraan operasional Sekolah Cendekia BAZNAS aktif dan siap melayani pengajuan Anda.',
          timestamp: '12-06 00:00',
          isRead: false,
          type: 'info',
        },
        {
          id: 'N-002',
          title: 'Pengajuan Selesai Diinput',
          message: 'Lomba Pramuka kesiswaan menggunakan Isuzu Elf Long telah disetujui untuk keberangkatan pagi ini.',
          timestamp: '12-06 07:00',
          isRead: false,
          type: 'success',
        },
      ];
      initialNotifs.forEach((n) => {
        batch.set(doc(db, 'notifications', n.id), n);
      });
      hasWrites = true;
    }

    batch.set(markerRef, { initialized: true, seededAt: new Date().toISOString() });
    await batch.commit();

    if (typeof window !== 'undefined') {
      localStorage.setItem(SEED_MARKER_STORAGE_KEY, 'true');
    }
    if (hasWrites) {
      console.log('Firestore initial seeding completed.');
    }
  } catch (error) {
    console.error('Error seeding initial data to Firestore:', error);
  }
}

// ------------------- Real-time Subscribers -------------------

export function subscribeVehicles(onUpdate: (vehicles: Vehicle[]) => void) {
  return onSnapshot(collection(db, 'vehicles'), (snapshot) => {
    const list: Vehicle[] = [];
    snapshot.forEach((d) => {
      list.push(d.data() as Vehicle);
    });
    list.sort((a, b) => a.id.localeCompare(b.id));
    onUpdate(list);
  }, (error) => {
    console.error('Error subscribing to vehicles:', error);
  });
}

export function subscribeBookings(onUpdate: (bookings: Booking[]) => void) {
  const q = query(collection(db, 'bookings'), orderBy('tanggal_mulai', 'desc'), limit(100));
  return onSnapshot(q, (snapshot) => {
    const list: Booking[] = [];
    snapshot.forEach((d) => {
      list.push(d.data() as Booking);
    });
    list.sort((a, b) => new Date(b.created_at || '').getTime() - new Date(a.created_at || '').getTime());
    onUpdate(list);
  }, (error) => {
    console.error('Error subscribing to bookings:', error);
  });
}

export function subscribeNotifications(onUpdate: (notifications: AppNotification[]) => void) {
  const q = query(collection(db, 'notifications'), orderBy('id', 'desc'), limit(15));
  return onSnapshot(q, (snapshot) => {
    const list: AppNotification[] = [];
    snapshot.forEach((d) => {
      list.push(d.data() as AppNotification);
    });
    list.sort((a, b) => b.id.localeCompare(a.id));
    onUpdate(list);
  }, (error) => {
    console.error('Error subscribing to notifications:', error);
  });
}

export function subscribeUsers(onUpdate: (users: UserProfile[]) => void) {
  return onSnapshot(query(collection(db, 'users'), limit(200)), (snapshot) => {
    const list: UserProfile[] = [];
    snapshot.forEach((d) => {
      const data = d.data() as UserProfile;
      const normalizedRole: AppRole =
        (data.role as string) === 'Admin' ? 'Super Admin' : data.role;
      list.push({
        ...data,
        role: normalizedRole,
        email: (data.email || d.id).toLowerCase(),
        isActive: data.isActive !== undefined ? data.isActive : (data.status || 'Disetujui') === 'Disetujui',
      });
    });
    updateCachedStaffDirectory(list);
    onUpdate(list);
  }, (error) => {
    console.error('Error subscribing to users:', error);
  });
}

export function subscribeEmailLogs(onUpdate: (logs: EmailNotificationLog[]) => void) {
  const q = query(collection(db, 'email_logs'), orderBy('id', 'desc'), limit(50));
  return onSnapshot(q, (snapshot) => {
    const list: EmailNotificationLog[] = [];
    snapshot.forEach((d) => {
      list.push(d.data() as EmailNotificationLog);
    });
    list.sort((a, b) => b.id.localeCompare(a.id));
    onUpdate(list);
  }, (error) => {
    console.error('Error subscribing to email logs:', error);
  });
}

const DEFAULT_EMAIL_SETTINGS: EmailSettings = {
  operatorEmail: 'operasional.scb@gmail.com, operator.scb@gmail.com',
  notifyNewBooking: true,
  notifyStatusChange: true,
  notifyUserRegistration: true,
  enableDirectMailto: true,
};

export async function getEmailSettingsCached(forceRefresh = false): Promise<EmailSettings> {
  if (!forceRefresh && typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(EMAIL_CONFIG_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { data: EmailSettings; fetchedAt: number };
        if (parsed?.data && Date.now() - parsed.fetchedAt < EMAIL_CONFIG_TTL_MS) {
          return parsed.data;
        }
      }
    } catch {
      // Ignore cache read error
    }
  }

  try {
    const snap = await getDoc(doc(db, 'settings', 'email_config'));
    const data = snap.exists() ? (snap.data() as EmailSettings) : DEFAULT_EMAIL_SETTINGS;
    if (typeof window !== 'undefined') {
      localStorage.setItem(EMAIL_CONFIG_CACHE_KEY, JSON.stringify({ data, fetchedAt: Date.now() }));
    }
    return data;
  } catch (error) {
    console.warn('Menggunakan pengaturan email default karena gagal membaca server:', error);
    return DEFAULT_EMAIL_SETTINGS;
  }
}

export function subscribeEmailSettings(onUpdate: (settings: EmailSettings) => void) {
  return onSnapshot(doc(db, 'settings', 'email_config'), (snapshot) => {
    if (snapshot.exists()) {
      const data = snapshot.data() as EmailSettings;
      if (typeof window !== 'undefined') {
        localStorage.setItem(EMAIL_CONFIG_CACHE_KEY, JSON.stringify({ data, fetchedAt: Date.now() }));
      }
      onUpdate(data);
    } else {
      onUpdate(DEFAULT_EMAIL_SETTINGS);
    }
  }, (error) => {
    console.error('Error subscribing to email settings:', error);
  });
}

// ------------------- Point Reads & Firestore Mutations -------------------

export async function getUserByEmail(email: string): Promise<UserProfile | null> {
  const cleanEmail = email.trim().toLowerCase();
  const docRef = doc(db, 'users', cleanEmail);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${cleanEmail}`);
  }
}

export async function addOrUpdateVehicle(vehicle: Vehicle) {
  const docRef = doc(db, 'vehicles', vehicle.id);
  try {
    await setDoc(docRef, vehicle);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `vehicles/${vehicle.id}`);
  }
}

export async function deleteVehicleDoc(vehicleId: string) {
  const docRef = doc(db, 'vehicles', vehicleId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `vehicles/${vehicleId}`);
  }
}

export async function addOrUpdateBooking(booking: Booking) {
  const docRef = doc(db, 'bookings', booking.id);
  try {
    await setDoc(docRef, booking);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `bookings/${booking.id}`);
  }
}

export async function updateBookingFields(bookingId: string, fields: Partial<Booking>) {
  const docRef = doc(db, 'bookings', bookingId);
  try {
    await updateDoc(docRef, fields);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${bookingId}`);
  }
}

export async function deleteBookingDoc(bookingId: string) {
  const docRef = doc(db, 'bookings', bookingId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bookings/${bookingId}`);
  }
}

export async function addOrUpdateNotification(notification: AppNotification) {
  const docRef = doc(db, 'notifications', notification.id);
  try {
    await setDoc(docRef, notification);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `notifications/${notification.id}`);
  }
}

export async function markNotificationReadDoc(notificationId: string) {
  const docRef = doc(db, 'notifications', notificationId);
  try {
    await updateDoc(docRef, { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function deleteNotificationDoc(notificationId: string) {
  const docRef = doc(db, 'notifications', notificationId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `notifications/${notificationId}`);
  }
}

export async function deleteNotificationsBatch(notificationIds: string[]) {
  if (notificationIds.length === 0) return;
  try {
    for (let i = 0; i < notificationIds.length; i += 450) {
      const chunk = notificationIds.slice(i, i + 450);
      const batch = writeBatch(db);
      chunk.forEach((id) => {
        batch.delete(doc(db, 'notifications', id));
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'notifications');
  }
}

export async function saveUserWithRoleAndAdmin(user: UserProfile) {
  const cleanEmail = user.email.trim().toLowerCase();
  const isActive = user.isActive !== undefined ? user.isActive : (user.status || 'Disetujui') === 'Disetujui';
  const normalizedStatus = user.status || (isActive ? 'Disetujui' : 'Ditolak');
  const nowIso = new Date().toISOString();

  // Never write new plaintext passwords into Firestore
  const { password: _omittedPassword, ...safeUserFields } = user;
  const userPayload: UserProfile = {
    ...safeUserFields,
    email: cleanEmail,
    status: normalizedStatus,
    isActive,
    updatedAt: nowIso,
  };

  const rolePayload: StaffRoleDoc = {
    email: cleanEmail,
    role: user.role,
    isActive,
    status: normalizedStatus,
    ...(user.uid ? { uid: user.uid } : {}),
    updatedAt: nowIso,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', cleanEmail), userPayload);
    batch.set(doc(db, 'staff_roles', toEmailKey(cleanEmail)), rolePayload);

    if (user.uid) {
      if (user.role === 'Super Admin' && isActive) {
        batch.set(doc(db, 'admins', user.uid), {
          uid: user.uid,
          email: cleanEmail,
          createdAt: nowIso,
        });
      } else {
        batch.delete(doc(db, 'admins', user.uid));
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${cleanEmail}`);
  }
}

export async function addOrUpdateUser(user: UserProfile) {
  return saveUserWithRoleAndAdmin(user);
}

export async function replaceUserEmailDoc(oldEmail: string, updatedUser: UserProfile) {
  const oldClean = oldEmail.trim().toLowerCase();
  const newClean = updatedUser.email.trim().toLowerCase();
  const isActive = updatedUser.isActive !== undefined ? updatedUser.isActive : (updatedUser.status || 'Disetujui') === 'Disetujui';
  const normalizedStatus = updatedUser.status || (isActive ? 'Disetujui' : 'Ditolak');
  const nowIso = new Date().toISOString();

  const { password: _omittedPassword, ...safeUserFields } = updatedUser;
  const userPayload: UserProfile = {
    ...safeUserFields,
    email: newClean,
    status: normalizedStatus,
    isActive,
    updatedAt: nowIso,
  };

  const rolePayload: StaffRoleDoc = {
    email: newClean,
    role: updatedUser.role,
    isActive,
    status: normalizedStatus,
    ...(updatedUser.uid ? { uid: updatedUser.uid } : {}),
    updatedAt: nowIso,
  };

  try {
    const batch = writeBatch(db);
    if (oldClean !== newClean) {
      batch.delete(doc(db, 'users', oldClean));
      batch.delete(doc(db, 'staff_roles', toEmailKey(oldClean)));
    }
    batch.set(doc(db, 'users', newClean), userPayload);
    batch.set(doc(db, 'staff_roles', toEmailKey(newClean)), rolePayload);
    if (updatedUser.uid) {
      if (updatedUser.role === 'Super Admin' && isActive) {
        batch.set(doc(db, 'admins', updatedUser.uid), {
          uid: updatedUser.uid,
          email: newClean,
          createdAt: nowIso,
        });
      } else {
        batch.delete(doc(db, 'admins', updatedUser.uid));
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${newClean}`);
  }
}

export async function batchUpsertUsers(users: UserProfile[]) {
  if (users.length === 0) return;
  const nowIso = new Date().toISOString();
  try {
    for (let i = 0; i < users.length; i += 150) {
      const chunk = users.slice(i, i + 150);
      const batch = writeBatch(db);
      chunk.forEach((u) => {
        const cleanEmail = u.email.trim().toLowerCase();
        const isActive = u.isActive !== undefined ? u.isActive : (u.status || 'Disetujui') === 'Disetujui';
        const normalizedStatus = u.status || (isActive ? 'Disetujui' : 'Ditolak');
        const { password: _omittedPassword, ...safeUserFields } = u;

        batch.set(doc(db, 'users', cleanEmail), {
          ...safeUserFields,
          email: cleanEmail,
          status: normalizedStatus,
          isActive,
          updatedAt: nowIso,
        });
        batch.set(doc(db, 'staff_roles', toEmailKey(cleanEmail)), {
          email: cleanEmail,
          role: u.role,
          isActive,
          status: normalizedStatus,
          ...(u.uid ? { uid: u.uid } : {}),
          updatedAt: nowIso,
        });
        if (u.uid) {
          if (u.role === 'Super Admin' && isActive) {
            batch.set(doc(db, 'admins', u.uid), {
              uid: u.uid,
              email: cleanEmail,
              createdAt: nowIso,
            });
          } else {
            batch.delete(doc(db, 'admins', u.uid));
          }
        }
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'users');
  }
}

export async function deleteUserDoc(email: string, uid?: string) {
  const cleanEmail = email.trim().toLowerCase();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', cleanEmail));
    batch.delete(doc(db, 'staff_roles', toEmailKey(cleanEmail)));
    if (uid) {
      batch.delete(doc(db, 'admins', uid));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${cleanEmail}`);
  }
}

export async function batchDeleteUsers(usersToDelete: { email: string; uid?: string }[]) {
  if (usersToDelete.length === 0) return;
  try {
    for (let i = 0; i < usersToDelete.length; i += 150) {
      const chunk = usersToDelete.slice(i, i + 150);
      const batch = writeBatch(db);
      chunk.forEach(({ email, uid }) => {
        const cleanEmail = email.trim().toLowerCase();
        batch.delete(doc(db, 'users', cleanEmail));
        batch.delete(doc(db, 'staff_roles', toEmailKey(cleanEmail)));
        if (uid) {
          batch.delete(doc(db, 'admins', uid));
        }
      });
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'users');
  }
}

export async function syncLegacyUsersToStaffRoles(users: UserProfile[]): Promise<number> {
  if (users.length === 0) return 0;

  let cachedSynced = new Set<string>();
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(LEGACY_ROLES_SYNCED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) cachedSynced = new Set(parsed);
      }
    } catch {
      // Ignore storage error
    }
  }

  const unverifiedUsers = users.filter((u) => !cachedSynced.has(toEmailKey(u.email)));
  if (unverifiedUsers.length === 0) {
    return 0;
  }

  const nowIso = new Date().toISOString();
  let syncedCount = 0;

  try {
    const missingUsers: UserProfile[] = [];

    if (unverifiedUsers.length <= 5) {
      // Point-read only the few newly discovered users instead of scanning entire staff_roles collection
      const checks = await Promise.all(
        unverifiedUsers.map(async (u) => {
          const snap = await getDoc(doc(db, 'staff_roles', toEmailKey(u.email)));
          return { user: u, exists: snap.exists() };
        })
      );
      checks.forEach(({ user, exists }) => {
        if (exists) {
          cachedSynced.add(toEmailKey(user.email));
        } else {
          missingUsers.push(user);
        }
      });
    } else {
      const staffRolesSnap = await getDocs(collection(db, 'staff_roles'));
      const existingKeys = new Set<string>();
      staffRolesSnap.forEach((d) => existingKeys.add(d.id));
      unverifiedUsers.forEach((u) => {
        const key = toEmailKey(u.email);
        if (existingKeys.has(key)) {
          cachedSynced.add(key);
        } else {
          missingUsers.push(u);
        }
      });
    }

    if (missingUsers.length > 0) {
      for (let i = 0; i < missingUsers.length; i += 150) {
        const chunk = missingUsers.slice(i, i + 150);
        const batch = writeBatch(db);
        chunk.forEach((u) => {
          const cleanEmail = u.email.trim().toLowerCase();
          const emailKey = toEmailKey(cleanEmail);
          const isActive = u.isActive !== undefined ? u.isActive : (u.status || 'Disetujui') === 'Disetujui';
          const normalizedStatus = u.status || (isActive ? 'Disetujui' : 'Ditolak');

          batch.set(doc(db, 'staff_roles', emailKey), {
            email: cleanEmail,
            role: u.role,
            isActive,
            status: normalizedStatus,
            ...(u.uid ? { uid: u.uid } : {}),
            updatedAt: nowIso,
          });
          if (u.uid && u.role === 'Super Admin' && isActive) {
            batch.set(doc(db, 'admins', u.uid), {
              uid: u.uid,
              email: cleanEmail,
              createdAt: nowIso,
            });
          }
          cachedSynced.add(emailKey);
          syncedCount++;
        });
        await batch.commit();
      }
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem(LEGACY_ROLES_SYNCED_KEY, JSON.stringify(Array.from(cachedSynced)));
    }
  } catch (err) {
    console.error('Error syncing legacy users to staff_roles:', err);
  }
  return syncedCount;
}

export async function addEmailLog(log: EmailNotificationLog) {
  const docRef = doc(db, 'email_logs', log.id);
  try {
    await setDoc(docRef, log);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `email_logs/${log.id}`);
  }
}

export async function deleteEmailLogDoc(logId: string) {
  const docRef = doc(db, 'email_logs', logId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `email_logs/${logId}`);
  }
}

export async function saveEmailSettingsDoc(settings: EmailSettings) {
  const docRef = doc(db, 'settings', 'email_config');
  try {
    await setDoc(docRef, settings);
    if (typeof window !== 'undefined') {
      localStorage.setItem(EMAIL_CONFIG_CACHE_KEY, JSON.stringify({ data: settings, fetchedAt: Date.now() }));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/email_config');
  }
}
