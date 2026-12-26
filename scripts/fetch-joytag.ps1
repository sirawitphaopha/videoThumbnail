# โมเดล JoyTag ที่ AI แนะนำช่วงของท่าใช้ดูภาพ วางลง src-tauri\tools\joytag แนบไปกับตัวติดตั้ง (BUGS ข้อ 1231 · แผนแท็กฉาก ข้อ 1.74)
# fetch-tools.ps1 เรียกตัวนี้ต่อท้าย · รันเดี่ยวได้ · ยังไม่มีไฟล์ใน vendor\joytag โหลดจากต้นทางให้เอง ที่อยู่ล็อกที่ commit ตรวจ SHA-256 ทุกครั้ง

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src  = Join-Path $root 'vendor\joytag'
$dest = Join-Path $root 'src-tauri\tools\joytag'
$lic  = Join-Path $root 'src-tauri\tools\licenses'
New-Item -ItemType Directory -Force $src, $dest, $lic | Out-Null

$base = 'https://huggingface.co/fancyfeast/joytag/resolve/6b7f16331a6ccf0fdce37d5a9564715f6e772b22'
$files = @(
  @{ name = 'model.onnx';   sha = 'f85b7130e6e549b5b0822537007b7482e8c4c8e754c8d9a5bee08e27050e1097' },
  @{ name = 'top_tags.txt'; sha = '32b1963a234af848643b2bbf47d8eff1f1c7889406810c57b980f41b2b9e01d0' }
)
foreach ($f in $files) {
  $file = Join-Path $src $f.name
  if (-not (Test-Path -LiteralPath $file)) {
    $part = "$file.partial"
    & (Join-Path $env:WINDIR 'System32\curl.exe') -sSLf --retry 3 -C - -o $part "$base/$($f.name)"
    if ($LASTEXITCODE -ne 0) { throw "โหลด $($f.name) ของ JoyTag ไม่สำเร็จ รันใหม่แล้วโหลดต่อจากเดิม" }
    Move-Item -LiteralPath $part -Destination $file
  }
  $h = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLower()
  if ($h -ne $f.sha) { throw "SHA-256 ของ vendor\joytag\$($f.name) ไม่ตรงกับที่ตรวจไว้ ลบไฟล์นั้นแล้วรันใหม่" }
  Copy-Item -LiteralPath $file -Destination (Join-Path $dest $f.name) -Force
}
Copy-Item -LiteralPath (Join-Path $src 'LICENSE.txt') -Destination (Join-Path $lic 'JoyTag-Apache-2.0.txt') -Force
Write-Host ('วาง JoyTag ลง ' + $dest + ' แล้ว')
