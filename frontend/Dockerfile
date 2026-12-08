# ใช้ Node.js 22 (LTS) บน Alpine เพื่อรองรับ Next.js 16
FROM node:22-alpine

# กำหนดโฟลเดอร์ทำงาน
WORKDIR /app

# คัดลอกไฟล์ package.json และ package-lock.json ก่อน
COPY package*.json ./

# ติดตั้ง dependencies
RUN npm install

# คัดลอกโค้ดทั้งหมด
COPY . .

# เปิด Port 3000
EXPOSE 3000

# คำสั่งรัน
CMD ["npm", "run", "dev"]