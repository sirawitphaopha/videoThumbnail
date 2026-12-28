# แตกเครื่องมือจาก vendor ลง src-tauri\tools
# เช็ก SHA-256 ของไฟล์บีบอัดกับค่าที่จดไว้ใน vendor\README.md ก่อนแตกทุกครั้ง ค่าไม่ตรง = หยุด ไม่แตก
# ใช้ tar ของ Windows (System32) เพราะอ่าน .7z ได้ · tar ของ Git Bash อ่านไม่ได้
# รันซ้ำได้ ทับของเดิมใน src-tauri\tools

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tar  = Join-Path $env:WINDIR 'System32\tar.exe'

$mkv = @{ path = 'vendor\mkvtoolnix\mkvtoolnix-64-bit-103.0.7z';        sha = '01d76dbfdbd5615d9e02f69b0710d1429a902d47a98c8eee33bd884c4fcb3cbf' }
# FFmpeg 9.1 ชุด full ของ gyan.dev ออก 20 พ.ย. 2569 · อัปเดตจาก 9.0.2 พี่กันสั่ง 24 พ.ย. 2569 "อัปเดต เเละแก้ 156 เลย" (BUGS ข้อ 158) · ค่า SHA-256 ตรงกับที่ GitHub ของผู้ทำ (GyanD/codexffmpeg) ให้มา
$ff  = @{ path = 'vendor\ffmpeg\ffmpeg-9.1-full_build.7z';              sha = '1a86f2c8b51b4990ae9a0b0f8bd4f345f5c79389d293ac3fda128a58ec507b16' }
# ไฟล์น้ำหนักของ nnedi3 รุ่น 12 · ตัวกรอง nnedi ใน ffmpeg ไม่ได้รวมมา คู่มือ ffmpeg ชี้ให้โหลดจากที่เก็บนี้ (BUGS ข้อ 1074) · ที่เก็บปิดแล้ว ไฟล์ไม่เปลี่ยนอีก
$nn  = @{ path = 'vendor\nnedi3\nnedi3_weights.bin';                  sha = '27f382430435bb7613deb1c52f3c79c300c9869812cfe29079432a9c82251d42' }
$mi  = @{ path = 'vendor\mediainfo\MediaInfo_CLI_26.12_Windows_x64.zip'; sha = 'a293fb47f22d1bdb9226ac13217f7862358951fed6da088ce68898e864270f17' }
# ตัวแปลงเสียงของหน้าเสียงและซับกับหน้ากราฟเสียง (พี่กันอนุญาตโหลด 7 พ.ย. 2569 "โหลดเลย / และ mp3 เอาล่าสุด ล่าสุดทุกตัว")
$fl  = @{ path = 'vendor\flac\flac-1.5.0-win.zip';                      sha = '53f1500f0d6e7c61379d7fee50d4a9f7f504c650009506d9ba015530d76c0dde' }
$op  = @{ path = 'vendor\opus-tools\opus-tools-0.2-52-g5f894e9(using libopus 1.6.1-11-g788cc89)-x64.zip'; sha = 'e6ed867d539f609da32f4780af70fffe2ed75a2a7a9751d42537341ca7995a09' }
$lm  = @{ path = 'vendor\lame\lame-4.1-x64.zip';                        sha = '4886be3ead4f5532d7dfaf221ef25c21056957a73750a782f88bece776bcff19' }
$wv  = @{ path = 'vendor\wavpack\wavpack-5.9.0-x64.zip';                sha = 'ad5e94bcde6f4edfc859210d98f144f225805a391c633c68f6dbb15a9e52570e' }
# Monkey's Audio 13.73 · ตัวติดตั้งให้ MACDll64.dll รุ่นจริง
# MACDll64.dll ในชุด SDK 13.45 และ 13.46 เป็นไฟล์เก่ารุ่น 12.36 ที่ผู้ทำไม่ได้สร้างใหม่ (vendor\README.md) จึงถอดจากตัวติดตั้งตลอด
# พี่กันอนุญาตโหลดตัวติดตั้ง 8 พ.ย. 2569 "จัดเลย / ลิง เอาไงงง ไปหามา" · อัปเดตเป็น 13.50 พี่กันสั่ง 24 พ.ย. 2569 "อัปเดต เเละแก้ 156 เลย" (BUGS ข้อ 158)
# อัปเดตเป็น 13.61 วันที่ 13 ธ.ค. 2569 พี่กันโหลดตัวติดตั้งเอง สั่ง "มันอัปเดตสินะ งั้นแก้รายละเอียดรุ่นในหน้าโปรแกรมด้วย"
# อัปเดตเป็น 13.72 วันที่ 19 ธ.ค. 2569 (BUGS ข้อ 737) โหลดด้วย curl ได้แล้วเมื่อส่งชื่อเบราว์เซอร์กับหน้าที่มา
# อัปเดตเป็น 13.73 วันที่ 28 ธ.ค. 2569 (BUGS ข้อ 1298.8) พี่กันสั่ง "เราให้เธอแก้เลย"
# ไม่ใช้ชุด SDK แล้ว (เว็บผู้ทำตอบ 406 กับตัวโหลดของแคลร์) · ข้อความสัญญา BSD 3 ข้อใช้ไฟล์ src-tauri\tools\licenses\MonkeysAudio-BSD-3.txt ที่อยู่ใน git (จากชุด SDK 13.50 ลิขสิทธิ์ 2000-2027)
$mai = @{ path = 'vendor\monkeys-audio\MAC_1373_x64.exe';               sha = '48e550ab7cf5c0b6b693a67515e725f819bed68ff6f1d4c7e078893925b20ee0' }
$macDllSha = '3622899cc25d794c09183503347e0aa35c0534586455da3ee9992f80731b9c41'
# TAK 2.3.3 ฟรีสำหรับใช้ส่วนตัว แจกต่อได้เฉพาะไฟล์ zip เดิมทั้งไฟล์ไม่ดัดแปลง · แนบ zip ทั้งไฟล์ โปรแกรมแตก Takc.exe เอง (encode.rs ensure_tak)
# พี่กันสั่ง 7 พ.ย. 2569 "ลิง และ TAK เอามาด้วยนะ" · เว็บผู้ทำมีแต่ http · Takc.exe ในนี้ตรงทุกไบต์กับตัวที่ตัวติดตั้ง Monkey's Audio ที่มีลายเซ็นแนบมา
# qaac 3.09 (qaac64 refalac64 libsoxr64) Public Domain · ALAC ข้างในเป็น Apache 2.0 · แนบแบบ foobar2000 encoder pack · ไฟล์ของ Apple ไม่แนบ ผู้ใช้ติดตั้ง iTunes เอง
# พี่กันสั่ง 10 พ.ย. 2569 "อันไหนฟรี ทำได้ เอาเข้าหมด โดยไม่ต้องถาม ส่วน qaac เอาเข้าได้ แต่ต้องบอกผู้ใช้ให้โหลด itune เอง"
$qa  = @{ path = 'vendor\qaac\qaac_3.09.zip';                          sha = '54f6ce51d41e212fb6c70d94d507d2029082f6423a3f8f9b7b4873dca7d871f1' }
# libmpv ตัวเล่นหนังในหน้าแก้ซับแบบ Subtitle Edit (BUGS ข้อ 111 พี่กันสั่ง 14 พ.ย. 2569 "ทำตอนนี้เลย") ชุดของ shinchiro ที่หน้าเว็บ mpv แนะนำสำหรับ Windows
# ค่า SHA-256 ตรงกับที่หน้ารุ่นบน GitHub ให้มา · แบบธรรมดา x86_64 ไม่ใช่แบบ v3 ที่ต้องใช้ซีพียูรุ่นใหม่
$mpv = @{ path = 'vendor\mpv\mpv-dev-x86_64-20261111-git-bcde6b93cc.7z'; sha = '273c079b11ea5575822f972756f4c9a71149a5c10130353abeb8586738938452' }
$tk  = @{ path = 'vendor\tak\TAK_2.3.3.zip';                            sha = '40d26992266f1377d576b88b84b88d2ab256dc321e47f90314402a80692aba6a' }
# SUPer ตัวสร้าง PGS แบบมาตรฐาน Blu-ray ในหน้าต่างส่งออก PGS (พี่กันสั่ง 14 พ.ย. 2569 "ใส่ตัวสร้าง PGS ตอนที่ส่งออกด้วย") ชุดของผู้ทำ cubicibo
# โหลดจาก https://github.com/cubicibo/SUPer/releases รุ่น 0.3.0 · ค่า SHA-256 จดตอนเทียบเครื่องมือ PGS (docs/research/pgs-ส่งออกจาก-ass.md)
$sup = @{ path = 'vendor\super\win_x64_SUPer_CLI_v0.3.0.7z';            sha = 'f7036fa394f9ff7faa58183c515bf454f1e185c158cd5ac8fa2b9ea1b00754af' }
# SeConv ตัวแปลงซับแบบบรรทัดคำสั่งของ Subtitle Edit 5.4.0 ตัวสร้าง PGS ตัวที่สาม วาดด้วยตัววาดของมันเอง (พี่กันสั่ง 15 พ.ย. 2569 "เอามาด้วยก็ดีนะ เเต่ใส่หมายเหตุ")
# โหลดจาก https://github.com/SubtitleEdit/subtitleedit/releases รุ่น 5.4.0 · ค่า SHA-256 จดตอนเทียบเครื่องมือ PGS
$sec = @{ path = 'vendor\seconv\SeConv-Windows-x64.zip';                 sha = 'aea19664f460fcfb84e8ba8eca72419091818c6005d4e063d9950c41ea81062d' }
# BDSup2Sub++ ตัวแปลงซับภาพเป็นซับภาพ (BUGS ข้อ 125 พี่กันอนุญาตโหลด 15 พ.ย. 2569) รุ่น C++ ไม่ต้องมี Java
# โหลดจาก https://github.com/TheGreatMcPain/BDSup2SubPlusPlus/releases รุ่น 1.0.5 · ค่า SHA-256 ตรงกับที่หน้ารุ่นบน GitHub ให้มา
$bds = @{ path = 'vendor\bdsup2sub\bdsup2subplusplus-1.0.5-mingw-64bit.zip'; sha = 'e54385821c4b81ce6c68ad66d52239a08753ff648bcf743ef5beb1ae1feac955' }
# gifski ตัวทำ GIF สีสวย เรียกเป็นไฟล์แยก (แผน encode ชั้น 2.3)
# โหลดจาก https://github.com/ImageOptim/gifski/releases รุ่น 1.34.0 · ค่า SHA-256 ตรงกับที่หน้ารุ่นบน GitHub ให้มา
$gif = @{ path = 'vendor\gifski\gifski-1.34.0.tar.xz';                 sha = 'b9b6591aa163123d737353d9c8581efdf3234d28eeaa45329b31da905cd5a996' }

