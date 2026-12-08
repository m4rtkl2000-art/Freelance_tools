import { Inter, Sarabun } from "next/font/google"; // 1. import Sarabun
import "./globals.css";
import { AuthProvider } from "@/context/AuthProvider";

const inter = Inter({ subsets: ["latin"], variable: '--font-inter' });

// 2. ตั้งค่า Sarabun (รองรับภาษาไทย)
const sarabun = Sarabun({
  weight: ['400', '500', '600', '700'],
  subsets: ['thai', 'latin'],
  variable: '--font-sarabun',
  display: 'swap',
});

import Navbar from "@/components/Navbar";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      {/* 3. เพิ่ม variable class */}
      <body className={`${inter.variable} ${sarabun.variable} font-sans antialiased text-slate-800 dark:text-slate-100 bg-slate-50/70 dark:bg-slate-950`}>
        <AuthProvider>
          <div className="min-h-screen flex flex-col font-inter">
            <Navbar />
            <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
              {children}
            </main>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}