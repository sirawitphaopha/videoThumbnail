// แก้บั๊กสีส้มรอบสามของรายงาน AUDIT-2026-12-12 (BUGS ข้อ 443 · เขียน 12 ธ.ค. 2569)
// อ่านซอร์สอย่างเดียว ใช้ได้บนเครื่องคลาวด์ ไม่ต้องเปิดโปรแกรม · พฤติกรรมจริงตรวจด้วยเทส Rust กับ check-imgconv บนคอม
//   ข้อ 11 FANZA เอาเรื่องที่รหัสตรง (เทส Rust javmeta/tests.rs fanza_picks_matching_item_not_first)
//   ข้อ 26 แก้พจนานุกรมแล้วงาน OCR โหลดใหม่ (เทส Rust ocr/ocrjob/tests.rs user_dict_edit_drops_loaded_fixer)
//   ข้อ 23 เลื่อนเวลาติดลบกับ Subtitle Edit ปิดปุ่มแปลงพร้อมเหตุผล สลับกลางคันหยุดก่อน (check-imgconv.mjs ข้อ 23 บนคอม)
//   ข้อ 20 บันทึกซ้ำเป็นชนิดอื่นได้ (เทส Rust grab/names_tests.rs save_again_as_other_format)
//   ข้อ 18 ที่ว่างตามขนาดแทร็กจริง (เทส Rust media/extract/tests.rs small_track_needs_small_space)
// node scripts/check-audit-443.mjs
import { readFileSync } from "fs";

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const rd = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n"); // เครื่อง Windows ที่ core.autocrlf เปิดได้ CRLF ข้อตรวจที่มี \n ในตัวค้นหาตกทั้งที่โค้ดถูก (BUGS ข้อ 500)
const slice = (s, a, b) => {
  const i = s.indexOf(a);
  return i < 0 ? "" : s.slice(i, b ? s.indexOf(b, i + a.length) : undefined);
};

const fj = rd("src-tauri/src/app/javmeta/fetch_json.rs");
const fz = slice(fj, "pub fn parse_fanza_json", "let info = item");
check(
  "ข้อ 11 FANZA หาเรื่องที่ content_id ตรงด้วย same_code ไม่หยิบเรื่องแรก",
  fz.includes("same_code(&c, fallback_code)") && !fz.includes("arr.first()"),
  fz.slice(0, 200),
);
check("ข้อ 11 ไม่มีเรื่องที่ตรง คืนข้อผิดพลาดบอกจำนวนเรื่อง", fz.includes("ไม่มีเรื่องที่รหัสตรงกับ"), null);

const ud = rd("src-tauri/src/ocr/userdict.rs");
check(
  "ข้อ 26 ลบคำจากหน้าตั้งค่าแล้วปิดตัวแก้คำที่โหลดค้าง",
  slice(ud, "pub fn user_dict_remove", "\n}").includes("forget_fix()"),
  null,
);
check(
  "ข้อ 26 แก้หรือเพิ่มคำจากหน้าตั้งค่าแล้วปิดตัวแก้คำที่โหลดค้าง",
  slice(ud, "pub fn user_dict_set", "\n}").includes("forget_fix()"),
  null,
);
check(
  "ข้อ 26 forget_fix ล้าง Session.fix",
  /fn forget_fix\(&mut self\) \{\s*self\.fix = None;\s*\}/.test(rd("src-tauri/src/ocr/ocrjob/session.rs")),
  null,
);

const run = rd("src/components/imgconv/useIcvRun.ts"),
  left = rd("src/components/imgconv/IcvSizeTime.tsx");
check(
  "ข้อ 23 เลื่อนเวลาติดลบกับ Subtitle Edit ปุ่มแปลงกดไม่ได้พร้อมเหตุผล",
  run.includes("const delayBad = se && opts.delay < 0;") && /delayBad \? DELAY_SE/.test(run),
  null,
);
const fb = slice(
  run,
  "setBdBad(true);\n        if (!tools?.seconvOk) throw e;",
  'r = await imgApi.convert({ ...icvReq(hk, "seconv")',
);
check(
  "ข้อ 23 สลับเป็น Subtitle Edit กลางคันตอนเลื่อนเวลาติดลบ หยุดบอกก่อน ไม่เขียนไฟล์",
  fb.includes("if (opts.delay < 0) throw"),
  fb,
);
check(
  "ข้อ 23 ช่องเลื่อนเวลาบอกว่าค่าติดลบใช้กับ Subtitle Edit ไม่ได้",
  /se && opts\.delay < 0 && \(\s*<span/.test(left) && left.includes("data-icv-delay-bad"),
  null,
);

// แยกไฟล์แล้ว ชื่อไฟล์อยู่ save_name.rs บันทึกทีละภาพอยู่ save_one.rs (BUGS ข้อ 977.4 980)
const sv = rd("src-tauri/src/grab/save_name.rs"),
  one = rd("src-tauri/src/grab/save_one.rs");
check(
  "ข้อ 20 ตัวบันทึกนับว่ามีแล้วเฉพาะไฟล์นามสกุลเดียวกัน",
  one.includes("&same_ext(found, out_ext(c.fmt, c.rich, c.fi.png16)),"),
  null,
); // รุ่น 0.13.12 เพิ่ม png16 (BUGS ข้อ 482.9)
const oe = slice(sv, "pub fn out_ext", "\n}");
check(
  "ข้อ 20 นามสกุลตรงกับที่ตัวบันทึกเขียน (tiff เป็น tif · HDR เป็น heic)",
  oe.includes('"tiff" => "tif"') &&
    /if rich \{\s*return if fmt == "png" && png16 \{ "png" \} else \{ "heic" \};/.test(oe),
  oe,
); // HDR เป็น heic เว้นตั้ง PNG 16 บิต (BUGS ข้อ 482.9)

const ex = rd("src-tauri/src/media/extract/mod.rs");
check(
  "ข้อ 18 ที่ว่างคิดจากขนาดจริงของแทร็กหรือไฟล์แนบ",
  ex.includes("let need = need_space(&it.kind, src_size, j.as_ref().and_then(|j| known_bytes(j, it)));"),
  null,
);
const ns = slice(ex, "pub fn need_space", "\n}\n");
check("ข้อ 18 ซับ บท ชิ้นเวลา ที่ไม่รู้ขนาด เพดาน 256 MB", ns.includes('"text" | "menu" | "timestamps" => (256u64 << 20)'), ns);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
