import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { UserProfile } from '../types';
import {
  loginWithEmailPassword,
  registerWithEmailPassword,
  sendVerificationEmailToUser,
  reloadAndRefreshUserToken,
  sendResetPasswordEmail,
  logoutFirebaseSession,
  syncVerifiedUserProfile,
  resolveLoginIdentifier,
  savePendingSelfSignupMetadata,
  updateCurrentUserAuthPassword,
} from '../lib/firebase';
import {
  ShieldCheck,
  UserPlus,
  LogIn,
  Mail,
  User as UserIcon,
  Briefcase,
  Info,
  ArrowRight,
  CheckCircle2,
  Lock,
  KeyRound,
  Eye,
  EyeOff,
  UserCheck,
  RefreshCw,
  LogOut,
  Settings,
  MailCheck,
  Send,
  ArrowLeft,
} from 'lucide-react';

interface AuthScreenProps {
  onLoginSuccess: (user: UserProfile) => void;
  currentUser?: UserProfile | null;
  onLogout?: () => void;
  unverifiedUser?: User | null;
  authBannerMessage?: string;
  onClearAuthBanner?: () => void;
}

export default function AuthScreen({
  onLoginSuccess,
  currentUser,
  onLogout,
  unverifiedUser,
  authBannerMessage,
  onClearAuthBanner,
}: AuthScreenProps) {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [forgotPasswordMode, setForgotPasswordMode] = useState(false);

  // Verification Gate user (either passed from App's onAuthStateChanged or set during login/signup)
  const [pendingVerifyUser, setPendingVerifyUser] = useState<User | null>(unverifiedUser || null);

  useEffect(() => {
    setPendingVerifyUser(unverifiedUser || null);
  }, [unverifiedUser]);

  // Login states (supports email or username)
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);

  // Reset Password states
  const [resetIdentifier, setResetIdentifier] = useState('');

  // Register states
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regJabatan, setRegJabatan] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);

  // Change Password states
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showChangePass, setShowChangePass] = useState(false);

  // Feedback states
  const [errorMsg, setErrorMsg] = useState(authBannerMessage || '');
  const [lastAuthErrorCode, setLastAuthErrorCode] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (authBannerMessage) {
      setErrorMsg(authBannerMessage);
      setLastAuthErrorCode('');
    }
  }, [authBannerMessage]);

  const resolvedLoginPreview = resolveLoginIdentifier(loginIdentifier);

  const mapFirebaseAuthError = (err: any): string => {
    const code = err?.code || '';
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Email atau password salah, atau akun belum diaktivasi di Firebase Auth. Untuk akun lama yang sudah tersimpan, gunakan tab "Daftar Akun" dengan email yang sama atau klik "Lupa / Atur Kata Sandi".';
      case 'auth/email-already-in-use':
        return 'Email ini sudah terdaftar di Firebase Auth. Silakan masuk melalui tab "Masuk Akun" atau klik "Lupa / Atur Kata Sandi" untuk mengatur password Anda.';
      case 'auth/weak-password':
        return 'Password terlalu lemah. Gunakan minimal 6 karakter.';
      case 'auth/invalid-email':
        return 'Format alamat email tidak valid.';
      case 'auth/user-disabled':
        return 'Akun ini telah dinonaktifkan di Firebase Auth. Hubungi Super Admin Sarpras.';
      case 'auth/operation-not-allowed':
        return 'Metode login Email/Password belum diaktifkan di Firebase Console. Buka Firebase Console (project vast-summit-scf5x) → Authentication → Sign-in method → aktifkan Email/Password.';
      case 'auth/too-many-requests':
        return 'Terlalu banyak percobaan dalam waktu singkat. Mohon tunggu beberapa menit sebelum mencoba lagi.';
      case 'auth/network-request-failed':
      case 'auth/internal-error':
        return 'Gagal terhubung ke jaringan/server Firebase Auth. Periksa koneksi internet, nonaktifkan adblocker/VPN sementara, atau muat ulang halaman.';
      default: {
        const rawMsg = typeof err?.message === 'string' ? err.message : '';
        if (rawMsg.toLowerCase().includes('quota exceeded') || rawMsg.includes('resource-exhausted')) {
          return 'Kuota harian baca/tulis Firestore sedang penuh. Silakan coba lagi setelah reset kuota harian atau hubungi admin.';
        }
        if (rawMsg.includes('401') || rawMsg.toLowerCase().includes('unauthorized')) {
          return 'Sesi akses preview/autentikasi belum terotorisasi (401). Muat ulang halaman dengan akun Google yang benar dan pastikan cookie diizinkan.';
        }
        if (rawMsg.startsWith('{') && rawMsg.includes('"operationType"')) {
          return 'Gagal memverifikasi profil akun di database Firestore. Pastikan koneksi stabil dan akun sudah terdaftar di direktori staf.';
        }
        return rawMsg || 'Terjadi kesalahan autentikasi. Silakan coba lagi.';
      }
    }
  };

  const handleVerifiedSignInSync = async (firebaseUser: User) => {
    const syncResult = await syncVerifiedUserProfile(firebaseUser);

    if (syncResult.status === 'ok' && syncResult.profile) {
      setSuccessMsg(`Selamat datang kembali, ${syncResult.profile.nama}!`);
      setPendingVerifyUser(null);
      onClearAuthBanner?.();
      onLoginSuccess(syncResult.profile);
      return;
    }

    // Reject and immediately signOut if profile not found, pending approval, or deactivated
    await logoutFirebaseSession();
    setPendingVerifyUser(null);

    if (syncResult.status === 'pending_approval') {
      if (syncResult.justRegistered) {
        setSuccessMsg(
          'Email berhasil diverifikasi! Pendaftaran akun Anda kini berstatus MENUNGGU PERSETUJUAN Super Admin Sarpras. Anda dapat masuk setelah disetujui.'
        );
      } else {
        setErrorMsg(
          'Akun Anda sudah terverifikasi, namun masih menunggu persetujuan (approval) Super Admin Sarpras.'
        );
      }
    } else if (syncResult.status === 'inactive') {
      setErrorMsg(
        'Akses ditolak: akun Anda sedang dinonaktifkan atau ditolak oleh Super Admin Sarpras.'
      );
    } else {
      setErrorMsg(
        'Profil akun tidak ditemukan di direktori staf Firestore. Hubungi Super Admin Sarpras atau gunakan tab "Daftar Akun".'
      );
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLastAuthErrorCode('');
    setSuccessMsg('');
    onClearAuthBanner?.();

    const rawInput = loginIdentifier.trim();
    if (!rawInput) {
      setErrorMsg('Silakan masukkan email atau username Anda.');
      return;
    }
    if (!loginPassword) {
      setErrorMsg('Silakan masukkan password akun Anda.');
      return;
    }

    const { email: resolvedEmail } = resolveLoginIdentifier(rawInput);
    if (!resolvedEmail) {
      setErrorMsg(
        'Username belum tersimpan di cache perangkat ini. Pada perangkat baru, silakan login menggunakan alamat email lengkap Anda.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const cred = await loginWithEmailPassword(resolvedEmail, loginPassword);
      const isVerified = await reloadAndRefreshUserToken(cred.user);

      if (!isVerified) {
        try {
          await sendVerificationEmailToUser(cred.user);
        } catch (verifyErr: any) {
          if (verifyErr?.code !== 'auth/too-many-requests') {
            console.warn('Email verifikasi warning:', verifyErr);
          }
        }
        setPendingVerifyUser(cred.user);
        setSuccessMsg(
          `Link verifikasi telah dikirim ke ${cred.user.email}. Silakan buka inbox/spam email Anda lalu klik "Saya Sudah Verifikasi, Masuk".`
        );
        return;
      }

      await handleVerifiedSignInSync(cred.user);
    } catch (err: any) {
      const code = err?.code || '';
      if (typeof code === 'string' && code.startsWith('auth/')) {
        console.warn('Auth rejection:', code);
      } else {
        console.error('Unexpected login error:', err);
      }
      setLastAuthErrorCode(code);
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    onClearAuthBanner?.();

    const nameClean = regName.trim();
    const emailClean = regEmail.trim().toLowerCase();
    const jabatanClean = regJabatan.trim();

    if (!nameClean || !emailClean || !jabatanClean || !regPassword || !regPasswordConfirm) {
      setErrorMsg('Semua kolom pendaftaran wajib diisi.');
      return;
    }
    if (!emailClean.includes('@') || !emailClean.includes('.')) {
      setErrorMsg('Silakan masukkan format email yang valid.');
      return;
    }
    if (regPassword.length < 6) {
      setErrorMsg('Password minimal harus terdiri dari 6 karakter.');
      return;
    }
    if (regPassword !== regPasswordConfirm) {
      setErrorMsg('Konfirmasi password tidak cocok dengan password baru.');
      return;
    }

    setIsSubmitting(true);
    try {
      const cred = await registerWithEmailPassword(emailClean, regPassword, nameClean);
      savePendingSelfSignupMetadata(cred.user.uid, {
        email: emailClean,
        nama: nameClean,
        jabatan: jabatanClean,
      });

      try {
        await sendVerificationEmailToUser(cred.user);
      } catch (verifyErr: any) {
        console.warn('Send verification error:', verifyErr);
      }

      setPendingVerifyUser(cred.user);
      setSuccessMsg(
        `Akun Firebase dibuat! Tautan verifikasi 1 kali telah dikirim ke ${emailClean}. Klik tautan di email Anda lalu tekan "Saya Sudah Verifikasi, Masuk".`
      );
      setRegName('');
      setRegEmail('');
      setRegJabatan('');
      setRegPassword('');
      setRegPasswordConfirm('');
    } catch (err: any) {
      console.warn('Register auth warning:', err?.code || err);
      setLastAuthErrorCode(err?.code || '');
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckVerificationAndProceed = async () => {
    if (!pendingVerifyUser) return;
    setErrorMsg('');
    setLastAuthErrorCode('');
    setSuccessMsg('');
    setIsSubmitting(true);

    try {
      const verifiedNow = await reloadAndRefreshUserToken(pendingVerifyUser);
      if (!verifiedNow) {
        setErrorMsg(
          'Email Anda belum terdeteksi terverifikasi. Pastikan Anda sudah mengklik tautan verifikasi di kotak masuk atau folder spam email Anda, lalu coba lagi.'
        );
        return;
      }

      await handleVerifiedSignInSync(pendingVerifyUser);
    } catch (err: any) {
      console.warn('Verification check warning:', err?.code || err);
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerificationLink = async () => {
    if (!pendingVerifyUser) return;
    setErrorMsg('');
    setLastAuthErrorCode('');
    setSuccessMsg('');
    setIsSubmitting(true);

    try {
      await sendVerificationEmailToUser(pendingVerifyUser);
      setSuccessMsg(`Tautan verifikasi baru telah dikirim ulang ke ${pendingVerifyUser.email}.`);
    } catch (err: any) {
      console.warn('Resend verification warning:', err?.code || err);
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSwitchAccountFromGate = async () => {
    setErrorMsg('');
    setLastAuthErrorCode('');
    setSuccessMsg('');
    setIsSubmitting(true);
    try {
      await logoutFirebaseSession();
      setPendingVerifyUser(null);
      setActiveTab('login');
      onClearAuthBanner?.();
    } catch (err: any) {
      console.warn('Switch account warning:', err?.code || err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLastAuthErrorCode('');
    setSuccessMsg('');

    const { email: resolvedEmail } = resolveLoginIdentifier(resetIdentifier);
    if (!resolvedEmail) {
      setErrorMsg('Masukkan alamat email lengkap Anda (atau username yang sudah tersimpan di perangkat ini).');
      return;
    }

    setIsSubmitting(true);
    try {
      await sendResetPasswordEmail(resolvedEmail);
      setSuccessMsg(
        `Email pengaturan / reset kata sandi telah dikirim ke ${resolvedEmail}. Silakan periksa kotak masuk atau folder spam Anda.`
      );
    } catch (err: any) {
      console.warn('Password reset warning:', err?.code || err);
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setLastAuthErrorCode('');
    setSuccessMsg('');

    if (!currentUser) return;
    if (!oldPassword || !newPassword || !confirmNewPassword) {
      setErrorMsg('Semua kolom pengelolaan password wajib diisi.');
      return;
    }
    if (newPassword.length < 6) {
      setErrorMsg('Password baru minimal terdiri dari 6 karakter.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setErrorMsg('Konfirmasi password baru tidak cocok.');
      return;
    }

    setIsSubmitting(true);
    try {
      await updateCurrentUserAuthPassword(oldPassword, newPassword);
      setSuccessMsg('Password Firebase Auth Anda berhasil diperbarui secara aman!');
      setOldPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err: any) {
      console.warn('Change password warning:', err?.code || err);
      if (err?.code === 'auth/wrong-password' || err?.code === 'auth/invalid-credential') {
        setErrorMsg('Password lama yang Anda masukkan tidak sesuai.');
      } else {
        setErrorMsg(mapFirebaseAuthError(err));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // 1. Logged-in Verified Profile View
  if (currentUser) {
    return (
      <div className="max-w-xl mx-auto space-y-6">
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-sm p-4 sm:p-6 text-left space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-3 bg-scb-light-green dark:bg-emerald-950/40 text-scb-green dark:text-emerald-400 rounded-xl shrink-0">
                <UserCheck className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-neutral-100">Profil Pengguna Aktif</h2>
                <p className="text-xs text-gray-500 dark:text-neutral-400">Informasi kredensial terverifikasi &amp; hak akses sesi Anda</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-[#0F8A5F] dark:text-emerald-400 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800/40 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" /> Email Terverifikasi
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="p-3 bg-gray-50 dark:bg-neutral-800/60 rounded-xl border border-gray-200 dark:border-neutral-800 min-w-0">
              <span className="text-[10px] text-gray-400 dark:text-neutral-500 font-bold uppercase block mb-0.5">Nama Lengkap</span>
              <span className="font-bold text-gray-800 dark:text-neutral-200 break-words">{currentUser.nama}</span>
            </div>
            <div className="p-3 bg-gray-50 dark:bg-neutral-800/60 rounded-xl border border-gray-200 dark:border-neutral-800 min-w-0">
              <span className="text-[10px] text-gray-400 dark:text-neutral-500 font-bold uppercase block mb-0.5">Email</span>
              <span className="font-bold text-gray-800 dark:text-neutral-200 break-all">{currentUser.email}</span>
            </div>
            <div className="p-3 bg-gray-50 dark:bg-neutral-800/60 rounded-xl border border-gray-200 dark:border-neutral-800 min-w-0">
              <span className="text-[10px] text-gray-400 dark:text-neutral-500 font-bold uppercase block mb-0.5">Jabatan / Bagian</span>
              <span className="font-bold text-gray-800 dark:text-neutral-200 break-words">{currentUser.jabatan}</span>
            </div>
            <div className="p-3 bg-gray-50 dark:bg-neutral-800/60 rounded-xl border border-gray-200 dark:border-neutral-800 min-w-0">
              <span className="text-[10px] text-gray-400 dark:text-neutral-500 font-bold uppercase block mb-0.5">Hak Akses</span>
              <span
                className={`inline-block px-2 py-0.5 mt-0.5 rounded text-[10px] font-bold uppercase ${
                  currentUser.role === 'Super Admin'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400'
                    : currentUser.role === 'Operator'
                      ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-400'
                      : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400'
                }`}
              >
                {currentUser.role === 'Super Admin'
                  ? 'Super Admin'
                  : currentUser.role === 'Operator'
                    ? 'Operator Sarpras'
                    : 'Pemohon (Pegawai)'}
              </span>
            </div>
          </div>

          {onLogout && (
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={onLogout}
                className="flex items-center gap-1.5 py-2 px-4 bg-red-50 dark:bg-red-950/25 hover:bg-red-100 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 font-bold text-xs rounded-xl border border-red-200 dark:border-red-900/40 transition-all cursor-pointer"
                id="btn-profile-logout"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar dari Sesi</span>
              </button>
            </div>
          )}
        </div>

        {/* Change Password Panel */}
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-sm p-4 sm:p-6 text-left space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-3 bg-orange-50 dark:bg-amber-950/40 text-orange-600 dark:text-amber-400 rounded-xl shrink-0">
                <Settings className="w-6 h-6 animate-spin-slow" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-gray-900 dark:text-neutral-100">Pengelolaan Sandi (Password)</h2>
                <p className="text-xs text-gray-500 dark:text-neutral-400">Perbarui kata sandi Firebase Auth akun Anda secara aman</p>
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                setErrorMsg('');
                setSuccessMsg('');
                try {
                  await sendResetPasswordEmail(currentUser.email);
                  setSuccessMsg(`Tautan reset kata sandi dikirim ke ${currentUser.email}.`);
                } catch (err: any) {
                  setErrorMsg(mapFirebaseAuthError(err));
                }
              }}
              className="text-[11px] font-bold text-[#0F8A5F] dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
            >
              Kirim Link Reset
            </button>
          </div>

          {errorMsg && (
            <div className="p-3.5 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 text-red-700 dark:text-red-400 text-xs font-semibold rounded-xl flex items-start gap-2.5">
              <Info className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="min-w-0 break-words">{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-xs font-semibold rounded-xl flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="min-w-0 break-words">{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4" id="form-manage-password">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Password Lama</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-gray-400">
                  <Lock className="w-4 h-4 text-gray-400" />
                </span>
                <input
                  type={showChangePass ? 'text' : 'password'}
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="Masukkan password saat ini"
                  className="w-full text-xs pl-10 pr-10 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                  id="input-old-password"
                />
                <button
                  type="button"
                  onClick={() => setShowChangePass(!showChangePass)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 dark:text-neutral-500 hover:text-gray-700 dark:hover:text-neutral-300 cursor-pointer"
                >
                  {showChangePass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Password Baru</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-gray-400">
                    <KeyRound className="w-4 h-4 text-gray-400" />
                  </span>
                  <input
                    type={showChangePass ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full text-xs pl-10 pr-3.5 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                    id="input-new-password"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Konfirmasi Password Baru</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-gray-400">
                    <KeyRound className="w-4 h-4 text-gray-400" />
                  </span>
                  <input
                    type={showChangePass ? 'text' : 'password'}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Ketik ulang password baru"
                    className="w-full text-xs pl-10 pr-3.5 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                    id="input-confirm-new-password"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 py-3 bg-scb-green hover:bg-emerald-700 disabled:opacity-60 active:scale-[0.99] text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer mt-2"
              id="btn-update-password"
            >
              <RefreshCw className={`w-4 h-4 ${isSubmitting ? 'animate-spin' : 'animate-spin-slow'}`} />
              <span>{isSubmitting ? 'Menyimpan...' : 'Simpan Kunci Baru'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 2. Email Verification Gate (Wajib 1 Kali)
  if (pendingVerifyUser) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-2 font-sans">
        <div className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-xl overflow-hidden">
          <div className="bg-amber-600 p-4 sm:p-6 text-white text-center space-y-2">
            <div className="mx-auto w-12 h-12 bg-white/15 rounded-2xl flex items-center justify-center">
              <MailCheck className="w-7 h-7 text-white" />
            </div>
            <h2 className="font-bold text-lg">Verifikasi Email Diperlukan (1x)</h2>
            <p className="text-xs text-amber-50/90 break-words">
              Akun <strong className="underline break-all">{pendingVerifyUser.email}</strong> belum memverifikasi alamat emailnya.
            </p>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            {errorMsg && (
              <div className="p-3.5 bg-red-50 dark:bg-red-950/25 border border-red-200 dark:border-red-900/40 text-red-700 dark:text-red-400 text-xs font-semibold rounded-xl flex items-start gap-2.5">
                <Info className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span className="min-w-0 break-words">{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400 text-xs font-semibold rounded-xl flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span className="min-w-0 break-words">{successMsg}</span>
              </div>
            )}

            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-600 dark:text-neutral-300 space-y-1.5 text-left">
              <p className="font-bold text-neutral-800 dark:text-neutral-100">Langkah Aktivasi:</p>
              <p>1. Buka kotak masuk (atau folder Spam) pada email <strong className="break-all">{pendingVerifyUser.email}</strong>.</p>
              <p>2. Klik tautan verifikasi yang dikirimkan oleh sistem.</p>
              <p>3. Kembali ke halaman ini lalu klik tombol hijau di bawah.</p>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleCheckVerificationAndProceed}
                className="w-full py-3 bg-[#0F8A5F] hover:bg-[#0D7752] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                id="btn-verify-check-enter"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isSubmitting ? 'Memeriksa Token...' : 'Saya Sudah Verifikasi, Masuk'}</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleResendVerificationLink}
                className="w-full py-2.5 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/30 dark:hover:bg-blue-950/50 text-blue-700 dark:text-blue-400 text-xs font-bold rounded-xl border border-blue-200 dark:border-blue-900/40 transition-all cursor-pointer flex items-center justify-center gap-2"
                id="btn-verify-resend"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Kirim Ulang Link</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSwitchAccountFromGate}
                className="w-full py-2.5 bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs font-bold rounded-xl border border-neutral-200 dark:border-neutral-700 transition-all cursor-pointer flex items-center justify-center gap-2"
                id="btn-verify-switch-account"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Ganti Akun</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. Not logged in: Login / Forgot Password / Register
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center p-2 font-sans">
      <div className="w-full max-w-md bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-xl overflow-hidden transition-all">
        {/* Top Header Decorator */}
        <div className="bg-scb-green p-4 sm:p-6 text-white text-center relative overflow-hidden">
          <div className="absolute -top-10 -right-10 w-28 h-28 bg-white/10 rounded-full blur-xl" />
          <div className="absolute -bottom-10 -left-10 w-28 h-28 bg-white/10 rounded-full blur-xl" />

          <div className="mx-auto w-12 h-12 bg-white rounded-xl flex items-center justify-center text-scb-green font-black text-2xl shadow-md mb-3">
            SC
          </div>
          <h2 className="font-bold text-xl tracking-tight">Portal Akun SCB-GO</h2>
          <p className="text-[11px] text-emerald-100 uppercase tracking-widest font-semibold mt-0.5">
            Sekolah Cendekia BAZNAS
          </p>
          <p className="text-xs text-emerald-50/80 mt-1.5 max-w-xs mx-auto">
            Autentikasi terverifikasi untuk pengajuan, jadwal, dan laporan kendaraan operasional sekolah.
          </p>
        </div>

        {/* Tab Selector (hidden in forgot password sub-view) */}
        {!forgotPasswordMode && (
          <div className="flex border-b border-gray-100 dark:border-neutral-800 bg-gray-50/50 dark:bg-neutral-800/40">
            <button
              type="button"
              onClick={() => {
                setActiveTab('login');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`flex-1 py-3.5 text-center text-xs font-bold uppercase tracking-wider transition-all border-b-2 cursor-pointer ${
                activeTab === 'login'
                  ? 'text-scb-green border-scb-green bg-white dark:bg-neutral-900 dark:text-emerald-400 dark:border-emerald-400'
                  : 'text-gray-400 border-transparent hover:text-gray-700 dark:hover:text-neutral-200'
              }`}
              id="tab-select-login"
            >
              <span className="flex items-center justify-center gap-2">
                <LogIn className="w-4 h-4" /> Masuk Akun
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('register');
                setErrorMsg('');
                setSuccessMsg('');
              }}
              className={`flex-1 py-3.5 text-center text-xs font-bold uppercase tracking-wider transition-all border-b-2 cursor-pointer ${
                activeTab === 'register'
                  ? 'text-scb-green border-scb-green bg-white dark:bg-neutral-900 dark:text-emerald-400 dark:border-emerald-400'
                  : 'text-gray-400 border-transparent hover:text-gray-700 dark:hover:text-neutral-200'
              }`}
              id="tab-select-register"
            >
              <span className="flex items-center justify-center gap-2">
                <UserPlus className="w-4 h-4" /> Daftar Akun
              </span>
            </button>
          </div>
        )}

        {/* Content body */}
        <div className="p-4 sm:p-6 md:p-8 space-y-6 bg-white dark:bg-neutral-900">
          {errorMsg && (
            <div className="p-3.5 bg-red-50 dark:bg-red-950/25 border border-red-200 dark:border-red-900/40 text-red-700 dark:text-red-400 text-xs font-semibold rounded-xl space-y-2 text-left" id="alert-error-auth">
              <div className="flex items-start gap-2.5">
                <Info className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span className="min-w-0 break-words">{errorMsg}</span>
              </div>
              {activeTab === 'login' && (lastAuthErrorCode === 'auth/invalid-credential' || lastAuthErrorCode === 'auth/user-not-found') && (
                <div className="pl-6 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const candidate = resolvedLoginPreview.email || (loginIdentifier.includes('@') ? loginIdentifier.trim().toLowerCase() : '');
                      if (candidate) setRegEmail(candidate);
                      setActiveTab('register');
                      setErrorMsg('');
                      setLastAuthErrorCode('');
                    }}
                    className="px-3 py-1.5 bg-white dark:bg-neutral-900 text-[#0F8A5F] dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded-lg text-[11px] font-bold hover:bg-emerald-50 dark:hover:bg-neutral-800 transition cursor-pointer"
                  >
                    Aktivasi / Daftar Akun Ini →
                  </button>
                </div>
              )}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/40 text-emerald-700 dark:text-emerald-400 text-xs font-semibold rounded-xl flex items-start gap-2.5 text-left" id="alert-success-auth">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span className="min-w-0 break-words">{successMsg}</span>
            </div>
          )}

          {/* Forgot / Set Password View */}
          {forgotPasswordMode ? (
            <form onSubmit={handleSendPasswordReset} className="space-y-4 text-left" id="form-reset-password">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-800 dark:text-neutral-100">Lupa / Atur Kata Sandi</h3>
                <button
                  type="button"
                  onClick={() => {
                    setForgotPasswordMode(false);
                    setErrorMsg('');
                    setSuccessMsg('');
                  }}
                  className="text-xs font-bold text-neutral-500 hover:text-scb-green inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                </button>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Masukkan alamat email akun Anda untuk menerima tautan pengaturan kata sandi baru via Firebase Auth.
              </p>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Email atau Username</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-gray-400">
                    <Mail className="w-4 h-4 text-gray-400" />
                  </span>
                  <input
                    type="text"
                    value={resetIdentifier}
                    onChange={(e) => setResetIdentifier(e.target.value)}
                    placeholder="nama@baznas.sch.id atau username"
                    className="w-full text-xs pl-10 pr-3.5 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                    id="input-reset-identifier"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 py-3 bg-scb-green hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer"
                id="btn-submit-reset-password"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? 'Mengirim Link...' : 'Kirim Link Atur Kata Sandi'}</span>
              </button>
            </form>
          ) : (
            <>
              {/* Form Login */}
              {activeTab === 'login' && (
                <form onSubmit={handleLogin} className="space-y-4" id="form-login-auth">
                  <div className="space-y-1.5 text-left">
                    <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Email atau Username</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-gray-400">
                        <Mail className="w-4 h-4 text-gray-400" />
                      </span>
                      <input
                        type="text"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="nama@baznas.sch.id atau username"
                        className="w-full text-xs pl-10 pr-3.5 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                        id="input-login-email"
                      />
                    </div>
                    {resolvedLoginPreview.matchedFromCache && resolvedLoginPreview.email ? (
                      <p className="text-[10px] text-[#0F8A5F] dark:text-emerald-400 font-semibold break-all">
                        Username dikenali di perangkat ini → {resolvedLoginPreview.email}
                      </p>
                    ) : (
                      <p className="text-[10px] text-neutral-400 dark:text-neutral-500">
                        Pada perangkat baru, gunakan alamat email lengkap Anda.
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 text-left">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Password Pengaman</label>
                      <button
                        type="button"
                        onClick={() => {
                          setResetIdentifier(loginIdentifier);
                          setForgotPasswordMode(true);
                          setErrorMsg('');
                          setSuccessMsg('');
                        }}
                        className="text-[11px] font-bold text-[#0F8A5F] dark:text-emerald-400 hover:underline cursor-pointer"
                        id="btn-open-forgot-password"
                      >
                        Lupa / Atur Kata Sandi?
                      </button>
                    </div>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-gray-400">
                        <Lock className="w-4 h-4 text-gray-400" />
                      </span>
                      <input
                        type={showLoginPass ? 'text' : 'password'}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Sandi keamanan akun Anda"
                        className="w-full text-xs pl-10 pr-10 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                        id="input-login-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPass(!showLoginPass)}
                        className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 dark:text-neutral-500 hover:text-gray-700 dark:hover:text-neutral-300 cursor-pointer"
                        id="btn-toggle-login-pass"
                      >
                        {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-scb-green hover:bg-emerald-700 disabled:opacity-60 active:scale-[0.99] text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer mt-2"
                    id="btn-submit-login"
                  >
                    <span>{isSubmitting ? 'Memeriksa Akun...' : 'Masuk Sekarang'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {/* Form Register */}
              {activeTab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-4" id="form-register-auth">
                  <div className="space-y-1.5 text-left">
                    <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Nama Lengkap</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                        <UserIcon className="w-4 h-4 text-gray-400" />
                      </span>
                      <input
                        type="text"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Contoh: Ust. Ahmad, S.Pd"
                        className="w-full text-xs pl-10 pr-3.5 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                        id="input-register-name"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 text-left">
                    <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Alamat Email</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                        <Mail className="w-4 h-4 text-gray-400" />
                      </span>
                      <input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="nama.pegawai@baznas.sch.id"
                        className="w-full text-xs pl-10 pr-3.5 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                        id="input-register-email"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 text-left">
                    <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Jabatan / Bagian</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                        <Briefcase className="w-4 h-4 text-gray-400" />
                      </span>
                      <input
                        type="text"
                        value={regJabatan}
                        onChange={(e) => setRegJabatan(e.target.value)}
                        placeholder="Contoh: Humas, Guru Tahfidz, Pembina OSIS"
                        className="w-full text-xs pl-10 pr-3.5 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                        id="input-register-jabatan"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Sandi (Password)</label>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                          <Lock className="w-4 h-4 text-gray-400" />
                        </span>
                        <input
                          type={showRegPass ? 'text' : 'password'}
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Min 6 karakter"
                          className="w-full text-xs pl-10 pr-10 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                          id="input-register-password"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPass(!showRegPass)}
                          className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 dark:text-neutral-500 hover:text-gray-700 dark:hover:text-neutral-300 cursor-pointer"
                          id="btn-toggle-reg-pass"
                        >
                          {showRegPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Konfirmasi Sandi</label>
                      <div className="relative">
                        <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none">
                          <Lock className="w-4 h-4 text-gray-400" />
                        </span>
                        <input
                          type={showRegPass ? 'text' : 'password'}
                          value={regPasswordConfirm}
                          onChange={(e) => setRegPasswordConfirm(e.target.value)}
                          placeholder="Ulangi sandi"
                          className="w-full text-xs pl-10 pr-3.5 py-3 border border-gray-300 dark:border-neutral-700 rounded-xl bg-transparent dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green transition-all"
                          id="input-register-password-confirm"
                        />
                      </div>
                    </div>
                  </div>

                  <p className="text-[10px] text-neutral-500 dark:text-neutral-400 text-left leading-relaxed">
                    Setelah mendaftar, Anda wajib memverifikasi email 1 kali dan menunggu persetujuan Super Admin Sarpras sebelum dapat masuk.
                  </p>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-scb-green hover:bg-emerald-700 disabled:opacity-60 active:scale-[0.99] text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer mt-2"
                    id="btn-submit-register"
                  >
                    <span>{isSubmitting ? 'Mendaftarkan...' : 'Daftar & Verifikasi Email'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
