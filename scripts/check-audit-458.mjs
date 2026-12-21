// แก้สีเหลืองกลุ่มภาพ วิดีโอ ไฟล์ 6 ข้อในรายงาน AUDIT-2026-12-12 ข้อ 45 ถึง 50 (BUGS ข้อ 458 · เขียน 12 ธ.ค. 2569)
// อ่านซอร์ส และดึงฟังก์ชันหน้าจอมารันจริง ใช้ได้บนเครื่องคลาวด์ · พฤติกรรมฝั่ง Rust ตรวจด้วยเทส media/check/audit_tests.rs media/extract/ext_tests.rs media/fileinfo_tests.rs grab/hdr_tests.rs
// ของที่ต้องลองบนคอม MP4 HDR ที่ปกอยู่ก่อนแทร็กภาพ · TS M2TS ที่เวลาเริ่มไม่ใช่ศูนย์แล้วมีจุดเสีย · แยก MP2 WavPack ALAC ซับ DVB (BUGS ข้อ 458 ⏳)
// node scripts/check-audit-458.mjs
import { readFileSync } from "fs";
import { has } from "./lib/src-has.mjs";
import { stripTypeScriptTypes } from "node:module";
process.removeAllListeners("warning");

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const rd = (p) => {
  try {
    return readFileSync(p, "utf8").replace(/\r\n/g, "\n");
  } catch {
    return "";
  }
};
const slice = (s, a, b) => {
  const i = s.indexOf(a);
  return i < 0 ? "" : s.slice(i, b ? s.indexOf(b, i + a.length) : undefined);
};
const fnText = (src, head) => {
  const i = src.indexOf(head);
  if (i < 0) return "";
  const j = src.indexOf("\n}", i);
  return j < 0 ? "" : src.slice(i, j + 2);
};
const R = "src-tauri/src/";

const fi = rd(R + "media/fileinfo.rs"),
  one = rd(R + "media/extract/one.rs"),
  exm = rd(R + "media/extract/mod.rs");
