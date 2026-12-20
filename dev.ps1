# ตั้งค่าเครื่องมือสร้างโปรแกรมชั้นหนัง
# ใช้ด้วยการเรียก  . D:\movie-shelf\dev.ps1  ก่อนคำสั่งสร้างโปรแกรมทุกครั้ง
# เหตุผล
#   - Rust ลงไว้ที่ไดรฟ์ D แต่โปรแกรมที่เปิดก่อนลง Rust ยังมองไม่เห็นที่อยู่ใหม่ จนกว่าจะออกจากระบบ Windows แล้วเข้าใหม่
#   - ไดรฟ์ C เหลือที่น้อย จึงย้ายที่เก็บชั่วคราวของ npm และโฟลเดอร์ชั่วคราวไปไดรฟ์ D

$env:RUSTUP_HOME = 'D:\dev\rustup'
$env:CARGO_HOME  = 'D:\dev\cargo'
if (-not ($env:Path -split ';' | Where-Object { $_ -ieq 'D:\dev\cargo\bin' })) {
  $env:Path = 'D:\dev\cargo\bin;' + $env:Path
}

$env:npm_config_cache = 'D:\dev\npm-cache'
New-Item -ItemType Directory -Force 'D:\dev\tmp' | Out-Null
$env:TEMP = 'D:\dev\tmp'
$env:TMP  = 'D:\dev\tmp'

# คอมบ้าน (แรมตั้งแต่ 16 GB) ใช้เครื่องให้สุด ทุกเธรด ความสำคัญปกติ · พี่กันสั่ง 20 ธ.ค. 2569 "เราบอกเป้นร้อยรอบเเล้วใช่มัะ้ยว่าใช้เครื่องให้สุถดเลย" (BUGS ข้อ 799)
# คอมห้องยา (แรม 8 GB มี SSD ลูกเดียว) จำกัดตามเดิม · พี่กันบอก 8 พ.ย. 2569 "เธอรันเเล้วคอมเรากระตุก" และ 30 พ.ย. 2569 "คอมเราค้างงงง แบ่งเทรดดีๆหน่อย" (BUGS ข้อ 174.4)
#   สร้างพร้อมกันไม่เกิน 4 งาน วิ่งได้ 8 จาก 12 เธรด ความสำคัญต่ำสุด โปรแกรมลูกทุกตัวรับค่าต่อ
$strong = (Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory -ge 15GB
# ตัวคุมงานหนัก scripts/heavy-guard.mjs ส่งจำนวนงานตามแรมว่างมาทาง MS_JOBS (BUGS ข้อ 203.10) ไม่ได้รันผ่านตัวคุมใช้ค่าของเครื่อง
$env:CARGO_BUILD_JOBS = if ($env:MS_JOBS) { $env:MS_JOBS } elseif ($strong) { [Environment]::ProcessorCount } else { '4' }
# เทส Rust เปิด ffmpeg กับตัวแปลงเสียงพร้อมกัน ค่าตั้งต้น 12 ตัว CPU พุ่ง 98% แรมเหลือ 0.2 GB (วัดบนคอมห้องยา 8 พ.ย. 2569)
$env:RUST_TEST_THREADS = if ($env:MS_TEST_THREADS) { $env:MS_TEST_THREADS } elseif ($strong) { [Environment]::ProcessorCount } else { '3' }
# MS_FULL มาจากตัวคุมงานหนักแบบ --full (พี่กันสั่งบนเครื่องบ้าน "เหลือเยอะ จัดเต็มได้" BUGS ข้อ 498.11.1)
$mask = if ($strong -or $env:MS_FULL) { [IntPtr](([long]1 -shl [Environment]::ProcessorCount) - 1) } else { [IntPtr]0xFF }
try { $me = [System.Diagnostics.Process]::GetCurrentProcess(); $me.PriorityClass = if ($strong) { 'Normal' } else { 'Idle' }; $me.ProcessorAffinity = $mask } catch { }

Set-Location 'D:\movie-shelf'
