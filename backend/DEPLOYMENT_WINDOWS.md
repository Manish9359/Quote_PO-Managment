# Windows LAN Deployment & Operations Guide

## 1. Prerequisites on Windows Host

1. **Python 3.12+**:
   - Installed with "Add Python to PATH" checked.
2. **PostgreSQL 15+**:
   - Running locally or on the internal company database server.
   - Example database creation:
     ```sql
     CREATE DATABASE qin_production;
     CREATE USER qin_user WITH ENCRYPTED PASSWORD 'StrongSecurePassword123!';
     GRANT ALL PRIVILEGES ON DATABASE qin_production TO qin_user;
     ```
3. **Tesseract OCR (Windows)**:
   - Download the official Windows installer: [UB-Mannheim Tesseract OCR](https://github.com/UB-Mannheim/tesseract/wiki)
   - Install to standard directory: `C:\Program Files\Tesseract-OCR\`
   - Verify:
     ```cmd
     "C:\Program Files\Tesseract-OCR\tesseract.exe" --version
     ```

---

## 2. Windows LAN Firewall Rule

To allow client computers on the company LAN (e.g. `192.168.1.x`) to access the backend API on port `3010`, open an elevated PowerShell/Command Prompt:

```cmd
netsh advfirewall firewall add rule name="QIN Backend Port 3010" dir=in action=allow protocol=TCP localport=3010
```

---

## 3. Database Migration & Alembic Upgrades

To initialize or apply database schema revisions:

```cmd
cd d:\Quote\backend
python -m alembic upgrade head
```

To migrate existing JSON quotation data idempotently:

```cmd
python scripts/migrate_json_to_db.py
```

---

## 4. Running as a Windows Background Service (NSSM)

To ensure the backend starts automatically on Windows reboot without requiring an interactive user login:

1. Download **NSSM** (Non-Sucking Service Manager) from `https://nssm.cc/download`.
2. Extract `nssm.exe` to `C:\Windows\System32\`.
3. Open an Administrator Command Prompt and install the service:
   ```cmd
   nssm install QIN_Backend "C:\Users\JNKC-Assets\AppData\Local\Programs\Python\Python313\python.exe" "-m uvicorn app.main:app --host 0.0.0.0 --port 3010 --workers 4"
   nssm set QIN_Backend AppDirectory "D:\Quote\backend"
   nssm set QIN_Backend Description "Quotation Intelligence System (QIN) Backend Service"
   nssm set QIN_Backend Start SERVICE_AUTO_START
   nssm start QIN_Backend
   ```
4. Check service status:
   ```cmd
   nssm status QIN_Backend
   ```

---

## 5. Automated Daily Database Backup Routine

Create `scripts/backup_database.bat`:

```cmd
@echo off
set BACKUP_DIR=D:\Quote\backend\storage\backups
if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"
set TIMESTAMP=%date:~10,4%%date:~4,2%%date:~7,2%_%time:~0,2%%time:~3,2%%time:~6,2%
set TIMESTAMP=%TIMESTAMP: =0%

echo Creating backup: qin_backup_%TIMESTAMP%.sql
"C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" -U qin_user -h localhost -d qin_production > "%BACKUP_DIR%\qin_backup_%TIMESTAMP%.sql"

:: Retain last 30 days of backups
forfiles /p "%BACKUP_DIR%" /s /m *.sql /d -30 /c "cmd /c del @path"
```

Schedule in Windows Task Scheduler:
```cmd
schtasks /create /tn "QIN_Daily_Database_Backup" /tr "D:\Quote\backend\scripts\backup_database.bat" /sc daily /st 02:00 /ru SYSTEM
```

---

## 6. Health & Diagnostics

Access the health check endpoint from any browser on the LAN:
- `http://<HOST_IP>:3010/api/v1/health`
Response:
```json
{
  "status": "healthy",
  "app_name": "Quotation Intelligence System",
  "environment": "development",
  "database": "healthy",
  "storage": "accessible",
  "ocr_enabled": true
}
```
