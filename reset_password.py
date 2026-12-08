import sys
import os
import subprocess

def main():
    print("============================================================")
    print("  Freelance Flow - Reset Password Tool")
    print("============================================================")
    print()

    # Get Email
    try:
        email = input("Enter email [Default: starmartmmth@hotmail.com]: ").strip()
    except EOFError:
        email = ""
    if not email:
        email = "starmartmmth@hotmail.com"

    # Get New Password
    try:
        new_pass = input("Enter new password [Default: 12345678]: ").strip()
    except EOFError:
        new_pass = ""
    if not new_pass:
        new_pass = "12345678"

    print(f"\n[*] Generating Bcrypt Hash for password...")

    # Generate Bcrypt hash using project backend
    project_dir = os.path.dirname(os.path.abspath(__file__))
    backend_dir = os.path.join(project_dir, 'backend')
    sys.path.append(backend_dir)

    try:
        from app.core.security import get_password_hash
        hashed_password = get_password_hash(new_pass)
    except Exception as e:
        print(f"[!] Error hashing password: {e}")
        input("\nPress Enter to exit...")
        return

    print(f"[*] Updating database for '{email}' via Docker...")

    # Execute SQL update inside docker container
    sql = f"UPDATE users SET hashed_password = '{hashed_password}' WHERE email = '{email}';"
    cmd = [
        "docker", "exec", "-i", "freelance_tools-db-1",
        "psql", "-U", "postgres", "-d", "freelance_db", "-c", sql
    ]

    try:
        res = subprocess.run(cmd, capture_output=True, text=True, check=True)
        print("\n============================================================")
        print(" [+] Password Reset Successfully!")
        print(f"     Account:  {email}")
        print(f"     Password: {new_pass}")
        print("============================================================")
    except subprocess.CalledProcessError as e:
        print("\n[!] Failed to update database.")
        print(f"    Error: {e.stderr.strip() if e.stderr else e}")
        print("[*] Please ensure Docker Desktop and 'freelance_tools-db-1' are running.")
    except Exception as e:
        print(f"\n[!] Unexpected error: {e}")

    print()
    input("Press Enter to finish...")

if __name__ == "__main__":
    main()
