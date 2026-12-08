@echo off
chcp 65001 > nul
setlocal enabledelayedexpansion

title Freelance Flow - สำรองข้อมูล Database

echo ============================================================
echo   Freelance Flow - เครื่องมือสำรองข้อมูล Database
echo ============================================================
echo.

cd /d "%~dp0"

:: 1. ตรวจสอบว่ามี Python หรือไม่ ถ้ามีให้รันผ่าน Python script
where python >nul 2>nul
if %errorlevel% equ 0 (
    echo [*] พบ Python ในระบบ กำลังรัน backup_database.py...
    python backup_database.py
    goto END
)

:: 2. Fallback: กรณีเครื่องไม่มี Python ใน PATH ให้รันผ่าน Docker โดยตรง
echo [*] กำลังสำรองข้อมูลผ่าน Docker โดยตรง...

:: ตรวจสอบโฟลเดอร์ backups
if not exist "backups" mkdir "backups"

:: ดึงวันที่และเวลา
for /f "tokens=2 delims==" %%I in ('wmic os get localdatetime /value') do set datetime=%%I
set YYYY=%datetime:~0,4%
set MM=%datetime:~4,2%
set DD=%datetime:~6,2%
set HH=%datetime:~8,2%
set MIN=%datetime:~10,2%
set SS=%datetime:~12,2%
set TIMESTAMP=%YYYY%-%MM%-%DD%_%HH%-%MIN%-%SS%

set BACKUP_FILE=backups\backup_freelance_db_%TIMESTAMP%.sql
set LATEST_FILE=backups\latest_backup.sql

:: รัน pg_dump จาก Docker container
docker exec -i freelance_tools-db-1 pg_dump -U postgres freelance_db > "%BACKUP_FILE%"
if %errorlevel% neq 0 (
    echo.
    echo [X] เกิดข้อผิดพลาดในการสำรองข้อมูล กรุณาตรวจสอบว่า Docker container 'freelance_tools-db-1' กำลังทำงานอยู่หรือไม่
    goto END
)

copy /y "%BACKUP_FILE%" "%LATEST_FILE%" > nul

echo.
echo [+] สำรองข้อมูลสำเร็จเรียบร้อยแล้ว!
echo     - ไฟล์สำรอง: %BACKUP_FILE%
echo     - ไฟล์ล่าสุด: %LATEST_FILE%
echo.

:END
echo ============================================================
echo.
pause
