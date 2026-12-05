import React from 'react';
import { 
  LayoutDashboard, 
  Calendar, 
  PlusCircle, 
  History, 
  Car, 
  BarChart2, 
  ShieldAlert, 
  Users, 
  User,
  Menu,
  X,
  Bell,
  Sun,
  Moon,
  Mail
} from 'lucide-react';
import { AppRole, UserProfile } from '../types';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  currentRole: AppRole;
  setCurrentRole: (role: AppRole) => void;
  pendingApprovalsCount: number;
  unreadNotificationsCount: number;
  emailLogsCount?: number;
  currentUser: UserProfile | null;
  onLogout: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export default function Sidebar({
  currentTab,
  setCurrentTab,
  currentRole,
  setCurrentRole,
  pendingApprovalsCount,
  unreadNotificationsCount,
  emailLogsCount = 0,
  currentUser,
  onLogout,
  isDarkMode,
  onToggleDarkMode
}: SidebarProps) {
  const [isOpen, setIsOpen] = React.useState(false);

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard Utama', icon: LayoutDashboard },
    { id: 'pengajuan', label: 'Buat Pengajuan', icon: PlusCircle, registeredOnly: true },
    { id: 'riwayat', label: 'Riwayat Peminjaman', icon: History, registeredOnly: true },
    { id: 'kendaraan', label: 'Master Kendaraan', icon: Car, adminOnly: true },
    { id: 'pengguna', label: 'Akses & Akun', icon: Users, superAdminOnly: true },
    { id: 'notifikasi-email', label: 'Notifikasi Email', icon: Mail, adminOnly: true },
    { id: 'laporan', label: 'Laporan & Statistik', icon: BarChart2, registeredOnly: true },
  ];

  const handleNavClick = (tabId: string) => {
    setCurrentTab(tabId);
    setIsOpen(false);
  };

  const toggleRole = () => {
    if (currentUser && currentUser.role === 'Super Admin') {
      let nextRole: AppRole = 'Pemohon';
      if (currentRole === 'Pemohon') {
        nextRole = 'Operator';
      } else if (currentRole === 'Operator') {
        nextRole = 'Super Admin';
      } else {
        nextRole = 'Pemohon';
      }
      setCurrentRole(nextRole);
    } else {
      setCurrentTab('login');
      setIsOpen(false);
    }
  };

  return (
    <>
      {/* Mobile Top Header */}
      <header className="lg:hidden h-16 bg-white dark:bg-neutral-900 border-b border-gray-200 dark:border-neutral-800 text-gray-800 dark:text-neutral-100 flex items-center justify-between gap-2 px-3.5 sm:px-4 z-40 sticky top-0 shadow-sm transition-colors">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-scb-green rounded-lg flex items-center justify-center text-white font-bold text-lg sm:text-xl shadow-sm shrink-0">
            SC
          </div>
          <div className="text-left font-sans min-w-0">
            <h1 className="font-extrabold text-sm tracking-wider text-gray-900 dark:text-neutral-100 leading-none">SCB-GO</h1>
            <p className="text-[10px] text-gray-500 dark:text-neutral-400 font-semibold mt-1 truncate">SEKOLAH CENDEKIA BAZNAS</p>
          </div>
        </div>
        
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Mobile Dark Mode Toggle Button */}
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="p-2 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer text-gray-600 dark:text-neutral-300"
            title={isDarkMode ? "Aktifkan Mode Terang" : "Aktifkan Mode Gelap"}
            id="btn-toggle-dark-mode-mobile"
          >
            {isDarkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
          </button>

          {currentUser && (
            <button 
              type="button"
              onClick={() => handleNavClick('dashboard')}
              className="relative p-2 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg transition-colors text-gray-600 dark:text-neutral-300 cursor-pointer"
              aria-label="Notifikasi"
            >
              <Bell className="w-5 h-5" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-amber-500 rounded-full" />
              )}
            </button>
          )}
          <button 
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="p-2 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded-lg transition-colors text-gray-600 dark:text-neutral-300 cursor-pointer"
            aria-label={isOpen ? "Tutup Menu" : "Buka Menu"}
          >
            {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </header>

      {/* Sidebar background overlay for mobile */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-[80] lg:hidden" 
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Navigation Drawer/Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-[90] lg:z-auto
        w-72 max-w-[85vw] bg-white dark:bg-neutral-900 border-r border-gray-200 dark:border-neutral-800 text-gray-800 dark:text-neutral-100
        flex flex-col h-[100dvh] lg:h-auto lg:min-h-screen shadow-xl lg:shadow-none transition-transform duration-300 ease-in-out shrink-0
        ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Brand Section */}
        <div className="p-5 lg:p-6 border-b border-gray-100 dark:border-neutral-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-scb-green rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-sm shrink-0">
              SC
            </div>
            <div className="text-left font-sans min-w-0">
              <h1 className="font-bold text-gray-900 dark:text-neutral-100 leading-none">SCB-GO</h1>
              <p className="text-[10px] text-gray-500 dark:text-neutral-400 uppercase tracking-wider font-semibold mt-1 truncate">Sekolah Cendekia BAZNAS</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-gray-500 hover:text-gray-800 dark:text-neutral-400 dark:hover:text-neutral-100 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
            aria-label="Tutup Navigasi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-4 py-5 space-y-1 overflow-y-auto scrollbar-thin">
          {menuItems.map((item) => {
            // Check if user has custom permission array set
            if (currentUser && currentUser.permissions && currentUser.permissions.length > 0) {
              if (!currentUser.permissions.includes(item.id)) {
                return null;
              }
            } else {
              // Check if item is registeredOnly and there is no active user session
              if ((item as any).registeredOnly && !currentUser) {
                return null;
              }
              // Check if item is superAdminOnly
              if (item.superAdminOnly && currentRole !== 'Super Admin') {
                return null;
              }
              // Check if item is adminOnly and currently not admin (Super Admin or Operator)
              if (item.adminOnly && currentRole !== 'Super Admin' && currentRole !== 'Operator') {
                return null;
              }
            }

            const IconComponent = item.icon;
            const isActive = currentTab === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`
                  w-full flex items-center justify-between gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all group cursor-pointer text-left
                  ${isActive 
                    ? 'bg-scb-light-green dark:bg-emerald-950/40 text-scb-green dark:text-emerald-400 font-semibold' 
                    : 'text-gray-600 dark:text-neutral-300 hover:bg-gray-50 dark:hover:bg-neutral-800'
                  }
                `}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <IconComponent className={`w-5 h-5 shrink-0 transition-colors ${isActive ? 'text-scb-green dark:text-emerald-400' : 'text-gray-400 group-hover:text-gray-600 dark:group-hover:text-neutral-200'}`} />
                  <span className="truncate">{item.label}</span>
                </div>

                {/* Badges */}
                {item.id === 'dashboard' && pendingApprovalsCount > 0 && (currentRole === 'Super Admin' || currentRole === 'Operator') && (
                  <span className="bg-amber-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                    {pendingApprovalsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Account Profile Area */}
        <div className="p-4 border-t border-gray-100 dark:border-neutral-800 bg-white dark:bg-neutral-900 shrink-0">
          <div className="flex items-center gap-3 bg-gray-50 dark:bg-neutral-800/70 p-3 rounded-xl overflow-hidden mb-2.5 border border-gray-100 dark:border-neutral-800">
            <div className="w-8 h-8 rounded-full bg-scb-green flex items-center justify-center text-white text-xs font-bold shrink-0">
              {currentUser ? currentUser.nama.charAt(0).toUpperCase() : 'T'}
            </div>
            <div className="overflow-hidden text-left flex-1 min-w-0">
              <p className="text-xs font-bold truncate text-gray-900 dark:text-neutral-100">
                {currentUser ? currentUser.nama : 'Pegawai Cendekia (Tamu)'}
              </p>
              <p className="text-[10px] text-gray-500 dark:text-neutral-400 truncate font-mono">
                {currentUser ? currentUser.email : 'guest@baznas.sch.id'}
              </p>
            </div>
          </div>
          
          {currentUser ? (
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 bg-red-50 dark:bg-red-950/20 hover:bg-red-100 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 hover:text-red-700 active:scale-[0.98] font-semibold text-xs rounded-lg transition-all cursor-pointer border border-red-200 dark:border-red-900/40"
            >
              Log Out / Keluar Akun
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNavClick('login')}
              className="w-full flex items-center justify-center gap-1.5 py-2.5 px-3 bg-[#0F8A5F] hover:bg-[#0D7752] active:scale-[0.98] text-white text-xs font-bold rounded-lg transition-all cursor-pointer shadow-md"
            >
              Masuk / Daftar Akun
            </button>
          )}
          
          <div className="mt-2 text-center text-[10px] text-gray-400">
            <span>Kab. Bogor, Jawa Barat</span>
          </div>
        </div>
      </aside>
    </>
  );
}