foreach ($a in @($mkv, $ff, $mi, $fl, $op, $lm, $wv, $mai, $tk, $qa, $mpv, $sup, $sec, $bds, $gif)) {
  $full = Join-Path $root $a.path
  $h = (Get-FileHash -LiteralPath $full -Algorithm SHA256).Hash.ToLower()
  if ($h -ne $a.sha) { throw "ค่า SHA-256 ไม่ตรงกับที่จดไว้: $($a.path)" }
  Write-Host "SHA-256 ตรง: $($a.path)"
}

$work = Join-Path $env:TEMP 'medikammer-tools'
if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
New-Item -ItemType Directory -Force $work | Out-Null
foreach ($d in @('mediainfo', 'opus', 'lame', 'wavpack', 'gifski')) { New-Item -ItemType Directory -Force (Join-Path $work $d) | Out-Null }

& $tar -xf (Join-Path $root $mkv.path) -C $work `
  'mkvtoolnix/mkvmerge.exe' 'mkvtoolnix/mkvextract.exe' 'mkvtoolnix/mkvpropedit.exe' 'mkvtoolnix/doc/COPYING.txt'
if ($LASTEXITCODE -ne 0) { throw 'แตก MKVToolNix ไม่สำเร็จ' }

& $tar -xf (Join-Path $root $ff.path) -C $work `
  'ffmpeg-9.1-full_build/bin/ffmpeg.exe' 'ffmpeg-9.1-full_build/bin/ffprobe.exe' 'ffmpeg-9.1-full_build/LICENSE'
