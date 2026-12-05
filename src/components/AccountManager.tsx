import React, { useState, useEffect } from 'react';
import { UserProfile, AppRole } from '../types';
import {
  subscribeUsers,
  addOrUpdateUser,
  deleteUserDoc,
  batchUpsertUsers,
  batchDeleteUsers,
  replaceUserEmailDoc,
  provisionStaffWithSecondaryApp,
  syncLegacyUsersToStaffRoles,
  sendResetPasswordEmail,
} from '../lib/firebase';
import { 
  Users, 
  UserPlus, 
  Trash2, 
  Edit2, 
  Shield, 
  ShieldAlert, 
  Check, 
  X, 
  Mail, 
  User, 
  Briefcase, 
  Lock, 
  Key, 
  Search,
  CheckCircle2,
  Info,
  CheckSquare,
  Square,
  CheckCircle,
  SlidersHorizontal,
  Send,
  Copy
} from 'lucide-react';

interface AccountManagerProps {
  currentUser: UserProfile | null;
  onUpdateCurrentUser: (user: UserProfile) => void;
  pushNotification: (title: string, message: string, type: 'success' | 'info' | 'warning' | 'alert') => void;
}

const AVAILABLE_PERMISSIONS = [
  { id: 'dashboard', label: 'Dashboard & Ringkasan Utama', defaultRoles: ['Pemohon', 'Operator', 'Super Admin'] },
  { id: 'pengajuan', label: 'Formulir Pengajuan Peminjaman', defaultRoles: ['Pemohon', 'Operator', 'Super Admin'] },
  { id: 'riwayat', label: 'Riwayat & Progres Status Peminjaman', defaultRoles: ['Pemohon', 'Operator', 'Super Admin'] },
  { id: 'kalender', label: 'Kalender & Jadwal Penggunaan Armada', defaultRoles: ['Pemohon', 'Operator', 'Super Admin'] },
  { id: 'kendaraan', label: 'Master Data & Status Unit Kendaraan', defaultRoles: ['Operator', 'Super Admin'] },
  { id: 'pengguna', label: 'Pengelolaan Akun & Hak Akses (Super Admin)', defaultRoles: ['Super Admin'] },
  { id: 'notifikasi-email', label: 'Notifikasi Email Operator Sarpras', defaultRoles: ['Operator', 'Super Admin'] },
  { id: 'laporan', label: 'Laporan & Statistik Eksport', defaultRoles: ['Pemohon', 'Operator', 'Super Admin'] },
];

