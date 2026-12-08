#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Database Restore Script for Freelance Flow (PostgreSQL 17 on Docker)
Restores database from an SQL dump file in the 'backups' directory.
"""

import os
import sys
import glob
import subprocess

PROJECT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKUP_DIR = os.path.join(PROJECT_DIR, "backups")
CONTAINER_NAME = "freelance_tools-db-1"
DB_NAME = "freelance_db"
DB_USER = "postgres"

def run_restore():
    print("=" * 60)
    print("  Freelance Flow - Database Restore Tool")
    print("=" * 60)

    if not os.path.exists(BACKUP_DIR):
        print(f"[!] No backup directory found at: {BACKUP_DIR}")
        sys.exit(1)

    sql_files = glob.glob(os.path.join(BACKUP_DIR, "*.sql"))
    if not sql_files:
        print(f"[!] No .sql backup files found in: {BACKUP_DIR}")
        sys.exit(1)

    # Sort files: latest_backup first, then by modified time descending
    def sort_key(f):
        base = os.path.basename(f)
        if base == "latest_backup.sql":
            return (1, os.path.getmtime(f))
        return (0, os.path.getmtime(f))

    sql_files.sort(key=sort_key, reverse=True)

    print("\nรายการไฟล์สำรองข้อมูลที่พบ:")
    for idx, f in enumerate(sql_files, 1):
        fname = os.path.basename(f)
        fsize_kb = os.path.getsize(f) / 1024
        print(f"  [{idx}] {fname:<45} ({fsize_kb:.1f} KB)")

    print("\nกด Enter เพื่อเลือก [1] หรือพิมพ์หมายเลขไฟล์ที่ต้องการกู้คืน (พิมพ์ q เพื่อยกเลิก):")
    choice = input("เลือก: ").strip()

    if choice.lower() == 'q':
        print("[*] ยกเลิกการกู้คืน")
        return

    selected_index = 0
    if choice != "":
        try:
            selected_index = int(choice) - 1
            if selected_index < 0 or selected_index >= len(sql_files):
                print("[!] หมายเลขไม่ถูกต้อง")
                return
        except ValueError:
            print("[!] กรุณากรอกหมายเลขที่ถูกต้อง")
            return

    selected_file = sql_files[selected_index]
    print(f"\n[!] คำเตือน: ข้อมูลปัจจุบันใน Database '{DB_NAME}' จะถูกเขียนทับด้วยข้อมูลจาก:")
    print(f"    -> {os.path.basename(selected_file)}")
    confirm = input("ต้องการดำเนินการต่อหรือไม่? (พิมพ์ 'yes' หรือ 'y' เพื่อยืนยัน): ").strip().lower()

    if confirm not in ['y', 'yes']:
        print("[*] ยกเลิกการกู้คืน")
        return

    print("\n[*] กำลังกู้คืนข้อมูลเข้าสู่ Database...")

    cmd = [
        "docker", "exec", "-i", CONTAINER_NAME,
        "psql", "-U", DB_USER, "-d", DB_NAME
    ]

    try:
        with open(selected_file, "rb") as f:
            proc = subprocess.run(cmd, stdin=f, capture_output=True, text=True, check=True)

        print("\n[+] กู้คืนข้อมูลสำเร็จเรียบร้อยแล้ว!")
        print("=" * 60)

    except subprocess.CalledProcessError as e:
        print(f"[!] เกิดข้อผิดพลาดในการกู้คืน: {e.stderr}")
    except Exception as e:
        print(f"[!] เกิดข้อผิดพลาด: {e}")

if __name__ == "__main__":
    run_restore()
