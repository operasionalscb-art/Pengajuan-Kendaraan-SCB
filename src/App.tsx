import React, { useState, useEffect, useRef } from 'react';
import { Vehicle, Booking, AppNotification, AppRole, BookingStatus, UserProfile, EmailNotificationLog, EmailSettings } from './types';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import BookingForm from './components/BookingForm';
import BookingHistory from './components/BookingHistory';
import VehicleManager from './components/VehicleManager';
import ReportsView from './components/ReportsView';
import CalendarView from './components/CalendarView';
import AuthScreen from './components/AuthScreen';
import AccountManager from './components/AccountManager';
import EmailNotificationManager from './components/EmailNotificationManager';
import { APIProvider } from '@vis.gl/react-google-maps';

import { User } from 'firebase/auth';
import ErrorBoundary from './components/ErrorBoundary';

import { 
  seedInitialData,
  subscribeAuthState,
  reloadAndRefreshUserToken,
  syncVerifiedUserProfile,
  logoutFirebaseSession,
  clearAuthLocalCache,
  subscribeVehicles,
  subscribeBookings,
  subscribeNotifications,
  subscribeEmailLogs,
  subscribeEmailSettings,
  getEmailSettingsCached,
  addOrUpdateVehicle,
  deleteVehicleDoc,
  addOrUpdateBooking,
  updateBookingFields,
  deleteBookingDoc,
  addOrUpdateNotification,
  markNotificationReadDoc,
  deleteNotificationsBatch,
  deleteEmailLogDoc,
  saveEmailSettingsDoc
} from './lib/firebase';

import { 
  sendOperatorEmailNotification, 
  buildNewBookingEmailBody, 
  buildStatusChangeEmailBody 
} from './lib/emailNotifier';

