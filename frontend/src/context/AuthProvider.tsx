"use client";
import React, { createContext, useState, useEffect, ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import api from '@/utils/api';
import { User, AuthState } from '@/types/auth';

interface AuthContextType extends AuthState {
  login: (user: User) => void; // ไม่ต้องรับ Token แล้ว
  logout: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [state, setState] = useState<AuthState>({
    user: null,
    token: null, // จริงๆ ไม่ต้องใช้ Token ใน State แล้ว แต่คงไว้กัน Error
    isAuthenticated: false,
    isLoading: true,
  });
  const router = useRouter();

  // 1. เช็คสถานะ Login เมื่อโหลดหน้าเว็บ (โดยการยิง API ไปถาม Backend)
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const res = await api.get('/users/me'); // Endpoint นี้ต้องใช้ Cookie
        setState({
          user: res.data,
          token: "http-only",
          isAuthenticated: true,
          isLoading: false,
        });
      } catch (error) {
        setState(prev => ({ ...prev, user: null, isAuthenticated: false, isLoading: false }));
      }
    };
    checkAuth();
  }, []);

  // 2. ฟังก์ชัน Login (แค่ Update State, Cookie ถูก Set โดย Browser อัตโนมัติจาก API Response)
  const login = (user: User) => {
    setState({
      token: "http-only",
      user,
      isAuthenticated: true,
      isLoading: false,
    });
    router.push('/dashboard');
  };

  // 3. ฟังก์ชัน Logout (ยิง API ไปล้าง Cookie)
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (err) {
      console.error("Logout failed", err);
    }
    
    setState({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: false,
    });
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ ...state, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};