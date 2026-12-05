import React, { useState } from 'react';
import { Booking, Vehicle } from '../types';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, User, MapPin, Briefcase, Info, X } from 'lucide-react';

interface CalendarViewProps {
  bookings: Booking[];
  vehicles: Vehicle[];
}

export default function CalendarView({ bookings, vehicles }: CalendarViewProps) {
  const currentRealDate = new Date();
  
  // Default dynamically to current month and year
  const [currentMonth, setCurrentMonth] = useState(currentRealDate.getMonth());
  const [currentYear, setCurrentYear] = useState(currentRealDate.getFullYear());
  const [selectedVehicleFilter, setSelectedVehicleFilter] = useState<string>('all');
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const years = [2025, 2026, 2027, 2028];

  // Get vehicle styling colors helpers
  const getVehicleColorClasses = (vId: string) => {
    switch (vId) {
      case 'V001':
        return { 
          bg: 'bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-950/50', 
          border: 'border-emerald-300 dark:border-emerald-800', 
          text: 'text-emerald-800 dark:text-emerald-400', 
          bullet: 'bg-emerald-500' 
        };
      case 'V002':
        return { 
          bg: 'bg-indigo-50 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-950/50', 
          border: 'border-indigo-300 dark:border-indigo-800', 
          text: 'text-indigo-800 dark:text-indigo-400', 
          bullet: 'bg-indigo-500' 
        };
      case 'V003':
        return { 
          bg: 'bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50', 
          border: 'border-amber-300 dark:border-amber-800', 
          text: 'text-amber-800 dark:text-amber-400', 
          bullet: 'bg-amber-500' 
        };
      case 'V004':
        return { 
          bg: 'bg-purple-50 dark:bg-purple-950/30 hover:bg-purple-100 dark:hover:bg-purple-950/50', 
          border: 'border-purple-300 dark:border-purple-800', 
          text: 'text-purple-800 dark:text-purple-400', 
          bullet: 'bg-purple-500' 
        };
      case 'V005':
        return { 
          bg: 'bg-blue-50 dark:bg-blue-950/30 hover:bg-blue-100 dark:hover:bg-blue-950/50', 
          border: 'border-blue-300 dark:border-blue-800', 
          text: 'text-blue-800 dark:text-blue-400', 
          bullet: 'bg-blue-500' 
        };
      default:
        return { 
          bg: 'bg-slate-50 dark:bg-neutral-800/30 hover:bg-slate-100 dark:hover:bg-neutral-800/50', 
          border: 'border-slate-300 dark:border-neutral-700', 
          text: 'text-slate-800 dark:text-neutral-300', 
          bullet: 'bg-slate-500' 
        };
    }
  };

  const [selectedDay, setSelectedDay] = useState<number | null>(currentRealDate.getDate());

  const handlePrevMonth = () => {
    setSelectedDay(null);
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(prev => prev - 1);
    } else {
      setCurrentMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    setSelectedDay(null);
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(prev => prev + 1);
    } else {
      setCurrentMonth(prev => prev + 1);
    }
  };

  // Days calculations
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay(); // 0 is Sunday, 1 is Monday...

  const calendarDays: (number | null)[] = [];
  
  // Fill initial blanks leading to the first of the month
  for (let i = 0; i < firstDayIndex; i++) {
    calendarDays.push(null);
  }
  
  // Fill actual date numbers
  for (let d = 1; d <= daysInMonth; d++) {
    calendarDays.push(d);
  }

  // Check bookings scheduled on a specific date (takes multi-day spans into consideration)
  const getBookingsOnDate = (dayNum: number) => {
    const formattedMonth = String(currentMonth + 1).padStart(2, '0');
    const formattedDay = String(dayNum).padStart(2, '0');
    const checkDateStr = `${currentYear}-${formattedMonth}-${formattedDay}`;

    return bookings.filter(b => {
      // Exclude rejected ones and drafts
      if (b.status === 'Ditolak' || b.status === 'Draft') return false;
      
      // Filter by vehicle if set
      if (selectedVehicleFilter !== 'all' && b.kendaraan_id !== selectedVehicleFilter) return false;

      // Spanning dates:
      // checkDateStr lies between b.tanggal_mulai and b.tanggal_selesai
      return checkDateStr >= b.tanggal_mulai && checkDateStr <= b.tanggal_selesai;
    });
  };

  const selectedDayBookings = selectedDay ? getBookingsOnDate(selectedDay) : [];

  return (
    <div className="bg-white dark:bg-neutral-900 rounded-2xl border border-neutral-200 dark:border-neutral-800 shadow-sm p-4 sm:p-6" id="calendar-section">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="bg-green-50 dark:bg-emerald-950/40 text-[#0F8A5F] dark:text-emerald-400 p-2.5 rounded-xl shrink-0">
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-base sm:text-lg text-neutral-800 dark:text-neutral-100">Kalender Jadwal Kendaraan</h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">Visualisasi penggunaan kendaraan operasional bulanan</p>
          </div>
        </div>

        {/* Filters and Navigators */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          {/* Vehicle Selector Filter */}
          <select
            value={selectedVehicleFilter}
            onChange={(e) => setSelectedVehicleFilter(e.target.value)}
            className="flex-1 sm:flex-none min-w-0 px-3 py-1.5 bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 text-xs font-semibold text-neutral-700 dark:text-neutral-200 rounded-lg outline-none focus:border-[#0F8A5F] dark:focus:border-emerald-400"
          >
            <option value="all" className="dark:bg-neutral-900">Semua Kendaraan</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id} className="dark:bg-neutral-900">
                {v.nama_kendaraan} ({v.nomor_polisi})
              </option>
            ))}
          </select>

          {/* Month selector */}
          <div className="flex items-center justify-between bg-neutral-50 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-700 rounded-lg py-1 px-1.5 shrink-0">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-md transition cursor-pointer"
              aria-label="Bulan sebelumnya"
            >
              <ChevronLeft className="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
            </button>
            
            <div className="flex items-center gap-1 px-1.5">
              <select
                value={currentMonth}
                onChange={(e) => { setCurrentMonth(Number(e.target.value)); setSelectedDay(null); }}
                className="bg-transparent border-none text-xs font-bold text-neutral-700 dark:text-neutral-200 outline-none cursor-pointer"
              >
                {months.map((m, idx) => (
                  <option key={m} value={idx} className="dark:bg-neutral-900">{m}</option>
                ))}
              </select>
              <select
                value={currentYear}
                onChange={(e) => { setCurrentYear(Number(e.target.value)); setSelectedDay(null); }}
                className="bg-transparent border-none text-xs font-bold text-neutral-700 dark:text-neutral-200 outline-none cursor-pointer"
              >
                {years.map(y => (
                  <option key={y} value={y} className="dark:bg-neutral-900">{y}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 hover:bg-neutral-200 dark:hover:bg-neutral-700 rounded-md transition cursor-pointer"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="w-4 h-4 text-neutral-600 dark:text-neutral-400" />
            </button>
          </div>
        </div>
      </div>

      {/* Days of Week Header */}
      <div className="grid grid-cols-7 gap-1 text-center font-bold text-[11px] sm:text-xs text-neutral-400 border-b border-neutral-100 dark:border-neutral-800 pb-2 mb-1.5">
        <div>MG</div>
        <div>SN</div>
        <div>SL</div>
        <div>RB</div>
        <div>KM</div>
        <div>JM</div>
        <div>SB</div>
      </div>

      {/* Calendar Days Matrix */}
      <div className="grid grid-cols-7 gap-1 bg-neutral-100/70 dark:bg-neutral-800/40 p-1 rounded-xl">
        {calendarDays.map((val, idx) => {
          if (val === null) {
            return (
              <div 
                key={`empty-${idx}`} 
                className="bg-white/40 dark:bg-neutral-900/40 rounded-lg min-h-[52px] sm:min-h-[82px]" 
              />
            );
          }

          const bookingsOnDay = getBookingsOnDate(val);
          const isToday = 
            currentRealDate.getDate() === val && 
            currentRealDate.getMonth() === currentMonth && 
            currentRealDate.getFullYear() === currentYear;
          const isSelected = selectedDay === val;

          return (
            <div 
              key={`day-${val}`}
              onClick={() => setSelectedDay(val)}
              className={`bg-white dark:bg-neutral-900 rounded-lg p-1 sm:p-1.5 min-h-[54px] sm:min-h-[88px] border flex flex-col justify-between transition group cursor-pointer hover:shadow-sm min-w-0 ${
                isSelected
                  ? 'border-[#0F8A5F] dark:border-emerald-400 ring-2 ring-[#0F8A5F]/25 dark:ring-emerald-400/25'
                  : isToday
                    ? 'border-[#0F8A5F]/60 dark:border-emerald-500/60'
                    : 'border-neutral-100 dark:border-neutral-800'
              }`}
            >
              <div className="flex justify-between items-center gap-0.5 mb-1">
                <span className={`text-[11px] sm:text-xs font-bold shrink-0 ${
                  isToday 
                    ? 'bg-[#0F8A5F] text-white w-5 h-5 rounded-full flex items-center justify-center font-extrabold shadow-sm' 
                    : 'text-neutral-700 dark:text-neutral-300'
                }`}>
                  {val}
                </span>
                
                {bookingsOnDay.length > 0 && (
                  <span className="text-[9px] font-bold text-[#0F8A5F] dark:text-emerald-400 bg-green-50 dark:bg-[#0F8A5F]/25 px-1 sm:px-1.5 rounded-full leading-tight shrink-0 tabular-nums">
                    {bookingsOnDay.length}<span className="hidden md:inline"> Booking</span>
                  </span>
                )}
              </div>

              {/* Mobile: clean compact color dots so text never stacks/overlaps */}
              <div className="flex sm:hidden flex-wrap items-center gap-1 pt-0.5">
                {bookingsOnDay.slice(0, 4).map((b) => {
                  const s = getVehicleColorClasses(b.kendaraan_id);
                  return (
                    <span key={b.id} className={`w-2 h-2 rounded-full ${s.bullet}`} />
                  );
                })}
                {bookingsOnDay.length > 4 && (
                  <span className="text-[8px] font-bold text-neutral-400">+</span>
                )}
              </div>

              {/* Tablet / Desktop: full readable chips */}
              <div className="hidden sm:block flex-1 overflow-y-auto space-y-1 max-h-[64px] scrollbar-thin">
                {bookingsOnDay.slice(0, 3).map((b) => {
                  const s = getVehicleColorClasses(b.kendaraan_id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedDay(val);
                        setSelectedBooking(b);
                      }}
                      className={`
                        w-full text-left truncate text-[10px] font-semibold px-1 rounded border leading-tight block py-0.5 cursor-pointer transition-all
                        ${s.bg} ${s.border} ${s.text}
                      `}
                      title={`${b.kegiatan} (${b.jam_mulai} - ${b.jam_selesai})`}
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${s.bullet}`} />
                        <span className="truncate">{b.kegiatan}</span>
                      </div>
                    </button>
                  );
                })}
                {bookingsOnDay.length > 3 && (
                  <div className="text-[8px] text-neutral-500 text-center font-medium">
                    +{bookingsOnDay.length - 3} lainnya
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Day Agenda Drawer/List (especially helpful on mobile phones!) */}
      {selectedDay !== null && (
        <div className="mt-4 bg-neutral-50 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-800 rounded-xl p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold text-neutral-800 dark:text-neutral-100">
              Agenda {selectedDay} {months[currentMonth]} {currentYear}
            </h4>
            <span className="text-[10px] font-bold text-[#0F8A5F] dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full">
              {selectedDayBookings.length} Jadwal
            </span>
          </div>

          {selectedDayBookings.length === 0 ? (
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Tidak ada peminjaman terjadwal pada tanggal ini.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {selectedDayBookings.map((b) => {
                const s = getVehicleColorClasses(b.kendaraan_id);
                const vehicle = vehicles.find((v) => v.id === b.kendaraan_id);
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setSelectedBooking(b)}
                    className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${s.bg} ${s.border}`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 mt-1 ${s.bullet}`} />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className={`text-xs font-bold truncate ${s.text}`}>{b.kegiatan}</p>
                      <p className="text-[10px] text-neutral-600 dark:text-neutral-300 font-medium truncate">
                        {vehicle?.nama_kendaraan || 'Kendaraan'} · {b.jam_mulai} - {b.jam_selesai} WIB
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Colors Legend */}
      <div className="mt-4 flex flex-wrap gap-3 sm:gap-4 justify-center text-xs bg-neutral-50 dark:bg-neutral-800/60 p-2.5 rounded-xl border border-neutral-100 dark:border-neutral-800">
        <span className="font-bold text-neutral-500 dark:text-neutral-400">Legend:</span>
        {vehicles.slice(0, 5).map((v) => {
          const s = getVehicleColorClasses(v.id);
          return (
            <div key={v.id} className="flex items-center gap-1.5">
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${s.bullet}`} />
              <span className="text-neutral-600 dark:text-neutral-300 font-medium">{v.nama_kendaraan}</span>
            </div>
          );
        })}
      </div>

      {/* Booking Details Modal Popup */}
      {selectedBooking && (() => {
        const matchingVehicle = vehicles.find(v => v.id === selectedBooking.kendaraan_id);
        const style = getVehicleColorClasses(selectedBooking.kendaraan_id);
        
        return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-[100]" onClick={() => setSelectedBooking(null)}>
            <div
              className="bg-white dark:bg-neutral-900 rounded-2xl w-full max-w-lg max-h-[90dvh] flex flex-col border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="p-4 sm:p-6 border-b border-neutral-100 dark:border-neutral-800 flex items-start justify-between gap-3 bg-gradient-to-r from-neutral-50 dark:from-neutral-800/60 to-white dark:to-neutral-900 shrink-0">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full tracking-wide ${
                      selectedBooking.status === 'Disetujui' ? 'bg-green-100 text-green-800' :
                      selectedBooking.status === 'Menunggu Persetujuan' ? 'bg-yellow-100 text-yellow-800' :
                      selectedBooking.status === 'Selesai' ? 'bg-blue-100 text-blue-800' : 'bg-neutral-100 text-neutral-600'
                    }`}>
                      {selectedBooking.status}
                    </span>
                    <span className="text-xs text-neutral-400 dark:text-neutral-500 font-mono font-medium">{selectedBooking.id}</span>
                  </div>
                  <h4 className="font-bold text-base sm:text-lg text-neutral-800 dark:text-neutral-100 tracking-tight leading-snug break-words">{selectedBooking.kegiatan}</h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg text-neutral-400 dark:text-neutral-500 transition cursor-pointer shrink-0"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Contents */}
              <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
                {/* Vehicle details */}
                <div className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${style.bg} ${style.border}`}>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-white dark:bg-neutral-800 rounded-lg shadow-sm shrink-0">
                      <CalendarIcon className={`w-5 h-5 ${style.text}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-neutral-500 dark:text-neutral-400 leading-none">Pilihan Kendaraan</p>
                      <p className="font-bold text-neutral-800 dark:text-neutral-200 mt-1 break-words">{matchingVehicle?.nama_kendaraan || "Kendaraan Tidak Ditemukan"}</p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">{matchingVehicle?.nomor_polisi} • Kapasitas {matchingVehicle?.kapasitas} Penumpang</p>
                    </div>
                  </div>
                </div>

                {/* Date & Time info */}
                <div className="grid grid-cols-2 gap-3 sm:gap-4 bg-neutral-50 dark:bg-neutral-800/60 p-3.5 sm:p-4 rounded-xl border border-neutral-100 dark:border-neutral-800">
                  <div className="min-w-0">
                    <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-bold uppercase tracking-wider block">Mulai</span>
                    <span className="text-sm font-bold text-neutral-800 dark:text-neutral-100 block mt-1">{selectedBooking.tanggal_mulai}</span>
                    <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">{selectedBooking.jam_mulai} WIB</span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-bold uppercase tracking-wider block">Selesai</span>
                    <span className="text-sm font-bold text-neutral-800 dark:text-neutral-100 block mt-1">{selectedBooking.tanggal_selesai}</span>
                    <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400 font-mono mt-0.5">{selectedBooking.jam_selesai} WIB</span>
                  </div>
                </div>

                {/* Responsible Person */}
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5">
                    <User className="w-4 h-4 text-neutral-400 dark:text-neutral-500 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-neutral-400 dark:text-neutral-500">Penanggung Jawab:</span>
                      <p className="text-sm font-bold text-neutral-800 dark:text-neutral-200 break-words">{selectedBooking.penanggung_jawab}</p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 font-medium flex items-center gap-1">
                        <Briefcase className="w-3.5 h-3.5 shrink-0" /> {selectedBooking.jabatan}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-neutral-400 dark:text-neutral-500 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <span className="text-xs font-medium text-neutral-400 dark:text-neutral-500">Rute / Lokasi Tujuan:</span>
                      <p className="text-sm font-bold text-neutral-800 dark:text-neutral-200 break-words">{selectedBooking.tujuan}</p>
                    </div>
                  </div>
                </div>

                {/* Passenger list */}
                <div className="border-t border-neutral-200 dark:border-neutral-800 pt-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-bold text-neutral-700 dark:text-neutral-300">Daftar Penumpang ({selectedBooking.jumlah_penumpang})</span>
                    <span className="text-[10px] text-neutral-400 dark:text-neutral-500 font-bold">Kapasitas Maks: {matchingVehicle?.kapasitas}</span>
                  </div>

                  {selectedBooking.daftar_penumpang && selectedBooking.daftar_penumpang.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 max-h-[80px] overflow-y-auto p-1.5 bg-neutral-50 dark:bg-neutral-800/60 rounded-lg">
                      {selectedBooking.daftar_penumpang.map((name, index) => (
                        <span 
                          key={`${name}-${index}`} 
                          className="text-xs bg-white dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 px-2 py-1 rounded-md border border-neutral-200 dark:border-neutral-700 font-medium inline-block"
                        >
                          {name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs italic text-neutral-400 dark:text-neutral-500">Tidak ada rincian nama penumpang.</p>
                  )}
                </div>

                {/* Extra Notes */}
                {selectedBooking.keterangan_tambahan && (
                  <div className="bg-yellow-50/70 dark:bg-amber-950/20 border border-yellow-200 dark:border-amber-900/30 p-3 rounded-lg text-xs flex gap-2">
                    <Info className="w-4 h-4 text-yellow-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="font-bold text-yellow-800 dark:text-amber-300">Catatan Tambahan:</span>
                      <p className="text-yellow-900 dark:text-amber-200 mt-0.5 font-medium break-words">{selectedBooking.keterangan_tambahan}</p>
                    </div>
                  </div>
                )}
              </div>

              {/* Close Button footer */}
              <div className="bg-neutral-50 dark:bg-neutral-800/50 px-4 sm:px-6 py-3.5 flex justify-end border-t border-neutral-100 dark:border-neutral-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedBooking(null)}
                  className="px-4 py-2 bg-neutral-200 dark:bg-neutral-800 hover:bg-neutral-300 dark:hover:bg-neutral-700 active:scale-95 font-bold text-neutral-700 dark:text-neutral-200 transition text-xs rounded-xl cursor-pointer"
                >
                  Tutup Rincian
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
