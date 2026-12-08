"use client";
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { 
  FileText, 
  Receipt, 
  Image as ImageIcon, 
  ArrowUpRight, 
  CheckCircle2, 
  Clock, 
  FolderCheck, 
  Plus, 
  RefreshCw, 
  Search, 
  ExternalLink, 
  X, 
  Download,
  ShieldCheck,
  TrendingUp,
  FileCheck2,
  CalendarDays,
  KeyRound,
  Lock,
  Edit3,
  Trash2,
  AlertTriangle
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
  paid_count: number;
  pending_count: number;
  qt_count: number;
  recp_count: number;
  slip_count: number;
  total_docs_count: number;
  groups: DocGroup[];
}

export default function Dashboard() {
  const { user } = useAuth();
  
  const [docsSummary, setDocsSummary] = useState<DocsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSlip, setSelectedSlip] = useState<{ filename: string; title: string } | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'paid' | 'pending'>('all');

  // State: Change Password Modal
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
  const [passwordStatus, setPasswordStatus] = useState<{ type: 'idle' | 'loading' | 'success' | 'error'; message: string }>({ type: 'idle', message: '' });

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordStatus({ type: 'error', message: 'รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน' });
      return;
    }
    if (passwordForm.newPassword.length < 6) {
      setPasswordStatus({ type: 'error', message: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
      return;
    }

    setPasswordStatus({ type: 'loading', message: 'กำลังดำเนินการ...' });
    try {
      await api.put('/users/change-password', {
        old_password: passwordForm.oldPassword,
        new_password: passwordForm.newPassword
      });
      setPasswordStatus({ type: 'success', message: 'เปลี่ยนรหัสผ่านสำเร็จเรียบร้อยแล้ว' });
      setTimeout(() => {
        setIsPasswordModalOpen(false);
        setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
        setPasswordStatus({ type: 'idle', message: '' });
      }, 1500);
    } catch (err: any) {
      const msg = err.response?.data?.detail || 'เกิดข้อผิดพลาดในการเปลี่ยนรหัสผ่าน';
      setPasswordStatus({ type: 'error', message: msg });
    }
  };

  const fetchDocsData = async () => {
    setIsLoading(true);
    try {
      const res = await api.get('/documents/docs-summary');
      setDocsSummary(res.data);
    } catch (error) {
      console.error("Failed to fetch docs summary", error);
    } finally {
      setIsLoading(false);
    }
  };

  // State: Delete Confirmation Modal
  const [deleteConfirmDoc, setDeleteConfirmDoc] = useState<{ id: number; docNumber: string; clientName: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteDocument = async () => {
    if (!deleteConfirmDoc) return;
    setIsDeleting(true);
    try {
      await api.delete(`/documents/${deleteConfirmDoc.id}`);
      setDeleteConfirmDoc(null);
      await fetchDocsData();
    } catch (error: any) {
      console.error("Failed to delete document", error);
      alert(error.response?.data?.detail || "เกิดข้อผิดพลาดในการลบเอกสาร");
    } finally {
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    fetchDocsData();
  }, []);

  const getFileUrl = (filename: string) => {
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
    return `${baseUrl}/documents/file/${encodeURIComponent(filename)}`;
  };

  // กรองรายการเอกสาร
  const filteredGroups = (docsSummary?.groups || []).filter(group => {
    const matchesSearch = 
      group.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      group.client_name.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (!matchesSearch) return false;
    if (filterTab === 'paid') return group.status === 'paid' || group.has_slip;
    if (filterTab === 'pending') return group.status !== 'paid' && !group.has_slip;
    return true;
  });

  return (
    <div className="space-y-8 pb-16 font-inter">
      
      {/* 1. Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              ภาพรวมเอกสาร & การเงิน
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50">
              <FolderCheck size={13} /> ซิงค์กับโฟลเดอร์ Docs
            </span>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            สวัสดีคุณ <span className="font-semibold text-slate-800 dark:text-slate-200">{user?.full_name || 'ฟรีแลนซ์'}</span> | สรุปข้อมูลจริงจากโฟลเดอร์ Docs (QT, RECP, รูป Slip)
          </p>
        </div>
        
        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          <button 
            onClick={fetchDocsData}
            disabled={isLoading}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition border border-slate-200/60 dark:border-slate-700"
            title="รีเฟรชข้อมูลจากโฟลเดอร์ Docs"
          >
            <RefreshCw size={14} className={isLoading ? "animate-spin text-blue-600" : ""} />
            <span>รีเฟรช</span>
          </button>

          <button
            onClick={() => {
              setPasswordStatus({ type: 'idle', message: '' });
              setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
              setIsPasswordModalOpen(true);
            }}
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition border border-slate-200/60 dark:border-slate-700 shadow-2xs"
            title="เปลี่ยนรหัสผ่านเข้าสู่ระบบ"
          >
            <KeyRound size={14} className="text-amber-600 dark:text-amber-400" />
            <span>เปลี่ยนรหัสผ่าน</span>
          </button>

          <Link
            href="/calendar"
            className="flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition border border-slate-200/60 dark:border-slate-700"
            title="ดูปฏิทินงานและเอกสาร"
          >
            <CalendarDays size={14} className="text-blue-600 dark:text-blue-400" />
            <span>ดูปฏิทินงาน</span>
          </Link>

          <Link 
            href="/dashboard/create"
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition shadow-sm hover:shadow-blue-500/20 active:scale-98"
          >
            <Plus size={16} />
            <span>สร้างเอกสารใหม่</span>
          </Link>
        </div>
      </div>

      {/* 2. Minimal Financial Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* รายรับจากสลิปและใบเสร็จ */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">รายรับจริง (ชำระแล้ว)</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <TrendingUp size={16} />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400">
              ฿{docsSummary ? docsSummary.total_income.toLocaleString('th-TH') : '...'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
              <CheckCircle2 size={12} className="text-emerald-500" /> จากใบเสร็จ & มีสลิปโอน
            </p>
          </div>
        </div>

        {/* ยอดรวมใบเสนอราคา */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">ยอดใบเสนอราคา (QT)</span>
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <FileText size={16} />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-400">
              ฿{docsSummary ? docsSummary.total_quotation.toLocaleString('th-TH') : '...'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
              <FileCheck2 size={12} className="text-blue-500" /> รวม {docsSummary?.qt_count || 0} ฉบับใน Docs
            </p>
          </div>
        </div>

        {/* จำนวนงาน / เอกสาร */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">ชุดงานทั้งหมด</span>
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <FolderCheck size={16} />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-2xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
              {docsSummary?.groups.length || 0} <span className="text-sm font-normal text-slate-500">โปรเจกต์</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
              <ShieldCheck size={12} className="text-indigo-500" /> ชำระแล้ว {docsSummary?.paid_count || 0} รายการ
            </p>
          </div>
        </div>

        {/* จำนวนไฟล์ทั้งหมดใน Docs */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">ไฟล์ใน Docs ทั้งหมด</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Receipt size={16} />
            </div>
          </div>
          <div className="mt-4">
            <p className="text-2xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
              {docsSummary?.total_docs_count || 0} <span className="text-sm font-normal text-slate-500">ไฟล์</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1 text-slate-500">
              QT {docsSummary?.qt_count || 0} | RECP {docsSummary?.recp_count || 0} | Slip {docsSummary?.slip_count || 0}
            </p>
          </div>
        </div>

      </div>

      {/* 3. Document Explorer from Docs Folder */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs overflow-hidden">
        
        {/* Table / List Controls */}
        <div className="p-5 border-b border-slate-200/70 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 size={20} className="text-blue-600" /> เอกสารในโฟลเดอร์ Docs
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ดึงข้อมูลอัตโนมัติจากไฟล์ QT, RECP และรูปสลิปในโฟลเดอร์ Docs ของระบบ
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Filter Tabs */}
            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-medium">
              <button
                onClick={() => setFilterTab('all')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  filterTab === 'all'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                ทั้งหมด ({docsSummary?.groups.length || 0})
              </button>
              <button
                onClick={() => setFilterTab('paid')}
                className={`px-3 py-1.5 rounded-lg transition ${
                  filterTab === 'paid'
                    ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-400 shadow-xs font-semibold'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                }`}
              >
                ชำระแล้ว ({docsSummary?.paid_count || 0})
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 sm:w-56">
              <Search className="absolute left-3 top-2.5 text-slate-400" size={14} />
              <input
                type="text"
                placeholder="ค้นหาชื่อลูกค้า, รหัส..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              />
            </div>
          </div>
        </div>

        {/* Document List Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-5">รหัสชุดงาน</th>
                <th className="py-3.5 px-5">ลูกค้า (Client)</th>
                <th className="py-3.5 px-5">วันที่</th>
                <th className="py-3.5 px-5 text-right">ยอดรวม</th>
                <th className="py-3.5 px-5 text-center">เอกสารที่พบใน Docs</th>
                <th className="py-3.5 px-5 text-center">สถานะ</th>
                <th className="py-3.5 px-5 text-right">การจัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <RefreshCw className="animate-spin mx-auto mb-2 text-blue-500" size={24} />
                    กำลังโหลดข้อมูลจากโฟลเดอร์ Docs...
                  </td>
                </tr>
              ) : filteredGroups.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    ไม่พบข้อมูลเอกสารที่ค้นหา
                  </td>
                </tr>
              ) : (
                filteredGroups.map((group) => {
                  return (
                    <tr key={group.code} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition">
                      
                      {/* Code */}
                      <td className="py-4 px-5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {group.code}
                      </td>

                      {/* Client */}
                      <td className="py-4 px-5">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {group.client_name || 'ไม่ระบุชื่อ'}
                        </div>
                        {group.qt?.client_contact && (
                          <div className="text-[11px] text-slate-400 truncate max-w-xs mt-0.5">
                            {group.qt.client_contact}
                          </div>
                        )}
                      </td>

                      {/* Date */}
                      <td className="py-4 px-5 text-xs text-slate-500">
                        {group.date || '-'}
                      </td>

                      {/* Amount */}
                      <td className="py-4 px-5 text-right font-semibold text-slate-900 dark:text-white">
                        ฿{group.total_amount.toLocaleString('th-TH')}
                      </td>

                      {/* Files in Docs */}
                      <td className="py-4 px-5">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          {/* QT Badge */}
                          {group.has_qt && group.qt?.filename ? (
                            <a
                              href={getFileUrl(group.qt.filename)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800 transition"
                              title={`ดูไฟล์ ${group.qt.filename}`}
                            >
                              <FileText size={12} /> QT
                              <ExternalLink size={10} className="text-blue-400" />
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-300 dark:text-slate-700">-</span>
                          )}

                          {/* RECP Badge */}
                          {group.has_recp && group.recp?.filename ? (
                            <a
                              href={getFileUrl(group.recp.filename)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800 transition"
                              title={`ดูไฟล์ ${group.recp.filename}`}
                            >
                              <Receipt size={12} /> RECP
                              <ExternalLink size={10} className="text-emerald-400" />
                            </a>
                          ) : (
                            <span className="text-[11px] text-slate-300 dark:text-slate-700">-</span>
                          )}

                          {/* Slip Badge */}
                          {group.has_slip && group.slip?.filename ? (
                            <button
                              onClick={() => setSelectedSlip({
                                filename: group.slip.filename,
                                title: `สลิปการโอนเงิน [${group.code}] - ${group.client_name}`
                              })}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-purple-50 text-purple-700 hover:bg-purple-100 dark:bg-purple-950/50 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800 transition"
                              title="คลิกเพื่อพรีวิวสลิปโอนเงิน"
                            >
                              <ImageIcon size={12} /> Slip
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-300 dark:text-slate-700">-</span>
                          )}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-4 px-5 text-center">
                        {group.has_slip ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-900/40">
                            <CheckCircle2 size={12} /> ชำระแล้ว
                          </span>
                        ) : group.has_recp ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-100 dark:border-blue-900/40">
                            <Clock size={12} /> ออกใบเสร็จแล้ว
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-100 dark:border-amber-900/40">
                            <Clock size={12} /> เสนอราคา
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-4 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {/* ปุ่มดึง Quotation ไปทำ Invoice / Receipt */}
                          {group.has_qt && !group.has_recp && (
                            <Link
                              href={`/dashboard/create?quote=${encodeURIComponent(group.qt?.doc_no || `QT${group.code}`)}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50/80 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300 transition"
                              title="นำข้อมูลใบเสนอราคานี้ไปสร้าง Invoice หรือ Receipt"
                            >
                              <span>ทำ INV/RECP</span>
                              <ArrowUpRight size={13} />
                            </Link>
                          )}

                          {/* ปุ่มแก้ไขเอกสารใน Database */}
                          {group.recp?.id ? (
                            <Link
                              href={`/dashboard/create?edit_id=${group.recp.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60 transition"
                              title="แก้ไขใบเสร็จรับเงินนี้ในฐานข้อมูล"
                            >
                              <Edit3 size={13} />
                              <span>แก้ไข RECP</span>
                            </Link>
                          ) : group.qt?.id ? (
                            <Link
                              href={`/dashboard/create?edit_id=${group.qt.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60 transition"
                              title="แก้ไขใบเสนอราคานี้ในฐานข้อมูล"
                            >
                              <Edit3 size={13} />
                              <span>แก้ไข QT</span>
                            </Link>
                          ) : null}

                          {/* ปุ่มลบเอกสาร */}
                          {(group.recp?.id || group.qt?.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                const target = group.recp || group.qt;
                                setDeleteConfirmDoc({
                                  id: target.id,
                                  docNumber: target.doc_no || group.code,
                                  clientName: group.client_name
                                });
                              }}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition"
                              title="ลบเอกสารนี้ออกจากระบบ"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer info */}
        <div className="p-4 bg-slate-50/40 dark:bg-slate-800/20 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs text-slate-500">
          <span>แสดง {filteredGroups.length} จาก {docsSummary?.groups.length || 0} รายการ</span>
          <span className="text-[11px] text-slate-400">โฟลเดอร์ต้นทาง: /docs</span>
        </div>
      </div>

      {/* 4. Slip Image Preview Modal (Minimal Lightbox) */}
      {selectedSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="relative bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800">
            
            {/* Modal Header */}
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

            {/* Modal Image Body */}
            <div className="p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center min-h-[320px] max-h-[70vh] overflow-auto">
              <img
                src={getFileUrl(selectedSlip.filename)}
                alt={selectedSlip.title}
                className="max-h-[65vh] w-auto rounded-lg shadow-md object-contain border border-slate-200 dark:border-slate-800"
              />
            </div>

            {/* Modal Footer */}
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

      {/* 5. Change Password Modal (หน้าต่างเปลี่ยนรหัสผ่าน) */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-150">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <KeyRound size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    เปลี่ยนรหัสผ่านเข้าสู่ระบบ
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    สำหรับบัญชี: {user?.email || 'starmartmmth@hotmail.com'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setIsPasswordModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleChangePassword} className="p-5 space-y-4">
              
              {/* Status Message */}
              {passwordStatus.message && (
                <div className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                  passwordStatus.type === 'error'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50'
                    : passwordStatus.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/50'
                    : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 border border-blue-200 dark:border-blue-900/50'
                }`}>
                  {passwordStatus.type === 'success' && <CheckCircle2 size={14} className="shrink-0" />}
                  <span>{passwordStatus.message}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  รหัสผ่านเดิม <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 text-slate-400" size={14} />
                  <input
                    required
                    type="password"
                    value={passwordForm.oldPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                    placeholder="ใส่รหัสผ่านปัจจุบัน"
                    className="w-full pl-9 p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  รหัสผ่านใหม่ <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 text-slate-400" size={14} />
                  <input
                    required
                    type="password"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    placeholder="รหัสผ่านใหม่อย่างน้อย 6 ตัวอักษร"
                    className="w-full pl-9 p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden font-medium"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  ยืนยันรหัสผ่านใหม่ <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 text-slate-400" size={14} />
                  <input
                    required
                    type="password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง"
                    className="w-full pl-9 p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden font-medium"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={passwordStatus.type === 'loading'}
                  className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-xs transition active:scale-98 disabled:bg-slate-400"
                >
                  {passwordStatus.type === 'loading' ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* 6. Delete Document Confirmation Modal */}
      {deleteConfirmDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-rose-50/70 dark:bg-rose-950/30">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400 flex items-center justify-center shadow-xs">
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    ยืนยันการลบเอกสาร
                  </h3>
                  <p className="text-xs text-slate-500">
                    การกระทำนี้จะลบข้อมูลออกจากฐานข้อมูลอย่างถาวร
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDeleteConfirmDoc(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300">
                คุณแน่ใจหรือไม่ว่าต้องการลบเอกสาร <strong className="font-mono font-bold">{deleteConfirmDoc.docNumber}</strong> ของคุณ <strong>{deleteConfirmDoc.clientName || 'ไม่ระบุชื่อ'}</strong> ออกจากระบบ? รายการสินค้าและยอดเงินทั้งหมดจะถูกลบถาวร
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeleteConfirmDoc(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleDeleteDocument}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition shadow-xs flex items-center gap-1.5"
                >
                  {isDeleting ? (
                    <>
                      <RefreshCw size={13} className="animate-spin" /> กำลังลบ...
                    </>
                  ) : (
                    <>
                      <Trash2 size={13} /> ยืนยันการลบเอกสาร
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}