const exact = rd("src-tauri/src/media/check/exact.rs"); // รอบหาเวลาแม่นแยกไฟล์แล้ว
check(
  "ข้อ 45 หน้า MediaInfo MP2 เป็น .mp2 WavPack .wv TTA .tta ALAC .m4a",
  ['return "mp2"', 'return "wv"', 'return "tta"', 'return "m4a"'].every((k) => fi.includes(k)) &&
    fi.includes('audio_ext(&get("Format"), &get("Format profile"))'),
  null,
);
check(
  "ข้อ 45 ซับ DVB เป็น .mks ไม่ใช่ .srt",
  has(fi, 'else if f.contains("dvb") || c.contains("S_DVBSUB") { "mks" }'),
  null,
);
check("ข้อ 45 MKV ALAC แยกเป็น .caf แบบที่ mkvextract เขียน", one.includes('else if c == "A_ALAC" { "caf" }'), null);
check(
  "ข้อ 45 ffmpeg เขียน mp2 wv tta m4a caf ได้ตรงชนิด",
  ['"mp2" => "mp2"', '"wv" => "wv"', '"tta" => "tta"', '"m4a" => "ipod"', '"caf" => "caf"'].every((k) =>
    one.includes(k),
  ),
  null,
);
check(
  "ข้อ 45 ไฟล์ MKV ไฟล์เดียวใช้ตารางนามสกุลเดียวกับแยกหลายไฟล์",
  exm.includes("let fit = j.and_then(|j| fit_item(j, info, it));") &&
    exm.includes("if let Some(f) = fit { x.ext = f.ext; }"),
  null,
);
const scan = rd(R + "media/check/scan.rs");
check(
  "ข้อ 46 อ่านเวลาเริ่มของไฟล์",
  scan.includes('"format=start_time"') &&
    scan.includes("let offset = if rough_spots.is_empty() { 0.0 } else { start_time(tools, path) };"),
  null,
);
check(
  "ข้อ 46 รอบสองบวกเวลาเริ่มตอนสั่ง ffprobe แล้วลบออกจากเวลาที่ได้",
  exact.includes("let (a, b) = (from + offset, to + offset);") &&
    exact.includes("last_t = rel_time(t, offset)") &&
    scan.includes("end + 15.0, offset, opts.crc, stop)"),
  null,
);
const ga = rd("src/pages/framegrab/grabActions.ts");
check(
  "ข้อ 47 บันทึกหลายภาพเช็กที่ว่างก่อน",
  slice(ga, "export async function saveFrames", "\n}").includes(
    'grabApi.space("save", gm.movie, items.length, gm.table.w, gm.table.h, !!plan.hdr)',
  ),
  null,
);
const fmt = rd("src/lib/format.ts");
const G = (() => {
  try {
    return new Function(
      stripTypeScriptTypes(
        fnText(fmt, "export function fmtSize(").replace(/^export /gm, "") +
          "\n" +
          fnText(ga, "export function spaceWarn(").replace(/^export /gm, ""),
      ) + "\nreturn { spaceWarn };",
    )();
  } catch (e) {
    return { err: String(e) };
  }
})();
const sw = G.spaceWarn ?? (() => "missing");
const w = sw({ ok: false, need: 5 * 1024 ** 3, free: 1024 ** 3, drive: "D", dir: "D:\\เฟรม" }, 300);
check(
  "ข้อ 47 ที่ว่างไม่พอขึ้นแถบแดงพร้อมตัวเลข ไดรฟ์ จำนวนภาพ",
  !!w &&
    w !== "missing" &&
    w.kind === "bad" &&
    w.title.includes("ไดรฟ์ D") &&
    w.title.includes("300 ภาพ") &&
    /ต้องใช้ราว .+ มีว่าง /.test(w.detail),
  w,
);
check(
  "ข้อ 47 ที่ว่างพอหรือเช็กไม่ได้ ไม่ขึ้นเตือน",
  sw({ ok: true, need: 1, free: 2, drive: "D", dir: "" }, 3) === null && sw(null, 3) === null,
  null,
);
const hdr = rd(R + "grab/hdr.rs");
check(
  "ข้อ 48 อ่านชนิดสีจาก V:0 ไม่นับรูปปก",
  hdr.includes('pub const COLOR_STREAM: &str = "V:0";') &&
    hdr.includes('"-select_streams", COLOR_STREAM,') &&
    !hdr.includes('"-select_streams", "v:0"'),
  null,
);
const wp = rd("src/pages/watch/WatchPage.tsx"),
  rp = rd("src/pages/framegrab/useRestCover.ts");
check(
  "ข้อ 49 หน้าดูหนังใช้รอบเดียวต่อหน้า ล้างภาพเก่าก่อนถอดใหม่ และล้างตอนเปลี่ยนเรื่อง",
  wp.includes("grabApi.clean(coverRun.current, null).catch(() => 0)") &&
    wp.includes("grabApi.full(gm.movie, coverRun.current,") &&
    !wp.includes("`wc${Date.now().toString(36)}`, nextGrabJob()") &&
    wp.includes("}, [w.movie]);"),
  null,
);
check(
  "ข้อ 49 ส่วนเลือกช่วงใช้รอบเดียวทั้งโปรแกรม ล้างภาพเก่าก่อนถอดใหม่",
  has(rp, "const PEEK_COVER_RUN =") && has(rp, "grabApi.clean(PEEK_COVER_RUN, null).catch(() => 0)"),
  null,
);
const st = rd(R + "media/check/structure.rs"),
  cm = rd(R + "media/check/mod.rs");
check(
  "ข้อ 50 ขนาดกล่องบวกแล้วล้น นับว่าโครงไฟล์เสีย",
  st.includes("let Some(end) = pos.checked_add(len) else {") && !st.includes("if pos + len > size"),
  null,
);
check(
  "ข้อ 50 ธงกำลังตรวจคืนเองตอนพัง",
  cm.includes("crate::app::lock::Running::take(&RUNNING)") && !cm.includes("RUNNING.store(false"),
  null,
);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
