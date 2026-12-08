/** @type {import('next').NextConfig} */
const nextConfig = {
  /* แก้ Warning: Cross origin request detected */
  experimental: {
    allowedDevOrigins: [
      'localhost:3000', 
      '127.0.0.1:3000'
    ],
  },
  
  /* หากต้องการจัดการเรื่อง Proxy (ทางผ่าน API) ให้มาใส่ตรงนี้แทน middleware.ts */
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:8000/:path*', // ชี้ไปที่ Backend ของคุณ
      },
    ];
  },
};

module.exports = nextConfig;