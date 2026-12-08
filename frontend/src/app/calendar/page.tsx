"use client";
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  FileText, 
  Receipt, 
  Image as ImageIcon, 
  ArrowUpRight, 
  CheckCircle2, 
  Clock, 
  X, 
  Download, 
  ExternalLink,
  Plus,
  RefreshCw,
  TrendingUp,
  FolderCheck,
  LayoutGrid,
  CalendarDays
} from 'lucide-react';
import api from '@/utils/api';

interface DocGroup {
  code: string;
  client_name: string;
  date: string;
  total_amount: number;
  status: string;
  has_qt: boolean;
  has_recp: boolean;
  has_slip: boolean;
  qt: any;
  recp: any;
  slip: any;
}

interface DocsSummary {
  total_income: number;
  total_quotation: number;
  groups: DocGroup[];
}

const MONTH_NAMES_TH = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

const WEEKDAYS_TH = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];

export default function CalendarPage() {
  const [docsSummary, setDocsSummary] = useState<DocsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // ตั้งค่าเริ่มต้นของปฏิทิน: ถ้ามีข้อมูลปี 2026 ให้ตั้งปี 2026 หรือเดือนปัจจุบัน
  const today = new Date();
  const [currentYear, setCurrentYear] = useState<number>(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState<number>(today.getMonth()); // 0-indexed (0 = Jan)

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlip, setSelectedSlip] = useState<{ filename: string; title: string } | null>(null);
  const [activeView, setActiveView] = useState<'calendar' | 'yearly'>('calendar');

  const fetchDocsData = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/documents/docs-summary');
      setDocsSummary(res.data);

      // ถ้าเดือนปัจจุบันไม่มีรายการ แต่ใน Docs มีข้อมูล ให้เลื่อนไปยังเดือนที่มีเอกสารล่าสุด
      if (res.data?.groups?.length > 0) {
        const latestDocDate = res.data.groups[0]?.date;
        if (latestDocDate) {
          const parts = latestDocDate.split('-');
          if (parts.length === 3) {
            const yr = parseInt(parts[0], 10);
            const mo = parseInt(parts[1], 10) - 1;
            // ถ้าปีหรือเดือนปัจจุบันไม่มีงาน ให้เปิดเดือนล่าสุดที่มีเอกสาร
            const currentMonthHasEvent = res.data.groups.some((g: DocGroup) => {
              const p = g.date.split('-');
              return parseInt(p[0], 10) === today.getFullYear() && (parseInt(p[1], 10) - 1) === today.getMonth();
            });
            if (!currentMonthHasEvent) {
              setCurrentYear(yr);
              setCurrentMonth(mo);
            }
          }
        }
      }
    } catch (error) {
      console.error("Failed to fetch docs summary", error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDocsData();
  }, []);

  const getFileUrl = (filename: string) => {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    return `${baseUrl}/documents/file/${encodeURIComponent(filename)}`;
  };

  // จัดกลุ่มข้อมูลตามวันที่ YYYY-MM-DD
  const eventsByDate: Record<string, DocGroup[]> = {};
  (docsSummary?.groups || []).forEach(group => {
    if (group.date) {
      // จัดรูปแบบให้เป็น YYYY-MM-DD มาตรฐาน
      const parts = group.date.split('-');
      if (parts.length === 3) {
        const y = parts[0];
        const m = parts[1].padStart(2, '0');
        const d = parts[2].padStart(2, '0');
        const formattedDate = `${y}-${m}-${d}`;
        if (!eventsByDate[formattedDate]) {
          eventsByDate[formattedDate] = [];
        }
        eventsByDate[formattedDate].push(group);
      }
    }
  });

  // การคำนวณวันในปฏิทิน
  // วันแรกของเดือน (0 = วันอาทิตย์, 1 = จันทร์, ..., 6 = เสาร์)
  const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
  // ปรับให้วันจันทร์ = 0, ..., วันอาทิตย์ = 6
  const startDayOffset = (firstDayOfMonth + 6) % 7;

  // จำนวนวันในเดือนปัจจุบัน
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  // จำนวนวันในเดือนก่อนหน้า
  const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

  // สร้างอาร์เรย์ของเซลล์ปฏิทิน (รวมวันเดือนก่อนหน้าและวันเดือนถัดไป)
  const calendarCells = [];

  // 1. วันเดือนก่อนหน้า (Padding)
  for (let i = startDayOffset - 1; i >= 0; i--) {
    const d = daysInPrevMonth - i;
    const prevMonthDate = new Date(currentYear, currentMonth - 1, d);
    const yStr = prevMonthDate.getFullYear();
    const mStr = String(prevMonthDate.getMonth() + 1).padStart(2, '0');
    const dStr = String(d).padStart(2, '0');
    const dateKey = `${yStr}-${mStr}-${dStr}`;
    calendarCells.push({
      dayNumber: d,
      dateKey,
      isCurrentMonth: false,
      events: eventsByDate[dateKey] || []
    });
  }

  // 2. วันในเดือนปัจจุบัน
  for (let d = 1; d <= daysInMonth; d++) {
    const mStr = String(currentMonth + 1).padStart(2, '0');
    const dStr = String(d).padStart(2, '0');
    const dateKey = `${currentYear}-${mStr}-${dStr}`;
    calendarCells.push({
      dayNumber: d,
      dateKey,
      isCurrentMonth: true,
      events: eventsByDate[dateKey] || []
    });
  }

  // 3. วันเดือนถัดไป (Padding ให้ครบแถวละ 7 วัน รวมเป็นทวีคูณของ 7)
  const remainingCells = (7 - (calendarCells.length % 7)) % 7;
  for (let d = 1; d <= remainingCells; d++) {
    const nextMonthDate = new Date(currentYear, currentMonth + 1, d);
    const yStr = nextMonthDate.getFullYear();
    const mStr = String(nextMonthDate.getMonth() + 1).padStart(2, '0');
    const dStr = String(d).padStart(2, '0');
    const dateKey = `${yStr}-${mStr}-${dStr}`;
    calendarCells.push({
      dayNumber: d,
      dateKey,
      isCurrentMonth: false,
      events: eventsByDate[dateKey] || []
    });
  }

  // สรุปยอดเงินและจำนวนเอกสารของเดือนปัจจุบัน
  const currentMonthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  const currentMonthEvents = (docsSummary?.groups || []).filter(g => g.date && g.date.startsWith(currentMonthPrefix));
  const currentMonthTotalAmount = currentMonthEvents.reduce((sum, g) => sum + (g.total_amount || 0), 0);

  // คำนวณสรุปทั้งปี (12 เดือนของ currentYear)
  const yearlySummary = MONTH_NAMES_TH.map((monthName, mIdx) => {
    const mPrefix = `${currentYear}-${String(mIdx + 1).padStart(2, '0')}`;
    const mEvents = (docsSummary?.groups || []).filter(g => g.date && g.date.startsWith(mPrefix));
    const mTotal = mEvents.reduce((sum, g) => sum + (g.total_amount || 0), 0);
    return {
      monthIndex: mIdx,
      monthName,
      events: mEvents,
      totalAmount: mTotal,
      count: mEvents.length
    };
  });

  const yearTotalAmount = yearlySummary.reduce((sum, m) => sum + m.totalAmount, 0);
  const yearTotalEvents = yearlySummary.reduce((sum, m) => sum + m.count, 0);

  // การเลื่อนเดือน
  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const handleResetToday = () => {
    setCurrentYear(today.getFullYear());
    setCurrentMonth(today.getMonth());
  };

  // ตรวจสอบว่าเป็นวันปัจจุบันหรือไม่
  const isToday = (dateKey: string) => {
    const tStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return dateKey === tStr;
  };

  // รายการของวันที่ถูกเลือก
  const selectedDateEvents = selectedDate ? (eventsByDate[selectedDate] || []) : [];

  return (
    <div className="space-y-6 pb-20 font-inter">
      
      {/* 1. Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarIcon size={22} className="text-blue-600" /> ปฏิทินรายการงาน & เอกสาร
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-100 dark:border-blue-900/50">
              <FolderCheck size={12} /> ข้อมูลจริงจาก Docs
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ดูไทม์ไลน์ของเอกสาร ใบเสนอราคา (QT), ใบเสร็จ (RECP) และสลิปการโอนเงิน (SLIP) ในแต่ละวัน
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button 
            onClick={fetchDocsData}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition border border-slate-200/60 dark:border-slate-700"
            title="รีเฟรชข้อมูล"
          >
            <RefreshCw size={13} className={isLoading ? "animate-spin text-blue-600" : ""} />
            <span>รีเฟรช</span>
          </button>

          <Link
            href="/dashboard/create"
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition shadow-sm hover:shadow-blue-500/20 active:scale-98"
          >
            <Plus size={15} />
            <span>สร้างเอกสาร</span>
          </Link>
        </div>
      </div>

      {/* 2. Month Controls & Monthly Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        
        {/* Month Navigation Card */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={handlePrevMonth}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-700 transition"
              title="เดือนก่อนหน้า"
            >
              <ChevronLeft size={18} />
            </button>
            
            <div className="text-center sm:text-left">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                {MONTH_NAMES_TH[currentMonth]} {currentYear + 543}
              </h2>
              <span className="text-xs text-slate-400 font-mono">
                {MONTH_NAMES_TH[currentMonth]} {currentYear}
              </span>
            </div>

            <button
              onClick={handleNextMonth}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-700 transition"
              title="เดือนถัดไป"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleResetToday}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700 transition"
            >
              วันนี้
            </button>

            {/* Quick jump to 2026 */}
            <select
              value={currentMonth}
              onChange={(e) => setCurrentMonth(Number(e.target.value))}
              className="text-xs py-1.5 px-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-300 outline-hidden font-medium"
            >
              {MONTH_NAMES_TH.map((m, idx) => (
                <option key={idx} value={idx}>{m}</option>
              ))}
            </select>

            <select
              value={currentYear}
              onChange={(e) => setCurrentYear(Number(e.target.value))}
              className="text-xs py-1.5 px-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-300 outline-hidden font-medium"
            >
              <option value={2025}>2025 (2568)</option>
              <option value={2026}>2026 (2569)</option>
              <option value={2027}>2027 (2570)</option>
            </select>
          </div>
        </div>

        {/* Monthly / Yearly Summary Metric */}
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs font-medium text-slate-500">
              {activeView === 'calendar' ? `ยอดเงินในเดือน${MONTH_NAMES_TH[currentMonth]}` : `ยอดรวมทั้งปี ${currentYear + 543}`}
            </span>
            <p className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 mt-1">
              ฿{(activeView === 'calendar' ? currentMonthTotalAmount : yearTotalAmount).toLocaleString('th-TH')}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              พบ {activeView === 'calendar' ? currentMonthEvents.length : yearTotalEvents} รายการเอกสาร
            </p>
          </div>

          {/* View Mode Toggle: รายเดือน / สรุปทั้งปี */}
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200/70 dark:border-slate-700 text-xs">
            <button
              onClick={() => setActiveView('calendar')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'calendar'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="ดูปฏิทินรายเดือน"
            >
              <CalendarDays size={13} />
              <span>ปฏิทิน</span>
            </button>
            <button
              onClick={() => setActiveView('yearly')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeView === 'yearly'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
              title="ดูสรุปภาพรวมทั้ง 12 เดือน"
            >
              <LayoutGrid size={13} />
              <span>สรุปทั้งปี</span>
            </button>
          </div>
        </div>

      </div>

      {/* 3. Calendar View OR Yearly Overview Grid */}
      {activeView === 'calendar' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs overflow-hidden">
          
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-slate-200/80 dark:border-slate-800 text-center bg-slate-50/60 dark:bg-slate-800/40 text-xs font-semibold text-slate-500 py-3">
            {WEEKDAYS_TH.map((day, idx) => (
              <div key={idx} className={idx >= 5 ? "text-slate-400 dark:text-slate-600" : ""}>
                {day}
              </div>
            ))}
          </div>

          {/* Day Cells Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/70">
            {calendarCells.map((cell, idx) => {
              const hasEvents = cell.events.length > 0;
              const isSelected = selectedDate === cell.dateKey;
              const isTodayCell = isToday(cell.dateKey);

              return (
                <div
                  key={idx}
                  onClick={() => {
                    if (hasEvents) {
                      setSelectedDate(cell.dateKey);
                    }
                  }}
                  className={`min-h-[105px] sm:min-h-[125px] p-2 flex flex-col justify-between transition-all ${
                    !cell.isCurrentMonth
                      ? 'bg-slate-50/30 dark:bg-slate-950/20 text-slate-300 dark:text-slate-700'
                      : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                  } ${
                    hasEvents ? 'cursor-pointer hover:bg-blue-50/50 dark:hover:bg-blue-950/30 hover:shadow-xs group' : ''
                  } ${
                    isSelected ? 'ring-2 ring-blue-500 ring-inset bg-blue-50/30 dark:bg-blue-950/30' : ''
                  }`}
                >
                  {/* Cell Header: Day Number */}
                  <div className="flex justify-between items-start">
                    <span
                      className={`text-xs font-semibold inline-flex items-center justify-center w-6 h-6 rounded-full transition-transform ${
                        isTodayCell
                          ? 'bg-blue-600 text-white font-bold'
                          : isSelected
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : hasEvents ? 'group-hover:scale-110 font-bold' : ''
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {hasEvents && (
                      <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {cell.events.length}
                      </span>
                    )}
                  </div>

                  {/* Events list within cell */}
                  <div className="mt-1 space-y-1">
                    {cell.events.slice(0, 2).map((ev, evIdx) => (
                      <div
                        key={evIdx}
                        className="p-1 rounded-md text-[10px] leading-tight border transition truncate flex items-center justify-between gap-1 bg-slate-50 dark:bg-slate-800/80 border-slate-200/70 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700"
                      >
                        <div className="truncate">
                          <span className="font-bold text-slate-700 dark:text-slate-300 font-mono">
                            {ev.code}
                          </span>
                          <span className="text-slate-400 ml-1 truncate">
                            {ev.client_name.split(' ')[0]}
                          </span>
                        </div>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          ฿{ev.total_amount >= 1000 ? `${(ev.total_amount / 1000).toFixed(0)}k` : ev.total_amount}
                        </span>
                      </div>
                    ))}

                    {cell.events.length > 2 && (
                      <p className="text-[9px] text-blue-600 dark:text-blue-400 font-semibold text-center">
                        +{cell.events.length - 2} รายการเพิ่มเติม
                      </p>
                    )}
                  </div>

                  {/* Status Dot indicator */}
                  {hasEvents && (
                    <div className="flex items-center gap-1 mt-1 justify-end">
                      {cell.events.some(e => e.has_slip) && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="มีสลิปชำระเงิน" />
                      )}
                      {cell.events.some(e => e.has_qt) && (
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500" title="มีใบเสนอราคา" />
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>
      ) : (
        /* ================= สรุปภาพรวมทั้งปี (Yearly Overview - 12 Months) ================= */
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {yearlySummary.map((m) => {
              const hasWork = m.count > 0;
              const isCurr = m.monthIndex === currentMonth;

              return (
                <div
                  key={m.monthIndex}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border transition-all p-5 flex flex-col justify-between shadow-xs ${
                    isCurr
                      ? 'border-blue-400 dark:border-blue-600 ring-2 ring-blue-500/20'
                      : hasWork
                      ? 'border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      : 'border-slate-100 dark:border-slate-800/60 opacity-80'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {m.monthName}
                        </span>
                        {isCurr && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                            เดือนปัจจุบัน
                          </span>
                        )}
                      </div>
                      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                        hasWork
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                      }`}>
                        {m.count} งาน
                      </span>
                    </div>

                    <div className="mt-3">
                      <span className="text-[11px] text-slate-400 block">ยอดรวมประจำเดือน</span>
                      <p className={`text-xl font-bold tracking-tight mt-0.5 ${
                        hasWork ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-300 dark:text-slate-600'
                      }`}>
                        ฿{m.totalAmount.toLocaleString('th-TH')}
                      </p>
                    </div>

                    {/* รายการงานในเดือน */}
                    <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                      {hasWork ? (
                        m.events.map((ev) => (
                          <div
                            key={ev.code}
                            onClick={() => setSelectedDate(ev.date)}
                            className="p-2 rounded-xl bg-slate-50/70 hover:bg-blue-50/60 dark:bg-slate-800/40 dark:hover:bg-blue-950/30 border border-slate-200/60 dark:border-slate-700/60 cursor-pointer transition flex items-center justify-between text-xs"
                          >
                            <div className="truncate pr-2">
                              <span className="font-mono font-bold text-slate-700 dark:text-slate-300 block">
                                [{ev.code}] {ev.client_name}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {ev.date}
                              </span>
                            </div>
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                              ฿{ev.total_amount.toLocaleString('th-TH')}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400 text-center py-3 italic">
                          ไม่มีรายการงาน
                        </p>
                      )}
                    </div>
                  </div>

                  {/* ปุ่มคลิกไปดูปฏิทินของเดือนนี้ */}
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                    <button
                      onClick={() => {
                        setCurrentMonth(m.monthIndex);
                        setActiveView('calendar');
                      }}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 flex items-center gap-1 hover:underline"
                    >
                      <span>เปิดดูปฏิทิน</span>
                      <ArrowUpRight size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Selected Date Detail Modal (เด้งขึ้นมากลางจอพร้อม Backdrop Blur) */}
      {selectedDate && selectedDateEvents.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative bg-white dark:bg-slate-900 rounded-3xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in zoom-in-95 duration-150">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <div>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold">
                    <CalendarIcon size={16} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      รายการเอกสารวันที่ {selectedDate}
                    </h3>
                    <span className="text-xs text-slate-400">
                      พบ {selectedDateEvents.length} รายการงานในวันนี้
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setSelectedDate(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                title="ปิดหน้าต่าง"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body: Cards List */}
            <div className="p-5 overflow-y-auto space-y-4 max-h-[calc(85vh-130px)]">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {selectedDateEvents.map((item) => (
                  <div
                    key={item.code}
                    className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-800/50 flex flex-col justify-between space-y-4 shadow-2xs hover:shadow-sm transition"
                  >
                    <div>
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 px-2 py-0.5 bg-slate-100 dark:bg-slate-700 rounded-md border border-slate-200/70 dark:border-slate-600">
                            {item.code}
                          </span>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-2">
                            {item.client_name}
                          </h4>
                          {item.qt?.client_contact && (
                            <p className="text-xs text-slate-400 truncate max-w-xs mt-0.5">
                              {item.qt.client_contact}
                            </p>
                          )}
                        </div>
                        
                        <div className="text-right">
                          <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                            ฿{item.total_amount.toLocaleString('th-TH')}
                          </span>
                          <div className="mt-1">
                            {item.has_slip ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 size={12} /> ชำระแล้ว
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                                <Clock size={12} /> รอชำระ
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Line items if available */}
                      {item.qt?.items && item.qt.items.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700/60 space-y-1">
                          <p className="text-[11px] font-semibold text-slate-500">ขอบเขตงาน:</p>
                          {item.qt.items.map((it: any, itIdx: number) => (
                            <div key={itIdx} className="text-xs text-slate-600 dark:text-slate-300 flex justify-between">
                              <span className="truncate pr-2">• {it.desc}</span>
                              <span className="shrink-0 font-mono text-slate-400">x{it.qty}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Actions & File Badges */}
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {item.has_qt && item.qt?.filename && (
                          <a
                            href={getFileUrl(item.qt.filename)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800 transition"
                          >
                            <FileText size={12} /> ดู QT
                          </a>
                        )}

                        {item.has_recp && item.recp?.filename && (
                          <a
                            href={getFileUrl(item.recp.filename)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800 transition"
                          >
                            <Receipt size={12} /> ดู RECP
                          </a>
                        )}

                        {item.has_slip && item.slip?.filename && (
                          <button
                            onClick={() => setSelectedSlip({
                              filename: item.slip.filename,
                              title: `สลิปการโอนเงิน [${item.code}] - ${item.client_name}`
                            })}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-purple-50 text-purple-700 hover:bg-purple-100 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800 transition"
                          >
                            <ImageIcon size={12} /> สลิป
                          </button>
                        )}
                      </div>

                      <Link
                        href={`/dashboard/create?quote=${encodeURIComponent(item.qt?.doc_no || `QT${item.code}`)}`}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                      >
                        <span>ทำ INV/RECP ต่อ</span>
                        <ArrowUpRight size={13} />
                      </Link>
                    </div>

                  </div>
                ))}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex justify-end">
              <button
                onClick={() => setSelectedDate(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl transition"
              >
                ปิดหน้าต่าง
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 5. Slip Image Preview Modal (Minimal Lightbox) */}
      {selectedSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800">
            
            <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ImageIcon size={18} className="text-purple-600" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate max-w-xs sm:max-w-md">
                  {selectedSlip.title}
                </h3>
              </div>
              <button
                onClick={() => setSelectedSlip(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center min-h-[320px] max-h-[70vh] overflow-auto">
              <img
                src={getFileUrl(selectedSlip.filename)}
                alt={selectedSlip.title}
                className="max-h-[65vh] w-auto rounded-lg shadow-md object-contain border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="p-3 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-between items-center">
              <span className="text-xs text-slate-400 truncate max-w-[200px]">
                {selectedSlip.filename}
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={getFileUrl(selectedSlip.filename)}
                  target="_blank"
                  rel="noreferrer"
                  download
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg transition"
                >
                  <Download size={14} /> ดาวน์โหลด
                </a>
                <button
                  onClick={() => setSelectedSlip(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition"
                >
                  ปิด
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