if ($LASTEXITCODE -ne 0) { throw 'แตก FFmpeg ไม่สำเร็จ' }

& $tar -xf (Join-Path $root $mi.path) -C (Join-Path $work 'mediainfo') 'MediaInfo.exe' 'LIBCURL.DLL' 'LICENSE'
if ($LASTEXITCODE -ne 0) { throw 'แตก MediaInfo ไม่สำเร็จ' }

# flac.exe ต้องมี libFLAC.dll ข้างกัน (ลองเปิดแบบไม่มี DLL แล้วไม่ขึ้น) · ตัว flac เป็น GPL ห้องสมุดเป็น BSD (Xiph)
& $tar -xf (Join-Path $root $fl.path) -C $work `
  'flac-1.5.0-win/Win64/flac.exe' 'flac-1.5.0-win/Win64/libFLAC.dll' 'flac-1.5.0-win/COPYING.GPL' 'flac-1.5.0-win/COPYING.Xiph' 'flac-1.5.0-win/COPYING.LGPL'
if ($LASTEXITCODE -ne 0) { throw 'แตก FLAC ไม่สำเร็จ' }

& $tar -xf (Join-Path $root $op.path) -C (Join-Path $work 'opus') 'opusenc.exe'
if ($LASTEXITCODE -ne 0) { throw 'แตก opusenc ไม่สำเร็จ' }

# lame.exe ต้องมี libmpg123-0.dll ข้างกัน (ลองเปิดแบบไม่มี DLL แล้วไม่ขึ้น)
& $tar -xf (Join-Path $root $lm.path) -C (Join-Path $work 'lame') 'lame.exe' 'libmpg123-0.dll'
if ($LASTEXITCODE -ne 0) { throw 'แตก LAME ไม่สำเร็จ' }

# wvunpack.exe ตัวถอด WavPack เล่นเสียงในหน้ากราฟ (BUGS ข้อ 164.3 · ROADMAP ข้อ 35.6) อยู่ใน zip เดิม
& $tar -xf (Join-Path $root $wv.path) -C (Join-Path $work 'wavpack') 'wavpack.exe' 'wvunpack.exe' 'license.txt'
if ($LASTEXITCODE -ne 0) { throw 'แตก WavPack ไม่สำเร็จ' }

& $tar -xf (Join-Path $root $qa.path) -C $work 'qaac_3.09/x64/qaac64.exe' 'qaac_3.09/x64/refalac64.exe' 'qaac_3.09/x64/libsoxr64.dll'
if ($LASTEXITCODE -ne 0) { throw 'แตก qaac ไม่สำเร็จ' }

& $tar -xf (Join-Path $root $gif.path) -C (Join-Path $work 'gifski') 'win/gifski.exe' 'LICENSE'
if ($LASTEXITCODE -ne 0) { throw 'แตก gifski ไม่สำเร็จ' }

New-Item -ItemType Directory -Force (Join-Path $work 'mpv') | Out-Null
& $tar -xf (Join-Path $root $mpv.path) -C (Join-Path $work 'mpv') 'libmpv-2.dll'
if ($LASTEXITCODE -ne 0) { throw 'แตก libmpv ไม่สำเร็จ' }

# Monkey's Audio โปรแกรมเรียก MACDll64.dll ตรงจาก Rust (c_APECompress_StartW AddData Finish)
# ตัว DLL ดึงจากตัวติดตั้งด้วย scripts\nsis-extract.py (ถอดในเครื่อง ไม่รันตัวติดตั้ง ไม่มีหน้าต่าง) · ข้อความสัญญาอยู่ใน git แล้ว ไม่แตกจากชุด SDK (13 ธ.ค. 2569)
New-Item -ItemType Directory -Force (Join-Path $work 'Shared\64') | Out-Null
$macDll = Join-Path $work 'Shared\64\MACDll64.dll'
$py = Get-Command py -ErrorAction SilentlyContinue
if (-not $py) { throw 'ต้องมี Python (คำสั่ง py) ไว้ถอด MACDll64.dll จากตัวติดตั้ง Monkey''s Audio' }
& $py.Source -3 -I -X utf8 (Join-Path $PSScriptRoot 'nsis-extract.py') (Join-Path $root $mai.path) 'MACDll64.dll' $macDll
if ($LASTEXITCODE -ne 0) { throw "ถอด MACDll64.dll จากตัวติดตั้ง Monkey's Audio ไม่สำเร็จ" }
if ((Get-FileHash -LiteralPath $macDll -Algorithm SHA256).Hash.ToLower() -ne $macDllSha) { throw 'ค่า SHA-256 ของ MACDll64.dll ไม่ตรงกับที่จดไว้' }
$sig = Get-AuthenticodeSignature -LiteralPath $macDll
if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notlike '*Matthew Ashland*') { throw "ลายเซ็นของ MACDll64.dll ไม่ถูกต้อง: $($sig.Status)" }
Write-Host "ลายเซ็น MACDll64.dll ถูกต้อง: $($sig.SignerCertificate.Subject)"

$dest = Join-Path $root 'src-tauri\tools'
$lic  = Join-Path $dest 'licenses'
New-Item -ItemType Directory -Force $dest | Out-Null
New-Item -ItemType Directory -Force $lic  | Out-Null

$copies = @(
  @('mkvtoolnix\mkvmerge.exe',                     'mkvmerge.exe'),
  @('mkvtoolnix\mkvextract.exe',                   'mkvextract.exe'),
  @('mkvtoolnix\mkvpropedit.exe',                  'mkvpropedit.exe'),
  @('ffmpeg-9.1-full_build\bin\ffmpeg.exe',      'ffmpeg.exe'),
  @('ffmpeg-9.1-full_build\bin\ffprobe.exe',     'ffprobe.exe'),
  @('mediainfo\MediaInfo.exe',                     'MediaInfo.exe'),
  @('mediainfo\LIBCURL.DLL',                       'LIBCURL.DLL'),
  @('mkvtoolnix\doc\COPYING.txt',                  'licenses\MKVToolNix-GPL-2.0.txt'),
  @('ffmpeg-9.1-full_build\LICENSE',             'licenses\FFmpeg-LICENSE.txt'),
  @('mediainfo\LICENSE',                           'licenses\MediaInfo-LICENSE.txt'),
  @('flac-1.5.0-win\Win64\flac.exe',               'flac.exe'),
  @('flac-1.5.0-win\Win64\libFLAC.dll',            'libFLAC.dll'),
  @('opus\opusenc.exe',                            'opusenc.exe'),
  @('lame\lame.exe',                               'lame.exe'),
  @('lame\libmpg123-0.dll',                        'libmpg123-0.dll'),
  @('wavpack\wavpack.exe',                         'wavpack.exe'),
  @('wavpack\wvunpack.exe',                        'wvunpack.exe'),
  @('Shared\64\MACDll64.dll',                      'MACDll64.dll'),
  @('qaac_3.09\x64\qaac64.exe',                   'qaac64.exe'),
  @('qaac_3.09\x64\refalac64.exe',                'refalac64.exe'),
  @('qaac_3.09\x64\libsoxr64.dll',                'libsoxr64.dll'),
  @('flac-1.5.0-win\COPYING.GPL',                  'licenses\FLAC-tool-GPL-2.0.txt'),
  @('flac-1.5.0-win\COPYING.Xiph',                 'licenses\FLAC-libFLAC-Xiph-BSD.txt'),
  @('flac-1.5.0-win\COPYING.LGPL',                 'licenses\LAME-libmpg123-LGPL-2.1.txt'),
  @('wavpack\license.txt',                         'licenses\WavPack-BSD.txt'),
  @('mpv\libmpv-2.dll',                           'libmpv-2.dll'),
  @('gifski\win\gifski.exe',                      'gifski.exe'),
  @('gifski\LICENSE',                             'licenses\gifski-AGPL-3.0.txt')
)
foreach ($c in $copies) {
  Copy-Item -LiteralPath (Join-Path $work $c[0]) -Destination (Join-Path $dest $c[1]) -Force
}
# ไฟล์ zip ของ qaac ไม่มีข้อความสัญญา ใช้ COPYING จากที่เก็บของผู้ทำ (เก็บสำเนาไว้ที่ vendor\qaac\COPYING.txt)
Copy-Item -LiteralPath (Join-Path $root 'vendor\qaac\COPYING.txt') -Destination (Join-Path $lic 'qaac-COPYING.txt') -Force
# TAK แนบไฟล์ zip เดิมทั้งไฟล์ ตามเงื่อนไขการแจกของผู้ทำ (สัญญาอยู่ใน Readme.html ของแต่ละโฟลเดอร์ใน zip)
Copy-Item -LiteralPath (Join-Path $root $tk.path) -Destination (Join-Path $dest 'TAK_2.3.3.zip') -Force
Copy-Item -LiteralPath (Join-Path $root $nn.path) -Destination (Join-Path $dest 'nnedi3_weights.bin') -Force
# ข้อความสัญญาของ mpv ไม่มีในชุด dev เก็บสำเนาจากที่เก็บของ mpv ไว้ที่ vendor\mpv
Copy-Item -LiteralPath (Join-Path $root 'vendor\mpv\LICENSE.GPL.txt') -Destination (Join-Path $lic 'mpv-GPL-2.0.txt') -Force
Copy-Item -LiteralPath (Join-Path $root 'vendor\mpv\Copyright.txt') -Destination (Join-Path $lic 'mpv-Copyright.txt') -Force
# SUPer แตกทั้งโฟลเดอร์ SUPer_CLI ลง tools\super (โปรแกรม Python ที่รวมทุกอย่างมาแล้ว ราว 300 MB ต้องอยู่ครบทั้งโฟลเดอร์)
# config.ini กับ lib\libimagequant.dll อ้างจากโฟลเดอร์ของมันเอง โปรแกรมรัน SUPer โดยตั้งโฟลเดอร์ทำงานเป็นโฟลเดอร์นี้ (pgs.rs run_super)
$supWork = Join-Path $work 'super-x'
New-Item -ItemType Directory -Force $supWork | Out-Null
& $tar -xf (Join-Path $root $sup.path) -C $supWork
if ($LASTEXITCODE -ne 0) { throw 'แตก SUPer ไม่สำเร็จ' }
$supDest = Join-Path $dest 'super'
if (Test-Path -LiteralPath $supDest) { Remove-Item -LiteralPath $supDest -Recurse -Force }
Copy-Item -LiteralPath (Join-Path $supWork 'SUPer_CLI') -Destination $supDest -Recurse -Force
if (-not (Test-Path -LiteralPath (Join-Path $supDest 'SUPer_CLI.exe'))) { throw 'ไม่เจอ SUPer_CLI.exe หลังแตก' }
# ปิดการใช้การ์ดจอของ SUPer (use_gpu=0) ใช้ซีพียูเร็วพอกัน 8 กับ 9 วินาทีกับซับทดสอบ ไม่พึ่งไดรเวอร์ OpenCL ของการ์ดจอในตัว (15 พ.ย. 2569 · pgs.rs run_super)
$supIni = Join-Path $supDest 'config.ini'
$iniText = [System.IO.File]::ReadAllText($supIni) -replace '(?m)^use_gpu=1', 'use_gpu=0'
[System.IO.File]::WriteAllText($supIni, $iniText)
if ($iniText -notmatch '(?m)^use_gpu=0') { throw 'ตั้ง use_gpu=0 ใน config.ini ของ SUPer ไม่สำเร็จ' }
# SeConv แตกเฉพาะตัวโปรแกรมกับสองไฟล์ที่ตัววาดต้องใช้ลง tools\seconv (libse.xml เป็นคำอธิบายของนักพัฒนา ไม่ต้องใช้)
$secDest = Join-Path $dest 'seconv'
New-Item -ItemType Directory -Force $secDest | Out-Null
& $tar -xf (Join-Path $root $sec.path) -C $secDest 'seconv.exe' 'libSkiaSharp.dll' 'libHarfBuzzSharp.dll'
if ($LASTEXITCODE -ne 0) { throw 'แตก SeConv ไม่สำเร็จ' }
Copy-Item -LiteralPath (Join-Path $root 'vendor\seconv\LICENSE.txt') -Destination (Join-Path $lic 'SubtitleEdit-SeConv-MIT.txt') -Force
# ชุดของผู้ทำไม่มีข้อความสัญญา เก็บสำเนาจากที่เก็บของผู้ทำไว้ที่ vendor\super\LICENSE.txt
Copy-Item -LiteralPath (Join-Path $root 'vendor\super\LICENSE.txt') -Destination (Join-Path $lic 'SUPer-GPL-3.0.txt') -Force
# BDSup2Sub++ ไฟล์เดียว (Qt แบบรวมในตัว เป็นโปรแกรมคอนโซล เปิดแบบซ่อนคอนโซลแล้วไม่มีหน้าต่างเด้ง imgconv.rs) ลง tools\bdsup2sub
$bdsDest = Join-Path $dest 'bdsup2sub'
New-Item -ItemType Directory -Force $bdsDest | Out-Null
& $tar -xf (Join-Path $root $bds.path) -C $bdsDest 'bdsup2sub++.exe'
if ($LASTEXITCODE -ne 0) { throw 'แตก BDSup2Sub++ ไม่สำเร็จ' }
# ชุดของผู้ทำไม่มีข้อความสัญญา เก็บสำเนา apache_license_2.txt จากที่เก็บของผู้ทำไว้ที่ vendor\bdsup2sub\LICENSE.txt
Copy-Item -LiteralPath (Join-Path $root 'vendor\bdsup2sub\LICENSE.txt') -Destination (Join-Path $lic 'BDSup2SubPlusPlus-Apache-2.0.txt') -Force

# ระบบ OCR ซับรูป แตกจาก vendor\ocr ลง tools\ocr (สคริปต์แยก รันเดี่ยวได้)
& (Join-Path $PSScriptRoot 'fetch-ocr-tools.ps1')

# JoyTag โมเดลดูภาพของ AI แนะนำช่วง แตกลง tools\joytag (สคริปต์แยก รันเดี่ยวได้)
& (Join-Path $PSScriptRoot 'fetch-joytag.ps1')

# libheif ตัวจริงสำหรับบันทึกรูปกราฟเป็น HEIC เช็ก hash กับลายเซ็นในตัวนั้น
& (Join-Path $PSScriptRoot 'fetch-heif.ps1')

$sources = @"
ที่มาของเครื่องมือในโฟลเดอร์นี้ (แตกจาก vendor ด้วย scripts\fetch-tools.ps1)
- MKVToolNix 103.0 แบบพกพา 64 บิต · สัญญา GPL v2 · ซอร์สโค้ด https://mkvtoolnix.download/source.html (เก็บสำเนาไว้ที่ vendor\mkvtoolnix-source)
- FFmpeg 9.1 full build จาก https://www.gyan.dev/ffmpeg/builds/ · สัญญา GPL v3 · ซอร์สโค้ด https://ffmpeg.org/download.html
- MediaInfo CLI 26.12 จาก https://mediaarea.net/ · สัญญา BSD-2-Clause
- ไฟล์น้ำหนักของ nnedi3 รุ่น 12 (nnedi3_weights.bin ตัวรวมภาพสลับเส้น nnedi ของ FFmpeg ต้องอ่านไฟล์นี้) จาก https://github.com/dubhatervapoursynth/vapoursynth-nnedi3 · ตัวกรองต้นฉบับของ tritical · สัญญา GPL รุ่น 2 (ข้อความเดียวกับ licenses\x265-GPL-2.0.txt)
- FLAC 1.5.0 (flac.exe libFLAC.dll) จาก https://xiph.org/flac/download.html · ตัว flac สัญญา GPL v2 ห้องสมุด libFLAC สัญญา BSD (Xiph) · ซอร์สโค้ด https://github.com/xiph/flac
- opusenc จาก opus-tools 0.2-52-g5f894e9 ทำด้วย libopus 1.6.1 · ชุดที่ทำโดย RareWares https://www.rarewares.org/files/opus/ · สัญญา BSD 2 ข้อ (Xiph) ไฟล์บีบอัดไม่มีข้อความสัญญาแนบ ข้อความเต็มอยู่ https://github.com/xiph/opus-tools/blob/master/COPYING และ https://opus-codec.org/license/
- LAME 4.1 (lame.exe libmpg123-0.dll) · ชุดที่ทำโดย RareWares https://www.rarewares.org/files/mp3/ · LAME สัญญา LGPL รุ่น 2 หรือใหม่กว่า libmpg123 สัญญา LGPL 2.1 (ใช้ข้อความ LGPL 2.1 จากชุด FLAC เพราะไฟล์บีบอัดไม่มีข้อความสัญญาแนบ) · ซอร์สโค้ด https://lame.sourceforge.io/ และ https://www.mpg123.de/
- WavPack 5.9.0 (wavpack.exe) จาก https://github.com/dbry/WavPack/releases · สัญญา BSD 3 ข้อ
- Monkey's Audio 13.73 (MACDll64.dll จากตัวติดตั้ง MAC_1373_x64.exe มีลายเซ็นของผู้ทำ ข้อความสัญญาจากชุด SDK 13.50) จาก https://www.monkeysaudio.com/ · สัญญา BSD 3 ข้อ
- qaac 3.09 (qaac64.exe refalac64.exe libsoxr64.dll) จาก https://github.com/nu774/qaac/releases · ตัว qaac เป็น Public Domain · ตัวเข้ารหัส ALAC ของ Apple ข้างในสัญญา Apache 2.0 (https://www.apache.org/licenses/LICENSE-2.0) · ส่วนอื่นข้างใน (TagLib libsoxr FDK mmtisobmff และอื่น ๆ) ดู licenses\qaac-COPYING.txt · ซอร์สโค้ด https://github.com/nu774/qaac · qaac ใช้ตัวเข้ารหัส AAC ของ Apple ที่มากับ iTunes ไฟล์ของ Apple ไม่ได้แนบ ผู้ใช้ติดตั้ง iTunes เอง
- TAK 2.3.3 (TAK_2.3.3.zip ไฟล์เดิมทั้งไฟล์ โปรแกรมแตก Takc.exe ไปใช้เอง) จาก http://www.thbeck.de/Tak/Tak.html · ฟรีสำหรับใช้ส่วนตัวที่ไม่ใช่การค้า แจกต่อได้เฉพาะไฟล์ zip เดิมทั้งไฟล์ ไม่คิดเงิน
- libheif 1.23.7 (heif.dll ใช้บันทึกรูปกราฟเป็น HEIC) พร้อม libx265 3.5 libde265 1.1.3 aom 3.15.3 dav1d 1.5.4 libsharpyuv จาก libwebp 1.6.0 · ตัวที่ conda-forge สร้าง https://conda-forge.org/ · libheif กับ libde265 สัญญา LGPL รุ่น 3 หรือใหม่กว่า · x265 สัญญา GPL รุ่น 2 หรือใหม่กว่า · aom dav1d libsharpyuv สัญญา BSD · ซอร์สโค้ด https://github.com/strukturag/libheif https://bitbucket.org/multicoreware/x265_git https://github.com/strukturag/libde265 https://aomedia.googlesource.com/aom https://code.videolan.org/videolan/dav1d https://chromium.googlesource.com/webm/libwebp และสูตรสร้าง https://github.com/conda-forge
- libmpv 2 (libmpv-2.dll ตัวเล่นหนังในหน้าแก้ซับ) ชุด mpv-dev-x86_64-20261111-git-bcde6b93cc จาก https://github.com/shinchiro/mpv-winbuild-cmake/releases · สัญญา GPL รุ่น 2 หรือใหม่กว่า · ซอร์สโค้ด https://github.com/mpv-player/mpv และสูตรสร้าง https://github.com/shinchiro/mpv-winbuild-cmake
- SUPer 0.3.0 (โฟลเดอร์ super ตัวสร้าง PGS แบบมาตรฐาน Blu-ray) ชุด win_x64_SUPer_CLI_v0.3.0.7z จาก https://github.com/cubicibo/SUPer/releases · สัญญา GPL รุ่น 3 (licenses\SUPer-GPL-3.0.txt) · ข้างในมี Python numpy Pillow และ libimagequant (lib\libimagequant.dll สัญญา GPL รุ่น 3 หรือใหม่กว่า) สัญญาของแต่ละตัวอยู่ในโฟลเดอร์ super\_internal · ซอร์สโค้ด https://github.com/cubicibo/SUPer และ https://github.com/ImageOptim/libimagequant
- SeConv 5.4.0 (โฟลเดอร์ seconv ตัวแปลงซับแบบบรรทัดคำสั่งของ Subtitle Edit ใช้เป็นตัวสร้าง PGS ตัวที่สาม) ชุด SeConv-Windows-x64.zip จาก https://github.com/SubtitleEdit/subtitleedit/releases · สัญญา MIT (licenses\SubtitleEdit-SeConv-MIT.txt) · ข้างในมี SkiaSharp กับ HarfBuzzSharp (MIT) · ซอร์สโค้ด https://github.com/SubtitleEdit/subtitleedit
- gifski 1.34.0 (gifski.exe ตัวทำภาพเคลื่อนไหว GIF) ชุด gifski-1.34.0.tar.xz จาก https://github.com/ImageOptim/gifski/releases · สัญญา AGPL รุ่น 3 หรือใหม่กว่า (licenses\gifski-AGPL-3.0.txt) · โปรแกรมเรียกเป็นไฟล์แยก · ซอร์สโค้ด https://github.com/ImageOptim/gifski
- BDSup2Sub++ 1.0.5 (โฟลเดอร์ bdsup2sub ตัวแปลงซับภาพเป็นซับภาพ VobSub PGS BDN XML) ชุด bdsup2subplusplus-1.0.5-mingw-64bit.zip จาก https://github.com/TheGreatMcPain/BDSup2SubPlusPlus/releases · สัญญา Apache 2.0 (licenses\BDSup2SubPlusPlus-Apache-2.0.txt) · ข้างในรวม Qt ไว้ในตัว (LGPL) · ซอร์สโค้ด https://github.com/TheGreatMcPain/BDSup2SubPlusPlus
- ระบบ OCR ซับรูป (โฟลเดอร์ ocr) · ONNX Runtime 1.32.0 CPU (onnxruntime.dll) จาก https://github.com/microsoft/onnxruntime/releases สัญญา MIT (licenses\onnxruntime-MIT.txt) · โมเดล PaddleOCR แบบ ONNX ของ PaddlePaddle บน https://huggingface.co/PaddlePaddle (แนบ PP-OCRv6 tiny small medium rec det · PP-OCRv5 mobile rec ของ th en · PP-LCNet textline_ori · ภาษาอื่นของ PP-OCRv5 ผู้ใช้โหลดในโปรแกรมจากที่เดียวกัน) สัญญา Apache 2.0 · Tesseract 5.5.3 แบบไม่ต้องติดตั้งจาก https://github.com/SubtitleEdit/support-files/releases (tesseract553) สัญญา Apache 2.0 ซอร์สโค้ด https://github.com/tesseract-ocr/tesseract · ข้างใน Tesseract มีห้องสมุดของ MSYS2 (Leptonica BSD 2 ข้อ libpng libjpeg libtiff libwebp zlib libcurl libarchive และอื่น ๆ สัญญาแบบเปิด) · ชุดภาษา eng tha jpn jpn_vert osd จาก https://github.com/tesseract-ocr/tessdata_best สัญญา Apache 2.0 · พจนานุกรม Hunspell en_US en_GB th_TH จาก https://github.com/LibreOffice/dictionaries สัญญาตามไฟล์ licenses\Hunspell-README_*.txt · ฐาน nOCR Binary OCR รายการแก้คำ OCR ชื่อเฉพาะ รายการแยกคำ จาก https://github.com/SubtitleEdit/subtitleedit (commit 0a323e27) สัญญา MIT (licenses\SubtitleEdit-OCR-MIT.txt) · ค่า SHA-256 ทุกไฟล์อยู่ใน vendor\ocr\manifest.json
- JoyTag (โฟลเดอร์ joytag โมเดลดูภาพของ AI แนะนำช่วง) จาก https://huggingface.co/fancyfeast/joytag commit 6b7f1633 · สัญญา Apache 2.0 (licenses\JoyTag-Apache-2.0.txt)
- Microsoft Visual C++ runtime 14.51 (msvcp140.dll vcruntime140.dll vcruntime140_1.dll มีลายเซ็น Microsoft) แนบให้ heif.dll เปิดได้บนเครื่องที่ไม่มี Visual C++ Redistributable · เงื่อนไขอยู่ใน licenses\MSVC-Runtime-LICENSE.txt
- THIRD-PARTY-Rust.txt กับ THIRD-PARTY-npm.txt ข้อความลิขสิทธิ์และสัญญาอนุญาตของห้องสมุด Rust 264 ตัวกับ JavaScript 6 ตัวที่คอมไพล์รวมในตัวโปรแกรม สร้างด้วย scripts/third-party.mjs (BUGS ข้อ 236.1)
- ฟอนต์ IBM VGA 8x16 (web_ibm_vga_8x16.woff ในหน้าโปรแกรม) จาก The Ultimate Oldschool PC Font Pack 2.2 ของ VileR https://int10h.org/oldschool-pc-fonts/ · สัญญา CC BY-SA 4.0 (licenses\IBM-VGA-font-CC-BY-SA-4.0.txt) ไม่ได้แก้ไฟล์
- โมเดลผู้หญิงของหน้าแดชบอร์ดนักแสดง (public\models\woman) มาจาก Woman Dress 2 โดย Ali Şahan Yalçın https://sketchfab.com/3d-models/woman-dress-2-750b068dfbcf4a27932ea3d3f742ab9b · สัญญา CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ · แก้ไขท่าแขน ตัดผิวที่เสื้อผ้าบัง ลดขนาดภาพผิว เปลี่ยนกระโปรงกับสีเสื้อ และยืดหดตามสัดส่วน
- หุ่นรุ่นแรกของหน้าแดชบอร์ดนักแสดง (public\models\dash-avg) ปั้นด้วย MakeHuman 1.3.0 จาก https://static.makehumancommunity.org/makehuman/releases/releases_130.html · โมเดลกับวัสดุ ผิว ชุด ผม ที่ส่งออกจากโปรแกรมรุ่นทางการเป็น CC0 1.0 (licenses\MakeHuman-LICENSE.txt หัวข้อ assets) · ตัวโปรแกรม MakeHuman สัญญา AGPL ไม่ได้แนบมากับ Medikammer
- เส้นแบ่ง 47 จังหวัดของแผนที่บ้านเกิด (src\pages\adultdash\japanPrefs.json) แปลงจาก jpn-atlas 1.0.2 https://github.com/sugi2000/jpn-atlas · สัญญา BSD 3 ข้อ (licenses\jpn-atlas-BSD-3.txt) · ข้อมูลต้นทาง Global Map Japan ของสำนักแผนที่ญี่ปุ่น (GSI)
- เสียงอ่านของคันจิ (src\lib\kanjiReadings.json) แปลงจาก KANJIDIC2 รุ่น 2026-356 ของ EDRDG https://www.edrdg.org/kanjidic/kanjidic2.xml.gz ด้วย scripts/make-kanji-readings.mjs เก็บเฉพาะเสียงอ่าน 3,231 คันจิ · พจนานุกรมเต็ม 13,108 ตัว (src\lib\kanjidic.tsv) มาจากไฟล์เดียวกัน · ความหมายไทย (src\lib\kanji-thai.tsv) 12,539 ตัว แปลเองจากความหมายญี่ปุ่นของวิกิพจนานุกรมภาษาญี่ปุ่น https://ja.wiktionary.org/ 6,202 ตัว สัญญา CC BY-SA 4.0 (licenses\Wiktionary-CC-BY-SA-4.0.txt) จากความหมายอังกฤษ 5,429 ตัว จากเสียงญี่ปุ่น 908 ตัว · สัญญา CC BY-SA 4.0 (licenses\KANJIDIC2-CC-BY-SA-4.0.txt)
- ความหมายของคันจิหายากที่ KANJIDIC2 ไม่ได้ให้ไว้ (src\lib\kanji-more.tsv) 921 ตัว · Unihan ของ Unicode 18.0 https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip 563 ตัว สัญญา Unicode License V3 (licenses\Unicode-3.0.txt) · CC-CEDICT https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz 317 ตัว สัญญา CC BY-SA 4.0 (licenses\CC-CEDICT-CC-BY-SA-4.0.txt) · ใช้ความหมายของคันจิตัวเดียวกันที่เขียนอีกแบบ 41 ตัว
"@
Set-Content -LiteralPath (Join-Path $lic 'SOURCES.txt') -Value $sources -Encoding UTF8

Remove-Item -LiteralPath $work -Recurse -Force

Write-Host ''
Write-Host 'ไฟล์ใน src-tauri\tools:'
Get-ChildItem -LiteralPath $dest -File | ForEach-Object {
  '{0,-16} {1,12:N0} ไบต์  {2}' -f $_.Name, $_.Length, (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.Substring(0, 16).ToLower()
}
