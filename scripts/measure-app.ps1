# เปิดโปรแกรมตัวจริง (target\release\medikammer.exe) พร้อมพอร์ตดีบัก 9222 สำหรับจับเวลา scripts/measure-menu.mjs (BUGS ข้อ 693.1)
# สร้างตัวจริงก่อนด้วย  node scripts/heavy-guard.mjs --full -- npm run tauri build -- --no-bundle
# รันจากหน้าต่างคำสั่งของ Windows หรือแผงเทอร์มินัล จะได้ข้อมูลจริง · รันจากเชลล์ของโปรแกรม Claude ได้ข้อมูลสำเนา
$exe = Join-Path (Split-Path -Parent $PSScriptRoot) 'src-tauri\target\release\medikammer.exe'
if (-not (Test-Path $exe)) { Write-Host 'ยังไม่ได้สร้างโปรแกรมตัวจริง'; exit 1 }
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9222 --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding'
try { & $exe | Out-Null } finally { Remove-Item Env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS -ErrorAction SilentlyContinue }