export default function AccountManager({ currentUser, onUpdateCurrentUser, pushNotification }: AccountManagerProps) {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Selection states for batch checklist
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);

  // Create / Edit states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEmail, setEditingEmail] = useState<string | null>(null); // null = creating new
  const [editingUid, setEditingUid] = useState<string | undefined>(undefined);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formJabatan, setFormJabatan] = useState('');
  const [formRole, setFormRole] = useState<AppRole>('Pemohon');
  const [formStatus, setFormStatus] = useState<'Menunggu Persetujuan' | 'Disetujui' | 'Ditolak'>('Disetujui');
  const [formPermissions, setFormPermissions] = useState<string[]>([]);
  const [isSavingUser, setIsSavingUser] = useState(false);
  const [provisionedTempInfo, setProvisionedTempInfo] = useState<{
    email: string;
    tempPassword: string;
    verificationSent: boolean;
  } | null>(null);

  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Real-time user loading from Firestore + sync legacy users missing staff_roles
  useEffect(() => {
    const unsubscribe = subscribeUsers((firestoreUsers) => {
      setUsers(firestoreUsers);
      syncLegacyUsersToStaffRoles(firestoreUsers).catch(console.error);
    });
    return () => unsubscribe();
  }, []);

  const getDefaultPermissionsForRole = (role: AppRole): string[] => {
    return AVAILABLE_PERMISSIONS
      .filter(p => p.defaultRoles.includes(role))
      .map(p => p.id);
  };

  const openAddForm = () => {
    setEditingEmail(null);
    setEditingUid(undefined);
    setFormName('');
    setFormEmail('');
    setFormJabatan('');
    setFormRole('Pemohon');
    setFormStatus('Disetujui');
    setFormPermissions(getDefaultPermissionsForRole('Pemohon'));
    setProvisionedTempInfo(null);
    setErrorMsg('');
    setSuccessMsg('');
    setIsFormOpen(true);
  };

  const openEditForm = (user: UserProfile) => {
    setEditingEmail(user.email);
    setEditingUid(user.uid);
    setFormName(user.nama);
    setFormEmail(user.email);
    setFormJabatan(user.jabatan);
    setFormRole(user.role);
    setFormStatus(user.status || (user.isActive === false ? 'Ditolak' : 'Disetujui'));
    setFormPermissions(user.permissions && user.permissions.length > 0 
      ? user.permissions 
      : getDefaultPermissionsForRole(user.role)
    );
    setProvisionedTempInfo(null);
    setErrorMsg('');
    setSuccessMsg('');
    setIsFormOpen(true);
  };

  const handleRoleChangeInForm = (newRole: AppRole) => {
    setFormRole(newRole);
    setFormPermissions(getDefaultPermissionsForRole(newRole));
  };

  const togglePermissionInForm = (permId: string) => {
    setFormPermissions(prev => 
      prev.includes(permId) ? prev.filter(p => p !== permId) : [...prev, permId]
    );
  };

  const handleApproveUser = (user: UserProfile, status: 'Disetujui' | 'Ditolak') => {
    const updatedUser: UserProfile = { 
      ...user, 
      status,
      isActive: status === 'Disetujui',
    };
    addOrUpdateUser(updatedUser).then(() => {
      pushNotification(
        status === 'Disetujui' ? 'Pendaftaran Disetujui' : 'Pendaftaran Ditolak',
        `Akun ${user.nama} (${user.jabatan}) telah ${status === 'Disetujui' ? 'disetujui untuk mengakses sistem' : 'ditolak'}.`,
        status === 'Disetujui' ? 'success' : 'alert'
      );
    }).catch(e => {
      console.error(e);
      alert('Gagal memperbarui status pendaftaran.');
    });
  };

  // Batch checklist handlers
  const handleSelectAll = () => {
    if (selectedEmails.length === filteredUsers.length) {
      setSelectedEmails([]);
    } else {
      setSelectedEmails(filteredUsers.map(u => u.email));
    }
  };

  const handleToggleSelectUser = (email: string) => {
    setSelectedEmails(prev => 
      prev.includes(email) ? prev.filter(e => e !== email) : [...prev, email]
    );
  };

  const handleBatchApproveStatus = (status: 'Disetujui' | 'Ditolak') => {
    if (selectedEmails.length === 0) return;
    const targets = users.filter(u => selectedEmails.includes(u.email));
    
    batchUpsertUsers(targets.map(u => ({ ...u, status, isActive: status === 'Disetujui' }))).then(() => {
      pushNotification(
        'Pembaruan Akun Massal',
        `Status ${selectedEmails.length} akun berhasil diubah menjadi ${status.toUpperCase()}.`,
        status === 'Disetujui' ? 'success' : 'alert'
      );
      setSelectedEmails([]);
    }).catch(e => {
      console.error(e);
      alert('Gagal memperbarui beberapa akun.');
    });
  };

  const handleBatchRoleChange = (newRole: AppRole) => {
    if (selectedEmails.length === 0) return;
    const targets = users.filter(u => selectedEmails.includes(u.email));
    
    // Prevent demoting self
    const containsSelf = targets.some(u => currentUser && u.email.toLowerCase() === currentUser.email.toLowerCase());
    if (containsSelf && newRole !== 'Super Admin') {
      alert('Anda tidak bisa menurunkan hak akses akun Anda sendiri secara massal!');
      return;
    }

    batchUpsertUsers(targets.map(u => ({ 
      ...u, 
      role: newRole,
      permissions: getDefaultPermissionsForRole(newRole)
    }))).then(() => {
      pushNotification(
        'Hak Akses Massal Diperbarui',
        `Role ${selectedEmails.length} akun diubah menjadi ${newRole.toUpperCase()}.`,
        'info'
      );
      setSelectedEmails([]);
    }).catch(e => {
      console.error(e);
      alert('Gagal memperbarui role akun.');
    });
  };

  const handleBatchDelete = () => {
    if (selectedEmails.length === 0) return;
    
    const containsSelf = selectedEmails.some(e => currentUser && e.toLowerCase() === currentUser.email.toLowerCase());
    if (containsSelf) {
      alert('Anda tidak dapat menghapus akun Anda sendiri dari pilihan massal!');
      return;
    }

    if (confirm(`Apakah Anda yakin ingin menghapus ${selectedEmails.length} akun terdaftar secara permanen?`)) {
      const targets = users
        .filter(u => selectedEmails.includes(u.email))
        .map(u => ({ email: u.email, uid: u.uid }));
      batchDeleteUsers(targets).then(() => {
        pushNotification(
          'Pembersihan Akun Massal',
          `${selectedEmails.length} akun berhasil dihapus dari sistem.`,
          'alert'
        );
        setSelectedEmails([]);
      }).catch(e => {
        console.error(e);
        alert('Gagal menghapus beberapa akun.');
      });
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setProvisionedTempInfo(null);

    const nameClean = formName.trim();
    const emailClean = formEmail.trim().toLowerCase();
    const jabatanClean = formJabatan.trim();

    if (!nameClean || !emailClean || !jabatanClean) {
      setErrorMsg('Nama lengkap, email, dan jabatan wajib diisi.');
      return;
    }

    if (!emailClean.includes('@') || !emailClean.includes('.')) {
      setErrorMsg('Silakan masukkan format email yang valid.');
      return;
    }

    setIsSavingUser(true);
    try {
      if (editingEmail === null) {
        const alreadyExists = users.some(u => u.email.toLowerCase() === emailClean);
        if (alreadyExists) {
          setErrorMsg('Email ini sudah terdaftar. Gunakan alamat email lain atau edit akun yang ada.');
          return;
        }

        // Provision account via Secondary App Pattern so Super Admin stays logged in
        const result = await provisionStaffWithSecondaryApp({
          email: emailClean,
          nama: nameClean,
          jabatan: jabatanClean,
          role: formRole,
          status: formStatus,
          permissions: formPermissions,
        });

        pushNotification(
          'Akun Baru Ditambahkan',
          `Akun ${result.user.nama} (${result.user.role}) berhasil diprovisikan tanpa memutus sesi admin.`,
          'success'
        );

        if (result.tempPassword) {
          setProvisionedTempInfo({
            email: emailClean,
            tempPassword: result.tempPassword,
            verificationSent: result.verificationSent,
          });
          setSuccessMsg(
            result.verificationSent
              ? 'Akun Firebase Auth dibuat, email verifikasi terkirim, & profil staf tersimpan!'
              : 'Akun Firebase Auth dibuat & profil staf tersimpan!'
          );
        } else if (result.alreadyInAuth) {
          setSuccessMsg('Email sudah terdaftar di Firebase Auth; profil & hak akses Firestore telah disinkronkan.');
        }
      } else {
        const existingUser = users.find(u => u.email.toLowerCase() === editingEmail.toLowerCase());
        if (!existingUser) {
          setErrorMsg('Akun yang diedit tidak ditemukan.');
          return;
        }

        if (editingEmail.toLowerCase() !== emailClean) {
          const alreadyExists = users.some(u => u.email.toLowerCase() === emailClean);
          if (alreadyExists) {
            setErrorMsg('Email baru ini sudah digunakan oleh akun lain.');
            return;
          }
        }

        const updatedUser: UserProfile = {
          ...(existingUser.uid ? { uid: existingUser.uid } : {}),
          email: emailClean,
          nama: nameClean,
          jabatan: jabatanClean,
          role: formRole,
          status: formStatus,
          isActive: formStatus === 'Disetujui',
          permissions: formPermissions,
        };

        if (editingEmail.toLowerCase() !== emailClean) {
          await replaceUserEmailDoc(editingEmail, updatedUser);
        } else {
          await addOrUpdateUser(updatedUser);
        }

        if (currentUser && currentUser.email.toLowerCase() === editingEmail.toLowerCase()) {
          onUpdateCurrentUser(updatedUser);
        }

        pushNotification(
          'Akun Diperbarui',
          `Informasi profil dan hak akses akun ${updatedUser.nama} berhasil disimpan.`,
          'info'
        );
        setSuccessMsg('Informasi akun & hak akses berhasil diperbarui!');
        setTimeout(() => {
          setIsFormOpen(false);
          setErrorMsg('');
          setSuccessMsg('');
        }, 900);
      }
    } catch (err: any) {
      console.error(err);
      if (err?.code === 'auth/operation-not-allowed') {
        setErrorMsg('Metode Email/Password belum aktif di Firebase Console. Aktifkan di Authentication → Sign-in method → Email/Password.');
      } else {
        setErrorMsg(`Gagal menyimpan akun: ${err?.message || err}`);
      }
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleProvisionLegacyAuth = async (user: UserProfile) => {
    setErrorMsg('');
    setSuccessMsg('');
    setProvisionedTempInfo(null);
    setIsSavingUser(true);
    try {
      const result = await provisionStaffWithSecondaryApp({
        email: user.email,
        nama: user.nama,
        jabatan: user.jabatan,
        role: user.role,
        status: user.status || 'Disetujui',
        permissions: user.permissions && user.permissions.length > 0 ? user.permissions : getDefaultPermissionsForRole(user.role),
      });
      if (result.tempPassword) {
        setProvisionedTempInfo({
          email: user.email,
          tempPassword: result.tempPassword,
          verificationSent: result.verificationSent,
        });
        setSuccessMsg(`Akun Firebase Auth untuk ${user.email} berhasil diaktifkan via Secondary App!`);
      } else {
        setSuccessMsg(`${user.email} sudah memiliki akun di Firebase Auth; staff_roles telah disinkronkan.`);
      }
    } catch (err: any) {
      if (err?.code === 'auth/operation-not-allowed') {
        setErrorMsg('Metode Email/Password belum aktif di Firebase Console. Aktifkan di Authentication → Sign-in method → Email/Password.');
      } else {
        setErrorMsg(`Gagal mengaktivasi Firebase Auth: ${err?.message || err}`);
      }
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleDeleteUser = (user: UserProfile) => {
    if (currentUser && currentUser.email.toLowerCase() === user.email.toLowerCase()) {
      alert('Anda tidak dapat menghapus akun Anda sendiri yang sedang digunakan saat ini!');
      return;
    }

    if (confirm(`Apakah Anda yakin ingin menghapus akun ${user.nama} (${user.email}) secara permanen? Sesi masuk akun tersebut akan dicabut.`)) {
      deleteUserDoc(user.email, user.uid).then(() => {
        pushNotification(
          'Akun Dihapus',
          `Akun milik ${user.nama} telah dibersihkan secara permanen dari sistem.`,
          'alert'
        );
      }).catch(e => {
        console.error(e);
        alert('Gagal menghapus akun.');
      });
    }
  };

  const handleToggleRoleDirect = (user: UserProfile) => {
    if (currentUser && currentUser.email.toLowerCase() === user.email.toLowerCase()) {
      alert('Anda tidak bisa mengubah hak akses akun Anda sendiri secara langsung untuk mencegah kehilangan akses Admin!');
      return;
    }

    let newRole: AppRole = 'Pemohon';
    if (user.role === 'Pemohon') {
      newRole = 'Operator';
    } else if (user.role === 'Operator') {
      newRole = 'Super Admin';
    } else {
      newRole = 'Pemohon';
    }
    
    const updatedUser: UserProfile = { 
      ...user, 
      role: newRole,
      permissions: getDefaultPermissionsForRole(newRole) 
    };

    addOrUpdateUser(updatedUser).then(() => {
      pushNotification(
        'Hak Akses Diperbarui',
        `Hak akses untuk ${user.nama} berhasil diubah menjadi ${newRole.toUpperCase()}.`,
        'info'
      );
    }).catch(e => {
      console.error(e);
      alert('Gagal mengubah hak akses.');
    });
  };

  const filteredUsers = users.filter(u => {
    const searchLower = searchTerm.toLowerCase();
    return (
      u.nama.toLowerCase().includes(searchLower) ||
      u.email.toLowerCase().includes(searchLower) ||
      u.jabatan.toLowerCase().includes(searchLower)
    );
  });

  const pendingUsers = users.filter(u => u.status === 'Menunggu Persetujuan');

  return (
    <div className="space-y-6 text-left">
      {/* Tab Header Banner */}
      <div className="bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl p-4 sm:p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-black text-gray-900 dark:text-neutral-100 tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 sm:w-6 sm:h-6 text-scb-green shrink-0" />
            <span>Pengelolaan Akun &amp; Matriks Hak Akses</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-neutral-400 font-medium mt-1">
            Manajemen otentikasi kredensial, ceklist perizinan modul per-peran, dan aksi masal akun pegawai SCB-GO.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="w-full md:w-auto flex items-center justify-center gap-1.5 py-2.5 px-4 bg-scb-green hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl transition-all shadow-md cursor-pointer shrink-0"
          id="btn-add-new-account"
        >
          <UserPlus className="w-4 h-4" />
          <span>Tambah Akun Baru</span>
        </button>
      </div>

      {/* Pending Approvals Section */}
      {pendingUsers.length > 0 && (
        <div className="bg-amber-50/70 dark:bg-amber-950/10 border border-amber-200/50 dark:border-amber-900/30 rounded-2xl p-4 sm:p-5 space-y-4 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="flex items-start gap-2.5">
            <span className="p-1.5 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-400 rounded-lg shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-black text-amber-900 dark:text-amber-300">
                Persetujuan Akun Pending ({pendingUsers.length})
              </h3>
              <p className="text-[11px] text-amber-700/80 dark:text-amber-400">
                Ada pengajuan pendaftaran akun pegawai baru yang memerlukan persetujuan Anda sebelum mereka dapat masuk ke sistem.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingUsers.map((pendingUser) => (
              <div 
                key={pendingUser.email} 
                className="bg-white dark:bg-neutral-900 p-4 rounded-xl border border-amber-200/50 dark:border-amber-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm min-w-0"
              >
                <div className="space-y-1 min-w-0">
                  <div className="font-bold text-xs text-gray-800 dark:text-neutral-200 flex flex-wrap items-center gap-1.5">
                    <span className="break-words">{pendingUser.nama}</span>
                    <span className="text-[9px] px-1.5 py-0.5 bg-blue-50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-400 font-extrabold rounded shrink-0">
                      {pendingUser.jabatan}
                    </span>
                  </div>
                  <div className="text-[10px] text-gray-500 font-mono block break-all">
                    {pendingUser.email}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleApproveUser(pendingUser, 'Disetujui')}
                    className="flex items-center justify-center gap-1 py-1.5 px-3 bg-[#0F8A5F] hover:bg-[#0D7752] active:scale-95 text-white text-[10px] font-bold rounded-lg transition-all shadow-sm cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Setujui
                  </button>
                  <button
                    type="button"
                    onClick={() => handleApproveUser(pendingUser, 'Ditolak')}
                    className="flex items-center justify-center gap-1 py-1.5 px-3 bg-red-600 hover:bg-red-700 active:scale-95 text-white text-[10px] font-bold rounded-lg transition-all shadow-sm cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Tolak
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main layout container with lists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        {/* Left Side: Users Search & Table / Mobile Cards with Batch Checklist */}
        <div className="lg:col-span-2 bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl shadow-sm overflow-hidden transition-colors min-w-0">
          
          {/* Filter Bar */}
          <div className="p-4 border-b border-gray-100 dark:border-neutral-800 bg-gray-50/50 dark:bg-neutral-900/50 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="text"
                placeholder="Cari nama, email, atau jabatan pegawai..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-9 pr-4 py-2 bg-white dark:bg-neutral-800 border border-gray-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green text-gray-800 dark:text-neutral-200"
                id="search-accounts"
              />
            </div>
            <div className="text-[11px] font-bold text-gray-500 dark:text-neutral-400 shrink-0 bg-white dark:bg-neutral-800 px-3 py-1.5 rounded-lg border border-gray-200 dark:border-neutral-700 text-center">
              Total: {filteredUsers.length} Akun
            </div>
          </div>

          {/* Batch Checklist Action Bar */}
          {selectedEmails.length > 0 && (
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-900/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 animate-in fade-in duration-150">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-300">
                <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{selectedEmails.length} akun tercentang</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleBatchApproveStatus('Disetujui')}
                  className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-lg transition-all shadow-sm cursor-pointer"
                >
                  Setujui
                </button>
                <button
                  type="button"
                  onClick={() => handleBatchApproveStatus('Ditolak')}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold rounded-lg transition-all shadow-sm cursor-pointer"
                >
                  Tolak
                </button>
                <button
                  type="button"
                  onClick={() => handleBatchRoleChange('Operator')}
                  className="px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-bold rounded-lg transition-all shadow-sm cursor-pointer"
                >
                  Jadikan Operator
                </button>
                <button
                  type="button"
                  onClick={() => handleBatchRoleChange('Pemohon')}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold rounded-lg transition-all shadow-sm cursor-pointer"
                >
                  Jadikan Pemohon
                </button>
                <button
                  type="button"
                  onClick={handleBatchDelete}
                  className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold rounded-lg transition-all shadow-sm cursor-pointer"
                >
                  Hapus
                </button>
              </div>
            </div>
          )}

          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-gray-100 dark:divide-neutral-800">
            {filteredUsers.length === 0 ? (
              <div className="py-10 px-4 text-center text-gray-400 dark:text-neutral-500 text-xs font-medium">
                Tidak ada akun pegawai yang cocok dengan kata pencarian.
              </div>
            ) : (
              filteredUsers.map((user) => {
                const isSelf = currentUser?.email.toLowerCase() === user.email.toLowerCase();
                const isChecked = selectedEmails.includes(user.email);
                const userPerms = user.permissions || getDefaultPermissionsForRole(user.role);

                return (
                  <div
                    key={`mobile-${user.email}`}
                    className={`p-4 space-y-3 transition-colors ${
                      isChecked ? 'bg-emerald-50/40 dark:bg-emerald-950/20' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleSelectUser(user.email)}
                          className="w-4 h-4 mt-0.5 rounded border-gray-300 text-scb-green focus:ring-scb-green cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-xs text-gray-900 dark:text-neutral-100 break-words">{user.nama}</span>
                            {isSelf && (
                              <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-400 text-[8px] font-black rounded uppercase tracking-wider shrink-0">
                                Sesi Anda
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-gray-500 dark:text-neutral-400 font-mono break-all">{user.email}</p>
                          <p className="text-[11px] text-gray-600 dark:text-neutral-300 font-semibold">{user.jabatan}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditForm(user)}
                          className="p-2 bg-gray-50 dark:bg-neutral-800 text-gray-600 dark:text-neutral-300 hover:text-scb-green hover:bg-scb-light-green rounded-lg transition-colors cursor-pointer border border-gray-200 dark:border-neutral-700"
                          title="Edit Profil & Matriks Ceklist Modul"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleDeleteUser(user)}
                          className={`p-2 rounded-lg transition-colors border ${
                            isSelf
                              ? 'text-gray-300 dark:text-neutral-700 border-gray-100 dark:border-neutral-800 cursor-not-allowed'
                              : 'text-red-500 bg-red-50/70 dark:bg-red-950/20 border-red-200/50 dark:border-red-900/30 hover:bg-red-100 cursor-pointer'
                          }`}
                          title={isSelf ? "Tidak bisa menghapus akun sendiri" : "Hapus Akun"}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pl-6">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {user.status === 'Menunggu Persetujuan' ? (
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200/40">
                              Menunggu
                            </span>
                            <button
                              type="button"
                              onClick={() => handleApproveUser(user, 'Disetujui')}
                              className="p-1 bg-emerald-100 text-emerald-700 rounded cursor-pointer"
                              title="Setujui"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApproveUser(user, 'Ditolak')}
                              className="p-1 bg-red-100 text-red-700 rounded cursor-pointer"
                              title="Tolak"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${
                            user.status === 'Ditolak'
                              ? 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400 border-red-200/40'
                              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 border-emerald-200/40'
                          }`}>
                            {user.status || 'Disetujui'}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleToggleRoleDirect(user)}
                          disabled={isSelf}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${
                            isSelf ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                          } ${
                            user.role === 'Super Admin'
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400 border-amber-200/40'
                              : user.role === 'Operator'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-400 border-purple-200/40'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200/40'
                          }`}
                        >
                          <Shield className="w-2.5 h-2.5" />
                          <span>{user.role}</span>
                        </button>
                      </div>

                      <span className="text-[10px] text-gray-400 dark:text-neutral-500 font-medium">
                        {userPerms.length} modul aktif
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop/Tablet Accounts List Table (md+) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 dark:bg-neutral-800 text-[10px] font-bold uppercase tracking-wider text-gray-400 border-b border-gray-100 dark:border-neutral-800">
                  <th className="py-3 px-3 text-center w-10">
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      className="text-gray-400 hover:text-scb-green transition-colors cursor-pointer"
                      title="Pilih / Uncheck Semua Akun"
                    >
                      {selectedEmails.length > 0 && selectedEmails.length === filteredUsers.length ? (
                        <CheckSquare className="w-4 h-4 text-scb-green mx-auto" />
                      ) : (
                        <Square className="w-4 h-4 mx-auto" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-4">Nama Lengkap &amp; Email</th>
                  <th className="py-3 px-4">Jabatan</th>
                  <th className="py-3 px-4 text-center">Status Akun</th>
                  <th className="py-3 px-4 text-center">Hak Akses Modul</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-neutral-800 text-xs">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-gray-400 dark:text-neutral-500 font-medium">
                      Tidak ada akun pegawai yang cocok dengan kata pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => {
                    const isSelf = currentUser?.email.toLowerCase() === user.email.toLowerCase();
                    const isChecked = selectedEmails.includes(user.email);
                    const userPerms = user.permissions || getDefaultPermissionsForRole(user.role);

                    return (
                      <tr 
                        key={user.email} 
                        className={`hover:bg-gray-50/80 dark:hover:bg-neutral-800/50 transition-colors ${
                          isChecked ? 'bg-emerald-50/30 dark:bg-emerald-950/20' : ''
                        }`}
                      >
                        <td className="py-3.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleSelectUser(user.email)}
                            className="w-4 h-4 rounded border-gray-300 text-scb-green focus:ring-scb-green cursor-pointer"
                            id={`chk-user-${user.email.replace(/[^a-zA-Z0-9]/g, '-')}`}
                          />
                        </td>
                        <td className="py-3.5 px-4 space-y-0.5 max-w-[220px]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-gray-800 dark:text-neutral-200 break-words">
                              {user.nama}
                            </span>
                            {isSelf && (
                              <span className="px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-400 text-[8px] font-black rounded uppercase tracking-wider shrink-0">
                                Sesi Anda
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-gray-500 dark:text-neutral-400 font-mono block break-all">
                            {user.email}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-gray-600 dark:text-neutral-300 font-semibold">
                          {user.jabatan}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {user.status === 'Menunggu Persetujuan' ? (
                            <div className="flex flex-col items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200/40 animate-pulse">
                                Menunggu
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleApproveUser(user, 'Disetujui')}
                                  className="p-1 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded transition-colors cursor-pointer"
                                  title="Setujui pendaftaran"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApproveUser(user, 'Ditolak')}
                                  className="p-1 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-red-700 dark:text-red-400 rounded transition-colors cursor-pointer"
                                  title="Tolak pendaftaran"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wide border whitespace-nowrap ${
                              user.status === 'Ditolak'
                                ? 'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-400 border-red-200/40'
                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400 border-emerald-200/40'
                            }`}>
                              {user.status || 'Disetujui'}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex flex-col items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleToggleRoleDirect(user)}
                              disabled={isSelf}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase transition-all shadow-sm whitespace-nowrap ${
                                isSelf ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer hover:scale-105 active:scale-95'
                              } ${
                                user.role === 'Super Admin'
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-200/40'
                                  : user.role === 'Operator'
                                    ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-400 border border-purple-200/40'
                                    : 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-400 border border-blue-200/40'
                              }`}
                              title={isSelf ? "Tidak bisa mengubah diri sendiri" : "Klik untuk toggle role"}
                              id={`toggle-role-${user.email.replace(/[^a-zA-Z0-9]/g, '-')}`}
                            >
                              <Shield className="w-3 h-3" />
                              <span>{user.role}</span>
                            </button>
                            <span className="text-[9px] text-gray-400 dark:text-neutral-500 font-medium">
                              {userPerms.length} modul tercentang
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditForm(user)}
                              className="p-1.5 text-gray-500 hover:text-scb-green hover:bg-scb-light-green dark:hover:bg-neutral-800 rounded-lg transition-colors cursor-pointer"
                              title="Edit Profil & Matriks Ceklist Modul"
                              id={`btn-edit-user-${user.email.replace(/[^a-zA-Z0-9]/g, '-')}`}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => handleDeleteUser(user)}
                              className={`p-1.5 rounded-lg transition-colors ${
                                isSelf 
                                  ? 'text-gray-200 dark:text-neutral-800 cursor-not-allowed' 
                                  : 'text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-neutral-800 cursor-pointer'
                              }`}
                              title={isSelf ? "Tidak bisa menghapus akun sendiri" : "Hapus Akun"}
                              id={`btn-delete-user-${user.email.replace(/[^a-zA-Z0-9]/g, '-')}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 border-t border-gray-100 dark:border-neutral-800 bg-gray-50/30 dark:bg-neutral-900/30 text-[11px] text-gray-500 dark:text-neutral-400 flex items-start gap-2">
            <Info className="w-4 h-4 text-scb-green shrink-0 mt-0.5" />
            <span>
              <strong>Matriks Hak Akses &amp; Ceklist:</strong> Centang satu atau beberapa akun di atas untuk menjalankan aksi massal (Setujui, Tolak, Ubah Peran, Hapus). Pilih ikon pensil (<Edit2 className="w-3 h-3 inline" />) untuk menyesuaikan ceklist perizinan modul individual per pegawai.
            </span>
          </div>

        </div>

        {/* Right Side (Desktop) / Modal Overlay (Mobile < lg): Quick Account Form & Permissions Checklist Pane */}
        <div
          className={
            isFormOpen
              ? 'fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 lg:static lg:inset-auto lg:z-auto lg:bg-transparent lg:backdrop-blur-none lg:p-0 lg:block'
              : 'hidden lg:block'
          }
          onClick={() => {
            if (isFormOpen) setIsFormOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`bg-white dark:bg-neutral-900 border border-gray-200 dark:border-neutral-800 rounded-2xl shadow-2xl lg:shadow-sm overflow-hidden text-left transition-colors ${
              isFormOpen
                ? 'w-full max-w-lg max-h-[90dvh] flex flex-col lg:max-w-none lg:max-h-none lg:block p-5 sm:p-6'
                : 'p-6'
            }`}
          >
            {isFormOpen ? (
              <div className="space-y-4 overflow-y-auto flex-1 pr-0.5 animate-in fade-in zoom-in-95 lg:zoom-in-100 duration-150">
                <div className="flex items-center justify-between gap-3 border-b border-gray-100 dark:border-neutral-800 pb-3 sticky top-0 bg-white dark:bg-neutral-900 z-10">
                  <h3 className="font-bold text-sm text-gray-900 dark:text-neutral-100 flex items-center gap-2 min-w-0">
                    <SlidersHorizontal className="w-4 h-4 text-scb-green shrink-0" />
                    <span className="truncate">{editingEmail === null ? 'Tambah Akun Pegawai' : 'Sunting Detail & Akses Akun'}</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="p-1.5 hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-400 hover:text-gray-700 rounded-lg transition-colors cursor-pointer shrink-0"
                    aria-label="Tutup form"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {errorMsg && (
                  <div className="p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/30 text-red-700 dark:text-red-400 text-[11px] font-semibold rounded-xl flex items-start gap-2">
                    <Info className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold rounded-xl flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <form onSubmit={handleFormSubmit} className="space-y-3.5" id="form-account-editor">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Nama Lengkap</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder="Contoh: Ust. Hamdan, S.Th.I"
                        className="w-full text-xs pl-9 pr-3 py-2.5 bg-white dark:bg-neutral-800 border border-gray-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green text-gray-800 dark:text-neutral-200"
                        id="form-user-name"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Alamat Email Kerja</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                        <Mail className="w-4 h-4" />
                      </span>
                      <input
                        type="email"
                        value={formEmail}
                        onChange={(e) => setFormEmail(e.target.value)}
                        placeholder="nama@baznas.sch.id"
                        disabled={editingEmail !== null}
                        className="w-full text-xs pl-9 pr-3 py-2.5 bg-white dark:bg-neutral-800 border border-gray-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green text-gray-800 dark:text-neutral-200 disabled:bg-gray-100 dark:disabled:bg-neutral-800 disabled:text-gray-400 dark:disabled:text-neutral-500"
                        id="form-user-email"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Jabatan / Bagian</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                        <Briefcase className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        value={formJabatan}
                        onChange={(e) => setFormJabatan(e.target.value)}
                        placeholder="Contoh: Pembina Boarding, Guru Tahfidz"
                        className="w-full text-xs pl-9 pr-3 py-2.5 bg-white dark:bg-neutral-800 border border-gray-300 dark:border-neutral-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-scb-green focus:border-scb-green text-gray-800 dark:text-neutral-200"
                        id="form-user-jabatan"
                      />
                    </div>
                  </div>

                  {provisionedTempInfo && (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 rounded-xl space-y-2 text-[11px]">
                      <div className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                        <Key className="w-3.5 h-3.5 shrink-0" /> Password Sementara (CSPRNG)
                      </div>
                      <p className="text-amber-800 dark:text-amber-400 break-words">
                        Berikan password sementara berikut ke <strong>{provisionedTempInfo.email}</strong> atau minta staf memakai tombol <em>Lupa / Atur Kata Sandi</em> setelah klik link verifikasi email:
                      </p>
                      <div className="flex items-center justify-between gap-2 bg-white dark:bg-neutral-900 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 font-mono text-xs font-bold text-neutral-800 dark:text-neutral-100">
                        <span className="truncate">{provisionedTempInfo.tempPassword}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(provisionedTempInfo.tempPassword);
                          }}
                          className="p-1 text-scb-green hover:bg-emerald-50 dark:hover:bg-neutral-800 rounded cursor-pointer shrink-0"
                          title="Salin password sementara"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}

                  {editingEmail === null ? (
                    <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 rounded-xl text-[11px] text-emerald-900 dark:text-emerald-300 flex items-start gap-2">
                      <Lock className="w-4 h-4 shrink-0 mt-0.5 text-scb-green" />
                      <span>
                        Akun dibuat via <strong>Secondary Firebase App</strong> agar sesi Super Admin tetap aktif. Password acak sementara dibuat aman (<code className="font-mono">crypto.getRandomValues</code>) &amp; email verifikasi dikirim otomatis.
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {!editingUid && (
                        <button
                          type="button"
                          disabled={isSavingUser}
                          onClick={() => {
                            const target = users.find((u) => u.email.toLowerCase() === editingEmail.toLowerCase());
                            if (target) handleProvisionLegacyAuth(target);
                          }}
                          className="flex-1 py-2 px-3 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-[11px] font-bold rounded-xl border border-amber-200 dark:border-amber-800/40 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Key className="w-3.5 h-3.5" /> Aktivasi Auth
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isSavingUser}
                        onClick={async () => {
                          setErrorMsg('');
                          setSuccessMsg('');
                          try {
                            await sendResetPasswordEmail(formEmail);
                            setSuccessMsg(`Link reset kata sandi dikirim ke ${formEmail}.`);
                          } catch (err: any) {
                            setErrorMsg(err?.message || 'Gagal mengirim email reset password.');
                          }
                        }}
                        className="flex-1 py-2 px-3 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 text-[11px] font-bold rounded-xl border border-blue-200 dark:border-blue-800/40 transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" /> Kirim Reset Sandi
                      </button>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Peran Utama (Role)</label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleRoleChangeInForm('Pemohon')}
                        className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          formRole === 'Pemohon'
                            ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-800 shadow-sm'
                            : 'bg-white dark:bg-neutral-800 text-gray-500 dark:text-neutral-400 border-gray-200 dark:border-neutral-700 hover:bg-gray-50'
                        }`}
                        id="btn-select-pemohon-role"
                      >
                        <span>Pemohon</span>
                        {formRole === 'Pemohon' && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRoleChangeInForm('Operator')}
                        className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          formRole === 'Operator'
                            ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-800 shadow-sm'
                            : 'bg-white dark:bg-neutral-800 text-gray-500 dark:text-neutral-400 border-gray-200 dark:border-neutral-700 hover:bg-gray-50'
                        }`}
                        id="btn-select-operator-role"
                      >
                        <span>Operator</span>
                        {formRole === 'Operator' && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRoleChangeInForm('Super Admin')}
                        disabled={currentUser?.email.toLowerCase() === formEmail.toLowerCase()}
                        className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          formRole === 'Super Admin'
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800 shadow-sm'
                            : 'bg-white dark:bg-neutral-800 text-gray-500 dark:text-neutral-400 border-gray-200 dark:border-neutral-700 hover:bg-gray-50'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                        id="btn-select-admin-role"
                      >
                        <span>Admin</span>
                        {formRole === 'Super Admin' && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                    </div>
                  </div>

                  {/* Granular Module Access Checklist Panel */}
                  <div className="space-y-2 pt-1 border-t border-gray-100 dark:border-neutral-800">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-gray-800 dark:text-neutral-200 flex items-center gap-1.5">
                        <CheckCircle className="w-3.5 h-3.5 text-scb-green shrink-0" />
                        <span>Ceklist Perizinan Akses Modul</span>
                      </label>
                      <span className="text-[10px] text-gray-400 font-mono shrink-0">
                        {formPermissions.length} / {AVAILABLE_PERMISSIONS.length} Terpilih
                      </span>
                    </div>

                    <div className="space-y-1.5 max-h-48 overflow-y-auto p-2 bg-gray-50 dark:bg-neutral-800/60 rounded-xl border border-gray-200 dark:border-neutral-700">
                      {AVAILABLE_PERMISSIONS.map((perm) => {
                        const isChecked = formPermissions.includes(perm.id);
                        return (
                          <label 
                            key={perm.id} 
                            className={`flex items-center justify-between gap-2 p-2 rounded-lg text-xs cursor-pointer transition-colors ${
                              isChecked 
                                ? 'bg-white dark:bg-neutral-800 text-gray-800 dark:text-neutral-200 border border-emerald-200/50 dark:border-emerald-900/40 font-semibold shadow-2xs' 
                                : 'text-gray-500 dark:text-neutral-400 hover:bg-white/60 dark:hover:bg-neutral-800/60'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => togglePermissionInForm(perm.id)}
                                className="w-3.5 h-3.5 rounded border-gray-300 text-scb-green focus:ring-scb-green cursor-pointer shrink-0"
                                id={`chk-perm-${perm.id}`}
                              />
                              <span className="leading-snug">{perm.label}</span>
                            </div>
                            {isChecked && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold rounded shrink-0">
                                Aktif
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-700 dark:text-neutral-300 block">Status Akun</label>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setFormStatus('Disetujui')}
                        className={`py-2 px-1.5 rounded-xl text-[10px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          formStatus === 'Disetujui'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 shadow-sm'
                            : 'bg-white dark:bg-neutral-800 text-gray-500 dark:text-neutral-400 border-gray-200 dark:border-neutral-700 hover:bg-gray-50'
                        }`}
                        id="btn-form-status-disetujui"
                      >
                        <span>Disetujui</span>
                        {formStatus === 'Disetujui' && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormStatus('Menunggu Persetujuan')}
                        className={`py-2 px-1.5 rounded-xl text-[10px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          formStatus === 'Menunggu Persetujuan'
                            ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800 shadow-sm'
                            : 'bg-white dark:bg-neutral-800 text-gray-500 dark:text-neutral-400 border-gray-200 dark:border-neutral-700 hover:bg-gray-50'
                        }`}
                        id="btn-form-status-menunggu"
                      >
                        <span>Menunggu</span>
                        {formStatus === 'Menunggu Persetujuan' && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormStatus('Ditolak')}
                        className={`py-2 px-1.5 rounded-xl text-[10px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                          formStatus === 'Ditolak'
                            ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 border-red-200 dark:border-red-800 shadow-sm'
                            : 'bg-white dark:bg-neutral-800 text-gray-500 dark:text-neutral-400 border-gray-200 dark:border-neutral-700 hover:bg-gray-50'
                        }`}
                        id="btn-form-status-ditolak"
                      >
                        <span>Ditolak</span>
                        {formStatus === 'Ditolak' && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setIsFormOpen(false)}
                      className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-gray-600 dark:text-neutral-300 text-xs font-bold rounded-xl border border-gray-200 dark:border-neutral-700 transition-all cursor-pointer text-center"
                      id="btn-cancel-form"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingUser}
                      className="flex-1 py-2.5 bg-scb-green hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-md transition-all cursor-pointer text-center"
                      id="btn-save-form"
                    >
                      {isSavingUser ? 'Memproses...' : 'Simpan Akun'}
                    </button>
                  </div>
                </form>
              </div>
            ) : (
              <div className="py-8 text-center space-y-4 animate-in fade-in duration-150">
                <div className="w-16 h-16 bg-scb-light-green dark:bg-emerald-950/40 text-scb-green dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                  <ShieldAlert className="w-8 h-8" />
                </div>
                <div className="max-w-xs mx-auto space-y-1.5">
                  <h3 className="font-bold text-sm text-gray-800 dark:text-neutral-200">Panel Interaksi &amp; Ceklist Akun</h3>
                  <p className="text-xs text-gray-500 dark:text-neutral-400 leading-normal">
                    Gunakan centang di tabel sebelah kiri untuk memilih banyak akun sekaligus, atau klik tombol edit (<Edit2 className="w-3 h-3 inline" />) untuk membuka matriks ceklist perizinan modul per-akun.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddForm}
                  className="py-2.5 px-4 bg-gray-50 dark:bg-neutral-800 hover:bg-scb-light-green dark:hover:bg-neutral-700 text-scb-green dark:text-emerald-400 text-xs font-bold rounded-xl border border-dashed border-gray-300 dark:border-neutral-700 transition-all cursor-pointer"
                  id="btn-pane-add-account"
                >
                  + Tambah Akun Baru
                </button>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

