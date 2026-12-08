#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Database Backup Script for Freelance Flow (PostgreSQL 17 on Docker)
Generates timestamped SQL dump files into the 'backups' directory.
"""

import os
import sys
import subprocess
from datetime import datetime

# Path setup
PROJECT_DIR = os.path.dirname(os.path.abspath(__file__))
BACKUP_DIR = os.path.join(PROJECT_DIR, "backups")
CONTAINER_NAME = "freelance_tools-db-1"
DB_NAME = "freelance_db"
DB_USER = "postgres"

def ensure_backup_dir():
    if not os.path.exists(BACKUP_DIR):
        os.makedirs(BACKUP_DIR, exist_ok=True)
        print(f"[*] Created backup directory: {BACKUP_DIR}")

def check_container_running(container_name: str) -> bool:
    try:
        res = subprocess.run(
            ["docker", "ps", "--filter", f"name={container_name}", "--format", "{{.Names}}"],
            capture_output=True,
            text=True,
            check=True
        )
        return container_name in res.stdout.strip().splitlines()
    except Exception as e:
        print(f"[!] Docker check failed: {e}")
        return False

def run_backup():
    ensure_backup_dir()

    print("=" * 60)
    print("  Freelance Flow - Database Backup Tool")
    print("=" * 60)

    # 1. Check if DB container is running
    print(f"[*] Checking database container: '{CONTAINER_NAME}'...")
    if not check_container_running(CONTAINER_NAME):
        print(f"[!] Error: Container '{CONTAINER_NAME}' is not running.")
        print("[!] Please start the system with: docker compose up -d")
        sys.exit(1)

    # 2. Prepare file names
    timestamp = datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
    backup_filename = f"backup_{DB_NAME}_{timestamp}.sql"
    backup_filepath = os.path.join(BACKUP_DIR, backup_filename)
    latest_filepath = os.path.join(BACKUP_DIR, "latest_backup.sql")

    print(f"[*] Dumping database '{DB_NAME}'...")

    # 3. Execute pg_dump via docker exec
    cmd = [
        "docker", "exec", "-i", CONTAINER_NAME,
        "pg_dump", "-U", DB_USER, DB_NAME
    ]

    try:
        with open(backup_filepath, "wb") as f:
            proc = subprocess.run(cmd, stdout=f, stderr=subprocess.PIPE, check=True)
            
        file_size_bytes = os.path.getsize(backup_filepath)
        file_size_kb = file_size_bytes / 1024

        if file_size_bytes == 0:
            print("[!] Warning: Backup file is empty. Something went wrong.")
            sys.exit(1)

        # Copy to latest_backup.sql
        try:
            with open(backup_filepath, "rb") as src, open(latest_filepath, "wb") as dst:
                dst.write(src.read())
        except Exception as copy_err:
            print(f"[-] Could not update latest_backup.sql: {copy_err}")

        print("\n[+] Database Backup Completed Successfully!")
        print(f"    - File: {backup_filepath}")
        print(f"    - Size: {file_size_kb:.2f} KB ({file_size_bytes:,} bytes)")
        print(f"    - Latest Symlink/Copy: {latest_filepath}")
        print("=" * 60)

    except subprocess.CalledProcessError as e:
        err_msg = e.stderr.decode("utf-8", errors="ignore") if e.stderr else str(e)
        print(f"[!] pg_dump failed: {err_msg}")
        if os.path.exists(backup_filepath):
            os.remove(backup_filepath)
        sys.exit(1)
    except Exception as e:
        print(f"[!] Unexpected error during backup: {e}")
        if os.path.exists(backup_filepath):
            os.remove(backup_filepath)
        sys.exit(1)

if __name__ == "__main__":
    run_backup()