import { 
  Bell, 
  MapPin, 
  Clock, 
  ShieldAlert, 
  Info, 
  LogOut, 
  Activity,
  Menu,
  ChevronDown,
  Sun,
  Moon,
  UserCheck,
  Lock
} from 'lucide-react';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState<boolean>(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // 1. Core State Managers (Populated via real-time Firestore sync)
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);
  const [emailLogs, setEmailLogs] = useState<EmailNotificationLog[]>([]);
  const [emailSettings, setEmailSettings] = useState<EmailSettings>({
    operatorEmail: 'operasional.scb@gmail.com, operator.scb@gmail.com',
    notifyNewBooking: true,
    notifyStatusChange: true,
    notifyUserRegistration: true,
    enableDirectMailto: true
  });
  const remindedIdsRef = useRef<Set<string>>(new Set());

  // Auth & Verification Gate State (driven strictly by Firebase Auth onAuthStateChanged)
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [unverifiedUser, setUnverifiedUser] = useState<User | null>(null);
  const [authBannerMessage, setAuthBannerMessage] = useState('');
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [currentRole, setCurrentRole] = useState<AppRole>('Pemohon');
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const lastNotifiedUidRef = useRef<string | null>(null);

  const isVerifiedActiveSession = Boolean(
    firebaseUser &&
    firebaseUser.emailVerified &&
    currentUser &&
    currentUser.isActive !== false
  );

  // Firebase Auth Root Gate: only unlock verified & active profiles
  useEffect(() => {
    let active = true;
    const unsubscribeAuth = subscribeAuthState(async (fbUser) => {
      if (!active) return;

      if (!fbUser) {
        setFirebaseUser(null);
        setUnverifiedUser(null);
        setCurrentUser(null);
        setCurrentRole('Pemohon');
        setVehicles([]);
        setBookings([]);
        setNotifications([]);
        setNotificationsLoaded(false);
        setEmailLogs([]);
        lastNotifiedUidRef.current = null;
        clearAuthLocalCache();
        setAuthReady(true);
        return;
      }

      setFirebaseUser(fbUser);

      let isVerified = fbUser.emailVerified;
      try {
        isVerified = await reloadAndRefreshUserToken(fbUser);
      } catch (err) {
        console.warn('Gagal menyegarkan status verifikasi user:', err);
      }
      if (!active) return;

      if (!isVerified) {
        setCurrentUser(null);
        setCurrentRole('Pemohon');
        setVehicles([]);
        setBookings([]);
        setNotifications([]);
        setNotificationsLoaded(false);
        setEmailLogs([]);
        setUnverifiedUser(fbUser);
        setCurrentTab('login');
        setAuthReady(true);
        return;
      }

      setUnverifiedUser(null);

      try {
        const syncResult = await syncVerifiedUserProfile(fbUser);
        if (!active) return;

        if (syncResult.status === 'ok' && syncResult.profile) {
          const safeProfile: UserProfile = {
            ...syncResult.profile,
          };
          delete safeProfile.password;
          setCurrentUser(safeProfile);
          setCurrentRole(safeProfile.role);
          setAuthBannerMessage('');
          localStorage.setItem('scb_active_user', JSON.stringify(safeProfile));
          localStorage.setItem('scb_role', safeProfile.role);
          setCurrentTab((prev) => (prev === 'login' ? 'dashboard' : prev));
        } else {
          if (syncResult.status === 'pending_approval') {
            setAuthBannerMessage(
              'Akun Anda sudah terverifikasi, namun masih menunggu persetujuan (approval) Super Admin Sarpras.'
            );
          } else if (syncResult.status === 'inactive') {
            setAuthBannerMessage(
              'Akses ditolak: akun Anda sedang dinonaktifkan atau ditolak oleh Super Admin Sarpras.'
            );
          } else {
            setAuthBannerMessage(
              'Profil akun tidak ditemukan di direktori staf Firestore. Hubungi Super Admin Sarpras atau gunakan tab "Daftar Akun".'
            );
          }
          setCurrentUser(null);
          setCurrentRole('Pemohon');
          setVehicles([]);
          setBookings([]);
          setNotifications([]);
          setNotificationsLoaded(false);
          setEmailLogs([]);
          await logoutFirebaseSession().catch(console.error);
          setFirebaseUser(null);
          setCurrentTab('login');
        }
      } catch (err) {
        console.error('Error syncing verified profile:', err);
        setCurrentUser(null);
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('quota exceeded') || msg.includes('resource-exhausted')) {
          setAuthBannerMessage('Kuota harian Firestore sedang penuh. Silakan coba lagi setelah reset kuota harian.');
        } else {
          setAuthBannerMessage('Gagal memverifikasi profil pengguna di Firestore. Periksa koneksi internet Anda lalu coba lagi.');
        }
        await logoutFirebaseSession().catch(console.error);
        setFirebaseUser(null);
      } finally {
        if (active) {
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
    };
  }, []);

  // Sync currentRole with currentUser's role when it changes
  useEffect(() => {
    if (currentUser) {
      setCurrentRole(currentUser.role);
      localStorage.setItem('scb_active_user', JSON.stringify(currentUser));
    }
  }, [currentUser]);

  // Auth-gated Private Firestore Subscriptions (ONLY active when user exists and emailVerified === true)
  useEffect(() => {
    if (!isVerifiedActiveSession) {
      setVehicles([]);
      setBookings([]);
      setNotifications([]);
      setNotificationsLoaded(false);
      return;
    }

    let active = true;
    let unsubVehicles: (() => void) | null = null;
    let unsubBookings: (() => void) | null = null;
    let unsubNotifs: (() => void) | null = null;

    seedInitialData().then(() => {
      if (!active) return;
      unsubVehicles = subscribeVehicles((data) => {
        setVehicles(data);
      });
      unsubBookings = subscribeBookings((data) => {
        setBookings(data);
      });
      unsubNotifs = subscribeNotifications((data) => {
        setNotifications(data);
        setNotificationsLoaded(true);
      });
    }).catch((err) => {
      console.error('Error seeding/subscribing to Firestore:', err);
    });

    return () => {
      active = false;
      if (unsubVehicles) unsubVehicles();
      if (unsubBookings) unsubBookings();
      if (unsubNotifs) unsubNotifs();
    };
  }, [isVerifiedActiveSession]);

  // Role- & tab-scoped lazy subscription for email logs (only reads Firestore when tab 'notifikasi-email' is opened)
  useEffect(() => {
    if (
      !isVerifiedActiveSession ||
      currentTab !== 'notifikasi-email' ||
      (currentUser?.role !== 'Super Admin' && currentUser?.role !== 'Operator')
    ) {
      return;
    }
    const unsub = subscribeEmailLogs((data) => {
      setEmailLogs(data);
    });
    return () => unsub();
  }, [isVerifiedActiveSession, currentTab, currentUser?.role]);

  // Cached email settings read once per TTL window; real-time listener only when editing in 'notifikasi-email' tab
  useEffect(() => {
    if (!isVerifiedActiveSession) return;
    let active = true;

    if (currentTab === 'notifikasi-email' && (currentUser?.role === 'Super Admin' || currentUser?.role === 'Operator')) {
      const unsub = subscribeEmailSettings((data) => {
        if (active) setEmailSettings(data);
      });
      return () => {
        active = false;
        unsub();
      };
    }

    getEmailSettingsCached().then((data) => {
      if (active) setEmailSettings(data);
    }).catch(console.error);

    return () => {
      active = false;
    };
  }, [isVerifiedActiveSession, currentTab, currentUser?.role]);

  // Redirect to safe tab if role or auth changes while on a restricted tab
  useEffect(() => {
    if (!currentUser) {
      if (currentTab !== 'dashboard' && currentTab !== 'login' && currentTab !== 'pengajuan') {
        setCurrentTab('dashboard');
      }
      return;
    }

    if (currentTab === 'pengguna' && currentRole !== 'Super Admin') {
      setCurrentTab('dashboard');
    } else if (
      (currentTab === 'kendaraan' || currentTab === 'notifikasi-email') &&
      currentRole !== 'Super Admin' &&
      currentRole !== 'Operator'
    ) {
      setCurrentTab('dashboard');
    }
  }, [currentTab, currentRole, currentUser]);

  // Dark mode state backed by LocalStorage
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('scb_dark_mode');
    return saved === 'true';
  });

  useEffect(() => {
    localStorage.setItem('scb_dark_mode', String(isDarkMode));
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // H-1 booking reminder trigger (gated on verified session & notificationsLoaded)
  useEffect(() => {
    if (!isVerifiedActiveSession || !notificationsLoaded || bookings.length === 0) return;

    const getTomorrowStr = () => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const tomorrowStr = getTomorrowStr();
    const tomorrowBooking = bookings.find(b => b.tanggal_mulai === tomorrowStr && b.status === 'Disetujui');
    const reminderId = `REMIND-${tomorrowStr}`;

    if (
      remindedIdsRef.current.has(reminderId) ||
      localStorage.getItem(`scb_reminded_${reminderId}`) === 'true'
    ) {
      return;
    }

    const alreadyExists = notifications.some(n => n.id === reminderId);
    if (alreadyExists) {
      remindedIdsRef.current.add(reminderId);
      localStorage.setItem(`scb_reminded_${reminderId}`, 'true');
      return;
    }

    if (tomorrowBooking) {
      remindedIdsRef.current.add(reminderId);
      localStorage.setItem(`scb_reminded_${reminderId}`, 'true');
      const v = vehicles.find(car => car.id === tomorrowBooking.kendaraan_id);
      const d = new Date();
      const timestampStr = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} 08:00`;

      const newReminder: AppNotification = {
        id: reminderId,
        title: 'Pengingat H-1 Keberangkatan',
        message: `PERINGATAN H-1: Peminjaman ${v?.nama_kendaraan || 'Kendaraan'} untuk kegiatan "${tomorrowBooking.kegiatan}" akan dimulai besok (${tomorrowBooking.tanggal_mulai}). Mohon koordinasi kelengkapan surat jalan.`,
        timestamp: timestampStr,
        isRead: false,
        type: 'warning'
      };

      addOrUpdateNotification(newReminder).catch(console.error);
    }
  }, [notificationsLoaded, bookings, vehicles, notifications]);

  useEffect(() => {
    localStorage.setItem('scb_role', currentRole);
  }, [currentRole]);

  // Handle addition of standard notification utilities
  const pushNotification = (title: string, message: string, type: 'info' | 'success' | 'warning' | 'alert') => {
    const timestampStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const formattedDate = new Date().toLocaleDateString('id-ID', { month: '2-digit', day: '2-digit' }).replace('/', '-');

    const nw: AppNotification = {
      id: `NOTIF-${Date.now()}`,
      title,
      message,
      timestamp: `${formattedDate} ${timestampStr}`,
      isRead: false,
      type
    };

    addOrUpdateNotification(nw).catch(console.error);
  };

  const handleClearNotifications = () => {
    if (notifications.length === 0) return;
    notifications.forEach((n) => {
      if (n.id.startsWith('REMIND-')) {
        remindedIdsRef.current.add(n.id);
        localStorage.setItem(`scb_reminded_${n.id}`, 'true');
      }
    });
    deleteNotificationsBatch(notifications.map((n) => n.id)).catch(console.error);
  };

  const handleMarkNotificationRead = (id: string) => {
    const target = notifications.find(n => n.id === id);
    if (target && !target.isRead) {
      markNotificationReadDoc(id).catch(console.error);
    }
  };


  // 2. Booking CRUD handlers
  const handleAddBooking = async (
    newBooking: Omit<Booking, 'id' | 'created_at'>, 
    asStatus: BookingStatus
  ): Promise<{ success: boolean; message: string }> => {
    const generatedId = `B-${Date.now()}`;
    const fullBooking: Booking = {
      ...newBooking,
      id: generatedId,
      created_at: new Date().toISOString(),
      ...(firebaseUser?.uid ? { created_by_uid: firebaseUser.uid } : {}),
      ...(currentUser?.email ? { created_by_email: currentUser.email.toLowerCase() } : {}),
    };

    try {
      await addOrUpdateBooking(fullBooking);
      
      // Send visual notification card
      const targetVehicle = vehicles.find(v => v.id === newBooking.kendaraan_id);
      if (asStatus === 'Draft') {
        pushNotification(
          'Pengajuan Disimpan ke Draft',
          `Peminjaman armada ${targetVehicle?.nama_kendaraan || 'sekolah'} disimpan sebagai draft sementara.`,
          'info'
        );
      } else {
        pushNotification(
          'Pengajuan Baru Terdaftar',
          `Pengajuan oleh ${newBooking.penanggung_jawab} untuk kegiatan "${newBooking.kegiatan}" terdaftar & notifikasi email dikirim ke Operator Sarpras.`,
          'warning'
        );

        // Dispatch automated email notification to Operator email addresses
        if (emailSettings.notifyNewBooking) {
          const { subject, body } = buildNewBookingEmailBody(fullBooking, targetVehicle?.nama_kendaraan);
          sendOperatorEmailNotification({
            recipientEmail: emailSettings.operatorEmail || 'operasional.scb@gmail.com, operator.scb@gmail.com',
            recipientName: 'Tim Operator Sarpras',
            recipientRole: 'Operator',
            subject,
            body,
            triggerEvent: 'Pengajuan Baru',
            bookingId: generatedId
          }).catch(console.error);
        }
      }
      return { success: true, message: 'Booking successfully added!' };
    } catch (error: any) {
      console.error('Error adding booking:', error);
      return { success: false, message: `Gagal menyimpan data ke server: ${error.message || error}` };
    }
  };

  // Update administrative booking status (partial field update + no-op guard)
  const handleUpdateBookingStatus = (bookingId: string, newStatus: BookingStatus) => {
    const b = bookings.find(item => item.id === bookingId);
    if (b) {
      if (b.status === newStatus) return;

      const titleText = `Status Pengajuan Diperbarui`;
      const v = vehicles.find(car => car.id === b.kendaraan_id);
      
      let messageText = `Pengajuan kegiatan "${b.kegiatan}" diubah statusnya menjadi ${newStatus}.`;
      let notifType: 'info' | 'success' | 'warning' | 'alert' = 'info';

      if (newStatus === 'Disetujui') {
        messageText = `Peminjaman ${v?.nama_kendaraan || 'Kendaraan'} untuk kegiatan "${b.kegiatan}" telah DISETUJUI oleh Admin Sarpras.`;
        notifType = 'success';
      } else if (newStatus === 'Ditolak') {
        messageText = `Pengajuan kendaraan untuk kegiatan "${b.kegiatan}" DITOLAK oleh Admin Sarpras karena waktu bentrok/keperluan lain.`;
        notifType = 'alert';
      } else if (newStatus === 'Selesai') {
        messageText = `Perjalanan armada ${v?.nama_kendaraan || 'Kendaraan'} selesai. Kunci kontak serta STNK telah diserahterimakan kembali.`;
        notifType = 'info';
      }

      pushNotification(titleText, messageText, notifType);
      updateBookingFields(b.id, { status: newStatus }).catch(console.error);

      // Dispatch automated email notification for status change
      if (emailSettings.notifyStatusChange) {
        const { subject, body } = buildStatusChangeEmailBody(b, newStatus, v?.nama_kendaraan);
        sendOperatorEmailNotification({
          recipientEmail: emailSettings.operatorEmail || 'operasional.scb@gmail.com, operator.scb@gmail.com',
          recipientName: b.penanggung_jawab || 'Pemohon',
          recipientRole: 'Pemohon',
          subject,
          body,
          triggerEvent: 'Perubahan Status Peminjaman',
          bookingId: b.id
        }).catch(console.error);
      }
    }
  };

  // Delete/Cancel booking
  const handleDeleteBooking = (bookingId: string) => {
    if (confirm('Apakah Anda yakin ingin menghapus atau membatalkan pengajuan peminjaman ini?')) {
      const bToDelete = bookings.find(b => b.id === bookingId);
      if (bToDelete) {
        deleteBookingDoc(bookingId).then(() => {
          pushNotification(
            'Pengajuan Dihapus',
            `Catatan peminjaman "${bToDelete.kegiatan || 'Peminjaman'}" telah dihapus secara permanen dari basis data.`,
            'alert'
          );
        }).catch(console.error);
      }
    }
  };

  // Shift/reschedule booking timeline (partial field update + no-op guard)
  const handleUpdateBookingTime = async (
    bookingId: string, 
    tanggalMulai: string, 
    jamMulai: string, 
    tanggalSelesai: string, 
    jamSelesai: string
  ): Promise<{ success: boolean; message: string }> => {
    const b = bookings.find(item => item.id === bookingId);
    if (b) {
      if (
        b.tanggal_mulai === tanggalMulai &&
        b.jam_mulai === jamMulai &&
        b.tanggal_selesai === tanggalSelesai &&
        b.jam_selesai === jamSelesai
      ) {
        return { success: true, message: 'Tidak ada perubahan jadwal.' };
      }
      try {
        await updateBookingFields(b.id, {
          tanggal_mulai: tanggalMulai,
          jam_mulai: jamMulai,
          tanggal_selesai: tanggalSelesai,
          jam_selesai: jamSelesai,
        });
        pushNotification(
          'Jadwal Penyesuaian Sukses',
          `Jadwal untuk kegiatan "${b.kegiatan}" disesuaikan ke tanggal ${tanggalMulai} pukul ${jamMulai} WIB.`,
          'info'
        );
        return { success: true, message: 'Booking time successfully rescheduled!' };
      } catch (error: any) {
        console.error('Error updating booking time:', error);
        return { success: false, message: `Gagal memperbarui jadwal di server: ${error.message || error}` };
      }
    }
    return { success: false, message: 'Booking tidak ditemukan.' };
  };


  // 3. Vehicle Master data handler modifiers (Admin-Only functions)
  const handleAddVehicle = async (newVehicle: Omit<Vehicle, 'id'>): Promise<boolean> => {
    const lastNum = vehicles.reduce((max, v) => {
      const match = v.id.match(/^V00(\d+)$/);
      if (match) {
        const num = parseInt(match[1], 10);
        return num > max ? num : max;
      }
      return max;
    }, 0);
    const generatedId = `V00${lastNum + 1}`;
    
    const fullVehicle: Vehicle = {
      ...newVehicle,
      id: generatedId
    };

    try {
      await addOrUpdateVehicle(fullVehicle);
      pushNotification(
        'Armada Sekolah Ditambahkan',
        `Mobil ${newVehicle.nama_kendaraan} siap dijadwalkan dalam aplikasi SCB-GO.`,
        'success'
      );
      return true;
    } catch (error) {
      console.error('Error adding vehicle:', error);
      return false;
    }
  };

  const handleUpdateVehicle = async (updatedVehicle: Vehicle): Promise<boolean> => {
    try {
      await addOrUpdateVehicle(updatedVehicle);
      pushNotification(
        'Armada Diperbarui',
        `Informasi spesifikasi armada ${updatedVehicle.nama_kendaraan} berhasil diselaraskan.`,
        'info'
      );
      return true;
    } catch (error) {
      console.error('Error updating vehicle:', error);
      return false;
    }
  };

  const handleDeleteVehicle = async (vehicleId: string): Promise<boolean> => {
    // Check if any booking is scheduled for this vehicle
    const activeAttachedBookings = bookings.filter(b => b.kendaraan_id === vehicleId && b.status !== 'Selesai' && b.status !== 'Ditolak');

    if (activeAttachedBookings.length > 0) {
      alert(`KENDARAAN SEDANG DIGUNAKAN: Mobil ini masih memiliki ${activeAttachedBookings.length} jadwal pemesanan aktif. Mohon batalkan/selesaikan jadwal sebelum menghapus.`);
      return false;
    }

    if (confirm('Apakah Anda yakin ingin menghapus data kendaraan ini secara permanen dari sistem?')) {
      const vToDelete = vehicles.find(v => v.id === vehicleId);
      if (vToDelete) {
        try {
          await deleteVehicleDoc(vehicleId);
          pushNotification(
            'Armada Dihapus',
            `Data mobil ${vToDelete.nama_kendaraan || 'Kendaraan'} telah dibersihkan dari database Sarpras.`,
            'alert'
          );
          return true;
        } catch (error) {
          console.error('Error deleting vehicle:', error);
          alert('Gagal menghapus data kendaraan dari database.');
          return false;
        }
      }
    }
    return false;
  };

  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    setUnverifiedUser(null);
    setAuthBannerMessage('');
    localStorage.setItem('scb_active_user', JSON.stringify(user));
    setCurrentRole(user.role);
    setCurrentTab('dashboard');

    const notifyKey = user.uid || user.email;
    lastNotifiedUidRef.current = notifyKey;
  };

  const handleLogout = async () => {
    try {
      await logoutFirebaseSession();
    } catch (err) {
      console.error('Error signing out:', err);
      clearAuthLocalCache();
    }
    setFirebaseUser(null);
    setUnverifiedUser(null);
    setCurrentUser(null);
    setCurrentRole('Pemohon');
    setVehicles([]);
    setBookings([]);
    setNotifications([]);
    setNotificationsLoaded(false);
    setEmailLogs([]);
    lastNotifiedUidRef.current = null;
    setCurrentTab('dashboard');
  };


  // Count variables to inject inside Sidebar badges
  const pendingApprovalsCount = bookings.filter(b => b.status === 'Menunggu Persetujuan').length;
  const unreadNotificationsCount = notifications.filter(n => !n.isRead).length;

  const activeUser: UserProfile = currentUser || {
    email: 'guest@baznas.sch.id',
    nama: 'Pegawai Cendekia (Tamu)',
    jabatan: 'Pegawai Sekolah',
    role: 'Pemohon'
  };

  const contentTree = (
    <div className="min-h-screen bg-[#F3F4F6] dark:bg-neutral-950 flex flex-col lg:flex-row antialiased font-sans text-neutral-800 dark:text-neutral-100 transition-colors duration-200">
      
      {/* Sidebar navigation system */}
      <Sidebar 
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        currentRole={currentRole}
        setCurrentRole={setCurrentRole}
        pendingApprovalsCount={pendingApprovalsCount}
        unreadNotificationsCount={unreadNotificationsCount}
        emailLogsCount={emailLogs.length}
        currentUser={currentUser}
        onLogout={handleLogout}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
      />

      {/* Main Content Workspace viewport */}
      <main className="flex-1 min-w-0 flex flex-col min-h-screen overflow-x-hidden">
        {mapsQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        
        {/* Desktop Top Nav Header */}
        <header className="hidden lg:flex items-center justify-between h-20 bg-white dark:bg-neutral-900 px-8 border-b border-neutral-200 dark:border-neutral-800 shrink-0 select-none transition-colors duration-200 gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-black text-neutral-800 dark:text-neutral-100 tracking-tight flex items-center gap-2">
              <span className="w-1.5 h-6 bg-[#0F8A5F] rounded-full inline-block shrink-0" />
              SCB-GO <span className="text-xs text-[#0F8A5F] dark:text-[#E7F3EF] bg-green-50 dark:bg-[#0F8A5F]/25 px-2 py-0.5 rounded-full font-extrabold tracking-normal truncate">Sekolah Cendekia BAZNAS</span>
            </h1>
            <p className="text-xs text-neutral-400 dark:text-neutral-500 font-medium truncate">Sistem Pembeda & Manajemen Peminjaman Operasional Sekolah anti Bentrok</p>
          </div>

          {/* User profile, Dark Mode toggle, & Role status widget */}
          <div className="flex items-center gap-4 xl:gap-6 shrink-0">
            
            {/* Dark Mode Toggle Button */}
            <button
              type="button"
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2.5 bg-gray-100 dark:bg-neutral-800 hover:bg-gray-200 dark:hover:bg-neutral-700 text-gray-600 dark:text-neutral-300 rounded-xl transition-all cursor-pointer shadow-sm active:scale-95 flex items-center justify-center border border-gray-200 dark:border-neutral-700"
              title={isDarkMode ? "Aktifkan Mode Terang" : "Aktifkan Mode Gelap"}
              id="btn-toggle-dark-mode-desktop"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-gray-600" />}
            </button>

            <div className="text-right min-w-0 max-w-[220px]">
              <p className="text-xs font-bold text-neutral-700 dark:text-neutral-200 truncate">{activeUser.nama}</p>
              <p className="text-[10px] text-neutral-400 dark:text-neutral-400 font-semibold truncate">{activeUser.email} ({activeUser.jabatan})</p>
            </div>
            
            <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-[#0F8A5F] to-emerald-400 text-white flex items-center justify-center font-bold shadow-md shrink-0">
              {currentRole === 'Super Admin' ? 'ADM' : currentRole === 'Operator' ? 'OPR' : 'PEM'}
            </div>
          </div>
        </header>

        {/* Dynamic Inner Tab Router */}
        <div className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl w-full min-w-0 mx-auto space-y-6 sm:space-y-8">
          
          {currentTab === 'login' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <AuthScreen 
                onLoginSuccess={handleLoginSuccess} 
                currentUser={currentUser}
                onLogout={handleLogout}
                unverifiedUser={unverifiedUser}
                authBannerMessage={authBannerMessage}
                onClearAuthBanner={() => setAuthBannerMessage('')}
              />
            </div>
          )}

          {currentTab === 'dashboard' && (
            <div className="space-y-8 animate-in fade-in duration-150">
              <Dashboard 
                vehicles={vehicles}
                bookings={bookings}
                notifications={notifications}
                currentRole={currentRole}
                onClearNotifications={handleClearNotifications}
                onMarkNotificationRead={handleMarkNotificationRead}
                onNavigateToTab={setCurrentTab}
                currentUser={currentUser}
              />
              
              {/* Embed Calendar directly in Dashboard only for verified authenticated sessions */}
              {currentUser && (
                <CalendarView 
                  bookings={bookings} 
                  vehicles={vehicles} 
                />
              )}
            </div>
          )}

          {currentTab === 'pengajuan' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {currentUser ? (
                <BookingForm 
                  vehicles={vehicles}
                  bookings={bookings}
                  onSubmitBooking={handleAddBooking}
                  onSuccess={() => setCurrentTab('riwayat')}
                  currentUser={currentUser}
                />
              ) : (
                <div className="max-w-md mx-auto bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-xl p-6 sm:p-8 text-center space-y-6">
                  <div className="w-16 h-16 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mx-auto shadow-inner">
                    <ShieldAlert className="w-8 h-8" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-neutral-100">Akses Terbatas</h2>
                    <p className="text-xs text-gray-500 dark:text-neutral-400 leading-relaxed">
                      Mohon maaf, fitur pengajuan peminjaman kendaraan hanya dapat diakses dan dilihat oleh akun pegawai yang sudah terdaftar. Silakan masuk atau daftarkan akun baru Anda terlebih dahulu.
                    </p>
                  </div>
                  <div className="pt-2 flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={() => setCurrentTab('login')}
                      className="flex-1 py-3 bg-scb-green hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>Masuk / Daftar Akun</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentTab('dashboard')}
                      className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-gray-700 dark:text-neutral-300 text-xs font-bold rounded-xl border border-gray-200 dark:border-neutral-700 transition-all cursor-pointer"
                    >
                      Kembali ke Dashboard
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {currentTab === 'riwayat' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <BookingHistory 
                bookings={bookings}
                vehicles={vehicles}
                currentRole={currentRole}
                onUpdateStatus={handleUpdateBookingStatus}
                onDeleteBooking={handleDeleteBooking}
                onUpdateBookingTime={handleUpdateBookingTime}
              />
            </div>
          )}

          {currentTab === 'kendaraan' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <VehicleManager 
                vehicles={vehicles}
                onAddVehicle={handleAddVehicle}
                onUpdateVehicle={handleUpdateVehicle}
                onDeleteVehicle={handleDeleteVehicle}
              />
            </div>
          )}

          {currentTab === 'pengguna' && currentRole === 'Super Admin' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <AccountManager 
                currentUser={currentUser}
                onUpdateCurrentUser={setCurrentUser}
                pushNotification={pushNotification}
              />
            </div>
          )}

          {currentTab === 'notifikasi-email' && (currentRole === 'Super Admin' || currentRole === 'Operator') && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <EmailNotificationManager 
                emailLogs={emailLogs}
                emailSettings={emailSettings}
                onSaveSettings={(settings) => {
                  setEmailSettings(settings);
                  saveEmailSettingsDoc(settings).catch(console.error);
                }}
                onDeleteLog={deleteEmailLogDoc}
                currentUser={currentUser}
                currentRole={currentRole}
              />
            </div>
          )}

          {currentTab === 'laporan' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <ReportsView 
                bookings={bookings}
                vehicles={vehicles}
              />
            </div>
          )}

        </div>

      </main>

    </div>
  );

  const renderedTree = !authReady ? (
    <div className="min-h-screen bg-[#F3F4F6] dark:bg-neutral-950 flex items-center justify-center p-6 font-sans">
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#0F8A5F] text-white font-black text-xl flex items-center justify-center shadow-md animate-pulse">
          SC
        </div>
        <p className="text-xs font-bold text-neutral-600 dark:text-neutral-300">
          Memeriksa sesi autentikasi SCB-GO...
        </p>
      </div>
    </div>
  ) : contentTree;

  if (GOOGLE_MAPS_API_KEY) {
    return (
      <ErrorBoundary>
        <APIProvider
          apiKey={GOOGLE_MAPS_API_KEY}
          libraries={['places', 'marker', 'routes']}
          language="id"
          region="ID"
        >
          {renderedTree}
        </APIProvider>
      </ErrorBoundary>
    );
  }

  return <ErrorBoundary>{renderedTree}</ErrorBoundary>;
}
