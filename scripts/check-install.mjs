// เทสขั้น 8 ตัวติดตั้ง (แผนขั้น 8) · ลงแล้วเปิดได้ เครื่องมือครบ · ถอนการติดตั้งได้ ไม่ลบไฟล์หนัง
// ไม่มีหน้าต่างเด้งขึ้นจอ (พี่กันลงเวร คนอื่นใช้คอม) · ติดตั้งแบบเงียบ /S ลงโฟลเดอร์ทดสอบบนไดรฟ์ D · เปิดตัวที่ติดตั้งแบบอยู่หลังสุด (MOVIE_SHELF_BACKGROUND)
// ถอนการติดตั้งแบบเงียบตอนจบ ไม่ทิ้งโปรแกรมค้างในเครื่อง
// 🔴 เครื่องที่ติดตั้งตัวจริงไว้แล้ว (เครื่องพี่กัน) ห้ามแตะของพี่กัน (BUGS ข้อ 2 · 10 พ.ย. 2569 พี่กันทัก "เธอมาปิดโปรแกรมเราทำไมม")
//   ปิดเฉพาะโปรแกรมที่รันจากโฟลเดอร์ทดสอบ ตัวที่พี่กันเปิดใช้อยู่และโหมดพัฒนาไม่โดน
//   ตัวติดตั้งตัวทดสอบเขียนทับทางลัด รายการในหน้าถอนโปรแกรม และค่าที่จำโฟลเดอร์ที่ลง (ชื่อเดียวกับของพี่กัน)
//   ตัวถอนตอนจบลบทิ้งทั้งหมด · สำรองไว้ก่อนติดตั้ง แล้วคืนให้เหมือนเดิมหลังถอน
// ใช้: node scripts/check-install.mjs  (หลัง npm run tauri build)
import { mkdirSync, rmSync, readdirSync, existsSync, copyFileSync, readFileSync, writeFileSync, statSync, statfsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";
// ตัวที่ติดตั้งเปิดพอร์ตดีบัก 9333 ไม่ชนโปรแกรมโหมดพัฒนาที่เปิดค้างพอร์ต 9222 อยู่ (BUGS ข้อ 2 · เดิมปิดทุกตัวในเครื่องเลยไม่ชน)
process.env.CDP_PORT = "9333";
const { connect, sleep } = await import("./lib/cdp-client.mjs");

const OUT = "docs/report-2026-11-07/ขั้น8-ตัวติดตั้ง";
mkdirSync(OUT, { recursive: true });
const NSIS = resolve("src-tauri", "target", "release", "bundle", "nsis");
// ในโฟลเดอร์มีตัวติดตั้งรุ่นเก่าค้างได้ · 9 พ.ย. 2569 หยิบไฟล์แรกแล้วได้รุ่น 0.1.0 ตรวจผิดตัว
const VERSION = JSON.parse(readFileSync("package.json", "utf8").replace(/\r\n/g, "\n")).version;
const installer = readdirSync(NSIS).filter((f) => f.endsWith(`_${VERSION}_x64-setup.exe`)).map((f) => join(NSIS, f))[0];
if (!installer) { console.error(`ไม่มีตัวติดตั้งรุ่น ${VERSION} สั่ง npm run tauri build ก่อน`); process.exit(1); }
const TMP = "D:\\dev\\tmp";
for (const d of readdirSync(TMP)) if (d.startsWith("Medikammer ติดตั้งเทส") || d.startsWith("Medikammer โฟลเดอร์เทส")) rmSync(join(TMP, d), { recursive: true, force: true });
const DEST = join(TMP, `Medikammer ติดตั้งเทส-${Date.now()}`);
const MOVIES = join(TMP, `Medikammer โฟลเดอร์เทส-${Date.now()}`);
mkdirSync(MOVIES, { recursive: true });
copyFileSync(resolve("test-media", "สร้าง", "หนัง", "Harbor Lights (2021).mkv"), join(MOVIES, "Harbor Lights (2021).mkv"));
const movieSha = () => createHash("sha256").update(readFileSync(join(MOVIES, "Harbor Lights (2021).mkv"))).digest("hex");
const sha0 = movieSha();

const results = [];
const check = (name, pass, detail = "") => { results.push({ name, pass: !!pass, detail: String(detail) }); console.log(`${pass ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`); };
const fileSha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
// ตัวติดตั้งกับตัวโปรแกรมที่มันเปิดเอง (ถ้ามี) ได้ตัวแปรนี้ไปด้วย หน้าต่างอยู่หลังสุด ไม่เด้ง
// Takc.exe ที่แตกจาก zip ของ TAK ไว้แล้ว (จากโปรแกรมทดสอบ) ลบก่อน ให้ตัวที่ติดตั้งแตกจาก zip ของตัวเองจริง (encode.rs ensure_tak)
const TAK_DIR = join(process.env.LOCALAPPDATA, "Medikammer", "TAK 2.3.3");
const TAKC_SHA = "a78a96a6fb7c0a83dfa6d2ed9156f11a51a5f1deed97187c18b24def82dbc195";
rmSync(TAK_DIR, { recursive: true, force: true });
// MEDIKAMMER_NO_MIGRATE ตัวทดสอบไม่ย้ายข้อมูลชื่อเดิม com.pkh.movieshelf ของพี่กัน (BUGS ข้อ 305 · src-tauri/src/app/rename.rs)
const env = { ...process.env, MOVIE_SHELF_BACKGROUND: "1", MEDIKAMMER_NO_MIGRATE: "1",
  WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9333 --disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows --disable-renderer-backgrounding" };

// 🛑 มีชั้นหนังตัวไหนเปิดอยู่ หยุดก่อนแตะอะไร · ตัวกันเปิดซ้อน (single instance) ส่งต่อให้ตัวที่เปิดอยู่แล้วดึงหน้าต่างนั้นขึ้นจอ
//   ตัวที่ติดตั้งปิดตัวเองทันที ต่อพอร์ตดีบักไม่ได้ และหน้าต่างของคนอื่นเด้ง (เจอ 11 พ.ย. 2569 ตัว debug ที่เปิดค้างไว้ตรวจชุด 2)
const running0 = spawnSync("powershell", ["-NoProfile", "-Command", "@(Get-CimInstance Win32_Process -Filter \"Name='medikammer.exe'\" | ForEach-Object { $_.ExecutablePath }) -join ' | '"], { encoding: "utf8" }).stdout.trim();
if (running0) {
  console.log(`🛑 หยุด ไม่ได้ติดตั้ง มี Medikammer เปิดอยู่ ${running0}`);
  console.log("ตัวกันเปิดซ้อนจะดึงหน้าต่างนั้นขึ้นจอ · ตัวทดสอบของแคลร์ปิดเองได้ ตัวที่พี่กันเปิดใช้อยู่ต้องบอกพี่กันแล้วรอ");
  process.exit(2);
}

/* ---------- 0 สำรองของตัวที่ติดตั้งไว้ในเครื่อง ---------- */
const PRODUCT = JSON.parse(readFileSync(resolve("src-tauri", "tauri.conf.json"), "utf8").replace(/\r\n/g, "\n")).productName;
const REG_KEYS = [`HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${PRODUCT}`, `HKCU\\Software\\pkh\\${PRODUCT}`];
const LINKS = [join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", `${PRODUCT}.lnk`), join(process.env.USERPROFILE, "Desktop", `${PRODUCT}.lnk`)];
const BAK = join(TMP, `Medikammer สำรองก่อนเทส-${Date.now()}`);
const OLD_DATA = [join(process.env.APPDATA, "com.pkh.movieshelf"), join(process.env.LOCALAPPDATA, "com.pkh.movieshelf")].map((p) => ({ p, had: existsSync(p) }));
mkdirSync(BAK, { recursive: true });
const regBak = REG_KEYS.map((k, i) => { const file = join(BAK, `reg${i}.reg`); return { k, file, had: spawnSync("reg", ["export", k, file, "/y"], { stdio: "ignore" }).status === 0 }; });
// ไฟล์ตั้งค่าของโปรแกรมใช้ร่วมกันทุกตัวที่ติดตั้ง (identifier เดียวกัน) · ตัวตรวจเปลี่ยนโฟลเดอร์หนังเป็นชุดทดสอบ ต้องคืนของเดิม
const CONF = join(process.env.APPDATA, JSON.parse(readFileSync(resolve("src-tauri", "tauri.conf.json"), "utf8").replace(/\r\n/g, "\n")).identifier);
const confBak = ["settings.json", "settings.json.bak"].map((n, i) => { const p = join(CONF, n), file = join(BAK, `conf${i}.json`); const had = existsSync(p); if (had) copyFileSync(p, file); return { p, file, had }; });
const lnkBak = LINKS.map((p, i) => { const file = join(BAK, `lnk${i}.lnk`); const had = existsSync(p); if (had) copyFileSync(p, file); return { p, file, had }; });
console.log(`สำรองของตัวที่ติดตั้งไว้ · รีจิสทรี ${regBak.filter((r) => r.had).length} จาก ${regBak.length} · ทางลัด ${lnkBak.filter((l) => l.had).length} จาก ${lnkBak.length} · ${BAK}`);
// ทางลัดคืนและตรวจผ่านโปรเซสนอกแพ็กเกจ · เครื่องมือของแคลร์รันในแพ็กเกจของ Claude (MSIX) เขียนใต้ AppData แล้วไปลงมุมมองของแพ็กเกจ
// ไม่ใช่ของจริง (เจอ 11 พ.ย. 2569 ทางลัดเมนูเริ่มของพี่กันหาย ตัวตรวจในแพ็กเกจมองไม่เห็นว่าหาย) · สคริปต์ไม่มีภาษาไทย ที่อยู่ส่งผ่านไฟล์ JSON
const LINK_PS = "param($job)\r\n$j = Get-Content -LiteralPath $job -Raw -Encoding UTF8 | ConvertFrom-Json\r\n$r = @()\r\n" +
  "foreach ($l in $j.links) {\r\n  if ($j.mode -eq 'restore') { if ($l.had) { Copy-Item -LiteralPath $l.file -Destination $l.p -Force } else { Remove-Item -LiteralPath $l.p -Force -ErrorAction SilentlyContinue } }\r\n" +
  "  $e = Test-Path -LiteralPath $l.p\r\n  $same = $false; if ($e -and $l.had) { $same = (Get-FileHash -LiteralPath $l.p).Hash -eq (Get-FileHash -LiteralPath $l.file).Hash }\r\n" +
  "  $r += [pscustomobject]@{ p = $l.p; had = $l.had; exists = $e; same = $same }\r\n}\r\nConvertTo-Json -InputObject @($r) | Out-File -LiteralPath $j.out -Encoding UTF8\r\n";
const outsideLinks = async (mode) => {
  const job = join(BAK, `links-${mode}.json`), out = join(BAK, `links-${mode}-out.json`), ps = join(BAK, "links.ps1");
  writeFileSync(ps, LINK_PS);
  writeFileSync(job, JSON.stringify({ mode, out, links: lnkBak.map((l) => ({ p: l.p, file: l.file, had: l.had })) }));
  rmSync(out, { force: true });
  spawnSync("powershell", ["-NoProfile", "-Command", `$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly; $s.ShowWindow = 0; Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ ProcessStartupInformation = $s; CommandLine = 'powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "${ps}" -job "${job}"' } | Out-Null`]);
  for (let i = 0; i < 60 && !existsSync(out); i++) await sleep(500);
  await sleep(300);
  return existsSync(out) ? JSON.parse(readFileSync(out, "utf8").replace(/\r\n/g, "\n").replace(/^﻿/, "")) : null;
};
const restore = async () => {
  for (const r of regBak) { spawnSync("reg", ["delete", r.k, "/f"], { stdio: "ignore" }); if (r.had) spawnSync("reg", ["import", r.file], { stdio: "ignore" }); }
  for (const x of confBak) { if (x.had) copyFileSync(x.file, x.p); else rmSync(x.p, { force: true }); }
  return outsideLinks("restore");
};
// ปิดหรือนับเฉพาะโปรแกรมที่รันจากโฟลเดอร์ทดสอบ · ส่งที่อยู่ผ่านตัวแปร ไม่ใส่ภาษาไทยในคำสั่ง
const testProcs = (kill) => spawnSync("powershell", ["-NoProfile", "-Command",
  "$p = @(Get-CimInstance Win32_Process -Filter \"Name='medikammer.exe'\" | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($env:CI_DEST, [StringComparison]::OrdinalIgnoreCase) }); " +
  (kill ? "$p | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }; " : "") + "$p.Count"],
  { env: { ...process.env, CI_DEST: DEST }, encoding: "utf8" }).stdout.trim();

/* ---------- 1 ติดตั้งแบบเงียบ ---------- */
const size = statSync(installer).size;
const t0 = Date.now();
const ins = spawnSync(installer, ["/S", `/D=${DEST}`], { env, windowsVerbatimArguments: true, timeout: 600000 });
const secs = ((Date.now() - t0) / 1000).toFixed(0);
const exe = existsSync(DEST) ? readdirSync(DEST).find((f) => f.toLowerCase().endsWith(".exe") && !f.toLowerCase().startsWith("uninstall")) : null;
check("ติดตั้งแบบเงียบลงโฟลเดอร์ที่เลือกได้ ไม่มีหน้าต่าง", ins.status === 0 && exe, `ตัวติดตั้ง ${installer.split("\\").pop()} ${(size / 1048576).toFixed(0)} MB · ใช้ ${secs} วินาที · ได้ ${exe ?? "ไม่มีไฟล์โปรแกรม"} · รหัส ${ins.status}`);
// เครื่องมือแผนเดิม 7 ไฟล์ กับตัวแปลงเสียงของแผนเสียงและซับ 8 ไฟล์ (flac กับ DLL ประกอบ lame กับ DLL ประกอบ opusenc wavpack MACDll64 13.72 ชุด TAK ทั้ง zip) · รวมตอนนี้ 33 ไฟล์
const toolNames = ["mkvmerge.exe", "mkvextract.exe", "mkvpropedit.exe", "ffmpeg.exe", "ffprobe.exe", "MediaInfo.exe", "LIBCURL.DLL",
  "flac.exe", "libFLAC.dll", "lame.exe", "libmpg123-0.dll", "opusenc.exe", "wavpack.exe", "wvunpack.exe", "MACDll64.dll", "TAK_2.3.3.zip", "qaac64.exe", "refalac64.exe", "libsoxr64.dll",
  // libheif ตัวจริงกับไฟล์ที่มันต้องใช้ บันทึกรูปกราฟเป็น HEIC (9 ไฟล์)
  "heif.dll", "libx265.dll", "libde265.dll", "aom.dll", "dav1d.dll", "libsharpyuv.dll", "msvcp140.dll", "vcruntime140.dll", "vcruntime140_1.dll",
  // libmpv ตัวเล่นหนังในหน้าแก้ซับ (BUGS ข้อ 111)
  "libmpv-2.dll",
  // ตัวสร้าง PGS (BUGS ข้อ 118 ถึง 123) · SUPer ตัวเปิดกับค่าตั้ง use_gpu=0 · SeConv ของ Subtitle Edit 3 ไฟล์
  "super/SUPer_CLI.exe", "super/config.ini", "seconv/seconv.exe", "seconv/libSkiaSharp.dll", "seconv/libHarfBuzzSharp.dll",
  // ตัวแปลงซับภาพเป็นซับภาพ (BUGS ข้อ 125) ไฟล์เดียว รวม Qt ไว้ในตัว
  "bdsup2sub/bdsup2sub++.exe"];
const toolDiff = toolNames.filter((t) => !existsSync(join(DEST, "tools", t)) || fileSha(join(DEST, "tools", t)) !== fileSha(resolve("src-tauri", "tools", t)));
// SUPer เป็นโปรแกรม Python ห่อทั้งโฟลเดอร์ (ราว 300 MB) ขาดไฟล์ไหนเปิดไม่ขึ้น นับไฟล์ทั้งโฟลเดอร์เทียบกับต้นฉบับ
const countFiles = (d) => existsSync(d) ? readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).length : 0;
const supSrc = countFiles(resolve("src-tauri", "tools", "super")), supDst = countFiles(join(DEST, "tools", "super"));
check("โฟลเดอร์ SUPer ลงครบทุกไฟล์เท่าต้นฉบับ", supSrc > 100 && supDst === supSrc, `ต้นฉบับ ${supSrc} ไฟล์ ลงแล้ว ${supDst} ไฟล์`);
// ระบบ OCR ซับรูป (แผน OCR ขั้น 0) โฟลเดอร์ ocr ทั้งโฟลเดอร์ นับไฟล์เทียบต้นฉบับ และตัวหลักแต่ละตัวต้องมีค่า hash ตรง
const ocrSrc = countFiles(resolve("src-tauri", "tools", "ocr")), ocrDst = countFiles(join(DEST, "tools", "ocr"));
const ocrKey = ["ocr/onnxruntime/onnxruntime.dll", "ocr/paddle/PP-OCRv6_small_rec/inference.onnx", "ocr/paddle/th_PP-OCRv5_mobile_rec/inference.onnx", "ocr/paddle/PP-OCRv6_medium_det/inference.onnx",
  "ocr/tesseract/tesseract.exe", "ocr/tesseract/tessdata/tha.traineddata", "ocr/tesseract/tessdata/jpn_vert.traineddata", "ocr/hunspell/th_TH.dic", "ocr/Ocr/Latin.nocr", "ocr/Ocr/Latin.db", "ocr/Dictionaries/eng_OCRFixReplaceList.xml"];
const ocrDiff = ocrKey.filter((t) => !existsSync(join(DEST, "tools", t)) || fileSha(join(DEST, "tools", t)) !== fileSha(resolve("src-tauri", "tools", t)));
check("โฟลเดอร์ OCR ลงครบทุกไฟล์เท่าต้นฉบับ ตัวรัน โมเดล Tesseract พจนานุกรม ฐาน nOCR ค่า hash ตรง", ocrSrc > 150 && ocrDst === ocrSrc && ocrDiff.length === 0, `ต้นฉบับ ${ocrSrc} ไฟล์ ลงแล้ว ${ocrDst} ไฟล์${ocrDiff.length ? ` · ไม่ตรง ${ocrDiff.join(" ")}` : ""}`);
const lic = existsSync(join(DEST, "tools", "licenses")) ? readdirSync(join(DEST, "tools", "licenses")).length : 0;
check(`เครื่องมือ ${toolNames.length} ไฟล์ลงครบ (รวมตัวแปลงเสียง) ค่า hash ตรงกับที่โหลดมา (vendor/README.md) · มีไฟล์สัญญาอนุญาต`, toolDiff.length === 0 && lic > 0, toolDiff.length ? `ไม่ตรง ${toolDiff.join(" ")}` : `ครบ ${toolNames.length} ไฟล์ · สัญญาอนุญาต ${lic} ไฟล์`);
const uninst = existsSync(DEST) ? readdirSync(DEST).find((f) => f.toLowerCase().startsWith("uninstall")) : null;
check("มีตัวถอนการติดตั้งในโฟลเดอร์ที่ลง", !!uninst, uninst ?? "ไม่มี");

/* ---------- 2 เปิดตัวที่ติดตั้งแบบอยู่หลังสุด ---------- */
// ปิดตัวที่เปิดค้างก่อน (ตัวติดตั้งอาจเปิดให้เอง) แล้วเปิดใหม่ด้วยตัวแปรอยู่หลังสุด
testProcs(true);
await sleep(800);
const app = spawn(join(DEST, exe), [], { env, detached: true, stdio: "ignore" }); // หน้าต่างโปรแกรมจริง
app.unref();
let c = null;
for (let i = 0; i < 60 && !c; i++) { try { c = await connect(); } catch { await sleep(1000); } }
check("เปิดตัวที่ติดตั้งได้ ต่อพอร์ตดีบักได้ (หน้าต่างอยู่หลังสุด ไม่ขึ้นจอ)", !!c);
if (c) {
  const q = (js) => c.evaluate(`(() => { ${js} })()`);
  const inv = (cmd, args = {}) => c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
  const waitFor = async (js, ms = 30000) => { for (let t = 0; t < ms; t += 200) { try { if (await q(js)) return true; } catch { /* หน้ายังโหลด */ } await sleep(200); } return false; };
  await waitFor("return !!window.__TAURI_INTERNALS__", 30000);
  const origin = await q("return location.origin");
  check("หน้าจอโหลดจากในตัวโปรแกรม ไม่ใช่เซิร์ฟเวอร์ทดสอบ", origin === "http://tauri.localhost", origin);
  const tools = await inv("check_tools");
  check("ตัวที่ติดตั้งเรียกเครื่องมือทั้ง 6 ตัวได้ พร้อมเลขรุ่น", tools.length === 6 && tools.every((t) => t.ok), tools.map((t) => `${t.name} ${t.ok ? "พร้อม" : "ไม่พร้อม"}`).join(" · "));
  // ตัวแปลงเสียง (แผนเสียงและซับ ขั้น 9) · ตัวที่แนบมาเรียกได้ทุกตัว Monkey's Audio ถามรุ่นจาก DLL ได้ · คำสั่งหน้าแปลงเสียงมีในตัวจริง
  const encs = await inv("encoders_status");
  const encOk = ["flac", "opusenc", "lame", "wavpack", "MACDll64", "Takc", "refalac64", "ffmpeg"].every((n) => encs.find((e) => e.name === n)?.ok);
  const ver = (n) => encs.find((e) => e.name === n)?.version;
  const takcSha = existsSync(join(TAK_DIR, "Takc.exe")) ? fileSha(join(TAK_DIR, "Takc.exe")) : "ไม่มีไฟล์";
  check("ตัวที่ติดตั้งเรียกตัวแปลงเสียงที่แนบมาได้ครบ flac opusenc lame wavpack Monkey's Audio 13.72 TAK 2.3.3 ffmpeg พร้อมเลขรุ่น · Takc.exe แตกจาก zip ที่แนบมาใหม่ hash ตรง พร้อมสัญญาอนุญาต",
    encOk && ver("MACDll64") === "13.72" && ver("Takc") === "2.3.3" && encs.find((e) => e.name === "Takc")?.source === "bundled" && takcSha === TAKC_SHA && existsSync(join(TAK_DIR, "Readme.html")),
    `${encs.map((e) => `${e.name} ${e.ok ? e.version : "ไม่มี"}`).join(" · ")} · Takc.exe ${takcSha.slice(0, 16)}`);
  const probe = await inv("convert_probe", { path: resolve("test-media", "สร้าง", "เสียงซับ", "เพลงทดสอบ 96k.flac") }).then((f) => `${f.codec} ${f.tags.length} ช่อง ปก ${!!f.cover}`, (e) => "ผิด " + String(e));
  check("ตัวที่ติดตั้งอ่านไฟล์เสียงเข้าคิวแปลงได้ (ข้อมูลเพลงกับปก)", probe.startsWith("flac 5 ช่อง ปก true"), probe);
  const fakeFree = await inv("dev_fake_free", { bytes: 0 }).then(() => "เรียกได้", (e) => String(e));
  check("คำสั่งหลอกที่ว่างสำหรับเทส (dev_fake_free) ไม่มีในตัวติดตั้งจริง", !fakeFree.includes("เรียกได้"), fakeFree.slice(0, 80));
  const devCmd = await inv("dev_set_check", { path: "x", status: "ok" }).then(() => "เรียกได้", (e) => String(e));
  check("คำสั่งสำหรับเทส (dev_set_check graph_dev_forget) ไม่มีในตัวติดตั้งจริง", !devCmd.includes("เรียกได้"), devCmd.slice(0, 80));
  await inv("set_settings", { patch: { folders: [MOVIES], viewMode: "grid", coverSize: "m", coverOrient: "tall", rescanOnStart: true } });
  await c.evaluate("location.hash = ''; location.reload()"); await sleep(2500);
  const shelfOk = await waitFor("return document.querySelectorAll('.book[data-movie]').length === 1 && !!document.querySelector('.book .cover.has-img img')?.naturalWidth", 60000);
  check("ตัวที่ติดตั้ง อ่านโฟลเดอร์หนังขึ้นชั้น ปกโหลดได้ภายใต้กติกาความปลอดภัยของตัวจริง", shelfOk, await q("return [...document.querySelectorAll('.book[data-movie]')].map((b) => b.dataset.movie).join(' · ')"));
  await c.shot(`${OUT}/01-ตัวที่ติดตั้ง-ชั้นวาง.png`, null, 0);

  // ปิดโปรแกรมระหว่างห่อเป็น MKV ไฟล์ใหญ่ (ผู้ช่วยตรวจโค้ดข้อ 2) · เดิมปิดทันที ไฟล์ .partial ค้าง · ตอนนี้ต้องรองานลบไฟล์ที่ทำค้างก่อนปิด
  // ไฟล์ใหญ่ราว 1.6 GB ต่อจากคลิปเดิมแบบไม่แปลงใหม่ (แบบตัวเทสขั้น 4) · สั่งปิดผ่านคำสั่งเดียวกับปุ่ม หยุดงานแล้วปิดโปรแกรม
  // ไดรฟ์เหลือน้อยใช้ไฟล์ 0.8 GB แทน งานต้องมีที่ทั้งไฟล์เดิมกับไฟล์ใหม่ ไม่งั้นโปรแกรมไม่เริ่มงาน ข้อนี้ไม่ได้เทสจริง (BUGS ข้อ 840.3)
  const st = statfsSync(MOVIES), copies = st.bavail * st.bsize > 4e9 ? 100 : 50;
  const big = join(MOVIES, "หนังยาว (2020).mp4");
  const list = join(TMP, "__list-install.txt");
  writeFileSync(list, Array.from({ length: copies }, () => `file '${resolve("test-media", "สร้าง", "หนัง", "The Last Orchard (2022).mp4").replace(/\\/g, "/")}'`).join("\n"));
  spawnSync(resolve("src-tauri", "tools", "ffmpeg.exe"), ["-v", "error", "-nostdin", "-n", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", big]);
  rmSync(list, { force: true });
  const bigSha = fileSha(big);
  const partials = () => readdirSync(MOVIES).filter((f) => f.endsWith(".partial"));
  const info = await inv("poster_open", { path: resolve("test-media", "สร้าง", "รูป", "poster.jpg") });
  await inv("poster_render", { req: { geo: { rotate: 0, flip: false, mode: "crop", x: info.crop[0], y: info.crop[1], w: info.crop[2], h: info.crop[3], pad: "#ffffff" }, format: "jpg", quality: 90, choose: true, sizes: false } });
  // จดผลของคำสั่งไว้ในหน้า ถ้างานล้มก่อนเริ่มเขียนไฟล์ จะรู้ว่าล้มเพราะอะไร (เดิมทิ้งผลเงียบ · ตกครั้งแรกรุ่น 0.10.5 ไม่เห็น .partial ภายใน 10 วินาที)
  c.evaluate(`window.__applyRes = null; window.__TAURI_INTERNALS__.invoke('poster_apply', { req: { path: ${JSON.stringify(big)}, output: 'mkv', checkSource: false, checkOutput: true, original: 'keep', drop: [] } }).then(() => { window.__applyRes = 'สำเร็จ'; }, (e) => { window.__applyRes = 'ล้ม ' + JSON.stringify(e); })`).catch(() => {});
  let sawPartial = false;
  const tApply = Date.now();
  for (let i = 0; i < 300 && !sawPartial; i++) { await sleep(100); sawPartial = partials().length > 0; }
  const applyNote = `เห็น .partial หลังสั่ง ${((Date.now() - tApply) / 1000).toFixed(1)} วินาที · ผลคำสั่งตอนนั้น ${await q("return String(window.__applyRes)").catch(() => "อ่านไม่ได้")}`;
  await sleep(300);
  const tClose = Date.now();
  await c.evaluate("window.__TAURI_INTERNALS__.invoke('force_close')").catch(() => {});
  const running = () => testProcs(false) !== "0";
  let closed = false;
  for (let i = 0; i < 60 && !closed; i++) { await sleep(500); closed = !running(); }
  const closeSecs = ((Date.now() - tClose) / 1000).toFixed(1);
  check("กด หยุดงานแล้วปิดโปรแกรม ระหว่างห่อเป็น MKV ไฟล์ใหญ่ · โปรแกรมรองานหยุดแล้วปิดเอง ไฟล์ที่ทำค้างถูกลบ ไม่มีไฟล์ใหม่ ไฟล์เดิม hash เท่าเดิม",
    sawPartial && closed && partials().length === 0 && !existsSync(join(MOVIES, "หนังยาว (2020).mkv")) && fileSha(big) === bigSha,
    `เห็น .partial ก่อนปิด ${sawPartial} · ${applyNote} · ปิดเองใน ${closeSecs} วินาที ${closed} · .partial ที่เหลือ ${partials().length}`);
  await c.close?.();
}
testProcs(true);
await sleep(1500);

/* ---------- 3 ถอนการติดตั้งแบบเงียบ ไม่ลบไฟล์หนัง ---------- */
if (uninst) {
  spawnSync(join(DEST, uninst), ["/S"], { env, windowsVerbatimArguments: true, timeout: 300000 });
  // ตัวถอนของ NSIS คัดลอกตัวเองไปรันแยก รอจนไฟล์โปรแกรมหาย
  for (let i = 0; i < 120 && existsSync(join(DEST, exe ?? "x")); i++) await sleep(500);
  // ตัวถอนที่แยกไปรันลบทางลัดตามหลังไฟล์โปรแกรม รอจนตัวถอนจบจริง ไม่งั้นคืนทางลัดแล้วโดนลบซ้ำ (เจอ 11 พ.ย. 2569)
  for (let i = 0; i < 120; i++) {
    const n = spawnSync("powershell", ["-NoProfile", "-Command", "@(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like '*\\~nsu*' }).Count"], { encoding: "utf8" }).stdout.trim();
    if (n === "0") break;
    await sleep(500);
  }
  await sleep(1500);
  const left = existsSync(DEST) ? readdirSync(DEST) : [];
  check("ถอนการติดตั้งแบบเงียบ ไฟล์โปรแกรมกับเครื่องมือหายหมด", !existsSync(join(DEST, exe ?? "x")) && !existsSync(join(DEST, "tools", "ffmpeg.exe")), left.length ? `เหลือ ${left.join(" ")}` : "โฟลเดอร์ว่างหรือถูกลบ");
  check("ถอนการติดตั้งแล้ว ไฟล์หนังในโฟลเดอร์ชั้นวางยังอยู่ ค่า hash เท่าเดิม", existsSync(join(MOVIES, "Harbor Lights (2021).mkv")) && movieSha() === sha0, sha0.slice(0, 16));
}

/* ---------- 4 คืนทางลัดกับรายการของตัวที่ติดตั้งไว้ ---------- */
// ข้อมูลชื่อเดิมของพี่กันต้องอยู่ที่เดิมครบ ตัวทดสอบห้ามย้าย (BUGS ข้อ 305)
check("ข้อมูลชื่อเดิม com.pkh.movieshelf ของพี่กันอยู่ที่เดิม ตัวทดสอบไม่ได้ย้าย", OLD_DATA.every((d) => existsSync(d.p) === d.had), OLD_DATA.map((d) => `${d.p} ${d.had ? "มีก่อนเทส" : "ไม่มีก่อนเทส"} ${existsSync(d.p) ? "ยังอยู่" : "ไม่อยู่"}`).join(" · "));
const lnkOut = await restore();
const regBack = regBak.every((r) => (spawnSync("reg", ["query", r.k], { stdio: "ignore" }).status === 0) === r.had);
const confBack = confBak.every((x) => existsSync(x.p) === x.had && (!x.had || fileSha(x.p) === fileSha(x.file)));
// ทางลัดตรวจจากโปรเซสนอกแพ็กเกจ คือของจริงของพี่กัน
const lnkBack = !!lnkOut && lnkOut.length === lnkBak.length && lnkOut.every((l) => l.exists === l.had && (!l.had || l.same));
check("คืนทางลัด รายการในหน้าถอนโปรแกรม ค่าที่จำโฟลเดอร์ และไฟล์ตั้งค่า ของตัวที่ติดตั้งไว้ในเครื่องให้เหมือนก่อนเทส", regBack && lnkBack && confBack, `รีจิสทรี ${regBack ? "เหมือนเดิม" : "ไม่เหมือน"} · ทางลัด ${lnkBack ? "เหมือนเดิม" : "ไม่เหมือน"} · ไฟล์ตั้งค่า ${confBack ? "เหมือนเดิม" : "ไม่เหมือน"} · สำรองอยู่ ${BAK}`);
if (regBack && lnkBack && confBack) rmSync(BAK, { recursive: true, force: true });

const pass = results.filter((r) => r.pass).length;
console.log(`\nผ่าน ${pass} จาก ${results.length}`);
// ผ่านครบ ลบโฟลเดอร์หนังเทส (มีไฟล์ 1.6 GB) กับโฟลเดอร์ที่ลง · ไม่ผ่านเก็บไว้ดู (เดิมค้างทุกรอบ ดิสก์ลูกเดียวกับ C เจอ 11 พ.ย. 2569)
if (pass === results.length) { rmSync(MOVIES, { recursive: true, force: true }); rmSync(DEST, { recursive: true, force: true }); }
writeFileSync(`${OUT}/ผลเทส.json`, JSON.stringify(results, null, 1));
process.exit(pass === results.length ? 0 : 1);
