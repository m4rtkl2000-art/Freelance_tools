import axios from 'axios';

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // ถ้าเจอ Error 401 (Unauthorized) หรือ 403 (Forbidden)
    if (error.response && (error.response.status === 401 || error.response.status === 403)) {
      if (typeof window !== 'undefined') {
        
        // --- ส่วนที่แก้ไข: เช็คก่อนว่าอยู่หน้า Login/Register หรือยัง ---
        const currentPath = window.location.pathname;
        if (currentPath !== '/login' && currentPath !== '/register') {
           // ถ้ายังไม่อยู่หน้า Login ค่อยดีดไป
           window.location.href = '/login';
        }
        // -------------------------------------------------------
        
      }
    }
    return Promise.reject(error);
  }
);

export default api;