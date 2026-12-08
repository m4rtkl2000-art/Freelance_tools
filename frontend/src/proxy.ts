import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) { // เปลี่ยนชื่อ function เป็น proxy (หรือจะใช้ default export ก็ได้)
  const token = request.cookies.get('access_token')?.value;
  const { pathname } = request.nextUrl;

  // Logic การ Redirect ยังเหมือนเดิม
  if (token && (pathname === '/login' || pathname === '/register' || pathname === '/')) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  if (!token && pathname !== '/login' && pathname !== '/register') {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  return NextResponse.next();
}

// matcher ยังคงต้องมีเพื่อบอกว่าให้ไฟล์นี้ทำงานกับหน้าไหนบ้าง
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};