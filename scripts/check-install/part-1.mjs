// part-1 · ส่วนหนึ่งของ check-install.mjs บรรทัด 1 ถึง 299 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  mkdirSync,
  rmSync,
  readdirSync,
  existsSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  statSync,
  statfsSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";
// ตัวที่ติดตั้งเปิดพอร์ตดีบัก 9333 ไม่ชนโปรแกรมโหมดพัฒนาที่เปิดค้างพอร์ต 9222 อยู่ (BUGS ข้อ 2 · เดิมปิดทุกตัวในเครื่องเลยไม่ชน)
process.env.CDP_PORT = "9333";
const { connect, sleep } = await import("../lib/cdp-client.mjs");

const OUT = "docs/report-2026-11-07/ขั้น8-ตัวติดตั้ง";
mkdirSync(OUT, { recursive: true });
const NSIS = resolve("src-tauri", "target", "release", "bundle", "nsis");
// ในโฟลเดอร์มีตัวติดตั้งรุ่นเก่าค้างได้ · 9 พ.ย. 2569 หยิบไฟล์แรกแล้วได้รุ่น 0.1.0 ตรวจผิดตัว
const VERSION = JSON.parse(readFileSync("package.json", "utf8").replace(/\r\n/g, "\n")).version;
const installer = readdirSync(NSIS)
  .filter((f) => f.endsWith(`_${VERSION}_x64-setup.exe`))
  .map((f) => join(NSIS, f))[0];
if (!installer) {
  console.error(`ไม่มีตัวติดตั้งรุ่น ${VERSION} สั่ง npm run tauri build ก่อน`);
  process.exit(1);
}
const TMP = "D:\\dev\\tmp";
for (const d of readdirSync(TMP))
  if (d.startsWith("Medikammer ติดตั้งเทส") || d.startsWith("Medikammer โฟลเดอร์เทส"))
    rmSync(join(TMP, d), { recursive: true, force: true });
const DEST = join(TMP, `Medikammer ติดตั้งเทส-${Date.now()}`);
const MOVIES = join(TMP, `Medikammer โฟลเดอร์เทส-${Date.now()}`);
mkdirSync(MOVIES, { recursive: true });
copyFileSync(
  resolve("test-media", "สร้าง", "หนัง", "Harbor Lights (2021).mkv"),
  join(MOVIES, "Harbor Lights (2021).mkv"),
);
const movieSha = () =>
  createHash("sha256")
    .update(readFileSync(join(MOVIES, "Harbor Lights (2021).mkv")))
    .digest("hex");
const sha0 = movieSha();

