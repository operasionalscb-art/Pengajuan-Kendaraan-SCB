import React, { useState } from 'react';
import { Booking, Vehicle, AppNotification, AppRole, UserProfile } from '../types';
import { 
  Car, 
  Clock, 
  MapPin, 
  CheckCircle2, 
  AlertCircle, 
  Bell, 
  ShieldAlert, 
  Calendar, 
  TrendingUp, 
  Award,
  Users,
  ChevronRight,
  Info,
  Check,
  Zap,
  Wrench,
  Ban
} from 'lucide-react';

interface DashboardProps {
  vehicles: Vehicle[];
  bookings: Booking[];
  notifications: AppNotification[];
  currentRole: AppRole;
  onClearNotifications: () => void;
  onMarkNotificationRead: (id: string) => void;
  onNavigateToTab: (tabId: string) => void;
  currentUser: UserProfile | null;
}

export default function Dashboard({
  vehicles,
  bookings,
  notifications,
  currentRole,
  onClearNotifications,
  onMarkNotificationRead,
  onNavigateToTab,
  currentUser
}: DashboardProps) {
  // Today's date is computed dynamically from the actual local date
  const getTodayStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const TODAY_STR = getTodayStr();

  // Calculations for Ringkasan cards:
  // 1. Total available vehicles (Status is 'Tersedia' OR actually ready)
  const totalAvailableVehicles = vehicles.filter(v => v.status === 'Tersedia').length;

  // 2. Vehicles currently in use (Approved booking scheduled for today)
  const activeBookingsToday = bookings.filter(b => {
    return b.status === 'Disetujui' && 
           TODAY_STR >= b.tanggal_mulai && 
           TODAY_STR <= b.tanggal_selesai;
  });
  
  const vehiclesInUseCount = new Set(activeBookingsToday.map(b => b.kendaraan_id)).size;

  // 3. Pending approvals
  const pendingApprovalsCount = bookings.filter(b => b.status === 'Menunggu Persetujuan').length;

  // 4. Today's agenda list
  const todayAgenda = bookings.filter(b => {
    return TODAY_STR >= b.tanggal_mulai && TODAY_STR <= b.tanggal_selesai && b.status !== 'Draft' && b.status !== 'Ditolak';
  });

  // Calculate some simple usage indicators
  const draftBookingsCount = bookings.filter(b => b.status === 'Draft').length;

  // Separate notifications based on role for clean display
  // e.g. Admin sees admin-centric audit alerts, Pemohon sees scheduling approval confirmations
  const visibleNotifications = notifications.slice(0, 5); // Limit to top 5 recent announcements

  const getTodayBooking = (vehicleId: string) => {
    return bookings.find(b => {
      return b.kendaraan_id === vehicleId &&
             b.status === 'Disetujui' && 
             TODAY_STR >= b.tanggal_mulai && 
             TODAY_STR <= b.tanggal_selesai;
    });
  };

  // Public non-sensitive portal view before verified login
  if (!currentUser) {
    return (
      <div className="space-y-6 animate-in fade-in duration-150">
        <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-400 rounded-xl shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <div className="text-left space-y-1 min-w-0">
              <h4 className="text-xs font-bold text-amber-950 dark:text-amber-300">Halaman Publik SCB-GO (Belum Masuk Akun)</h4>
              <p className="text-[11px] text-amber-700/90 dark:text-amber-400 leading-normal">
                Data jadwal peminjaman, daftar armada aktif, notifikasi internal, dan laporan statistik dilindungi oleh autentikasi email terverifikasi. Silakan masuk atau daftarkan akun staf Anda.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToTab('login')}
            className="w-full sm:w-auto px-4 py-2.5 bg-[#0F8A5F] hover:bg-[#0D7752] text-white font-bold text-xs rounded-xl shadow-md transition whitespace-nowrap cursor-pointer active:scale-95 shrink-0"
            id="btn-public-login-cta"
          >
            Masuk / Daftar Akun
          </button>
        </div>

        {/* Visual BAZNAS Brand Hero Card */}
        <div className="bg-gradient-to-r from-[#0F8A5F] via-[#0D7752] to-[#0A5339] rounded-2xl p-5 sm:p-6 md:p-8 text-white shadow-md relative overflow-hidden">
          <div className="absolute right-0 bottom-0 opacity-15 translate-x-8 translate-y-8 select-none pointer-events-none">
            <Car className="w-40 h-40 sm:w-64 sm:h-64 text-white" />
          </div>

          <div className="relative z-10 space-y-3 max-w-2xl text-left">
            <span className="inline-flex items-center gap-1.5 bg-green-700/40 border border-green-500/45 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest text-green-100">
              <Zap className="w-3.5 h-3.5 text-yellow-300 fill-yellow-300 shrink-0" /> Portal Resmi Operasional SCB
            </span>
            <h2 className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight">
              SCB-GO — Manajemen Armada &amp; Peminjaman Kendaraan
            </h2>
            <p className="text-xs md:text-sm text-green-100 leading-relaxed font-medium">
              Sistem manajemen peminjaman kendaraan operasional Sekolah Cendekia BAZNAS (SCB) dengan validasi jadwal anti-bentrok, verifikasi email 1 kali, dan persetujuan terpusat oleh Tim Sarpras.
            </p>

            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigateToTab('login')}
                className="py-2.5 px-5 bg-white text-[#0F8A5F] hover:bg-neutral-50 active:scale-95 font-bold text-xs rounded-xl transition duration-150 shadow-md cursor-pointer"
              >
                Masuk Akun Staf
              </button>
              <button
                type="button"
                onClick={() => onNavigateToTab('login')}
                className="py-2.5 px-5 bg-green-700 hover:bg-green-800 text-white font-bold text-xs rounded-xl border border-green-500/50 transition cursor-pointer"
              >
                Daftar Akun Baru
              </button>
            </div>
          </div>
        </div>

        {/* Non-sensitive summary cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 text-left">
          <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 p-5 shadow-sm space-y-2">
            <div className="w-10 h-10 bg-[#E7F3EF] dark:bg-[#0F8A5F]/20 text-scb-green dark:text-emerald-400 rounded-xl flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-gray-900 dark:text-neutral-100">1. Verifikasi Email &amp; Aktivasi</h3>
            <p className="text-xs text-gray-500 dark:text-neutral-400 leading-relaxed">
              Setiap akun staf wajib memverifikasi email 1 kali dan berstatus aktif sebelum dapat melihat jadwal maupun mengajukan kendaraan.
            </p>
          </div>

          <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 p-5 shadow-sm space-y-2">
            <div className="w-10 h-10 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 rounded-xl flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-gray-900 dark:text-neutral-100">2. Validasi Anti-Bentrok</h3>
            <p className="text-xs text-gray-500 dark:text-neutral-400 leading-relaxed">
              Sistem mengecek kapasitas kursi penumpang serta mendeteksi bentrokan jadwal kendaraan secara otomatis sebelum pengajuan dikirim.
            </p>
          </div>

          <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 p-5 shadow-sm space-y-2">
            <div className="w-10 h-10 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-xl flex items-center justify-center">
              <Award className="w-5 h-5" />
            </div>
            <h3 className="font-bold text-sm text-gray-900 dark:text-neutral-100">3. Persetujuan &amp; Rekap Sarpras</h3>
            <p className="text-xs text-gray-500 dark:text-neutral-400 leading-relaxed">
              Operator dan Super Admin Sarpras memantau pengajuan, menyetujui penggunaan armada, serta mengekspor statistik perjalanan sekolah.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* Visual BAZNAS Brand Mascot Card */}
      <div className="bg-gradient-to-r from-[#0F8A5F] via-[#0D7752] to-[#0A5339] rounded-2xl p-5 sm:p-6 text-white shadow-md relative overflow-hidden">
        <div className="absolute right-0 bottom-0 opacity-15 translate-x-8 translate-y-8 select-none pointer-events-none">
          <Car className="w-40 h-40 sm:w-64 sm:h-64 text-white" />
        </div>
        
        <div className="relative z-10 space-y-2 max-w-xl text-left">
          <span className="inline-flex items-center gap-1.5 bg-green-700/40 border border-green-500/45 px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest text-green-100">
            <Zap className="w-3.5 h-3.5 text-yellow-300 fill-yellow-300 shrink-0" /> Selamat Datang di SCB-GO
          </span>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight">Portal Manajemen Armada & Peminjaman Kendaraan</h2>
          <p className="text-xs text-green-100 leading-relaxed font-medium">Sekolah Cendekia BAZNAS (SCB). Pastikan untuk mengecek ketersediaan kendaraan pada kalender dan lakukan pengajuan bebas hambatan serta tertib operasional.</p>
          
          <div className="pt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigateToTab('pengajuan')}
              className="py-2 px-4 bg-white text-[#0F8A5F] hover:bg-neutral-50 active:scale-95 font-bold text-xs rounded-xl transition duration-150 shadow-md cursor-pointer"
            >
              Ajukan Peminjaman
            </button>
            <button
              type="button"
              onClick={() => {
                const cal = document.getElementById('calendar-section');
                if (cal) cal.scrollIntoView({ behavior: 'smooth' });
              }}
              className="py-2 px-4 bg-green-700 hover:bg-green-800 text-white font-bold text-xs rounded-xl border border-green-600 transition cursor-pointer"
            >
              Lihat Kalender Kerja
            </button>
          </div>
        </div>
      </div>

      {/* Ringkasan Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        
        {/* Card 1: Available Vehicles */}
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3 transition-all hover:scale-[1.01] duration-150">
          <div className="space-y-1.5 text-left min-w-0">
            <span className="text-[10px] text-gray-500 dark:text-neutral-400 font-extrabold uppercase tracking-wide block">Tersedia</span>
            <p className="text-2xl font-bold text-gray-900 dark:text-neutral-100 tabular-nums">{totalAvailableVehicles} <span className="text-sm text-gray-400 dark:text-neutral-500 font-normal">Unit</span></p>
            <p className="text-[10px] text-gray-400 dark:text-neutral-500 font-medium truncate">Dari total {vehicles.length} armada sekolah</p>
          </div>
          <div className="bg-[#E7F3EF] dark:bg-[#0F8A5F]/20 text-scb-green dark:text-emerald-400 p-3.5 sm:p-4 rounded-xl shrink-0">
            <Car className="w-6 h-6" />
          </div>
        </div>

        {/* Card 2: Vehicles currently in use */}
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3 transition-all hover:scale-[1.01] duration-150">
          <div className="space-y-1.5 text-left min-w-0">
            <span className="text-[10px] text-gray-500 dark:text-neutral-400 font-extrabold uppercase tracking-wide block">Digunakan</span>
            <p className="text-2xl font-bold text-gray-900 dark:text-neutral-100 tabular-nums">{vehiclesInUseCount} <span className="text-sm text-gray-400 dark:text-neutral-500 font-normal">Unit</span></p>
            <p className="text-[10px] text-gray-400 dark:text-neutral-500 font-medium truncate">Terjadwal aktif hari ini ({TODAY_STR})</p>
          </div>
          <div className="bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 p-3.5 sm:p-4 rounded-xl shrink-0">
            <Clock className="w-6 h-6" />
          </div>
        </div>

        {/* Card 3: Pending approvals */}
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3 transition-all hover:scale-[1.01] duration-150">
          <div className="space-y-1.5 text-left min-w-0">
            <span className="text-[10px] text-gray-500 dark:text-neutral-400 font-extrabold uppercase tracking-wide block">Pending</span>
            <p className="text-2xl font-bold text-gray-900 dark:text-neutral-100 tabular-nums">{pendingApprovalsCount} <span className="text-sm text-gray-400 dark:text-neutral-500 font-normal">Antrean</span></p>
            <p className="text-[10px] text-gray-400 dark:text-neutral-500 font-medium truncate">Butuh approval segera oleh admin</p>
          </div>
          <div className="bg-orange-50 dark:bg-amber-950/40 text-orange-600 dark:text-amber-400 p-3.5 sm:p-4 rounded-xl shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
        </div>

        {/* Card 4: Draft bookings */}
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3 transition-all hover:scale-[1.01] duration-150">
          <div className="space-y-1.5 text-left min-w-0">
            <span className="text-[10px] text-gray-500 dark:text-neutral-400 font-extrabold uppercase tracking-wide block">Hari Ini</span>
            <p className="text-2xl font-bold text-gray-900 dark:text-neutral-100 tabular-nums">{todayAgenda.length} <span className="text-sm text-gray-400 dark:text-neutral-500 font-normal">Kegiatan</span></p>
            <p className="text-[10px] text-gray-400 dark:text-neutral-500 font-medium truncate">Draft tersimpan: {draftBookingsCount} item</p>
          </div>
          <div className="bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 p-3.5 sm:p-4 rounded-xl shrink-0">
            <Calendar className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Main split sections: Today schedule & Notification hub */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
        
        {/* LEFT COLUMN: Jadwal Hari Ini (Today's Scheduled Runs) */}
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-sm p-4 sm:p-6 lg:col-span-7 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-3.5">
            <div className="flex items-center gap-2 min-w-0">
              <Calendar className="w-5 h-5 text-[#0F8A5F] dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-neutral-800 dark:text-neutral-100 truncate">Jadwal Penggunaan Hari Ini</h3>
                <p className="text-[10px] text-neutral-400 dark:text-neutral-500 truncate">Dua arah perjalanan aktif pada tanggal {TODAY_STR}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateToTab('riwayat')}
              className="text-xs font-bold text-[#0F8A5F] dark:text-emerald-400 hover:underline inline-flex items-center gap-0.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              Lihat Semua <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {todayAgenda.length === 0 ? (
            <div className="py-12 text-center text-neutral-400 space-y-2 whitespace-normal">
              <div className="bg-neutral-50 dark:bg-neutral-800 p-3 rounded-full w-10 h-10 flex items-center justify-center mx-auto text-neutral-400 dark:text-neutral-500">
                <Info className="w-5 h-5" />
              </div>
              <p className="font-bold text-xs text-neutral-500 dark:text-neutral-300">Tidak ada peminjaman kendaraan hari ini.</p>
              <p className="text-[10px] text-neutral-400 dark:text-neutral-500">Seluruh armada sekolah terparkir dalam kondisi aman.</p>
            </div>
          ) : (
            <div className="relative border-l border-neutral-200 dark:border-neutral-800 pl-4 ml-2 space-y-5">
              {todayAgenda.map((item) => {
                const v = vehicles.find(car => car.id === item.kendaraan_id);
                
                return (
                  <div key={item.id} className="relative group space-y-1.5 min-w-0">
                    {/* Circle marker timeline style */}
                    <span className={`absolute -left-[22px] top-1.5 w-3 h-3 rounded-full border-2 border-white dark:border-neutral-900 ring-1 ${
                      item.status === 'Selesai' ? 'bg-blue-500 ring-blue-300' : 'bg-emerald-500 ring-emerald-300'
                    }`} />
                    
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-neutral-400 dark:text-neutral-500 uppercase tracking-tight">
                        {item.jam_mulai} - {item.jam_selesai} WIB
                      </span>
                      <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                        item.status === 'Selesai' 
                          ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300' 
                          : 'bg-emerald-50 dark:bg-emerald-950/40 text-[#0F8A5F] dark:text-emerald-400'
                      }`}>
                        {item.status}
                      </span>
                    </div>

                    <h4 className="font-extrabold text-xs text-neutral-800 dark:text-neutral-100 break-words">{item.kegiatan}</h4>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 font-semibold flex items-start gap-1 break-words">
                      <MapPin className="w-3 h-3 shrink-0 mt-0.5" /> <span>Ke: {item.tujuan}</span>
                    </p>
                    
                    <div className="p-2.5 bg-neutral-50 dark:bg-neutral-800/70 rounded-lg text-[10px] border border-neutral-200 dark:border-neutral-800 leading-relaxed font-semibold text-neutral-500 dark:text-neutral-400 flex flex-wrap items-center justify-between gap-2">
                      <span className="min-w-0">Mobil: <strong className="text-neutral-700 dark:text-neutral-200">{v?.nama_kendaraan} ({v?.nomor_polisi})</strong></span>
                      <span className="text-neutral-400 dark:text-neutral-500 uppercase shrink-0">PJ: {item.penanggung_jawab.split(',')[0]}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Real-Time In-App System Notifications Center */}
        <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-sm p-4 sm:p-6 lg:col-span-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800 pb-3.5">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-5 h-5 text-[#0F8A5F] dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-neutral-800 dark:text-neutral-100 truncate">Notifikasi Sistem</h3>
                <p className="text-[10px] text-neutral-400 dark:text-neutral-500 truncate">Dengar kabar pengajuan & memo aktivitas</p>
              </div>
            </div>
            
            {visibleNotifications.length > 0 && (
              <button
                type="button"
                onClick={onClearNotifications}
                className="text-xs font-bold text-red-500 dark:text-red-400 hover:underline cursor-pointer shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          {visibleNotifications.length === 0 ? (
            <div className="py-12 text-center text-neutral-400 space-y-2 whitespace-normal">
              <div className="bg-neutral-50 dark:bg-neutral-800 p-3 rounded-full w-10 h-10 flex items-center justify-center mx-auto text-neutral-300 dark:text-neutral-600">
                <Bell className="w-5 h-5" />
              </div>
              <p className="font-bold text-xs text-neutral-500 dark:text-neutral-300">Belum ada notifikasi baru.</p>
              <p className="text-[10px] text-neutral-400 dark:text-neutral-500">Seluruh status pengajuan Anda termonitor dengan baik.</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
              {visibleNotifications.map((n) => {
                // Color tags based on type
                const styleType = () => {
                  switch (n.type) {
                    case 'success':
                      return 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/30';
                    case 'warning':
                      return 'bg-yellow-50 dark:bg-amber-950/20 text-yellow-900 dark:text-amber-400 border-yellow-200 dark:border-yellow-900/30';
                    case 'alert':
                      return 'bg-red-50 dark:bg-red-950/20 text-red-950 dark:text-red-400 border-red-200 dark:border-red-900/30';
                    default:
                      return 'bg-neutral-50 dark:bg-neutral-800/70 text-neutral-800 dark:text-neutral-300 border-neutral-200 dark:border-neutral-800';
                  }
                };

                return (
                  <div 
                    key={n.id} 
                    onClick={() => onMarkNotificationRead(n.id)}
                    className={`p-3 rounded-xl border flex gap-2 w-full transition text-left cursor-pointer hover:shadow-xs relative ${
                      !n.isRead ? 'ring-1 ring-[#0F8A5F]/20 dark:ring-emerald-400/20' : 'opacity-70'
                    } ${styleType()}`}
                  >
                    <div className="space-y-1 flex-1 min-w-0 select-none">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {!n.isRead && (
                            <span className="w-1.5 h-1.5 bg-[#0F8A5F] dark:bg-emerald-400 rounded-full shrink-0" />
                          )}
                          <h4 className="font-extrabold text-[11px] tracking-tight truncate">{n.title}</h4>
                        </div>
                        <span className="text-[9px] text-neutral-500 dark:text-neutral-400 font-mono leading-none shrink-0 mt-0.5">{n.timestamp}</span>
                      </div>
                      <p className="text-[10px] font-semibold leading-relaxed text-slate-800 dark:text-neutral-300 break-words">{n.message}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* SEKSI DAFTAR KENDARAAN & STATUS REAL-TIME */}
      <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-gray-200 dark:border-neutral-800 shadow-sm p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="bg-[#E7F3EF] dark:bg-[#0F8A5F]/20 p-2 rounded-xl text-scb-green dark:text-emerald-400 shrink-0">
              <Car className="w-5 h-5" />
            </div>
            <div className="text-left min-w-0">
              <h3 className="font-bold text-sm text-neutral-800 dark:text-neutral-100">Status Ketersediaan Armada Hari Ini</h3>
              <p className="text-[10px] text-neutral-400 dark:text-neutral-500">Status real-time armada Sekolah Cendekia BAZNAS tanggal {TODAY_STR}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
              <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse inline-block" /> Tersedia
            </span>
            <span className="flex items-center gap-1.5 text-[10px] font-bold text-blue-600 dark:text-blue-400">
              <span className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-pulse inline-block" /> Sedang Digunakan
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {vehicles.map((v) => {
            const todayBooking = getTodayBooking(v.id);
            
            // Determine active/dynamic status
            let activeStatus: 'Tersedia' | 'Sedang Digunakan' | 'Dalam Perbaikan' | 'Nonaktif' = 'Tersedia';
            if (v.status === 'Dalam Perbaikan') {
              activeStatus = 'Dalam Perbaikan';
            } else if (v.status === 'Nonaktif') {
              activeStatus = 'Nonaktif';
            } else if (todayBooking) {
              activeStatus = 'Sedang Digunakan';
            }

            return (
              <div 
                key={v.id} 
                className="group bg-white dark:bg-neutral-800/60 rounded-2xl border border-gray-200 dark:border-neutral-800 p-4 transition-all duration-200 hover:shadow-md hover:border-scb-green/25 dark:hover:border-emerald-500/25 flex flex-col justify-between min-w-0"
              >
                <div className="space-y-3">
                  {/* Header: Name and Plate */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5 text-left min-w-0 flex-1">
                      <h4 className="font-extrabold text-xs text-neutral-800 dark:text-neutral-200 group-hover:text-scb-green dark:group-hover:text-emerald-400 transition-colors truncate">{v.nama_kendaraan}</h4>
                      <p className="text-[10px] text-neutral-400 dark:text-neutral-500 font-mono tracking-wider font-extrabold">{v.nomor_polisi}</p>
                    </div>
                    
                    {/* Dynamic Badge */}
                    <span className={`inline-flex items-center gap-1 text-[9px] uppercase font-black px-2.5 py-1 rounded-full border shrink-0 ${
                      activeStatus === 'Tersedia' 
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/40'
                        : activeStatus === 'Sedang Digunakan'
                        ? 'bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-900/40'
                        : activeStatus === 'Dalam Perbaikan'
                        ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/40'
                        : 'bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/40'
                    }`}>
                      {activeStatus === 'Tersedia' && <CheckCircle2 className="w-3 h-3" />}
                      {activeStatus === 'Sedang Digunakan' && <Clock className="w-3 h-3 animate-pulse" />}
                      {activeStatus === 'Dalam Perbaikan' && <Wrench className="w-3 h-3" />}
                      {activeStatus === 'Nonaktif' && <Ban className="w-3 h-3" />}
                      {activeStatus}
                    </span>
                  </div>

                  {/* Specs: Type & Capacity */}
                  <div className="flex items-center justify-between gap-2 text-[10px] text-neutral-500 dark:text-neutral-400 bg-neutral-50 dark:bg-neutral-900/50 rounded-xl px-3 py-2 font-semibold">
                    <span className="flex items-center gap-1 text-neutral-600 dark:text-neutral-300 truncate">
                      <Car className="w-3.5 h-3.5 opacity-60 shrink-0" /> {v.jenis}
                    </span>
                    <span className="flex items-center gap-1 text-neutral-600 dark:text-neutral-300 shrink-0">
                      <Users className="w-3.5 h-3.5 opacity-60" /> {v.kapasitas} Kursi
                    </span>
                  </div>
                </div>

                {/* Extra dynamic description */}
                <div className="mt-3.5 pt-3 border-t border-dashed border-neutral-200 dark:border-neutral-800 text-left">
                  {activeStatus === 'Tersedia' && (
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-500 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Siap digunakan untuk dinas/operasional.
                    </p>
                  )}
                  {activeStatus === 'Sedang Digunakan' && todayBooking && (
                    <div className="space-y-1">
                      <p className="text-[10px] text-blue-600 dark:text-blue-400 font-extrabold flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 shrink-0" /> Aktif: {todayBooking.jam_mulai} - {todayBooking.jam_selesai} WIB
                      </p>
                      <p className="text-[9.5px] text-neutral-500 dark:text-neutral-400 font-medium leading-relaxed line-clamp-1">
                        Acara: {todayBooking.kegiatan}
                      </p>
                    </div>
                  )}
                  {activeStatus === 'Dalam Perbaikan' && (
                    <p className="text-[10px] text-amber-600 dark:text-amber-500 font-bold flex items-center gap-1">
                      <Wrench className="w-3.5 h-3.5 shrink-0" /> Sedang dalam perawatan berkala/bengkel.
                    </p>
                  )}
                  {activeStatus === 'Nonaktif' && (
                    <p className="text-[10px] text-red-500 dark:text-red-400 font-bold flex items-center gap-1">
                      <Ban className="w-3.5 h-3.5 shrink-0" /> Armada dinonaktifkan sementara dari sistem.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}
