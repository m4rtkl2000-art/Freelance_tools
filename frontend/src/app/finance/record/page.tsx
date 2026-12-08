"use client";
import { useState, useEffect, useRef, useMemo } from 'react';
import { useReactToPrint } from 'react-to-print';
import {
  FileText,
  Download,
  Printer,
  PlusCircle,
  MinusCircle,
  Save,
  Trash2,
  RefreshCw,
  Calculator,
  Calendar,
  TrendingUp,
  TrendingDown,
  Receipt,
  CheckCircle2,
  ExternalLink,
  Landmark,
  FileSpreadsheet,
  ListFilter,
  Info,
  Image as ImageIcon,
  Edit3,
  Check,
  X,
  Clock
} from 'lucide-react';
import api from '@/utils/api';

interface MonthlyRow {
  month: number;
  income: number;
  wht: number;
  expense: number;
  net: number;
  doc_count: number;
}

interface IncomeItem {
  id: string;
  raw_id: number;
  source: 'document' | 'transaction';
  date: string;
  payment_date?: string;
  issue_date?: string;
  month: number;
  doc_number: string;
  title: string;
  description: string;
  category: string;
  client_tax_id: string;
  gross_amount: number;
  withholding_tax: number;
  net_amount: number;
  has_wht: boolean;
  pdf_filename: string | null;
  slip_filename: string | null;
}

interface ExpenseItem {
  id: number;
  date: string;
  month: number;
  title: string;
  category: string;
  amount: number;
  note: string;
}

interface TaxReportData {
  year: number;
  buddhist_year: number;
  period: 'full' | 'half';
  available_years: number[];
  taxpayer: {
    name: string;
    company_name: string;
    tax_id: string;
    address: string;
    phone: string;
    email: string;
  };
  summary: {
    total_income: number;
    income_from_docs: number;
    income_from_manual: number;
    income_with_wht: number;
    income_without_wht: number;
    wht_doc_count: number;
    total_withholding_tax: number;
    total_expense: number;
    net_profit: number;
    half_year_income: number;
    half_year_wht: number;
  };
  monthly_breakdown: MonthlyRow[];
  income_items: IncomeItem[];
  expense_items: ExpenseItem[];
}

const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน',
  'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม',
  'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.',
  'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.',
  'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

type ExpenseMethod = '40_2' | '40_8' | 'actual';

// คำนวณภาษีเงินได้บุคคลธรรมดาแบบขั้นบันได (ประเทศไทย)
function calculateProgressiveTax(netTaxableIncome: number): number {
  if (netTaxableIncome <= 150000) return 0;
  const brackets: Array<[number, number, number]> = [
    [150000, 300000, 0.05],
    [300000, 500000, 0.10],
    [500000, 750000, 0.15],
    [750000, 1000000, 0.20],
    [1000000, 2000000, 0.25],
    [2000000, 5000000, 0.30],
    [5000000, Infinity, 0.35],
  ];
  let tax = 0;
  for (const [lower, upper, rate] of brackets) {
    if (netTaxableIncome > lower) {
      const taxableInBracket = Math.min(netTaxableIncome, upper) - lower;
      tax += taxableInBracket * rate;
    }
  }
  return Math.round(tax * 100) / 100;
}

