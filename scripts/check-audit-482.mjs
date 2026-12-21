// ข้อตรวจโค้ดของ AUDIT-2026-12-12 ข้อ 82 83 (BUGS ข้อ 482.7 482.8) · ฝั่ง Rust ที่ cargo test บนเครื่องคลาวด์รันไม่ได้ทั้งชุด
// ตัวคิดล้วนมีเทสใน src-tauri/src/media/extract/multi_tests.rs กับ src-tauri/src/media/check/tests.rs
// รัน node scripts/check-audit-482.mjs
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const rd = (f) => readFileSync(join(ROOT, f), "utf8").replace(/\r\n/g, "\n");
let pass = 0,
  failN = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else failN++;
  console.log(`${ok ? "ผ่าน" : "ตก  "} ${name}${ok ? "" : "  " + info}`);
};

const ext = rd("src-tauri/src/media/extract/mod.rs");
const multi = rd("src-tauri/src/media/extract/multi.rs");
const one = rd("src-tauri/src/media/extract/one.rs");
const scan = rd("src-tauri/src/media/check/scan.rs");

// 82
check(
  "82 ชิ้นที่รวมได้ของ MKV รอเข้ากลุ่ม ไม่แยกทันที",
  /if let Some\(mode\) = mode_of\(src_mkv, it\) \{[\s\S]{0,900}pending\.push\(Pending/.test(ext),
);
check(
  "82 ก่อนแยกชิ้นเดี่ยว รันกลุ่มที่รอก่อน ลำดับตามรายการ",
  /if !flush\(&tools, &src, j\.as_ref\(\), &mut pending, &mut r, &emit, &stop\) \{ break; \}\s*pending_need = 0;\s*match place_item/.test(
    ext,
  ),
);
check(
  "82 กลุ่มที่ค้างท้ายรายการถูกรัน กดหยุดแล้วไม่รัน",
  /if !cancelled \{ flush\(/.test(ext) && /else \{ for p in pending \{ r\.states\[p\.i\] = "cancelled"/.test(ext),
);
check("82 เช็กที่ว่างรวมขนาดของกลุ่มที่รอ", /if free < want/.test(ext) && /let want = [^;]*pending_need/.test(ext));
check(
  "82 กลุ่มใช้ mkvextract คำสั่งเดียว อ่าน mkvmerge -J ครั้งเดียว",
  /run_job\(tools, "mkvextract", &group_args\(src, &specs\)/.test(multi) &&
    (multi.match(/mkv_json\(/g) ?? []).length === 1,
);
check(
  "82 ไฟล์ทำค้างของกลุ่มจดลงทะเบียนไฟล์ทำค้างทุกไฟล์ และ VobSub ได้สองไฟล์ตามชนิดจริง",
  /outs_each\.iter\(\)\.flatten\(\)\.map\(\|t\| crate::app::inflight::track/.test(multi) &&
    /eq_ignore_ascii_case\("S_VOBSUB"\)/.test(multi) &&
    /if vob \{ vobsub_outputs\(&partial\)/.test(multi),
);
check(
  "82 ตัวรันเครื่องมือใช้ร่วมกับ extract_one ตัวเดียว",
  /run_job\(tools, tool, &args, outs, ff_dur, on, stop\)/.test(one) && (one.match(/fn run_job/g) ?? []).length === 1,
);
check(
  "82 ย้ายเข้าชื่อจริงตัวเดียวกับ place_item ไม่เขียนทับ",
  /Ok\(Placed::Done\(move_made\(&made, target\)\?\)\)/.test(ext) && /move_no_replace/.test(multi),
);
// 83
check(
  "83 รอบหยาบ ffmpeg ใส่ -err_detect crccheck+bitstream ก่อน -i",
  /ERR_DETECT\[0\]\.into\(\), ERR_DETECT\[1\]\.into\(\), "-i"\.into\(\)/.test(scan),
);
check(
  "83 รอบหาเวลาแม่น ffprobe ใส่ตัวเลือกเดียวกัน",
  /"compact=p=0"\.into\(\),\s*ERR_DETECT\[0\]\.into\(\),\s*ERR_DETECT\[1\]\.into\(\),\s*path\.into\(\)/.test(
    rd("src-tauri/src/media/check/exact.rs"),
  ),
);
check(
  "83 ค่าตัวเลือกตรวจ CRC กับโครงข้อมูล ไม่มี explode",
  /ERR_DETECT: \[&str; 2\] = \["-err_detect", "crccheck\+bitstream"\]/.test(scan) && !/explode"/.test(scan),
);
check(
  "83 บรรทัด Last message repeated ไม่นับเป็นจุดเสียใหม่",
  /if l\.starts_with\("Last message repeated"\) \{ return None; \}/.test(scan),
);
console.log(`\nผ่าน ${pass} จาก ${pass + failN} ข้อ`);
process.exit(failN ? 1 : 0);
