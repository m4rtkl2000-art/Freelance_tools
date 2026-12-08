"use client";
import { useState, useRef, useEffect, Suspense } from 'react';
import { useReactToPrint } from 'react-to-print';
import { 
  FileText, 
  ArrowRightLeft, 
  Save, 
  Plus, 
  Trash2, 
  User, 
  Building2, 
  Mail, 
  Phone, 
  Hash, 
  FolderDown, 
  CheckCircle2, 
  AlertCircle,
  RotateCcw,
  RefreshCw,
  Sparkles,
  Settings2,
  X,
  Edit3,
  ZoomIn,
  ZoomOut,
  PenTool,
  Image as ImageIcon,
  Users,
  UserCheck,
  Folder,
  FolderOpen,
  Check,
  AlertTriangle
} from 'lucide-react';
import api from '@/utils/api'; 
import { useRouter, useSearchParams } from 'next/navigation';

type DocType = 'quotation' | 'invoice' | 'receipt';
type ClientType = 'individual' | 'company';

interface QuotationItem {
  code: string;
  doc_no: string;
  filename: string;
  client_name: string;
  client_address: string;
  client_phone: string;
  client_email: string;
  client_tax_id: string;
  client_contact: string;
  date: string;
  total_amount: number;
  items: Array<{
    desc: string;
    qty: number;
    price: number;
  }>;
  conditions: string;
}

interface PastClient {
  name: string;
  address: string;
  phone: string;
  email: string;
  contact: string;
  tax_id: string;
  count: number;
  last_doc: string;
}

// ข้อมูลเริ่มต้นผู้ขาย (Freelancer)
const INITIAL_SELLER = {
  name: 'นายพฤทธิพงศ์ รักษ์สิริวิวัฒน์',
  company_name: '',
  address: '',
  phone: '063-245-1280',
  email: 'starmartmmth@hotmail.com',
  lineId: '',
  taxId: '',
};

const INITIAL_CONDITIONS = "1. แก้ไขงานได้ฟรี 2 ครั้ง/คลิป\n2. การชำระเงิน: ชำระเต็มจำนวนก่อนเริ่มดำเนินการ";

function CreateDocumentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const quoteQuery = searchParams.get('quote') || searchParams.get('code') || '';
  const editIdQuery = searchParams.get('edit_id') || searchParams.get('id') || '';

  // State: Edit Mode
  const [editDocId, setEditDocId] = useState<number | null>(editIdQuery ? parseInt(editIdQuery, 10) : null);
  const [originalDocNumber, setOriginalDocNumber] = useState<string | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [confirmActionType, setConfirmActionType] = useState<'create' | 'update' | 'delete'>('create');

  // State: Quotations from Docs folder
  const [quotations, setQuotations] = useState<QuotationItem[]>([]);
  const [isLoadingQuotes, setIsLoadingQuotes] = useState(false);
  const [loadedQuoteSource, setLoadedQuoteSource] = useState<string | null>(null);

  // State: Document Info
  const [docType, setDocType] = useState<DocType>('quotation');
  const [docNumber, setDocNumber] = useState('QT2026-009');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentTime, setPaymentTime] = useState('12:00');
  
  // State: Duplicate Checking
  const [duplicateStatus, setDuplicateStatus] = useState<{ isDuplicate: boolean; message: string } | null>(null);
  const [isCheckingDuplicate, setIsCheckingDuplicate] = useState(false);

  // State: Past Clients
  const [pastClients, setPastClients] = useState<PastClient[]>([]);
  const [isLoadingClients, setIsLoadingClients] = useState(false);

  // State: Client Info & Type
  const [clientType, setClientType] = useState<ClientType>('individual'); 
  const [client, setClient] = useState({ 
    name: '', 
    address: '', 
    phone: '',
    email: '',
    taxId: '' 
  });

  // State: Seller Info & Modal
  const [seller, setSeller] = useState(INITIAL_SELLER);
  const [isSellerModalOpen, setIsSellerModalOpen] = useState(false);
  const [editingSeller, setEditingSeller] = useState(INITIAL_SELLER);
  const [isSavingSeller, setIsSavingSeller] = useState(false);

  // State: PDF Output Directory Path
  const [pdfOutputDir, setPdfOutputDir] = useState<string>('E:\\YT\\OurWebSite NewFastCreative\\Freelance_tools\\docs');
  const [isEditingDir, setIsEditingDir] = useState(false);
  const [tempDir, setTempDir] = useState('E:\\YT\\OurWebSite NewFastCreative\\Freelance_tools\\docs');

  // State: A4 Scale & Signature
  const [zoomScale, setZoomScale] = useState<number>(0.72); // ค่าเริ่มต้น 72% เพื่อให้แสดงพอดีกับหน้าจอ
  const [signatureImage, setSignatureImage] = useState<string | null>(null);
  const signatureInputRef = useRef<HTMLInputElement>(null);

  // State: Items
  const [items, setItems] = useState([
    { desc: 'งานตัดต่อวิดีโอ (แพ็กเกจเหมาจ่าย 27 คลิป)', qty: 1, price: 3000 }
  ]);

  const [conditions, setConditions] = useState(INITIAL_CONDITIONS);
  const [isSaving, setIsSaving] = useState(false);

  const componentRef = useRef<HTMLDivElement>(null);

  // ดึงเลขที่เอกสารถัดไปอัตโนมัติ
  const fetchNextNumber = async (targetType: DocType) => {
    try {
      const res = await api.get(`/documents/next-number?doc_type=${targetType}`);
      if (res.data?.next_doc_number) {
        setDocNumber(res.data.next_doc_number);
        setDuplicateStatus(null);
      }
    } catch (e) {
      console.error("Failed to fetch next doc number", e);
    }
  };

  // ดึงข้อมูลผู้ขายจาก Database
  const fetchSellerProfile = async () => {
    try {
      const res = await api.get('/users/seller-profile');
      if (res.data) {
        const loadedSeller = {
          name: res.data.name || '',
          company_name: res.data.company_name ?? '',
          address: res.data.address ?? '',
          phone: res.data.phone ?? '',
          email: res.data.email ?? '',
          lineId: res.data.line_id ?? '',
          taxId: res.data.tax_id ?? ''
        };
        setSeller(loadedSeller);
        setEditingSeller(loadedSeller);
      }
    } catch (e) {
      console.error("Failed to fetch seller profile", e);
    }
  };

  // ดึงรายการใบเสนอราคา, รายชื่อลูกค้าเก่า, next-number และ seller profile เริ่มต้น
  useEffect(() => {
    const fetchInitialData = async () => {
      setIsLoadingQuotes(true);
      setIsLoadingClients(true);
      try {
        const [qRes, cRes, numRes] = await Promise.all([
          api.get('/documents/docs-quotations'),
          api.get('/documents/clients'),
          api.get(`/documents/next-number?doc_type=${docType}`)
        ]);
        setQuotations(qRes.data);
        setPastClients(cRes.data);
        if (numRes.data?.next_doc_number && !quoteQuery && !editIdQuery) {
          setDocNumber(numRes.data.next_doc_number);
        }

        // ถ้ามี edit_id ให้ดึงข้อมูลเอกสารนั้นมาใส่ฟอร์มเพื่อแก้ไข
        if (editIdQuery) {
          try {
            const docRes = await api.get(`/documents/${editIdQuery}`);
            if (docRes.data) {
              const d = docRes.data;
              setEditDocId(d.id);
              setOriginalDocNumber(d.doc_number);
              setDocType(d.doc_type);
              setDocNumber(d.doc_number);
              if (d.issue_date) setIssueDate(d.issue_date);
              if (d.payment_date) {
                setPaymentDate(d.payment_date.slice(0, 10));
              } else if (d.issue_date) {
                setPaymentDate(d.issue_date);
              }
              setClient({
                name: d.client_name || '',
                address: d.client_address || '',
                phone: d.client_phone || '',
                email: d.client_email || '',
                taxId: d.client_tax_id || ''
              });
              setClientType(d.client_tax_id ? 'company' : 'individual');
              if (d.items && d.items.length > 0) {
                setItems(d.items.map((it: any) => ({
                  desc: it.description,
                  qty: it.quantity,
                  price: it.unit_price
                })));
              }
              if (d.conditions) setConditions(d.conditions);
            }
          } catch (e) {
            console.error("Failed to load document for edit", e);
          }
        }
      } catch (err) {
        console.error("Failed to fetch initial data", err);
      } finally {
        setIsLoadingQuotes(false);
        setIsLoadingClients(false);
      }
    };
    fetchInitialData();
    fetchSellerProfile();

    // โหลดรูปลายเซ็น และ ตำแหน่งโฟลเดอร์บันทึก PDF จาก LocalStorage (ถ้ามี)
    if (typeof window !== 'undefined') {
      const savedSig = localStorage.getItem('freelance_signature');
      if (savedSig) {
        setSignatureImage(savedSig);
      }
      const savedDir = localStorage.getItem('freelance_pdf_output_dir');
      if (savedDir) {
        setPdfOutputDir(savedDir);
        setTempDir(savedDir);
      }
    }
  }, []);

  // บันทึกตำแหน่งโฟลเดอร์ PDF
  const handleSaveOutputDir = () => {
    const trimmed = tempDir.trim() || 'E:\\YT\\OurWebSite NewFastCreative\\Freelance_tools\\docs';
    setPdfOutputDir(trimmed);
    if (typeof window !== 'undefined') {
      localStorage.setItem('freelance_pdf_output_dir', trimmed);
    }
    setIsEditingDir(false);
  };

  // บันทึกการแก้ไขข้อมูลผู้ขายลง Database
  const handleSaveSeller = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSeller(true);
    try {
      const payload = {
        name: editingSeller.name,
        company_name: editingSeller.company_name || '',
        address: editingSeller.address || '',
        phone: editingSeller.phone || '',
        email: editingSeller.email || '',
        line_id: editingSeller.lineId || '',
        tax_id: editingSeller.taxId || ''
      };
      await api.put('/users/seller-profile', payload);
      setSeller(editingSeller);
      setIsSellerModalOpen(false);
    } catch (error) {
      console.error("Failed to save seller profile to db", error);
      setSeller(editingSeller);
      setIsSellerModalOpen(false);
    } finally {
      setIsSavingSeller(false);
    }
  };

  // จัดการอัปโหลดรูปลายเซ็น
  const handleSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert("กรุณาเลือกไฟล์รูปภาพ (PNG หรือ JPG)");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      setSignatureImage(base64);
      if (typeof window !== 'undefined') {
        localStorage.setItem('freelance_signature', base64);
      }
    };
    reader.readAsDataURL(file);
  };

  // ลบลายเซ็น
  const handleRemoveSignature = () => {
    setSignatureImage(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('freelance_signature');
    }
    if (signatureInputRef.current) {
      signatureInputRef.current.value = '';
    }
  };

  // ตรวจสอบความซ้ำซ้อนของเลขที่เอกสารแบบ Debounced
  useEffect(() => {
    if (!docNumber || docNumber.trim() === '') {
      setDuplicateStatus(null);
      return;
    }

    // ถ้าอยู่ในโหมดแก้ไข และเลขที่เอกสารตรงกับของเดิม แปลว่าไม่ได้ซ้ำ
    if (editDocId && originalDocNumber && docNumber.trim().toLowerCase() === originalDocNumber.trim().toLowerCase()) {
      setDuplicateStatus({
        isDuplicate: false,
        message: 'เลขที่เอกสารปัจจุบัน (พร้อมบันทึกการแก้ไข)'
      });
      return;
    }

    setIsCheckingDuplicate(true);
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/documents/check-duplicate?doc_number=${encodeURIComponent(docNumber.trim())}&doc_type=${docType}`);
        setDuplicateStatus({
          isDuplicate: res.data.is_duplicate,
          message: res.data.message
        });
      } catch (e) {
        // ignore
      } finally {
        setIsCheckingDuplicate(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [docNumber, docType, editDocId, originalDocNumber]);

  // เมื่อโหลดรายการใบเสนอราคาเสร็จแล้ว หรือมี query param ให้ autofill
  useEffect(() => {
    if (quoteQuery && quotations.length > 0) {
      const found = quotations.find(
        q => q.doc_no.toLowerCase() === quoteQuery.toLowerCase() ||
             q.code.toLowerCase() === quoteQuery.toLowerCase() ||
             quoteQuery.toLowerCase().includes(q.code.toLowerCase())
      );
      if (found) {
        applyQuotation(found);
      }
    }
  }, [quoteQuery, quotations]);

  // ฟังก์ชันโหลดข้อมูลจากใบเสนอราคาไปใส่ในฟอร์ม (แยกแต่ละฟิลด์ถูกต้อง 100%)
  const applyQuotation = (q: QuotationItem) => {
    setLoadedQuoteSource(q.doc_no);

    setClient({
      name: q.client_name || '',
      address: q.client_address || (q.client_contact && !q.client_contact.includes('@') && !q.client_contact.match(/^0\d{8,9}$/) ? q.client_contact : ''),
      phone: q.client_phone || '',
      email: q.client_email || (q.client_contact?.includes('@') ? q.client_contact : ''),
      taxId: q.client_tax_id || ''
    });

    if (q.client_tax_id) {
      setClientType('company');
    } else {
      setClientType('individual');
    }

    if (q.items && q.items.length > 0) {
      setItems(q.items.map(it => ({
        desc: it.desc,
        qty: it.qty,
        price: it.price
      })));
    }

    if (q.conditions) {
      setConditions(q.conditions);
    }
  };

  const handleResetQuote = () => {
    setLoadedQuoteSource(null);
    setClient({ name: '', address: '', phone: '', email: '', taxId: '' });
    fetchNextNumber(docType);
  };

  // ฟังก์ชันดึงข้อมูลลูกค้าเก่ามาใส่ฟอร์ม
  const applyPastClient = (selectedClientName: string) => {
    if (!selectedClientName) return;
    const found = pastClients.find(c => c.name === selectedClientName);
    if (!found) return;

    setClient({
      name: found.name,
      address: found.address || (found.contact && !found.contact.includes('@') && !found.contact.match(/^0\d{8,9}$/) ? found.contact : ''),
      phone: found.phone || '',
      email: found.email || (found.contact?.includes('@') ? found.contact : ''),
      taxId: found.tax_id || ''
    });

    if (found.tax_id) {
      setClientType('company');
    } else {
      setClientType('individual');
    }
  };

  // --- Calculations ---
  const subtotal = items.reduce((sum, item) => sum + (item.qty * item.price), 0);
  const whtRate = clientType === 'company' ? 0.03 : 0;
  const whtAmount = subtotal * whtRate;
  const netAmount = subtotal - whtAmount;

  // สลับกลับไปโหมดสร้างเอกสารใหม่
  const handleSwitchToCreate = () => {
    setEditDocId(null);
    setOriginalDocNumber(null);
    setClient({ name: '', address: '', phone: '', email: '', taxId: '' });
    setClientType('individual');
    setItems([{ desc: 'งานตัดต่อวิดีโอ (แพ็กเกจเหมาจ่าย 27 คลิป)', qty: 1, price: 3000 }]);
    setConditions(INITIAL_CONDITIONS);
    fetchNextNumber(docType);
    router.push('/dashboard/create');
  };

  // เปิด Modal ยืนยันการดำเนินการ (ตรวจสอบข้อมูลก่อนเปิด)
  const handleOpenConfirmModal = (action: 'create' | 'update' | 'delete') => {
    if (action === 'delete') {
      if (!editDocId) {
        alert("ไม่พบ ID ของเอกสารที่จะลบ");
        return;
      }
      setConfirmActionType('delete');
      setIsConfirmModalOpen(true);
      return;
    }

    if (!client.name.trim() || !docNumber.trim()) {
      alert("กรุณาระบุชื่อลูกค้าและเลขที่เอกสาร");
      return;
    }

    if (duplicateStatus?.isDuplicate) {
      alert(`ไม่สามารถดำเนินการได้: ${duplicateStatus.message}`);
      return;
    }

    setConfirmActionType(action);
    setIsConfirmModalOpen(true);
  };

  // ดำเนินการจริงเมื่อผู้ใช้กดยืนยันใน Confirmation Modal
  const handleExecuteConfirm = async () => {
    setIsSaving(true);
    try {
      if (confirmActionType === 'delete') {
        if (!editDocId) return;
        await api.delete(`/documents/${editDocId}`);
        setIsConfirmModalOpen(false);
        alert(`ลบเอกสาร ${docNumber} ออกจากระบบเรียบร้อยแล้ว`);
        router.push('/dashboard');
        return;
      }

      const payload = {
        client_name: client.name.trim(),
        client_address: client.address.trim(),
        client_phone: client.phone.trim(),
        client_email: client.email.trim(),
        client_tax_id: client.taxId.trim(),
        client_contact: client.address.trim() || client.email.trim() || client.phone.trim(),
        conditions: conditions,
        doc_number: docNumber.trim(),
        doc_type: docType,
        issue_date: issueDate ? `${issueDate}T12:00:00+07:00` : null,
        payment_date: docType === 'receipt' && paymentDate ? `${paymentDate}T${paymentTime || '12:00'}:00+07:00` : null,
        due_date: issueDate ? `${issueDate}T12:00:00+07:00` : null,
        pdf_filename: `${docNumber.trim()}_${client.name.trim()}.pdf`,
        items: items.map(i => ({
          description: i.desc,
          quantity: i.qty,
          unit_price: i.price
        })),
        withholding_tax: whtAmount,
      };

      if (confirmActionType === 'update' && editDocId) {
        await api.put(`/documents/${editDocId}`, payload);
        setIsConfirmModalOpen(false);
        setOriginalDocNumber(docNumber.trim());
        alert(`บันทึกการแก้ไขเอกสาร ${docNumber} เรียบร้อยแล้ว`);
        triggerPrint();
      } else {
        const res = await api.post('/documents/', payload);
        setIsConfirmModalOpen(false);
        alert(`บันทึกเอกสาร ${docNumber} ลงในระบบเรียบร้อยแล้ว`);
        triggerPrint();
        if (res.data?.id) {
          setEditDocId(res.data.id);
          setOriginalDocNumber(docNumber.trim());
        }
      }
    } catch (error: any) {
      console.error("Action error:", error);
      const msg = error.response?.data?.detail || "เกิดข้อผิดพลาดในการดำเนินการ";
      alert(msg);
      setIsConfirmModalOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const triggerPrint = useReactToPrint({
    contentRef: componentRef,
    documentTitle: `${docNumber}_${client.name}`,
  });

  const convertDoc = (targetType: DocType) => {
    setDocType(targetType);
    fetchNextNumber(targetType);
    
    if (targetType === 'receipt') {
      if (clientType === 'company') {
        setConditions("โปรดออกหนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ) และส่งมาตามที่อยู่ด้านบน หรือทางอีเมล");
      } else {
        setConditions("ใบเสร็จรับเงินนี้จะสมบูรณ์เมื่อได้รับเงินเรียบร้อยแล้ว");
      }
    } else if (targetType === 'quotation') {
      setConditions(INITIAL_CONDITIONS);
    }
  };

  useEffect(() => {
    if (docType === 'receipt') {
      if (clientType === 'company') {
        setConditions("โปรดออกหนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ) และส่งมาตามที่อยู่ด้านบน หรือทางอีเมล");
      } else {
        setConditions("ใบเสร็จรับเงินนี้จะสมบูรณ์เมื่อได้รับเงินเรียบร้อยแล้ว");
      }
    }
  }, [clientType, docType]);

  const updateItem = (idx: number, field: string, value: any) => {
    const newItems: any[] = [...items];
    newItems[idx][field] = value;
    setItems(newItems);
  };

  const removeItem = (idx: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-6 pb-20 font-inter">

      {/* Hidden File Input สำหรับอัปโหลดรูปลายเซ็น */}
      <input
        ref={signatureInputRef}
        type="file"
        accept="image/png, image/jpeg, image/jpg"
        onChange={handleSignatureUpload}
        className="hidden"
      />

      {/* Top Banner: โหลด Quotation จาก Docs */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-200/80 dark:border-blue-900/40 p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <FolderDown size={20} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                ดึงข้อมูลจากใบเสนอราคาใน Database
                <span className="text-[11px] font-normal px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-800">
                  Autofill to Invoice / Receipt
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                เลือกใบเสนอราคา (Quotation) เพื่อนำชื่อลูกค้า, ที่อยู่, เบอร์โทร, อีเมล, รายการงาน และราคา มากรอกให้อัตโนมัติ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <select
              value={loadedQuoteSource || ''}
              onChange={(e) => {
                const val = e.target.value;
                if (!val) {
                  handleResetQuote();
                  return;
                }
                const found = quotations.find(q => q.doc_no === val);
                if (found) applyQuotation(found);
              }}
              className="flex-1 md:w-72 text-xs py-2 px-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="">-- เลือก Quotation เพื่อนำข้อมูลมาใช้ ({quotations.length} รายการ) --</option>
              {quotations.map((q) => (
                <option key={q.doc_no} value={q.doc_no}>
                  [{q.doc_no}] {q.client_name} - ฿{q.total_amount.toLocaleString()} ({q.date})
                </option>
              ))}
            </select>

            {loadedQuoteSource && (
              <button
                onClick={handleResetQuote}
                className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                title="ล้างข้อมูลที่ดึงมา"
              >
                <RotateCcw size={15} />
              </button>
            )}
          </div>
        </div>

        {loadedQuoteSource && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-blue-600 dark:text-blue-400">
            <div className="flex items-center gap-1.5 font-medium">
              <CheckCircle2 size={14} className="text-emerald-500" />
              <span>ดึงข้อมูลจาก: <strong className="font-semibold underline">{loadedQuoteSource}</strong> สำเร็จ (แยกช่องชื่อ, ที่อยู่, เบอร์โทร, อีเมล และรายการสินค้าเรียบร้อย)</span>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => convertDoc('invoice')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                  docType === 'invoice' ? 'bg-blue-600 text-white' : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                }`}
              >
                ทำเป็น Invoice
              </button>
              <button
                onClick={() => convertDoc('receipt')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                  docType === 'receipt' ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                }`}
              >
                ทำเป็น Receipt
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Edit Mode Banner */}
      {editDocId && (
        <div className="bg-amber-500/10 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-700/60 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Edit3 size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-300 dark:border-amber-700">
                  โหมดแก้ไขเอกสาร
                </span>
                <span className="text-xs text-slate-500 font-mono font-medium">Database ID #{editDocId}</span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-1">
                กำลังแก้ไขเอกสาร: <span className="font-mono text-amber-600 dark:text-amber-400 font-bold">{docNumber}</span> {client.name ? `(${client.name})` : ''}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                คุณสามารถแก้ไขข้อมูลลูกค้า, ยอดเงิน หรือรายการสินค้า แล้วกดยืนยันบันทึกเพื่ออัปเดตลงฐานข้อมูล
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => handleOpenConfirmModal('delete')}
              className="flex-1 sm:flex-initial px-3.5 py-2 text-xs font-semibold text-rose-600 hover:text-white hover:bg-rose-600 bg-rose-50 dark:bg-rose-950/40 rounded-xl transition border border-rose-200 dark:border-rose-900/60 flex items-center justify-center gap-1.5"
              title="ลบเอกสารนี้ออกจาก Database"
            >
              <Trash2 size={14} /> ลบเอกสาร
            </button>
            <button
              type="button"
              onClick={handleSwitchToCreate}
              className="flex-1 sm:flex-initial px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 bg-white dark:bg-slate-900 rounded-xl transition border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1.5 shadow-2xs"
              title="ยกเลิกการแก้ไขและสลับไปสร้างเอกสารใหม่"
            >
              <Plus size={14} /> สลับไปสร้างใหม่
            </button>
          </div>
        </div>
      )}

      {/* Main Grid: Form (Left) & Preview (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-start">
        
        {/* ================= LEFT: EDITOR FORM ================= */}
        <div className="space-y-6 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/70 dark:border-slate-800 shadow-xs">
          
          {/* Header & DocType Selection */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {editDocId ? (
                  <>
                    <Edit3 className="text-amber-500" size={20} /> แก้ไขเอกสาร: <span className="font-mono text-amber-600 dark:text-amber-400">{docNumber}</span>
                  </>
                ) : (
                  <>
                    <FileText className="text-blue-600" size={20} /> รายละเอียดเอกสาร
                  </>
                )}
              </h2>
              <span className="text-xs text-slate-400">
                {editDocId ? `กำลังแก้ไขข้อมูลเอกสาร ID #${editDocId} ในฐานข้อมูล` : 'สร้างเอกสารและออกรายงานทางการเงิน'}
              </span>
            </div>
            
            <div className="flex items-center gap-2">
              <div className="flex bg-slate-100 dark:bg-slate-800 rounded-xl p-1 text-xs">
                {(['quotation', 'invoice', 'receipt'] as DocType[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => convertDoc(t)}
                    className={`px-3 py-1.5 rounded-lg font-medium capitalize transition-all ${
                      docType === t 
                        ? 'bg-white dark:bg-slate-700 shadow-xs text-blue-600 dark:text-blue-400 font-bold' 
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {t === 'quotation' ? 'ใบเสนอราคา' : t === 'invoice' ? 'ใบแจ้งหนี้' : 'ใบเสร็จ'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Doc Number & Date (With Auto-increment & Duplicate check) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  เลขที่เอกสาร
                </label>
                <button
                  type="button"
                  onClick={() => fetchNextNumber(docType)}
                  className="text-[11px] text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1"
                  title="สร้างเลขที่เอกสารถัดไปอัตโนมัติ"
                >
                  <RefreshCw size={11} /> รันเลขอัตโนมัติ
                </button>
              </div>

              <div className="relative">
                <input 
                  value={docNumber} 
                  onChange={e => setDocNumber(e.target.value)}
                  className={`w-full p-2.5 border rounded-xl text-xs font-mono font-bold dark:bg-slate-800 outline-hidden transition ${
                    duplicateStatus?.isDuplicate
                      ? 'border-rose-400 text-rose-600 focus:ring-2 focus:ring-rose-500/20'
                      : 'border-slate-200 dark:border-slate-700 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
                  }`}
                  placeholder="เช่น QT2026-009"
                />
              </div>

              {/* Duplicate check warning / success badge */}
              {duplicateStatus && (
                <div className={`mt-1.5 flex items-center gap-1 text-[11px] font-medium ${
                  duplicateStatus.isDuplicate ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}>
                  {duplicateStatus.isDuplicate ? (
                    <>
                      <AlertCircle size={13} />
                      <span>{duplicateStatus.message}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={13} />
                      <span>{duplicateStatus.message}</span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 block">วันที่ออกเอกสาร</label>
              <input 
                type="date"
                value={issueDate} 
                onChange={e => setIssueDate(e.target.value)}
                className="w-full p-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-xs dark:bg-slate-800 outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
          </div>

          {/* วัน-เวลารับเงินจริงตามสลิป (แสดงอัตโนมัติเมื่อเลือกออกใบเสร็จ RECP) */}
          {docType === 'receipt' && (
            <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-900/50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  วัน-เวลารับเงินจริงตามสลิป (ใช้ยื่นภาษี &amp; ซิงค์เวลาไฟล์)
                </label>
                <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80">
                  ถ้าโอนคนละวันกับวันออกใบเสร็จ ให้แก้ตรงนี้
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mb-1">
                    วันที่โอนเงินบนสลิป
                  </label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full p-2 text-xs bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-lg outline-hidden focus:ring-2 focus:ring-emerald-500/20 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mb-1">
                    เวลาโอนบนสลิป (ไม่บังคับ)
                  </label>
                  <input
                    type="time"
                    value={paymentTime}
                    onChange={(e) => setPaymentTime(e.target.value)}
                    className="w-full p-2 text-xs bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-lg outline-hidden focus:ring-2 focus:ring-emerald-500/20 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {/* -------------------- PDF OUTPUT DIRECTORY BAR -------------------- */}
          <div className="bg-blue-50/70 dark:bg-blue-950/30 p-3.5 rounded-xl border border-blue-200/70 dark:border-blue-900/50">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <Folder size={15} />
                </div>
                <div className="min-w-0">
                  <span className="text-[11px] font-semibold text-blue-900 dark:text-blue-300 block">
                    ตำแหน่งโฟลเดอร์บันทึก PDF:
                  </span>
                  {!isEditingDir ? (
                    <p className="text-xs font-mono font-medium text-blue-700 dark:text-blue-400 truncate mt-0.5" title={pdfOutputDir}>
                      {pdfOutputDir}
                    </p>
                  ) : (
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        type="text"
                        value={tempDir}
                        onChange={(e) => setTempDir(e.target.value)}
                        placeholder="เช่น E:\YT\OurWebSite NewFastCreative\Freelance_tools\docs"
                        className="text-xs font-mono p-1.5 px-2 bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 rounded-lg outline-hidden w-64 sm:w-80 focus:ring-2 focus:ring-blue-500/20"
                      />
                      <button
                        type="button"
                        onClick={handleSaveOutputDir}
                        className="p-1.5 px-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-2xs transition"
                      >
                        <Check size={13} /> บันทึก
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTempDir(pdfOutputDir);
                          setIsEditingDir(false);
                        }}
                        className="p-1.5 px-2 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 rounded-lg text-xs"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {!isEditingDir && (
                <button
                  type="button"
                  onClick={() => setIsEditingDir(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:text-blue-800 bg-white dark:bg-slate-900 hover:bg-blue-100 dark:hover:bg-slate-800 border border-blue-200 dark:border-blue-800 rounded-lg transition shrink-0 shadow-2xs"
                  title="เปลี่ยนตำแหน่งโฟลเดอร์บันทึก PDF"
                >
                  <Edit3 size={12} />
                  <span>เปลี่ยนโฟลเดอร์</span>
                </button>
              )}
            </div>
          </div>

          {/* -------------------- SELLER INFO QUICK BAR -------------------- */}
          <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between">
            <div className="truncate">
              <span className="text-[11px] text-slate-400 block font-medium">ข้อมูลผู้ขาย / ผู้ออกเอกสาร (คุณ)</span>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate mt-0.5">
                {seller.name} {seller.company_name ? `(${seller.company_name})` : ''}
              </p>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                โทร: {seller.phone || '-'} | อีเมล: {seller.email || '-'}
              </p>
            </div>
            
            <button
              type="button"
              onClick={() => {
                setEditingSeller(seller);
                setIsSellerModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 rounded-lg transition shrink-0"
              title="เปิดหน้าต่างแก้ไขข้อมูลผู้ขาย"
            >
              <Settings2 size={14} />
              <span>แก้ไขข้อมูล</span>
            </button>
          </div>

          {/* -------------------- CLIENT INFO -------------------- */}
          <div className="bg-slate-50/70 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200/60 dark:border-slate-700/60 space-y-3">
              <div className="flex justify-between items-center mb-1">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
                   ข้อมูลลูกค้า (Bill To)
                </h3>
                
                <div className="flex bg-white dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700 text-xs">
                  <button 
                    onClick={() => setClientType('individual')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                      clientType === 'individual' ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    <User size={12}/> บุคคลธรรมดา
                  </button>
                  <button 
                    onClick={() => setClientType('company')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                      clientType === 'company' ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    <Building2 size={12}/> นิติบุคคล
                  </button>
                </div>
              </div>

              {/* แถบดึงข้อมูลลูกค้าเก่า (Past Client Autofill) */}
              {pastClients.length > 0 && (
                <div className="bg-white dark:bg-slate-800/80 p-2.5 rounded-xl border border-blue-100 dark:border-blue-900/40 flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-semibold shrink-0">
                    <Users size={14} className="text-blue-500" />
                    <span>ดึงลูกค้าเก่า:</span>
                  </div>
                  <select
                    onChange={(e) => {
                      applyPastClient(e.target.value);
                    }}
                    value={pastClients.some(c => c.name === client.name) ? client.name : ''}
                    className="flex-1 text-xs py-1.5 px-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-800 dark:text-slate-200 font-medium focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden"
                  >
                    <option value="">-- เลือกลูกค้าเดิม ({pastClients.length} รายชื่อ) --</option>
                    {pastClients.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} {c.phone ? `(${c.phone})` : (c.contact ? `(มีช่องทางติดต่อ)` : '')} - เคยสั่ง {c.count} ครั้ง
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* ช่อง 1: ชื่อลูกค้า */}
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">ชื่อลูกค้า / นิติบุคคล</label>
                <input 
                  value={client.name} 
                  onChange={e => setClient({...client, name: e.target.value})} 
                  placeholder={clientType === 'company' ? "ชื่อบริษัท / ห้างหุ้นส่วนจำกัด" : "ชื่อ-นามสกุล ลูกค้า"} 
                  className="w-full p-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden font-medium" 
                />
              </div>

              {/* ช่อง 2: ที่อยู่ หรือ ลิงก์ติดต่อ */}
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">ที่อยู่ หรือ ลิงก์ติดต่อ (เช่น ลิงก์ Facebook / Line)</label>
                <textarea 
                  value={client.address} 
                  onChange={e => setClient({...client, address: e.target.value})} 
                  placeholder="ที่อยู่ หรือ https://www.facebook.com/..." 
                  rows={2} 
                  className="w-full p-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden" 
                />
              </div>
              
              {/* ช่อง 3 & 4: เบอร์โทร และ อีเมล (แยกชัดเจน) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                 <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">เบอร์โทรศัพท์</label>
                    <div className="relative">
                      <Phone className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
                      <input 
                          value={client.phone} 
                          onChange={e => setClient({...client, phone: e.target.value})} 
                          placeholder="เช่น 0812345678" 
                          className="w-full pl-8 p-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden" 
                      />
                    </div>
                 </div>

                 <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">อีเมล</label>
                    <div className="relative">
                      <Mail className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
                      <input 
                          value={client.email} 
                          onChange={e => setClient({...client, email: e.target.value})} 
                          placeholder="customer@email.com" 
                          className="w-full pl-8 p-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden" 
                      />
                    </div>
                 </div>
              </div>

              {/* ช่อง 5: เลขประจำตัวผู้เสียภาษี */}
              <div>
                 <label className="block text-[11px] font-medium text-slate-500 mb-1">เลขประจำตัวผู้เสียภาษี (13 หลัก)</label>
                 <div className="relative">
                   <Hash className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
                   <input 
                      value={client.taxId} 
                      onChange={e => setClient({...client, taxId: e.target.value})} 
                      placeholder="เช่น 0105551234567" 
                      className="w-full pl-8 p-2 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden" 
                   />
                 </div>
              </div>
          </div>

          {/* -------------------- ITEMS -------------------- */}
          <div>
            <div className="flex justify-between items-center mb-2.5">
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                รายการสินค้า / ขอบเขตงาน ({items.length})
              </h3>
              <span className="text-[11px] text-slate-400">ระบุรายละเอียดและราคา</span>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => (
                <div key={idx} className="flex gap-2 items-start p-2 rounded-xl bg-slate-50/50 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800">
                  <div className="flex-1">
                    <textarea 
                      value={item.desc} 
                      onChange={e => updateItem(idx, 'desc', e.target.value)}
                      placeholder="รายละเอียดงาน..."
                      className="w-full p-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg dark:bg-slate-800 outline-hidden focus:ring-1 focus:ring-blue-500" 
                      rows={2}
                    />
                  </div>
                  <div className="w-16">
                    <input 
                      type="number" 
                      placeholder="จน." 
                      value={item.qty} 
                      onChange={e => updateItem(idx, 'qty', Number(e.target.value))} 
                      className="w-full p-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg text-center dark:bg-slate-800 outline-hidden" 
                    />
                  </div>
                  <div className="w-24">
                    <input 
                      type="number" 
                      placeholder="ราคา" 
                      value={item.price} 
                      onChange={e => updateItem(idx, 'price', Number(e.target.value))} 
                      className="w-full p-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg text-right dark:bg-slate-800 outline-hidden font-medium" 
                    />
                  </div>
                  <button 
                    onClick={() => removeItem(idx)} 
                    className="p-2 text-slate-400 hover:text-rose-500 transition mt-1"
                    title="ลบรายการ"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>

            <button 
              onClick={() => setItems([...items, { desc: '', qty: 1, price: 0 }])} 
              className="mt-3 text-xs flex items-center gap-1.5 text-blue-600 font-semibold hover:bg-blue-50 dark:hover:bg-blue-950/40 px-3 py-1.5 rounded-lg transition"
            >
              <Plus size={14}/> เพิ่มรายการใหม่
            </button>
          </div>

          {/* Conditions */}
          <div>
             <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 block">เงื่อนไข / หมายเหตุ</label>
             <textarea 
               value={conditions}
               onChange={e => setConditions(e.target.value)}
               className="w-full p-2.5 text-xs border border-slate-200 dark:border-slate-700 rounded-xl dark:bg-slate-800 outline-hidden focus:ring-1 focus:ring-blue-500"
               rows={3}
             />
          </div>

          {/* Action Buttons */}
          {editDocId ? (
            <div className="space-y-2.5 pt-1">
              <button 
                type="button"
                onClick={() => handleOpenConfirmModal('update')} 
                disabled={isSaving || duplicateStatus?.isDuplicate}
                className={`w-full py-3.5 rounded-xl font-bold flex justify-center items-center gap-2 text-white shadow-md transition-all active:scale-98 ${
                  isSaving || duplicateStatus?.isDuplicate
                    ? 'bg-slate-400 cursor-not-allowed' 
                    : 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'
                }`}
              >
                {isSaving && confirmActionType === 'update' ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" /> กำลังบันทึกการแก้ไข...
                  </>
                ) : (
                  <>
                    <Save size={18}/> บันทึกการแก้ไข & พิมพ์เอกสาร (PDF)
                  </>
                )}
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenConfirmModal('delete')}
                  disabled={isSaving}
                  className="flex-1 py-2.5 px-3 rounded-xl font-bold text-xs text-rose-600 hover:text-white hover:bg-rose-600 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 transition flex items-center justify-center gap-1.5"
                >
                  <Trash2 size={14} /> ลบเอกสารนี้
                </button>
                <button
                  type="button"
                  onClick={handleSwitchToCreate}
                  disabled={isSaving}
                  className="flex-1 py-2.5 px-3 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 transition flex items-center justify-center gap-1.5"
                >
                  <RotateCcw size={14} /> ยกเลิก / สลับไปสร้างใหม่
                </button>
              </div>
            </div>
          ) : (
            <button 
              type="button"
              onClick={() => handleOpenConfirmModal('create')} 
              disabled={isSaving || duplicateStatus?.isDuplicate}
              className={`w-full py-3.5 rounded-xl font-bold flex justify-center items-center gap-2 text-white shadow-md transition-all active:scale-98 ${
                isSaving || duplicateStatus?.isDuplicate
                  ? 'bg-slate-400 cursor-not-allowed' 
                  : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
              }`}
            >
              {isSaving && confirmActionType === 'create' ? (
                <>
                  <RefreshCw size={16} className="animate-spin" /> กำลังบันทึกข้อมูล...
                </>
              ) : (
                <>
                  <Save size={18}/> บันทึกข้อมูล & พิมพ์เอกสาร (PDF)
                </>
              )}
            </button>
          )}
        </div>

        {/* ================= RIGHT: PREVIEW (SARABUN A4 - WITH SCALE & SIGNATURE) ================= */}
        <div className="bg-slate-200/60 dark:bg-slate-950 p-4 sm:p-6 rounded-2xl flex flex-col items-center border border-slate-200 dark:border-slate-800 overflow-hidden">
          
          {/* Top Control Toolbar above Paper */}
          <div className="w-full max-w-[210mm] flex flex-wrap justify-between items-center gap-2.5 mb-4 pb-3 border-b border-slate-300/80 dark:border-slate-800">
            
            {/* Left Tools: Scale Controls */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600 dark:text-slate-400 font-semibold flex items-center gap-1.5">
                <FileText size={14} className="text-blue-600" /> พรีวิว A4:
              </span>

              {/* Zoom Buttons */}
              <div className="flex items-center bg-white dark:bg-slate-900 rounded-xl p-0.5 border border-slate-300 dark:border-slate-700 text-xs shadow-2xs">
                <button
                  type="button"
                  onClick={() => setZoomScale(prev => Math.max(0.5, Number((prev - 0.05).toFixed(2))))}
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  title="ลดขนาด"
                >
                  <ZoomOut size={13} />
                </button>
                <span className="px-2 font-mono font-bold text-slate-700 dark:text-slate-300 text-[11px] min-w-[42px] text-center">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomScale(prev => Math.min(1.0, Number((prev + 0.05).toFixed(2))))}
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                  title="เพิ่มขนาด"
                >
                  <ZoomIn size={13} />
                </button>
              </div>

              {/* Preset Scale Buttons */}
              <div className="hidden sm:flex items-center gap-1">
                {[
                  { label: 'พอดีจอ', val: 0.72 },
                  { label: '85%', val: 0.85 },
                  { label: '100%', val: 1.0 }
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setZoomScale(preset.val)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition ${
                      Math.abs(zoomScale - preset.val) < 0.02
                        ? 'bg-blue-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-100 border border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Right Tools: Signature & Seller Profile */}
            <div className="flex items-center gap-2">
              
              {/* Signature Upload Button */}
              {signatureImage ? (
                <div className="flex items-center gap-1 bg-white dark:bg-slate-900 px-2 py-1 rounded-xl border border-emerald-200 dark:border-emerald-900/60 shadow-2xs">
                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 size={12} /> มีลายเซ็นแล้ว
                  </span>
                  <button
                    type="button"
                    onClick={handleRemoveSignature}
                    className="p-1 text-slate-400 hover:text-rose-500 transition"
                    title="ลบลายเซ็น"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => signatureInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 shadow-2xs transition"
                  title="อัปโหลดรูปลายเซ็นสำหรับใส่ขวาล่างของเอกสาร"
                >
                  <PenTool size={12} className="text-blue-600" />
                  <span>ใส่รูปลายเซ็น</span>
                </button>
              )}

              {/* Edit Seller Button */}
              <button
                type="button"
                onClick={() => {
                  setEditingSeller(seller);
                  setIsSellerModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 shadow-2xs transition"
              >
                <Settings2 size={13} className="text-blue-600" />
                <span>แก้ไขข้อมูลเรา</span>
              </button>
            </div>

          </div>

          {/* Scaled A4 Container Wrapper */}
          <div 
            className="flex justify-center w-full overflow-hidden transition-all duration-150"
            style={{ 
              height: `${297 * zoomScale * 3.7795}px`, // 1mm ≈ 3.7795px at 96 DPI
              maxHeight: `${297 * zoomScale * 3.7795}px`
            }}
          >
            <div 
              style={{
                transform: `scale(${zoomScale})`,
                transformOrigin: 'top center',
                width: '210mm',
                minWidth: '210mm',
                minHeight: '297mm'
              }}
              className="origin-top transition-transform duration-150 shrink-0"
            >
              <div 
                ref={componentRef} 
                className="bg-white text-slate-900 w-[210mm] min-h-[297mm] p-[20mm] shadow-2xl relative flex flex-col box-border print-a4-actual"
                style={{ fontFamily: 'var(--font-sarabun), sans-serif' }} 
              >
                {/* Header (Seller Info) */}
                <div className="flex justify-between items-start mb-6">
                  <div className="w-[60%]">
                     <h2 className="text-xl font-bold mb-0.5 text-slate-900">{seller.name}</h2>
                     {seller.company_name && (
                       <p className="text-xs font-semibold text-blue-700 mb-1">{seller.company_name}</p>
                     )}
                     {seller.address && (
                       <p className="text-sm text-slate-600 leading-tight">{seller.address}</p>
                     )}
                     <div className="mt-2 text-sm text-slate-600 space-y-0.5">
                       <p>โทร: {seller.phone || '-'} {seller.email && `| อีเมล: ${seller.email}`}</p>
                       <p>
                         {seller.lineId && `Line ID: ${seller.lineId} `}
                         {seller.taxId && `| เลขผู้เสียภาษี: ${seller.taxId}`}
                       </p>
                     </div>
                  </div>
                  <div className="text-right w-[40%]">
                     <h1 className="text-2xl font-bold text-blue-600 uppercase tracking-wide mb-2">
                       {docType === 'quotation' ? 'ใบเสนอราคา' : docType === 'invoice' ? 'ใบแจ้งหนี้' : 'ใบเสร็จรับเงิน'}
                     </h1>
                     <div className="space-y-1 text-sm">
                       <div className="flex justify-between border-b border-slate-200 pb-1">
                          <span className="font-bold text-slate-700">เลขที่:</span>
                          <span className="font-mono">{docNumber}</span>
                       </div>
                       <div className="flex justify-between border-b border-slate-200 pb-1">
                          <span className="font-bold text-slate-700">วันที่:</span>
                          <span>{issueDate}</span>
                       </div>
                     </div>
                  </div>
                </div>

                {/* Bill To (Client Info) */}
                <div className="mb-6 border border-slate-200 rounded-xl p-3 bg-slate-50/50">
                   <h3 className="font-bold text-xs mb-1 text-slate-500 uppercase tracking-wider">ลูกค้า (BILL TO)</h3>
                   <p className="text-base font-bold mb-0.5 text-slate-900">{client.name || '-'}</p>
                   {client.address && <p className="text-sm text-slate-600 leading-snug">{client.address}</p>}
                   <div className="mt-1 text-sm text-slate-600 flex flex-wrap gap-x-4 gap-y-0.5">
                      {client.phone && <p>โทร: {client.phone}</p>}
                      {client.email && <p>อีเมล: {client.email}</p>}
                      {client.taxId && <p>เลขผู้เสียภาษี: {client.taxId}</p>}
                   </div>
                </div>

                {/* Items Table */}
                <table className="w-full mb-6 border-collapse">
                  <thead>
                    <tr className="bg-slate-100/80 text-slate-700 border-y border-slate-300 text-sm">
                      <th className="text-center py-2 px-2 w-[8%] font-bold">#</th>
                      <th className="text-left py-2 px-2 w-[52%] font-bold">รายการ / รายละเอียด</th>
                      <th className="text-center py-2 px-2 w-[10%] font-bold">จำนวน</th>
                      <th className="text-right py-2 px-2 w-[15%] font-bold">ราคา</th>
                      <th className="text-right py-2 px-2 w-[15%] font-bold">รวม</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={idx} className="border-b border-slate-200 align-top text-sm">
                        <td className="py-2.5 px-2 text-center text-slate-500">{idx + 1}</td>
                        <td className="py-2.5 px-2">
                           <p className="font-bold text-slate-800 text-sm">{item.desc.split('\n')[0]}</p>
                           <p className="text-slate-500 whitespace-pre-line text-xs leading-snug">{item.desc.split('\n').slice(1).join('\n')}</p>
                        </td>
                        <td className="py-2.5 px-2 text-center">{item.qty}</td>
                        <td className="py-2.5 px-2 text-right">{item.price.toLocaleString()}</td>
                        <td className="py-2.5 px-2 text-right font-bold text-slate-800">{(item.qty * item.price).toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* Summary Section (Tax Calculation) */}
                <div className="flex justify-end mb-8">
                  <div className="w-[52%] bg-slate-50/70 p-3.5 rounded-xl border border-slate-200">
                    
                    {/* Case 1: มีการหักภาษี (นิติบุคคล) */}
                    {clientType === 'company' ? (
                      <>
                         <div className="flex justify-between py-1 text-sm">
                            <span className="text-slate-600">
                              {docType === 'receipt' ? 'ยอดรวมก่อนหักภาษี' : 'รวมเป็นเงิน (Subtotal)'}
                            </span>
                            <span className="font-bold">{subtotal.toLocaleString()} บาท</span>
                         </div>

                         <div className="flex justify-between py-1 text-sm text-rose-600">
                            <span>
                              {docType === 'receipt' ? 'ภาษีหัก ณ ที่จ่าย (3%)' : 'หักภาษี ณ ที่จ่าย 3% (WHT)'}
                            </span>
                            <span>-{whtAmount.toLocaleString()} บาท</span>
                         </div>

                         <div className="flex justify-between py-2 border-t border-slate-300 mt-2 text-lg font-bold text-blue-600 items-end">
                            <span>
                              {docType === 'receipt' ? 'จำนวนเงินที่ได้รับจริง' : 'ยอดชำระสุทธิ (Net Amount)'}
                            </span>
                            <span>{netAmount.toLocaleString()} บาท</span>
                         </div>
                      </>
                    ) : (
                      /* Case 2: บุคคลธรรมดา (ไม่มีภาษี) */
                      <>
                         <div className="flex justify-between py-1 text-sm">
                            <span className="text-slate-600">รวมเป็นเงิน</span>
                            <span className="font-bold">{subtotal.toLocaleString()} บาท</span>
                         </div>
                         <div className="flex justify-between py-2 border-t border-slate-300 mt-2 text-lg font-bold text-blue-600 items-end">
                            <span>จำนวนเงินทั้งสิ้น</span>
                            <span>{subtotal.toLocaleString()} บาท</span>
                         </div>
                      </>
                    )}
                  </div>
                </div>
                
                {/* Footer with Signature Image */}
                <div className="mt-auto grid grid-cols-2 gap-10 items-end">
                   <div>
                      <h4 className="font-bold border-b border-slate-200 pb-1 mb-2 text-sm text-slate-700">เงื่อนไข / หมายเหตุ</h4>
                      <p className="whitespace-pre-line text-slate-600 text-xs leading-relaxed">{conditions}</p>
                   </div>
                   
                   {/* Signature Section */}
                   <div className="text-center pb-2 relative">
                      <div className="h-16 mb-1.5 flex items-end justify-center">
                        {signatureImage ? (
                          <div className="relative group/sig">
                            <img 
                              src={signatureImage} 
                              alt="รูปลายเซ็น" 
                              className="max-h-14 max-w-[170px] object-contain mx-auto"
                            />
                            <div className="border-b border-slate-300 w-4/5 mx-auto -mt-1"></div>
                          </div>
                        ) : (
                          <div 
                            onClick={() => signatureInputRef.current?.click()}
                            className="border-b border-slate-300 w-4/5 mx-auto h-full flex items-end justify-center pb-1 cursor-pointer hover:border-blue-400 group/sig"
                            title="คลิกเพื่ออัปโหลดรูปลายเซ็น"
                          >
                            <span className="text-[10px] text-slate-300 group-hover/sig:text-blue-500 transition">
                              (คลิกเพื่อใส่รูปลายเซ็น)
                            </span>
                          </div>
                        )}
                      </div>

                      <p className="text-sm font-bold text-slate-800">({seller.name.split(' ')[0]})</p>
                      <p className="text-slate-500 text-xs">ผู้รับเงิน / ผู้ออกเอกสาร</p>
                      <p className="text-slate-400 text-[11px] mt-0.5">วันที่: {issueDate}</p>
                   </div>
                </div>

              </div>
            </div>
          </div>

        </div>

      </div>

      {/* ================= SELLER / ISSUER PROFILE MODAL ================= */}
      {isSellerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                  <Settings2 size={18} />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    ปรับแก้ไขข้อมูลของเรา (ผู้ออกเอกสาร)
                  </h3>
                  <p className="text-xs text-slate-500">ข้อมูลนี้จะแสดงที่หัวกระดาษของใบเสนอราคา ใบแจ้งหนี้ และใบเสร็จ</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSellerModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveSeller} className="p-5 space-y-4">
              
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  ชื่อของคุณ / ผู้รับเงิน <span className="text-rose-500">*</span>
                </label>
                <input
                  required
                  type="text"
                  value={editingSeller.name}
                  onChange={(e) => setEditingSeller({ ...editingSeller, name: e.target.value })}
                  placeholder="เช่น นายพฤทธิพงศ์ รักษ์สิริวิวัฒน์"
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  ชื่อร้านค้า / แบรนด์ หรือ บริษัท
                </label>
                <input
                  type="text"
                  value={editingSeller.company_name}
                  onChange={(e) => setEditingSeller({ ...editingSeller, company_name: e.target.value })}
                  placeholder="เช่น NFC Creative"
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  ที่อยู่ผู้ออกเอกสาร
                </label>
                <textarea
                  rows={2}
                  value={editingSeller.address}
                  onChange={(e) => setEditingSeller({ ...editingSeller, address: e.target.value })}
                  placeholder="ระบุที่อยู่ เลขที่ ถนน ตำบล อำเภอ จังหวัด รหัสไปรษณีย์"
                  className="w-full p-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    เบอร์โทรศัพท์
                  </label>
                  <div className="relative">
                    <Phone className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
                    <input
                      type="text"
                      value={editingSeller.phone}
                      onChange={(e) => setEditingSeller({ ...editingSeller, phone: e.target.value })}
                      placeholder="063-245-1280"
                      className="w-full pl-8 p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    อีเมล
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
                    <input
                      type="email"
                      value={editingSeller.email}
                      onChange={(e) => setEditingSeller({ ...editingSeller, email: e.target.value })}
                      placeholder="phueti.rak2002@gmail.com"
                      className="w-full pl-8 p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Line ID
                  </label>
                  <input
                    type="text"
                    value={editingSeller.lineId}
                    onChange={(e) => setEditingSeller({ ...editingSeller, lineId: e.target.value })}
                    placeholder="เช่น @nfcreative"
                    className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    เลขประจำตัวผู้เสียภาษี
                  </label>
                  <div className="relative">
                    <Hash className="absolute left-2.5 top-2.5 text-slate-400" size={13} />
                    <input
                      type="text"
                      value={editingSeller.taxId}
                      onChange={(e) => setEditingSeller({ ...editingSeller, taxId: e.target.value })}
                      placeholder="13 หลัก (ถ้ามี)"
                      className="w-full pl-8 p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsSellerModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSavingSeller}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition shadow-xs active:scale-98 flex items-center gap-1.5"
                >
                  <Save size={14} />
                  <span>{isSavingSeller ? 'กำลังบันทึก...' : 'บันทึกข้อมูลของเรา'}</span>
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* ================= CONFIRMATION MODAL ================= */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 animate-in zoom-in-95 duration-150">
            
            {/* Header */}
            <div className={`p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between ${
              confirmActionType === 'delete' 
                ? 'bg-rose-50/70 dark:bg-rose-950/30' 
                : confirmActionType === 'update'
                  ? 'bg-amber-50/70 dark:bg-amber-950/30'
                  : 'bg-blue-50/70 dark:bg-blue-950/30'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-xs ${
                  confirmActionType === 'delete'
                    ? 'bg-rose-100 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400'
                    : confirmActionType === 'update'
                      ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/50 dark:text-amber-400'
                      : 'bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-400'
                }`}>
                  {confirmActionType === 'delete' ? (
                    <AlertTriangle size={20} />
                  ) : confirmActionType === 'update' ? (
                    <Edit3 size={20} />
                  ) : (
                    <CheckCircle2 size={20} />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">
                    {confirmActionType === 'delete' 
                      ? 'ยืนยันการลบเอกสาร' 
                      : confirmActionType === 'update'
                        ? 'ยืนยันการบันทึกการแก้ไข'
                        : 'ยืนยันการบันทึกเอกสาร'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {confirmActionType === 'delete'
                      ? 'ข้อมูลจะถูกลบออกจากฐานข้อมูลอย่างถาวร'
                      : confirmActionType === 'update'
                        ? 'ข้อมูลและรายการสินค้าเดิมจะถูกอัปเดตแทนที่'
                        : 'บันทึกข้อมูลลงฐานข้อมูลและสั่งพิมพ์ PDF'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body Summary Card */}
            <div className="p-5 space-y-4">
              
              {confirmActionType === 'delete' ? (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle size={14} className="text-rose-600 shrink-0" />
                    <span>คำเตือน: การลบนี้ไม่สามารถย้อนกลับได้</span>
                  </div>
                  <p className="text-[11px] text-rose-700 dark:text-rose-400 leading-relaxed">
                    คุณแน่ใจหรือไม่ว่าต้องการลบเอกสารนี้? รายการสินค้าและยอดเงินทั้งหมดจะถูกลบออกจาก Database อย่างถาวร
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  โปรดตรวจสอบรายละเอียดเอกสารก่อนกดยืนยันการดำเนินการ:
                </p>
              )}

              {/* Details table / summary */}
              <div className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-2.5 text-xs">
                <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-400">เลขที่เอกสาร:</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">{docNumber}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-400">ประเภทเอกสาร:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {docType === 'quotation' ? 'ใบเสนอราคา (Quotation)' : docType === 'invoice' ? 'ใบแจ้งหนี้ (Invoice)' : 'ใบเสร็จรับเงิน (Receipt)'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-400">ชื่อลูกค้า:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate max-w-[200px] text-right">{client.name || '-'}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-slate-200/60 dark:border-slate-700/60">
                  <span className="text-slate-400">จำนวนรายการงาน:</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">{items.length} รายการ</span>
                </div>
                <div className="flex justify-between items-center pt-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">ยอดรวมสุทธิ:</span>
                  <span className="font-bold text-base text-blue-600 dark:text-blue-400">฿{netAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</span>
                </div>
              </div>

              {/* Footer Action Buttons */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsConfirmModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleExecuteConfirm}
                  className={`px-5 py-2.5 text-xs font-bold text-white rounded-xl transition shadow-md flex items-center gap-2 active:scale-98 ${
                    confirmActionType === 'delete'
                      ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
                      : confirmActionType === 'update'
                        ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                        : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20'
                  }`}
                >
                  {isSaving ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>กำลังดำเนินการ...</span>
                    </>
                  ) : confirmActionType === 'delete' ? (
                    <>
                      <Trash2 size={14} />
                      <span>ยืนยันการลบเอกสาร</span>
                    </>
                  ) : confirmActionType === 'update' ? (
                    <>
                      <Save size={14} />
                      <span>ยืนยันบันทึกการแก้ไข</span>
                    </>
                  ) : (
                    <>
                      <Save size={14} />
                      <span>ยืนยันบันทึกข้อมูล</span>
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

export default function CreateDocument() {
  return (
    <Suspense fallback={<div className="p-10 text-center text-slate-400">กำลังโหลดข้อมูล...</div>}>
      <CreateDocumentContent />
    </Suspense>
  );
}