function formatMoney(val: number): string {
  return val.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function FinanceTaxPage() {
  const currentYear = new Date().getFullYear();

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [period, setPeriod] = useState<'full' | 'half'>('full');
  const [activeTab, setActiveTab] = useState<'tax' | 'ledger' | 'record'>('tax');
  const [ledgerFilter, setLedgerFilter] = useState<'all_income' | 'wht' | 'no_wht' | 'expense'>('all_income');

  const [report, setReport] = useState<TaxReportData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Tax Estimator Controls
  const [expenseMethod, setExpenseMethod] = useState<ExpenseMethod>('40_2');
  const [extraDeduction, setExtraDeduction] = useState<number>(0);

  // Record Transaction Form State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    amount: '',
    type: 'expense' as 'income' | 'expense',
    category: 'Software',
    date: new Date().toISOString().split('T')[0],
    note: ''
  });

  // Slip Lightbox & Inline Payment Date Edit
  const [selectedSlip, setSelectedSlip] = useState<{ filename: string; title: string; docId: number; currentDate: string } | null>(null);
  const [editingDateId, setEditingDateId] = useState<number | null>(null);
  const [editingDateValue, setEditingDateValue] = useState<string>('');
  const [isUpdatingDate, setIsUpdatingDate] = useState<boolean>(false);

  const handleSavePaymentDate = async (docId: number, newDate: string) => {
    setIsUpdatingDate(true);
    try {
      await api.patch(`/documents/${docId}/payment-date`, { payment_date: newDate || null });
      setEditingDateId(null);
      if (selectedSlip && selectedSlip.docId === docId) {
        setSelectedSlip({ ...selectedSlip, currentDate: newDate });
      }
      await fetchTaxReport(selectedYear, period);
    } catch (err) {
      alert('ไม่สามารถอัปเดตวันรับเงินได้');
    } finally {
      setIsUpdatingDate(false);
    }
  };

  // One-click File Date Sync State
  const [isSyncingFiles, setIsSyncingFiles] = useState<boolean>(false);
  const [syncResultMsg, setSyncResultMsg] = useState<string | null>(null);

  const handleSyncFileDates = async () => {
    setIsSyncingFiles(true);
    setSyncResultMsg(null);
    try {
      const res = await api.post(`/finance/sync-file-dates?year=${selectedYear}`);
      setSyncResultMsg(res.data?.message || 'ซิงค์วันเวลาไฟล์เรียบร้อยแล้ว');
    } catch (err) {
      alert('เกิดข้อผิดพลาดในการซิงค์วันเวลาไฟล์');
    } finally {
      setIsSyncingFiles(false);
    }
  };

  // Printable Report Ref
  const printRef = useRef<HTMLDivElement>(null);

  const fetchTaxReport = async (yr = selectedYear, prd = period) => {
    setIsLoading(true);
    try {
      const res = await api.get(`/finance/tax-report?year=${yr}&period=${prd}`);
      setReport(res.data);
    } catch (err) {
      console.error('Failed to fetch tax report:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTaxReport(selectedYear, period);
  }, [selectedYear, period]);

  // คำนวณภาษีเบื้องต้นแบบ Realtime
  const taxCalc = useMemo(() => {
    const totalIncome = report?.summary.total_income || 0;
    const totalWht = report?.summary.total_withholding_tax || 0;
    const actualExpense = report?.summary.total_expense || 0;

    let deductibleExpense = 0;
    let expenseMethodLabel = '';
    if (expenseMethod === '40_2') {
      deductibleExpense = Math.min(totalIncome * 0.5, 100000);
      expenseMethodLabel = 'หักเหมา 50% (สูงสุด 100,000 บาท) — ม.40(2)';
    } else if (expenseMethod === '40_8') {
      deductibleExpense = totalIncome * 0.6;
      expenseMethodLabel = 'หักเหมา 60% — ม.40(8)';
    } else {
      deductibleExpense = actualExpense;
      expenseMethodLabel = 'หักค่าใช้จ่ายตามจริง (จากรายการที่บันทึก)';
    }

    const personalAllowance = period === 'half' ? 30000 : 60000;
    const totalDeduction = personalAllowance + (Number(extraDeduction) || 0);
    const netTaxableIncome = Math.max(0, totalIncome - deductibleExpense - totalDeduction);
    const calculatedTax = calculateProgressiveTax(netTaxableIncome);
    const taxBalance = calculatedTax - totalWht; // > 0 ต้องจ่ายเพิ่ม, < 0 ขอคืนได้

    return {
      totalIncome,
      totalWht,
      actualExpense,
      deductibleExpense,
      expenseMethodLabel,
      personalAllowance,
      totalDeduction,
      netTaxableIncome,
      calculatedTax,
      taxBalance
    };
  }, [report, expenseMethod, extraDeduction, period]);

  // พิมพ์ / บันทึกเป็นไฟล์ PDF (A4)
  const handlePrintTaxReport = useReactToPrint({
    contentRef: printRef,
    documentTitle: `รายงานภาษี_${period === 'half' ? 'ภงด94_ครึ่งปี' : 'ภงด90_ทั้งปี'}_${report?.buddhist_year || selectedYear + 543}`,
  });

  // ส่งออกไฟล์ CSV (เปิดด้วย Excel ได้ทันที รองรับภาษาไทย UTF-8 BOM)
  const handleExportCSV = () => {
    if (!report) return;

    const escapeCsv = (val: string | number | null | undefined) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const lines: string[] = [];
    const periodLabel = period === 'half' ? 'ครึ่งปีแรก (ม.ค.-มิ.ย. / ภ.ง.ด.94)' : 'ทั้งปี (ม.ค.-ธ.ค. / ภ.ง.ด.90)';

    lines.push(`รายงานสรุปรายได้และภาษีเงินได้บุคคลธรรมดา ปีภาษี พ.ศ. ${report.buddhist_year} (${report.year})`);
    lines.push(`ช่วงเวลา,${escapeCsv(periodLabel)}`);
    lines.push(`ผู้มีเงินได้,${escapeCsv(report.taxpayer.name)}`);
    lines.push(`เลขประจำตัวผู้เสียภาษี,${escapeCsv(report.taxpayer.tax_id || '-')}`);
    lines.push('');

    lines.push('--- สรุปการคำนวณภาษีเบื้องต้น ---');
    lines.push('รายการ,จำนวนเงิน (บาท)');
    lines.push(`เงินได้พึงประเมินรวม,${taxCalc.totalIncome.toFixed(2)}`);
    lines.push(`- เงินได้ที่มีหัก ณ ที่จ่าย (50 ทวิ),${report.summary.income_with_wht.toFixed(2)}`);
    lines.push(`- เงินได้ทั่วไป (ไม่มีหัก ณ ที่จ่าย),${report.summary.income_without_wht.toFixed(2)}`);
    lines.push(`หัก ค่าใช้จ่าย (${taxCalc.expenseMethodLabel}),${taxCalc.deductibleExpense.toFixed(2)}`);
    lines.push(`หัก ค่าลดหย่อนรวม (ส่วนตัว ${taxCalc.personalAllowance} + เพิ่มเติม ${extraDeduction}),${taxCalc.totalDeduction.toFixed(2)}`);
    lines.push(`เงินได้สุทธิ,${taxCalc.netTaxableIncome.toFixed(2)}`);
    lines.push(`ภาษีที่คำนวณได้ตามขั้นบันได,${taxCalc.calculatedTax.toFixed(2)}`);
    lines.push(`หัก ภาษีหัก ณ ที่จ่ายสะสม (50 ทวิ),${taxCalc.totalWht.toFixed(2)}`);
    lines.push(`${taxCalc.taxBalance > 0 ? 'ภาษีที่ต้องชำระเพิ่ม' : taxCalc.taxBalance < 0 ? 'ภาษีที่ขอคืนได้' : 'สรุปภาษีสุทธิ'},${Math.abs(taxCalc.taxBalance).toFixed(2)}`);
    lines.push('');

    lines.push('--- สรุปรายเดือน ---');
    lines.push('เดือน,จำนวนรายการ,รายรับรวม (บาท),ภาษีหัก ณ ที่จ่าย 50 ทวิ (บาท),ค่าใช้จ่าย (บาท),คงเหลือสุทธิ (บาท)');
    report.monthly_breakdown.forEach((m) => {
      lines.push([
        THAI_MONTHS[m.month - 1],
        m.doc_count,
        m.income.toFixed(2),
        m.wht.toFixed(2),
        m.expense.toFixed(2),
        m.net.toFixed(2)
      ].map(escapeCsv).join(','));
    });
    lines.push('');

    lines.push('--- รายละเอียดรายรับและภาษีหัก ณ ที่จ่าย (50 ทวิ) ---');
    lines.push('วันที่,เลขที่เอกสาร,ลูกค้า / รายการ,เลขผู้เสียภาษีลูกค้า,หมวดหมู่,ยอดก่อนหัก (บาท),ภาษีหัก ณ ที่จ่าย (บาท),รับสุทธิ (บาท)');
    report.income_items.forEach((it) => {
      lines.push([
        it.date,
        it.doc_number,
        it.title,
        it.client_tax_id || '-',
        it.category,
        it.gross_amount.toFixed(2),
        it.withholding_tax.toFixed(2),
        it.net_amount.toFixed(2)
      ].map(escapeCsv).join(','));
    });
    lines.push('');

    lines.push('--- รายละเอียดค่าใช้จ่าย ---');
    lines.push('วันที่,ชื่อรายการ,หมวดหมู่,จำนวนเงิน (บาท),หมายเหตุ');
    report.expense_items.forEach((ex) => {
      lines.push([
        ex.date,
        ex.title,
        ex.category,
        ex.amount.toFixed(2),
        ex.note || '-'
      ].map(escapeCsv).join(','));
    });

    const csvContent = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `รายงานภาษี_${period === 'half' ? 'ภงด94' : 'ภงด90'}_พศ${report.buddhist_year}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // บันทึกรายการรายรับ-รายจ่ายเพิ่มเติม
  const handleRecordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.amount) {
      alert('กรุณากรอกชื่อรายการและจำนวนเงิน');
      return;
    }

    setIsSubmitting(true);
    setSubmitSuccess(null);
    try {
      await api.post('/finance/', {
        title: formData.title.trim(),
        amount: Number(formData.amount),
        type: formData.type,
        category: formData.category,
        date: formData.date ? new Date(formData.date).toISOString() : undefined,
        note: formData.note.trim() || null
      });

      setSubmitSuccess(`บันทึก${formData.type === 'income' ? 'รายรับ' : 'รายจ่าย'} "${formData.title}" เรียบร้อยแล้ว`);
      setFormData({
        title: '',
        amount: '',
        type: formData.type,
        category: formData.type === 'income' ? 'Project' : 'Software',
        date: new Date().toISOString().split('T')[0],
        note: ''
      });
      await fetchTaxReport(selectedYear, period);
    } catch (err) {
      alert('เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ลบรายการที่บันทึกเอง
  const handleDeleteTransaction = async (txId: number, title: string) => {
    if (!confirm(`ยืนยันการลบรายการ "${title}" ออกจากระบบ?`)) return;
    try {
      await api.delete(`/finance/${txId}`);
      await fetchTaxReport(selectedYear, period);
    } catch (err) {
      alert('ไม่สามารถลบรายการได้');
    }
  };

  const getFileUrl = (filename: string) => {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    return `${baseUrl}/documents/file/${encodeURIComponent(filename)}`;
  };

  const filteredIncomeItems = useMemo(() => {
    if (!report) return [];
    if (ledgerFilter === 'wht') return report.income_items.filter((i) => i.withholding_tax > 0);
    if (ledgerFilter === 'no_wht') return report.income_items.filter((i) => i.withholding_tax <= 0);
    return report.income_items;
  }, [report, ledgerFilter]);

  return (
    <div className="space-y-6 pb-16 font-inter">

      {/* ================= 1. HEADER & EXPORT TOOLBAR ================= */}
      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                <Landmark size={22} className="text-blue-600 dark:text-blue-400" />
                การเงิน &amp; สรุปภาษีประจำปี
              </h1>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800">
                ปีภาษี พ.ศ. {report?.buddhist_year || selectedYear + 543}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              สรุปรายได้ ภาษีหัก ณ ที่จ่าย (50 ทวิ) และค่าใช้จ่าย สำหรับใช้ประกอบการยื่น ภ.ง.ด.90 / ภ.ง.ด.94
            </p>
          </div>

          {/* Controls: Year + Period + Export */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Year Dropdown */}
            <div className="relative">
              <Calendar size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="pl-8 pr-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 outline-hidden focus:ring-2 focus:ring-blue-500/20"
              >
                {(report?.available_years || [currentYear]).map((y) => (
                  <option key={y} value={y}>
                    ปี พ.ศ. {y + 543} ({y})
                  </option>
                ))}
              </select>
            </div>

            {/* Period Switcher */}
            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setPeriod('full')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  period === 'full'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                ทั้งปี (ภ.ง.ด.90)
              </button>
              <button
                type="button"
                onClick={() => setPeriod('half')}
                className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                  period === 'half'
                    ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                ครึ่งปีแรก (ภ.ง.ด.94)
              </button>
            </div>

            {/* One-Click Sync File Dates Button */}
            <button
              type="button"
              onClick={handleSyncFileDates}
              disabled={isSyncingFiles || isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 border border-indigo-200/70 dark:border-indigo-800 rounded-xl transition disabled:opacity-50"
              title="ปรับเวลาไฟล์ RECP + SLIP ใน docs/ และคัดลอก SLIP เข้า Summary/Slip ให้ตรงวันโอนจริง"
            >
              <Clock size={14} className={isSyncingFiles ? 'animate-spin' : ''} />
              <span>{isSyncingFiles ? 'กำลังซิงค์ไฟล์...' : 'ซิงค์วันเวลาไฟล์'}</span>
            </button>

            {/* Export CSV */}
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={!report || isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 border border-emerald-200/70 dark:border-emerald-800 rounded-xl transition disabled:opacity-50"
              title="ดาวน์โหลดไฟล์ Excel (CSV)"
            >
              <FileSpreadsheet size={14} />
              <span>ส่งออก Excel</span>
            </button>

            {/* Export PDF / Print */}
            <button
              type="button"
              onClick={() => handlePrintTaxReport()}
              disabled={!report || isLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-xl shadow-xs transition disabled:opacity-50"
              title="พิมพ์หรือบันทึกเป็นไฟล์ PDF"
            >
              <Printer size={14} />
              <span>บันทึกเป็น PDF</span>
            </button>
          </div>
        </div>

        {/* Sync Result Banner */}
        {syncResultMsg && (
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
              <span>{syncResultMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncResultMsg(null)}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* ================= 2. 4 MINIMAL KPI CARDS ================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Total Income */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              เงินได้พึงประเมินรวม
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              ฿{report ? formatMoney(report.summary.total_income) : '...'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              ใบเสร็จ ฿{report ? report.summary.income_from_docs.toLocaleString('th-TH') : '0'} · บันทึกเพิ่ม ฿{report ? report.summary.income_from_manual.toLocaleString('th-TH') : '0'}
            </p>
          </div>
        </div>

        {/* KPI 2: Withholding Tax (50 ทวิ) */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              ภาษีหัก ณ ที่จ่าย (50 ทวิ)
            </span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Receipt size={16} />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-400">
              ฿{report ? formatMoney(report.summary.total_withholding_tax) : '...'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              จากเอกสาร {report?.summary.wht_doc_count || 0} รายการ (ใช้เป็นเครดิตภาษี)
            </p>
          </div>
        </div>

        {/* KPI 3: Actual Expenses */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              ค่าใช้จ่ายที่บันทึกไว้
            </span>
            <div className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <TrendingDown size={16} />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              ฿{report ? formatMoney(report.summary.total_expense) : '...'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              รวม {report?.expense_items.length || 0} รายการ · กำไรสุทธิ ฿{report ? report.summary.net_profit.toLocaleString('th-TH') : '0'}
            </p>
          </div>
        </div>

        {/* KPI 4: Estimated Tax Payable / Refund */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {taxCalc.taxBalance > 0
                ? 'ประมาณการภาษีที่ต้องจ่ายเพิ่ม'
                : taxCalc.taxBalance < 0
                ? 'ประมาณการภาษีที่ขอคืนได้'
                : 'ประมาณการภาษีสุทธิ'}
            </span>
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
              taxCalc.taxBalance > 0
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400'
            }`}>
              <Calculator size={16} />
            </div>
          </div>
          <div className="mt-3">
            <p className={`text-2xl font-bold tracking-tight ${
              taxCalc.taxBalance > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}>
              ฿{report ? formatMoney(Math.abs(taxCalc.taxBalance)) : '...'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {taxCalc.taxBalance > 0
                ? 'หลังหักเครดิต 50 ทวิแล้ว'
                : taxCalc.taxBalance < 0
                ? 'สามารถยื่นขอคืนภาษีได้'
                : 'เงินได้สุทธิอยู่ในเกณฑ์ยกเว้นภาษี'}
            </p>
          </div>
        </div>

        {/* Sync Result Banner */}
        {syncResultMsg && (
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
              <span>{syncResultMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncResultMsg(null)}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* ================= 3. CLEAN TAB NAVIGATION ================= */}
      <div className="flex items-center gap-1.5 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('tax')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition whitespace-nowrap ${
            activeTab === 'tax'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <Calculator size={15} />
          <span>สรุปเพื่อยื่นภาษี &amp; รายเดือน</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition whitespace-nowrap ${
            activeTab === 'ledger'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <FileText size={15} />
          <span>รายละเอียดรายรับ / 50 ทวิ / รายจ่าย</span>
          {report && (
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {report.income_items.length + report.expense_items.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setSubmitSuccess(null);
            setActiveTab('record');
          }}
          className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold border-b-2 transition whitespace-nowrap ${
            activeTab === 'record'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          <PlusCircle size={15} />
          <span>บันทึกรายรับ–รายจ่ายเพิ่ม</span>
        </button>
      </div>

      {/* ================= TAB 1: TAX OVERVIEW & MONTHLY ================= */}
      {activeTab === 'tax' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

          {/* Left: Interactive Tax Calculation Sheet */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calculator size={16} className="text-blue-600" />
                  แบบจำลองการคำนวณภาษี ({period === 'half' ? 'ภ.ง.ด.94' : 'ภ.ง.ด.90'})
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  ปรับวิธีหักค่าใช้จ่ายและค่าลดหย่อนเพื่อดูยอดภาษีทันที
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {/* Expense Deduction Method */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  วิธีหักค่าใช้จ่าย (ประเภทเงินได้)
                </label>
                <select
                  value={expenseMethod}
                  onChange={(e) => setExpenseMethod(e.target.value as ExpenseMethod)}
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-800 dark:text-slate-200 font-medium outline-hidden focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="40_2">หักเหมา 50% (สูงสุด 100,000 บ.) — ม.40(2) รับจ้าง/ฟรีแลนซ์</option>
                  <option value="40_8">หักเหมา 60% — ม.40(8) ธุรกิจ/ผลิตสื่อ</option>
                  <option value="actual">หักตามจริง (ใช้ยอดค่าใช้จ่ายที่บันทึกไว้ในระบบ)</option>
                </select>
              </div>

              {/* Extra Allowances */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  ค่าลดหย่อนเพิ่มเติม (บาท) <span className="font-normal text-slate-400">เช่น ประกันสังคม, ประกันชีวิต, RMF/ThaiESG</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={extraDeduction || ''}
                  onChange={(e) => setExtraDeduction(Math.max(0, Number(e.target.value) || 0))}
                  placeholder="0"
                  className="w-full p-2.5 text-xs font-mono font-semibold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white outline-hidden focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              {/* Breakdown Rows */}
              <div className="rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/60 p-4 space-y-2.5 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">1. เงินได้พึงประเมินรวม</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">฿{formatMoney(taxCalc.totalIncome)}</span>
                </div>
                <div className="pl-3 space-y-1 text-[11px] text-slate-500 border-l-2 border-slate-200 dark:border-slate-700">
                  <div className="flex justify-between">
                    <span>กลุ่มมี 50 ทวิ (นิติบุคคล/ถูกหัก ณ ที่จ่าย)</span>
                    <span className="font-mono">฿{formatMoney(report?.summary.income_with_wht || 0)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>กลุ่มไม่มี 50 ทวิ (บุคคลธรรมดา/ทั่วไป)</span>
                    <span className="font-mono">฿{formatMoney(report?.summary.income_without_wht || 0)}</span>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-600 dark:text-slate-300">2. หัก ค่าใช้จ่าย</span>
                  <span className="font-mono text-rose-600 dark:text-rose-400">-฿{formatMoney(taxCalc.deductibleExpense)}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-600 dark:text-slate-300">
                    3. หัก ค่าลดหย่อน (ส่วนตัว {taxCalc.personalAllowance.toLocaleString()} + เพิ่ม)
                  </span>
                  <span className="font-mono text-rose-600 dark:text-rose-400">-฿{formatMoney(taxCalc.totalDeduction)}</span>
                </div>

                <div className="flex justify-between items-center pt-2 border-t border-slate-200/60 dark:border-slate-700/60 font-bold">
                  <span className="text-slate-800 dark:text-slate-100">4. เงินได้สุทธิ (ฐานคำนวณภาษี)</span>
                  <span className="font-mono text-slate-900 dark:text-white">฿{formatMoney(taxCalc.netTaxableIncome)}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-600 dark:text-slate-300">5. ภาษีคำนวณได้ (ขั้นบันได 0%–35%)</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">฿{formatMoney(taxCalc.calculatedTax)}</span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-slate-600 dark:text-slate-300">6. หัก ภาษีหัก ณ ที่จ่ายไว้แล้ว (50 ทวิ)</span>
                  <span className="font-mono text-blue-600 dark:text-blue-400">-฿{formatMoney(taxCalc.totalWht)}</span>
                </div>

                <div className={`flex justify-between items-center pt-3 mt-1 border-t-2 border-slate-200 dark:border-slate-700 text-sm font-bold ${
                  taxCalc.taxBalance > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}>
                  <span>
                    {taxCalc.taxBalance > 0
                      ? 'สรุป: ภาษีที่ต้องชำระเพิ่ม'
                      : taxCalc.taxBalance < 0
                      ? 'สรุป: ภาษีที่ขอคืนได้'
                      : 'สรุป: ไม่ต้องชำระภาษีเพิ่มเติม'}
                  </span>
                  <span className="font-mono">฿{formatMoney(Math.abs(taxCalc.taxBalance))}</span>
                </div>
              </div>

              <div className="flex items-start gap-2 text-[11px] text-slate-400 leading-relaxed">
                <Info size={14} className="shrink-0 mt-0.5 text-slate-400" />
                <span>
                  ข้อมูลนี้เป็นการคำนวณเบื้องต้นเพื่อช่วยเตรียมตัวก่อนยื่นแบบจริงบนเว็บไซต์กรมสรรพากร (e-Filing) โปรดตรวจสอบหลักฐานใบรับรอง 50 ทวิ และใบเสร็จค่าใช้จ่ายให้ครบถ้วน
                </span>
              </div>
            </div>
          </div>

          {/* Right: Monthly Breakdown Table */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  สรุปรายรับ–รายจ่าย และภาษีหัก ณ ที่จ่ายรายเดือน
                </h2>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  ปีภาษี พ.ศ. {report?.buddhist_year || selectedYear + 543} ({period === 'half' ? 'มกราคม – มิถุนายน' : 'มกราคม – ธันวาคม'})
                </p>
              </div>
              <button
                type="button"
                onClick={() => fetchTaxReport(selectedYear, period)}
                className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition"
                title="รีเฟรชข้อมูล"
              >
                <RefreshCw size={15} className={isLoading ? 'animate-spin text-blue-600' : ''} />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/70 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">เดือน</th>
                    <th className="py-3 px-3 text-center">จำนวนงาน</th>
                    <th className="py-3 px-4 text-right">รายรับรวม</th>
                    <th className="py-3 px-4 text-right">หัก ณ ที่จ่าย (50 ทวิ)</th>
                    <th className="py-3 px-4 text-right">ค่าใช้จ่าย</th>
                    <th className="py-3 px-4 text-right">คงเหลือสุทธิ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {isLoading ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">กำลังโหลดข้อมูล...</td>
                    </tr>
                  ) : (
                    (report?.monthly_breakdown || []).map((row) => {
                      const hasActivity = row.income > 0 || row.expense > 0;
                      return (
                        <tr
                          key={row.month}
                          className={`transition ${
                            hasActivity
                              ? 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                              : 'opacity-50'
                          }`}
                        >
                          <td className="py-2.5 px-4 font-medium text-slate-800 dark:text-slate-200">
                            {THAI_MONTHS[row.month - 1]}
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-500">
                            {row.doc_count > 0 ? row.doc_count : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-medium text-slate-900 dark:text-white">
                            {row.income > 0 ? `฿${formatMoney(row.income)}` : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-blue-600 dark:text-blue-400">
                            {row.wht > 0 ? `฿${formatMoney(row.wht)}` : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono text-rose-600 dark:text-rose-400">
                            {row.expense > 0 ? `฿${formatMoney(row.expense)}` : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                            {hasActivity ? `฿${formatMoney(row.net)}` : '-'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {report && (
                  <tfoot>
                    <tr className="bg-slate-50 dark:bg-slate-800/70 border-t-2 border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white">
                      <td className="py-3 px-4">รวมทั้งหมด</td>
                      <td className="py-3 px-3 text-center">{report.income_items.length}</td>
                      <td className="py-3 px-4 text-right font-mono">฿{formatMoney(report.summary.total_income)}</td>
                      <td className="py-3 px-4 text-right font-mono text-blue-600 dark:text-blue-400">฿{formatMoney(report.summary.total_withholding_tax)}</td>
                      <td className="py-3 px-4 text-right font-mono text-rose-600 dark:text-rose-400">฿{formatMoney(report.summary.total_expense)}</td>
                      <td className="py-3 px-4 text-right font-mono text-emerald-600 dark:text-emerald-400">฿{formatMoney(report.summary.net_profit)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= TAB 2: DETAIL LEDGER (INCOME / 50 ทวิ / EXPENSE) ================= */}
      {activeTab === 'ledger' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <ListFilter size={15} className="text-slate-400" />
              {[
                { key: 'all_income', label: `รายรับทั้งหมด (${report?.income_items.length || 0})` },
                { key: 'wht', label: `มี 50 ทวิ (${report?.summary.wht_doc_count || 0})` },
                { key: 'no_wht', label: `ไม่มี 50 ทวิ` },
                { key: 'expense', label: `ค่าใช้จ่าย (${report?.expense_items.length || 0})` },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setLedgerFilter(f.key as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    ledgerFilter === f.key
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('record')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40 rounded-lg transition self-start sm:self-auto"
            >
              <PlusCircle size={14} /> เพิ่มรายการใหม่
            </button>
          </div>

          {ledgerFilter === 'expense' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/70 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">วันที่</th>
                    <th className="py-3 px-4">ชื่อรายการค่าใช้จ่าย</th>
                    <th className="py-3 px-4">หมวดหมู่</th>
                    <th className="py-3 px-4">หมายเหตุ</th>
                    <th className="py-3 px-4 text-right">จำนวนเงิน</th>
                    <th className="py-3 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {(!report || report.expense_items.length === 0) ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        ยังไม่มีรายการค่าใช้จ่ายในปีภาษีนี้
                      </td>
                    </tr>
                  ) : (
                    report.expense_items.map((ex) => (
                      <tr key={ex.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">{ex.date}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">{ex.title}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {ex.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500">{ex.note || '-'}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-rose-600 dark:text-rose-400">
                          ฿{formatMoney(ex.amount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteTransaction(ex.id, ex.title)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
                            title="ลบรายการ"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/70 dark:border-slate-800 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 px-4">วันรับเงินจริง (ตามสลิป)</th>
                    <th className="py-3 px-4">เลขที่เอกสาร</th>
                    <th className="py-3 px-4">ผู้จ่ายเงิน / ลูกค้า</th>
                    <th className="py-3 px-4">เลขผู้เสียภาษีลูกค้า</th>
                    <th className="py-3 px-4 text-right">ยอดก่อนหัก</th>
                    <th className="py-3 px-4 text-right">หัก ณ ที่จ่าย (50 ทวิ)</th>
                    <th className="py-3 px-4 text-right">รับสุทธิ</th>
                    <th className="py-3 px-4 text-right">หลักฐาน / จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredIncomeItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        ไม่พบรายการรายรับตามเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  ) : (
                    filteredIncomeItems.map((it) => (
                      <tr key={it.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                        <td className="py-3 px-4 whitespace-nowrap">
                          {it.source === 'document' && editingDateId === it.raw_id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="date"
                                value={editingDateValue}
                                onChange={(e) => setEditingDateValue(e.target.value)}
                                className="px-2 py-1 text-[11px] font-mono bg-white dark:bg-slate-800 border border-blue-400 rounded-lg outline-hidden"
                              />
                              <button
                                type="button"
                                disabled={isUpdatingDate}
                                onClick={() => handleSavePaymentDate(it.raw_id, editingDateValue)}
                                className="p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-md transition"
                                title="บันทึกวันรับเงิน"
                              >
                                <Check size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingDateId(null)}
                                className="p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition"
                                title="ยกเลิก"
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ) : (
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{it.date}</span>
                                {it.source === 'document' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingDateId(it.raw_id);
                                      setEditingDateValue(it.payment_date || it.date);
                                    }}
                                    className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded transition"
                                    title="แก้วันรับเงินจริงตามสลิป"
                                  >
                                    <Edit3 size={12} />
                                  </button>
                                )}
                              </div>
                              {it.issue_date && it.issue_date !== it.date && (
                                <div className="text-[10px] text-slate-400 mt-0.5">
                                  ออกใบเสร็จ {it.issue_date}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {it.doc_number}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">{it.title}</div>
                          <div className="text-[11px] text-slate-400 truncate max-w-xs">{it.description}</div>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500">
                          {it.client_tax_id || '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-medium text-slate-900 dark:text-white">
                          ฿{formatMoney(it.gross_amount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-blue-600 dark:text-blue-400">
                          {it.withholding_tax > 0 ? `฿${formatMoney(it.withholding_tax)}` : '-'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          ฿{formatMoney(it.net_amount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {it.slip_filename && (
                              <button
                                type="button"
                                onClick={() => setSelectedSlip({
                                  filename: it.slip_filename!,
                                  title: `สลิปโอนเงิน [${it.doc_number}] - ${it.title}`,
                                  docId: it.raw_id,
                                  currentDate: it.payment_date || it.date
                                })}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-purple-50 text-purple-700 hover:bg-purple-100 dark:bg-purple-950/50 dark:text-purple-300 transition"
                                title="ดูรูปสลิปเพื่อตรวจสอบวันโอน"
                              >
                                <ImageIcon size={11} /> สลิป
                              </button>
                            )}
                            {it.pdf_filename && (
                              <a
                                href={getFileUrl(it.pdf_filename)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300 transition"
                              >
                                PDF <ExternalLink size={10} />
                              </a>
                            )}
                            {it.source === 'transaction' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteTransaction(it.raw_id, it.title)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
                                title="ลบรายการ"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: RECORD NEW TRANSACTION ================= */}
      {activeTab === 'record' && (
        <div className="max-w-xl mx-auto">
          <div className="bg-white dark:bg-slate-900 p-6 sm:p-7 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs">
            <div className="mb-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                บันทึกรายรับ–รายจ่ายเพิ่มเติม
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                ใช้สำหรับบันทึกค่าใช้จ่ายต้นทุนงาน (อุปกรณ์, ซอฟต์แวร์, ค่าเดินทาง) หรือรายรับนอกใบเสร็จ เพื่อรวมในรายงานภาษี
              </p>
            </div>

            {submitSuccess && (
              <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 size={16} className="shrink-0" />
                <span>{submitSuccess}</span>
              </div>
            )}

            <form onSubmit={handleRecordSubmit} className="space-y-4">
              {/* Type Toggle */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, type: 'expense', category: 'Software' })}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition ${
                    formData.type === 'expense'
                      ? 'bg-white dark:bg-slate-700 text-rose-600 dark:text-rose-400 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <MinusCircle size={15} /> ค่าใช้จ่าย (Expense)
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, type: 'income', category: 'Project' })}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition ${
                    formData.type === 'income'
                      ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                  }`}
                >
                  <PlusCircle size={15} /> รายรับเพิ่มเติม (Income)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    วันที่ทำรายการ
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full p-2.5 text-xs bg-slate-50/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    หมวดหมู่
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full p-2.5 text-xs bg-slate-50/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
                  >
                    <option value="Software">Software (ค่าโปรแกรม / Adobe / Cloud)</option>
                    <option value="Equipment">Equipment (อุปกรณ์คอม / กล้อง / SSD)</option>
                    <option value="Project">Project (งานตัดต่อ / โปรเจกต์ลูกค้า)</option>
                    <option value="Tax">Tax (ภาษี / ประกันสังคม)</option>
                    <option value="General">General (ค่าใช้จ่ายทั่วไป / อื่นๆ)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  ชื่อรายการ
                </label>
                <input
                  required
                  type="text"
                  placeholder="เช่น ค่าสมาชิก Adobe Creative Cloud, ค่าซื้อ SSD, งานเสริม..."
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full p-2.5 text-xs bg-slate-50/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  จำนวนเงิน (บาท)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">฿</span>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full pl-8 p-2.5 text-sm font-mono font-semibold bg-slate-50/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  หมายเหตุ (ถ้ามี)
                </label>
                <textarea
                  rows={2}
                  placeholder="เลขที่ใบเสร็จ / รายละเอียดเพิ่มเติมสำหรับอ้างอิงภาษี..."
                  value={formData.note}
                  onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                  className="w-full p-2.5 text-xs bg-slate-50/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 rounded-xl font-bold text-xs flex justify-center items-center gap-2 text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 shadow-xs transition disabled:bg-slate-400"
              >
                <Save size={15} />
                <span>{isSubmitting ? 'กำลังบันทึก...' : 'บันทึกรายการเข้าสู่รายงานภาษี'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ================= 4. HIDDEN PRINTABLE A4 TAX REPORT (FOR PDF EXPORT) ================= */}
      <div className="hidden">
        <div
          ref={printRef}
          className="bg-white text-slate-900 p-10 font-sarabun"
          style={{ width: '210mm', minHeight: '297mm', fontFamily: 'var(--font-sarabun), sans-serif' }}
        >
          {/* Formal Header */}
          <div className="border-b-2 border-slate-900 pb-4 mb-6 flex justify-between items-start">
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                รายงานสรุปรายได้และภาษีเงินได้บุคคลธรรมดา
              </h1>
              <p className="text-sm text-slate-600 mt-0.5">
                เอกสารประกอบการยื่นแบบ {period === 'half' ? 'ภ.ง.ด.94 (ครึ่งปีแรก ม.ค.–มิ.ย.)' : 'ภ.ง.ด.90 (ประจำปี ม.ค.–ธ.ค.)'} · ปีภาษี พ.ศ. {report?.buddhist_year || selectedYear + 543}
              </p>
            </div>
            <div className="text-right text-xs text-slate-500">
              <p>วันที่จัดทำเอกสาร</p>
              <p className="font-semibold text-slate-800">
                {new Date().toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' })}
              </p>
            </div>
          </div>

          {/* Taxpayer Info */}
          <div className="mb-6 p-4 rounded-lg border border-slate-300 bg-slate-50 text-xs grid grid-cols-2 gap-2">
            <div>
              <span className="text-slate-500">ชื่อผู้มีเงินได้: </span>
              <span className="font-bold text-slate-900">{report?.taxpayer.name || '-'}</span>
              {report?.taxpayer.company_name ? ` (${report.taxpayer.company_name})` : ''}
            </div>
            <div>
              <span className="text-slate-500">เลขประจำตัวผู้เสียภาษี: </span>
              <span className="font-bold font-mono text-slate-900">{report?.taxpayer.tax_id || '-'}</span>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500">ที่อยู่: </span>
              <span className="text-slate-800">{report?.taxpayer.address || '-'}</span>
            </div>
            <div>
              <span className="text-slate-500">โทรศัพท์: </span>
              <span className="text-slate-800">{report?.taxpayer.phone || '-'}</span>
            </div>
            <div>
              <span className="text-slate-500">อีเมล: </span>
              <span className="text-slate-800">{report?.taxpayer.email || '-'}</span>
            </div>
          </div>

          {/* Section 1: Tax Summary Table */}
          <h2 className="text-sm font-bold text-slate-900 mb-2">1. สรุปการคำนวณภาษีเบื้องต้น</h2>
          <table className="w-full border-collapse border border-slate-300 text-xs mb-6">
            <tbody>
              <tr className="border-b border-slate-200">
                <td className="p-2.5 font-semibold">เงินได้พึงประเมินรวมทั้งหมด</td>
                <td className="p-2.5 text-right font-mono font-bold">฿{formatMoney(taxCalc.totalIncome)}</td>
              </tr>
              <tr className="border-b border-slate-200 text-slate-600">
                <td className="p-2 pl-6">- เงินได้ที่มีหนังสือรับรองหัก ณ ที่จ่าย (50 ทวิ)</td>
                <td className="p-2 text-right font-mono">฿{formatMoney(report?.summary.income_with_wht || 0)}</td>
              </tr>
              <tr className="border-b border-slate-200 text-slate-600">
                <td className="p-2 pl-6">- เงินได้ทั่วไป (ไม่มีหัก ณ ที่จ่าย)</td>
                <td className="p-2 text-right font-mono">฿{formatMoney(report?.summary.income_without_wht || 0)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="p-2.5">หัก ค่าใช้จ่าย ({taxCalc.expenseMethodLabel})</td>
                <td className="p-2.5 text-right font-mono">-฿{formatMoney(taxCalc.deductibleExpense)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="p-2.5">หัก ค่าลดหย่อนรวม (ส่วนตัว {taxCalc.personalAllowance.toLocaleString()} + เพิ่มเติม {extraDeduction.toLocaleString()})</td>
                <td className="p-2.5 text-right font-mono">-฿{formatMoney(taxCalc.totalDeduction)}</td>
              </tr>
              <tr className="border-b border-slate-300 bg-slate-50 font-bold">
                <td className="p-2.5">เงินได้สุทธิ (นำไปคำนวณภาษีขั้นบันได)</td>
                <td className="p-2.5 text-right font-mono">฿{formatMoney(taxCalc.netTaxableIncome)}</td>
              </tr>
              <tr className="border-b border-slate-200">
                <td className="p-2.5">ภาษีที่คำนวณได้ตามขั้นบันได</td>
                <td className="p-2.5 text-right font-mono">฿{formatMoney(taxCalc.calculatedTax)}</td>
              </tr>
              <tr className="border-b border-slate-300">
                <td className="p-2.5">หัก ภาษีหัก ณ ที่จ่ายสะสม (50 ทวิ จำนวน {report?.summary.wht_doc_count || 0} ฉบับ)</td>
                <td className="p-2.5 text-right font-mono">-฿{formatMoney(taxCalc.totalWht)}</td>
              </tr>
              <tr className="bg-slate-100 font-bold text-sm">
                <td className="p-3">
                  {taxCalc.taxBalance > 0
                    ? 'สรุปยอดภาษีที่ต้องชำระเพิ่ม'
                    : taxCalc.taxBalance < 0
                    ? 'สรุปยอดภาษีที่สามารถขอคืนได้'
                    : 'สรุปยอดภาษีสุทธิ (ได้รับการยกเว้นภาษี)'}
                </td>
                <td className="p-3 text-right font-mono">฿{formatMoney(Math.abs(taxCalc.taxBalance))}</td>
              </tr>
            </tbody>
          </table>

          {/* Section 2: Monthly Table */}
          <h2 className="text-sm font-bold text-slate-900 mb-2">2. สรุปรายรับ–รายจ่าย และภาษีหัก ณ ที่จ่ายรายเดือน</h2>
          <table className="w-full border-collapse border border-slate-300 text-xs mb-6">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300">
                <th className="p-2 text-left border-r border-slate-200">เดือน</th>
                <th className="p-2 text-center border-r border-slate-200">จำนวน</th>
                <th className="p-2 text-right border-r border-slate-200">รายรับรวม</th>
                <th className="p-2 text-right border-r border-slate-200">หัก ณ ที่จ่าย (50 ทวิ)</th>
                <th className="p-2 text-right border-r border-slate-200">ค่าใช้จ่าย</th>
                <th className="p-2 text-right">คงเหลือสุทธิ</th>
              </tr>
            </thead>
            <tbody>
              {(report?.monthly_breakdown || []).map((row) => (
                <tr key={row.month} className="border-b border-slate-200">
                  <td className="p-1.5 px-2 border-r border-slate-200">{THAI_MONTHS[row.month - 1]}</td>
                  <td className="p-1.5 text-center border-r border-slate-200">{row.doc_count || '-'}</td>
                  <td className="p-1.5 px-2 text-right font-mono border-r border-slate-200">{row.income > 0 ? formatMoney(row.income) : '-'}</td>
                  <td className="p-1.5 px-2 text-right font-mono border-r border-slate-200">{row.wht > 0 ? formatMoney(row.wht) : '-'}</td>
                  <td className="p-1.5 px-2 text-right font-mono border-r border-slate-200">{row.expense > 0 ? formatMoney(row.expense) : '-'}</td>
                  <td className="p-1.5 px-2 text-right font-mono">{row.income > 0 || row.expense > 0 ? formatMoney(row.net) : '-'}</td>
                </tr>
              ))}
              {report && (
                <tr className="bg-slate-100 font-bold border-t border-slate-400">
                  <td className="p-2 border-r border-slate-200">รวมทั้งสิ้น</td>
                  <td className="p-2 text-center border-r border-slate-200">{report.income_items.length}</td>
                  <td className="p-2 text-right font-mono border-r border-slate-200">{formatMoney(report.summary.total_income)}</td>
                  <td className="p-2 text-right font-mono border-r border-slate-200">{formatMoney(report.summary.total_withholding_tax)}</td>
                  <td className="p-2 text-right font-mono border-r border-slate-200">{formatMoney(report.summary.total_expense)}</td>
                  <td className="p-2 text-right font-mono">{formatMoney(report.summary.net_profit)}</td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Section 3: Detailed Income Items */}
          <h2 className="text-sm font-bold text-slate-900 mb-2">3. รายละเอียดเงินได้พึงประเมิน ({report?.income_items.length || 0} รายการ)</h2>
          <table className="w-full border-collapse border border-slate-300 text-[11px] mb-6">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300">
                <th className="p-1.5 text-left border-r border-slate-200">วันที่</th>
                <th className="p-1.5 text-left border-r border-slate-200">เลขที่เอกสาร</th>
                <th className="p-1.5 text-left border-r border-slate-200">ผู้จ่ายเงิน / ลูกค้า</th>
                <th className="p-1.5 text-left border-r border-slate-200">เลขผู้เสียภาษี</th>
                <th className="p-1.5 text-right border-r border-slate-200">ยอดก่อนหัก</th>
                <th className="p-1.5 text-right border-r border-slate-200">50 ทวิ</th>
                <th className="p-1.5 text-right">รับสุทธิ</th>
              </tr>
            </thead>
            <tbody>
              {(report?.income_items || []).map((it) => (
                <tr key={it.id} className="border-b border-slate-200">
                  <td className="p-1.5 font-mono border-r border-slate-200 whitespace-nowrap">{it.date}</td>
                  <td className="p-1.5 font-mono border-r border-slate-200 whitespace-nowrap">{it.doc_number}</td>
                  <td className="p-1.5 border-r border-slate-200">{it.title}</td>
                  <td className="p-1.5 font-mono border-r border-slate-200">{it.client_tax_id || '-'}</td>
                  <td className="p-1.5 text-right font-mono border-r border-slate-200">{formatMoney(it.gross_amount)}</td>
                  <td className="p-1.5 text-right font-mono border-r border-slate-200">{it.withholding_tax > 0 ? formatMoney(it.withholding_tax) : '-'}</td>
                  <td className="p-1.5 text-right font-mono">{formatMoney(it.net_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Section 4: Expense Items (if any) */}
          {report && report.expense_items.length > 0 && (
            <>
              <h2 className="text-sm font-bold text-slate-900 mb-2">4. รายละเอียดค่าใช้จ่ายประกอบกิจการ ({report.expense_items.length} รายการ)</h2>
              <table className="w-full border-collapse border border-slate-300 text-[11px] mb-6">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300">
                    <th className="p-1.5 text-left border-r border-slate-200">วันที่</th>
                    <th className="p-1.5 text-left border-r border-slate-200">รายการ</th>
                    <th className="p-1.5 text-left border-r border-slate-200">หมวดหมู่</th>
                    <th className="p-1.5 text-right">จำนวนเงิน (บาท)</th>
                  </tr>
                </thead>
                <tbody>
                  {report.expense_items.map((ex) => (
                    <tr key={ex.id} className="border-b border-slate-200">
                      <td className="p-1.5 font-mono border-r border-slate-200 whitespace-nowrap">{ex.date}</td>
                      <td className="p-1.5 border-r border-slate-200">{ex.title}</td>
                      <td className="p-1.5 border-r border-slate-200">{ex.category}</td>
                      <td className="p-1.5 text-right font-mono">{formatMoney(ex.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {/* Footer Signature */}
          <div className="mt-10 pt-4 border-t border-slate-200 flex justify-between items-end text-xs text-slate-500">
            <div>
              <p>จัดทำโดยระบบ Freelance Tools (สำหรับใช้ประกอบการยื่นภาษี)</p>
            </div>
            <div className="text-center">
              <div className="w-48 border-b border-slate-400 mb-1 h-8" />
              <p className="text-slate-700 font-semibold">({report?.taxpayer.name || 'ผู้มีเงินได้'})</p>
              <p>ผู้จัดทำ / ผู้มีเงินได้</p>
            </div>
          </div>
        </div>

        {/* Sync Result Banner */}
        {syncResultMsg && (
          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
              <span>{syncResultMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setSyncResultMsg(null)}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* ================= 5. SLIP PREVIEW & QUICK PAYMENT DATE MODAL ================= */}
      {selectedSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs">
          <div className="relative bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <ImageIcon size={18} className="text-purple-600 shrink-0" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                  {selectedSlip.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSlip(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center max-h-[60vh] overflow-auto">
              <img
                src={getFileUrl(selectedSlip.filename)}
                alt={selectedSlip.title}
                className="max-h-[55vh] w-auto rounded-lg shadow-md object-contain border border-slate-200 dark:border-slate-800"
              />
            </div>

            <div className="p-4 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  วันรับเงินตามสลิป:
                </span>
                <input
                  type="date"
                  value={selectedSlip.currentDate}
                  onChange={(e) => setSelectedSlip({ ...selectedSlip, currentDate: e.target.value })}
                  className="px-2.5 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg outline-hidden focus:border-blue-500"
                />
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <button
                  type="button"
                  disabled={isUpdatingDate}
                  onClick={() => handleSavePaymentDate(selectedSlip.docId, selectedSlip.currentDate)}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition disabled:opacity-50"
                >
                  {isUpdatingDate ? 'กำลังบันทึก...' : 'บันทึกวันรับเงิน'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSlip(null)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 rounded-lg transition"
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
