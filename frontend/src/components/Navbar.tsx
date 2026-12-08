"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { LayoutDashboard, FilePlus2, ReceiptText, CalendarDays, LogOut, Sparkles } from "lucide-react";

export default function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const isAuthPage = pathname === "/login" || pathname === "/register";

  const navItems = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "ปฏิทินงาน", href: "/calendar", icon: CalendarDays },
    { label: "สร้างเอกสาร", href: "/dashboard/create", icon: FilePlus2 },
    { label: "การเงิน & ภาษี", href: "/finance/record", icon: ReceiptText },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          
          {/* Logo & Brand */}
          <div className="flex items-center gap-8">
            <Link href="/dashboard" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center font-bold text-base shadow-sm group-hover:scale-105 transition-transform">
                <Sparkles size={18} className="text-blue-400 dark:text-blue-600" />
              </div>
              <div>
                <span className="font-semibold text-base tracking-tight text-slate-900 dark:text-white">
                  Freelance<span className="text-blue-600 font-bold">Tools</span>
                </span>
                <span className="block text-[10px] tracking-wider font-medium text-slate-400 uppercase">
                  NFC Creative
                </span>
              </div>
            </Link>

            {/* Desktop Navigation */}
            {!isAuthPage && (
              <nav className="hidden md:flex items-center gap-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-all ${
                        isActive
                          ? "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white shadow-xs font-semibold"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      }`}
                    >
                      <Icon size={16} className={isActive ? "text-blue-600 dark:text-blue-400" : "text-slate-400"} />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>

          {/* Right Action / User Profile */}
          {!isAuthPage && (
            <div className="flex items-center gap-3">
              {user && (
                <div className="hidden sm:flex items-center gap-2 px-3 py-1 bg-slate-50 dark:bg-slate-800/50 rounded-full border border-slate-200/60 dark:border-slate-700/60 text-xs">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    {user.full_name || user.email}
                  </span>
                </div>
              )}
              {user && (
                <button
                  onClick={logout}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-all border border-transparent hover:border-rose-100"
                  title="ออกจากระบบ"
                >
                  <LogOut size={14} />
                  <span className="hidden sm:inline">ออกจากระบบ</span>
                </button>
              )}
            </div>
          )}

        </div>
      </div>

      {/* Mobile Nav Bar */}
      {!isAuthPage && (
        <div className="md:hidden flex border-t border-slate-100 dark:border-slate-800 px-3 py-1.5 bg-slate-50/50 dark:bg-slate-900/50 justify-around">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1 py-1 px-3 text-[11px] font-medium rounded-lg ${
                  isActive
                    ? "text-blue-600 dark:text-blue-400 font-bold"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
