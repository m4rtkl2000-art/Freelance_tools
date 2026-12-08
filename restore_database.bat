@echo off
chcp 65001 > nul

title Freelance Flow - กู้คืนข้อมูล Database

cd /d "%~dp0"

where python >nul 2>nul
if %errorlevel% equ 0 (
    python restore_database.py
) else (
    echo [*] กรุณาติดตั้ง Python เพื่อใช้งานเมนูกู้คืนข้อมูลอัตโนมัติ
    echo หรือใช้คำสั่ง: docker exec -i freelance_tools-db-1 psql -U postgres -d freelance_db ^< backups\latest_backup.sql
)

echo.
pause
