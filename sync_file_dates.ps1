# Freelance Flow - One-Click File Metadata & Windows Timestamp Sync
# Syncs RECP (*.pdf) and SLIP (*.jpg) in docs/ + copies & syncs SLIP in docs/Summary/<BE>/Slip/
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$DocsDir = Join-Path $ProjectDir "docs"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Freelance Flow - Sync File Dates & Metadata (RECP + SLIP)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "[*] Calling Backend API to update PDF/EXIF metadata & copy missing slips..."

try {
    $webRes = Invoke-WebRequest -Uri "http://localhost:8000/finance/sync-file-dates" -Method Post -UseBasicParsing
    $jsonText = [System.Text.Encoding]::UTF8.GetString($webRes.RawContentStream.ToArray())
    $res = $jsonText | ConvertFrom-Json
} catch {
    Write-Host "[!] Cannot reach Backend API at http://localhost:8000" -ForegroundColor Red
    Write-Host "    Please make sure Docker containers are running (docker compose up -d)." -ForegroundColor Yellow
    exit 1
}

Write-Host "[+] $($res.message)" -ForegroundColor Green
Write-Host ""
Write-Host "[*] Updating Windows File Properties (Date Created & Date Modified)..."

$winCount = 0
foreach ($item in $res.updated_files) {
    $relPath = $item.relative_path -replace "/", "\"
    $fullPath = Join-Path $DocsDir $relPath
    if (Test-Path -LiteralPath $fullPath) {
        $dt = [DateTime]::ParseExact($item.timestamp, "yyyy-MM-dd HH:mm:ss", $null)
        $fileObj = Get-Item -LiteralPath $fullPath
        $fileObj.CreationTime = $dt
        $fileObj.LastWriteTime = $dt
        $winCount++
        Write-Host ("    [OK] {0,-12} {1,-55} -> {2}" -f $item.type, $relPath, $item.timestamp)
    } else {
        Write-Host ("    [!] File not found on host: {0}" -f $fullPath) -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Green
Write-Host " [+] Done! Synced $winCount files (Date Created, Date Modified, PDF/EXIF Metadata)." -ForegroundColor Green
if ($res.copied_slips_count -gt 0) {
    Write-Host " [+] Newly copied into Summary/Slip: $($res.copied_slips -join ', ')" -ForegroundColor Green
}
Write-Host "============================================================" -ForegroundColor Green
