"use client";
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '@/utils/api';

export default function RegisterPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({ email: '', password: '', full_name: '' });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      // เรียก API ไปยัง backend/app/api/endpoints/users.py
      await api.post('/users/', formData);
      alert('สมัครสมาชิกสำเร็จ! กรุณาเข้าสู่ระบบ');
      router.push('/login');
    } catch (err) {
      alert('เกิดข้อผิดพลาด หรืออีเมลนี้ถูกใช้แล้ว');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 dark:bg-slate-900 px-4">
      <div className="w-full max-w-md space-y-8 bg-white dark:bg-slate-800 p-8 rounded-2xl shadow-lg border border-gray-100 dark:border-slate-700">
        <h2 className="text-3xl font-bold text-center">สมัครสมาชิก</h2>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <input 
            required type="text" placeholder="ชื่อ-นามสกุล" 
            className="w-full p-3 border rounded dark:bg-slate-900 dark:border-slate-700"
            value={formData.full_name} onChange={e => setFormData({...formData, full_name: e.target.value})}
          />
          <input 
            required type="email" placeholder="อีเมล" 
            className="w-full p-3 border rounded dark:bg-slate-900 dark:border-slate-700"
            value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})}
          />
          <input 
            required type="password" placeholder="รหัสผ่าน" 
            className="w-full p-3 border rounded dark:bg-slate-900 dark:border-slate-700"
            value={formData.password} onChange={e => setFormData({...formData, password: e.target.value})}
          />
          <button type="submit" className="w-full bg-primary text-white p-3 rounded font-bold">ยืนยันการสมัคร</button>
        </form>
        <div className="text-center text-sm">
          <Link href="/login" className="text-primary">กลับไปหน้าเข้าสู่ระบบ</Link>
        </div>
      </div>
    </div>
  );
}