const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass: !!pass, detail: String(detail) });
  console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`);
};
const fileSha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
// ตัวติดตั้งกับตัวโปรแกรมที่มันเปิดเอง (ถ้ามี) ได้ตัวแปรนี้ไปด้วย หน้าต่างอยู่หลังสุด ไม่เด้ง
// Takc.exe ที่แตกจาก zip ของ TAK ไว้แล้ว (จากโปรแกรมทดสอบ) ลบก่อน ให้ตัวที่ติดตั้งแตกจาก zip ของตัวเองจริง (encode.rs ensure_tak)
const TAK_DIR = join(process.env.LOCALAPPDATA, "Medikammer", "TAK 2.3.3");
const TAKC_SHA = "a78a96a6fb7c0a83dfa6d2ed9156f11a51a5f1deed97187c18b24def82dbc195";
rmSync(TAK_DIR, { recursive: true, force: true });
// MEDIKAMMER_NO_MIGRATE ตัวทดสอบไม่ย้ายข้อมูลชื่อเดิม com.pkh.movieshelf ของพี่กัน (BUGS ข้อ 305 · src-tauri/src/app/rename.rs)
const env = {
  ...process.env,
  MOVIE_SHELF_BACKGROUND: "1",
  MEDIKAMMER_NO_MIGRATE: "1",
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
    "--remote-debugging-port=9333 --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding",
};

// 🛑 มีชั้นหนังตัวไหนเปิดอยู่ หยุดก่อนแตะอะไร · ตัวกันเปิดซ้อน (single instance) ส่งต่อให้ตัวที่เปิดอยู่แล้วดึงหน้าต่างนั้นขึ้นจอ
//   ตัวที่ติดตั้งปิดตัวเองทันที ต่อพอร์ตดีบักไม่ได้ และหน้าต่างของคนอื่นเด้ง (เจอ 11 พ.ย. 2569 ตัว debug ที่เปิดค้างไว้ตรวจชุด 2)
const running0 = spawnSync(
  "powershell",
  [
    "-NoProfile",
    "-Command",
    "@(Get-CimInstance Win32_Process -Filter \"Name='medikammer.exe'\" | ForEach-Object { $_.ExecutablePath }) -join ' | '",
  ],
  { encoding: "utf8" },
).stdout.trim();
if (running0) {
  console.log(`🛑 หยุด ไม่ได้ติดตั้ง มี Medikammer เปิดอยู่ ${running0}`);
  console.log("ตัวกันเปิดซ้อนจะดึงหน้าต่างนั้นขึ้นจอ · ตัวทดสอบของแคลร์ปิดเองได้ ตัวที่พี่กันเปิดใช้อยู่ต้องบอกพี่กันแล้วรอ");
  process.exit(2);
}

/* ---------- 0 สำรองของตัวที่ติดตั้งไว้ในเครื่อง ---------- */
const PRODUCT = JSON.parse(
  readFileSync(resolve("src-tauri", "tauri.conf.json"), "utf8").replace(/\r\n/g, "\n"),
).productName;
const REG_KEYS = [
  `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${PRODUCT}`,
  `HKCU\\Software\\pkh\\${PRODUCT}`,
];
const LINKS = [
  join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", `${PRODUCT}.lnk`),
  join(process.env.USERPROFILE, "Desktop", `${PRODUCT}.lnk`),
];
const BAK = join(TMP, `Medikammer สำรองก่อนเทส-${Date.now()}`);
const OLD_DATA = [
  join(process.env.APPDATA, "com.pkh.movieshelf"),
  join(process.env.LOCALAPPDATA, "com.pkh.movieshelf"),
].map((p) => ({ p, had: existsSync(p) }));
mkdirSync(BAK, { recursive: true });
const regBak = REG_KEYS.map((k, i) => {
  const file = join(BAK, `reg${i}.reg`);
  return { k, file, had: spawnSync("reg", ["export", k, file, "/y"], { stdio: "ignore" }).status === 0 };
});
// ไฟล์ตั้งค่าของโปรแกรมใช้ร่วมกันทุกตัวที่ติดตั้ง (identifier เดียวกัน) · ตัวตรวจเปลี่ยนโฟลเดอร์หนังเป็นชุดทดสอบ ต้องคืนของเดิม
const CONF = join(
  process.env.APPDATA,
  JSON.parse(readFileSync(resolve("src-tauri", "tauri.conf.json"), "utf8").replace(/\r\n/g, "\n")).identifier,
);
const confBak = ["settings.json", "settings.json.bak"].map((n, i) => {
  const p = join(CONF, n),
    file = join(BAK, `conf${i}.json`);
  const had = existsSync(p);
  if (had) copyFileSync(p, file);
  return { p, file, had };
});
const lnkBak = LINKS.map((p, i) => {
  const file = join(BAK, `lnk${i}.lnk`);
  const had = existsSync(p);
  if (had) copyFileSync(p, file);
  return { p, file, had };
});
console.log(
  `สำรองของตัวที่ติดตั้งไว้ · รีจิสทรี ${regBak.filter((r) => r.had).length} จาก ${regBak.length} · ทางลัด ${lnkBak.filter((l) => l.had).length} จาก ${lnkBak.length} · ${BAK}`,
);
// ทางลัดคืนและตรวจผ่านโปรเซสนอกแพ็กเกจ · เครื่องมือของแคลร์รันในแพ็กเกจของ Claude (MSIX) เขียนใต้ AppData แล้วไปลงมุมมองของแพ็กเกจ
// ไม่ใช่ของจริง (เจอ 11 พ.ย. 2569 ทางลัดเมนูเริ่มของพี่กันหาย ตัวตรวจในแพ็กเกจมองไม่เห็นว่าหาย) · สคริปต์ไม่มีภาษาไทย ที่อยู่ส่งผ่านไฟล์ JSON
const LINK_PS =
  "param($job)\r\n$j = Get-Content -LiteralPath $job -Raw -Encoding UTF8 | ConvertFrom-Json\r\n$r = @()\r\n" +
  "foreach ($l in $j.links) {\r\n  if ($j.mode -eq 'restore') { if ($l.had) { Copy-Item -LiteralPath $l.file -Destination $l.p -Force } else { Remove-Item -LiteralPath $l.p -Force -ErrorAction SilentlyContinue } }\r\n" +
  "  $e = Test-Path -LiteralPath $l.p\r\n  $same = $false; if ($e -and $l.had) { $same = (Get-FileHash -LiteralPath $l.p).Hash -eq (Get-FileHash -LiteralPath $l.file).Hash }\r\n" +
  "  $r += [pscustomobject]@{ p = $l.p; had = $l.had; exists = $e; same = $same }\r\n}\r\nConvertTo-Json -InputObject @($r) | Out-File -LiteralPath $j.out -Encoding UTF8\r\n";
const outsideLinks = async (mode) => {
  const job = join(BAK, `links-${mode}.json`),
    out = join(BAK, `links-${mode}-out.json`),
    ps = join(BAK, "links.ps1");
  writeFileSync(ps, LINK_PS);
  writeFileSync(job, JSON.stringify({ mode, out, links: lnkBak.map((l) => ({ p: l.p, file: l.file, had: l.had })) }));
  rmSync(out, { force: true });
  spawnSync("powershell", [
    "-NoProfile",
    "-Command",
    `$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly; $s.ShowWindow = 0; Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ ProcessStartupInformation = $s; CommandLine = 'powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "${ps}" -job "${job}"' } | Out-Null`,
  ]);
  for (let i = 0; i < 60 && !existsSync(out); i++) await sleep(500);
  await sleep(300);
  return existsSync(out) ? JSON.parse(readFileSync(out, "utf8").replace(/\r\n/g, "\n").replace(/^﻿/, "")) : null;
};
const restore = async () => {
  for (const r of regBak) {
    spawnSync("reg", ["delete", r.k, "/f"], { stdio: "ignore" });
    if (r.had) spawnSync("reg", ["import", r.file], { stdio: "ignore" });
  }
  for (const x of confBak) {
    if (x.had) copyFileSync(x.file, x.p);
    else rmSync(x.p, { force: true });
  }
  return outsideLinks("restore");
};
// ปิดหรือนับเฉพาะโปรแกรมที่รันจากโฟลเดอร์ทดสอบ · ส่งที่อยู่ผ่านตัวแปร ไม่ใส่ภาษาไทยในคำสั่ง
const testProcs = (kill) =>
  spawnSync(
    "powershell",
    [
      "-NoProfile",
      "-Command",
      "$p = @(Get-CimInstance Win32_Process -Filter \"Name='medikammer.exe'\" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($env:CI_DEST, [StringComparison]::OrdinalIgnoreCase) }); " +
        (kill ? "$p | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }; " : "") +
        "$p.Count",
    ],
    { env: { ...process.env, CI_DEST: DEST }, encoding: "utf8" },
  ).stdout.trim();

/* ---------- 1 ติดตั้งแบบเงียบ ---------- */
const size = statSync(installer).size;
const t0 = Date.now();
const ins = spawnSync(installer, ["/S", `/D=${DEST}`], { env, windowsVerbatimArguments: true, timeout: 600000 });
const secs = ((Date.now() - t0) / 1000).toFixed(0);
const exe = existsSync(DEST)
  ? readdirSync(DEST).find((f) => f.toLowerCase().endsWith(".exe") && !f.toLowerCase().startsWith("uninstall"))
  : null;
check(
  "ติดตั้งแบบเงียบลงโฟลเดอร์ที่เลือกได้ ไม่มีหน้าต่าง",
  ins.status === 0 && exe,
  `ตัวติดตั้ง ${installer.split("\\").pop()} ${(size / 1048576).toFixed(0)} MB · ใช้ ${secs} วินาที · ได้ ${exe ?? "ไม่มีไฟล์โปรแกรม"} · รหัส ${ins.status}`,
);
// เครื่องมือแผนเดิม 7 ไฟล์ กับตัวแปลงเสียงของแผนเสียงและซับ 8 ไฟล์ (flac กับ DLL ประกอบ lame กับ DLL ประกอบ opusenc wavpack MACDll64 13.72 ชุด TAK ทั้ง zip) · รวมตอนนี้ 33 ไฟล์
const toolNames = [
  "mkvmerge.exe",
  "mkvextract.exe",
  "mkvpropedit.exe",
  "ffmpeg.exe",
  "ffprobe.exe",
  "MediaInfo.exe",
  "LIBCURL.DLL",
  "flac.exe",
  "libFLAC.dll",
  "lame.exe",
  "libmpg123-0.dll",
  "opusenc.exe",
  "wavpack.exe",
  "wvunpack.exe",
  "MACDll64.dll",
  "TAK_2.3.3.zip",
  "qaac64.exe",
  "refalac64.exe",
  "libsoxr64.dll",
  // libheif ตัวจริงกับไฟล์ที่มันต้องใช้ บันทึกรูปกราฟเป็น HEIC (9 ไฟล์)
  "heif.dll",
  "libx265.dll",
  "libde265.dll",
  "aom.dll",
  "dav1d.dll",
  "libsharpyuv.dll",
  "msvcp140.dll",
  "vcruntime140.dll",
  "vcruntime140_1.dll",
  // libmpv ตัวเล่นหนังในหน้าแก้ซับ (BUGS ข้อ 111)
  "libmpv-2.dll",
  // ตัวสร้าง PGS (BUGS ข้อ 118 ถึง 123) · SUPer ตัวเปิดกับค่าตั้ง use_gpu=0 · SeConv ของ Subtitle Edit 3 ไฟล์
  "super/SUPer_CLI.exe",
  "super/config.ini",
  "seconv/seconv.exe",
  "seconv/libSkiaSharp.dll",
  "seconv/libHarfBuzzSharp.dll",
  // ตัวแปลงซับภาพเป็นซับภาพ (BUGS ข้อ 125) ไฟล์เดียว รวม Qt ไว้ในตัว
  "bdsup2sub/bdsup2sub++.exe",
];
const toolDiff = toolNames.filter(
  (t) =>
    !existsSync(join(DEST, "tools", t)) ||
    fileSha(join(DEST, "tools", t)) !== fileSha(resolve("src-tauri", "tools", t)),
);
// SUPer เป็นโปรแกรม Python ห่อทั้งโฟลเดอร์ (ราว 300 MB) ขาดไฟล์ไหนเปิดไม่ขึ้น นับไฟล์ทั้งโฟลเดอร์เทียบกับต้นฉบับ
const countFiles = (d) =>
  existsSync(d) ? readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length : 0;
const supSrc = countFiles(resolve("src-tauri", "tools", "super")),
  supDst = countFiles(join(DEST, "tools", "super"));
check("โฟลเดอร์ SUPer ลงครบทุกไฟล์เท่าต้นฉบับ", supSrc > 100 && supDst === supSrc, `ต้นฉบับ ${supSrc} ไฟล์ ลงแล้ว ${supDst} ไฟล์`);
// ระบบ OCR ซับรูป (แผน OCR ขั้น 0) โฟลเดอร์ ocr ทั้งโฟลเดอร์ นับไฟล์เทียบต้นฉบับ และตัวหลักแต่ละตัวต้องมีค่า hash ตรง
const ocrSrc = countFiles(resolve("src-tauri", "tools", "ocr")),
  ocrDst = countFiles(join(DEST, "tools", "ocr"));
const ocrKey = [
  "ocr/onnxruntime/onnxruntime.dll",
  "ocr/paddle/PP-OCRv6_small_rec/inference.onnx",
  "ocr/paddle/th_PP-OCRv5_mobile_rec/inference.onnx",
  "ocr/paddle/PP-OCRv6_medium_det/inference.onnx",
  "ocr/tesseract/tesseract.exe",
  "ocr/tesseract/tessdata/tha.traineddata",
  "ocr/tesseract/tessdata/jpn_vert.traineddata",
  "ocr/hunspell/th_TH.dic",
  "ocr/Ocr/Latin.nocr",
  "ocr/Ocr/Latin.db",
  "ocr/Dictionaries/eng_OCRFixReplaceList.xml",
];
const ocrDiff = ocrKey.filter(
  (t) =>
    !existsSync(join(DEST, "tools", t)) ||
    fileSha(join(DEST, "tools", t)) !== fileSha(resolve("src-tauri", "tools", t)),
);
check(
  "โฟลเดอร์ OCR ลงครบทุกไฟล์เท่าต้นฉบับ ตัวรัน โมเดล Tesseract พจนานุกรม ฐาน nOCR ค่า hash ตรง",
  ocrSrc > 150 && ocrDst === ocrSrc && ocrDiff.length === 0,
  `ต้นฉบับ ${ocrSrc} ไฟล์ ลงแล้ว ${ocrDst} ไฟล์${ocrDiff.length ? ` · ไม่ตรง ${ocrDiff.join(" ")}` : ""}`,
);
const lic = existsSync(join(DEST, "tools", "licenses")) ? readdirSync(join(DEST, "tools", "licenses")).length : 0;
check(
  `เครื่องมือ ${toolNames.length} ไฟล์ลงครบ (รวมตัวแปลงเสียง) ค่า hash ตรงกับที่โหลดมา (vendor/README.md) · มีไฟล์สัญญาอนุญาต`,
  toolDiff.length === 0 && lic > 0,
  toolDiff.length ? `ไม่ตรง ${toolDiff.join(" ")}` : `ครบ ${toolNames.length} ไฟล์ · สัญญาอนุญาต ${lic} ไฟล์`,
);
const uninst = existsSync(DEST) ? readdirSync(DEST).find((f) => f.toLowerCase().startsWith("uninstall")) : null;
check("มีตัวถอนการติดตั้งในโฟลเดอร์ที่ลง", !!uninst, uninst ?? "ไม่มี");

/* ---------- 2 เปิดตัวที่ติดตั้งแบบอยู่หลังสุด ---------- */
// ปิดตัวที่เปิดค้างก่อน (ตัวติดตั้งอาจเปิดให้เอง) แล้วเปิดใหม่ด้วยตัวแปรอยู่หลังสุด
testProcs(true);
await sleep(800);
const app = spawn(join(DEST, exe), [], { env, detached: true, stdio: "ignore" }); // หน้าต่างโปรแกรมจริง
app.unref();
let c = null;
for (let i = 0; i < 60 && !c; i++) {
  try {
    c = await connect();
  } catch {
    await sleep(1000);
  }
}
check("เปิดตัวที่ติดตั้งได้ ต่อพอร์ตดีบักได้ (หน้าต่างอยู่หลังสุด ไม่ขึ้นจอ)", !!c);

export {
  mkdirSync,
  rmSync,
  readdirSync,
  existsSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  statSync,
  statfsSync,
  createHash,
  join,
  resolve,
  spawn,
  spawnSync,
  connect,
  sleep,
  OUT,
  NSIS,
  VERSION,
  installer,
  TMP,
  DEST,
  MOVIES,
  movieSha,
  sha0,
  results,
  check,
  fileSha,
  TAK_DIR,
  TAKC_SHA,
  env,
  running0,
  PRODUCT,
  REG_KEYS,
  LINKS,
  BAK,
  OLD_DATA,
  regBak,
  CONF,
  confBak,
  lnkBak,
  LINK_PS,
  outsideLinks,
  restore,
  testProcs,
  size,
  t0,
  ins,
  secs,
  exe,
  toolNames,
  toolDiff,
  countFiles,
  supSrc,
  supDst,
  ocrSrc,
  ocrDst,
  ocrKey,
  ocrDiff,
  lic,
  uninst,
  app,
  c,
};
