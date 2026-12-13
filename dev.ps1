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

# เครื่องนี้แรม 8 GB มี SSD ลูกเดียว C กับ D ใช้ร่วมกัน · พี่กันบอก 8 พ.ย. 2569 "เธอรันเเล้วคอมเรากระตุก"
# งานสร้างโปรแกรมรันพร้อมกันไม่เกิน 4 งาน วิ่งได้แค่ 8 จาก 12 เธรด (เหลือ 4 เธรดให้คนที่ใช้คอมเสมอ) ความสำคัญต่ำสุด · โปรแกรมลูกทุกตัวรับค่าต่อ
# เดิม 6 งาน BelowNormal วิ่งได้ทุกเธรด สร้างตัวติดตั้งแล้วคอมค้าง พี่กันบอก 30 พ.ย. 2569 "คอมเราค้างงงง แบ่งเทรดดีๆหน่อย" (BUGS ข้อ 174.4)
# ตัวคุมงานหนัก scripts/heavy-guard.mjs ส่งจำนวนงานตามแรมว่างมาทาง MS_JOBS (BUGS ข้อ 203.10) ไม่ได้รันผ่านตัวคุมใช้ 4
$env:CARGO_BUILD_JOBS = if ($env:MS_JOBS) { $env:MS_JOBS } else { '4' }
# เทส Rust เปิด ffmpeg กับตัวแปลงเสียงพร้อมกัน ค่าตั้งต้น 12 ตัว CPU พุ่ง 98% แรมเหลือ 0.2 GB (วัด 8 พ.ย. 2569)
$env:RUST_TEST_THREADS = if ($env:MS_TEST_THREADS) { $env:MS_TEST_THREADS } else { '3' }
# MS_FULL มาจากตัวคุมงานหนักแบบ --full เท่านั้น (พี่กันสั่งบนเครื่องบ้าน "เหลือเยอะ จัดเต็มได้" BUGS ข้อ 498.11.1) วิ่งได้ทุกเธรด ความสำคัญยังต่ำสุด
$mask = if ($env:MS_FULL) { [IntPtr](([long]1 -shl [Environment]::ProcessorCount) - 1) } else { [IntPtr]0xFF }
try { $me = [System.Diagnostics.Process]::GetCurrentProcess(); $me.PriorityClass = 'Idle'; $me.ProcessorAffinity = $mask } catch { }

Set-Location 'D:\movie-shelf'
