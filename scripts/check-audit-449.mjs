// แก้บั๊กสีแดงข้อ 4 ของรายงาน AUDIT-2026-12-12 (BUGS ข้อ 449.1 · เขียน 12 ธ.ค. 2569 · พี่กันสั่งแก้ไปก่อนแล้วค่อยเทสบนคอม)
// อ่านซอร์สอย่างเดียว ใช้ได้บนเครื่องคลาวด์ · พฤติกรรมจริงตรวจด้วยเทส Rust media/check/tests.rs ffmpeg_dying_midway_is_not_clean
// ไฟล์ TS จริงที่ ffmpeg ตายกลางเรื่องต้องลองบนคอม (BUGS ข้อ 437.1 ②)
// node scripts/check-audit-449.mjs
import { readFileSync } from "fs";

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const slice = (s, a, b) => {
  const i = s.indexOf(a);
  return i < 0 ? "" : s.slice(i, b ? s.indexOf(b, i + a.length) : undefined);
};
const sc = readFileSync("src-tauri/src/media/check/scan.rs", "utf8").replace(/\r\n/g, "\n");

const ek = slice(sc, "pub(crate) fn exit_kind", "\n}");
check("ข้อ 4 ถอดไปแล้วล้ม นับเป็นตายกลางทาง ไม่ใช่ปกติ", ek.includes("else if !ok { Exit::Died }"), ek);
const rp = slice(sc, "fn rough_pass(", "\n}\n");
check("ข้อ 4 รอบแรกจดเหตุผลเมื่อ ffmpeg ตายกลางเรื่อง", rp.includes("Exit::Died => rough.died = Some(why())"), null);
const dp = slice(sc, "pub fn deep(", "\n}\n");
check("ข้อ 4 ตายกลางเรื่องนับเหมือนไฟล์ขาดตรงที่ถอดได้ถึง ไม่ขึ้นไม่พบที่เสีย", /\|\| died\.is_some\(\);/.test(sc), null);
check(
  "ข้อ 4 ผลตรวจบอกว่า ffmpeg หยุดถอดกลางเรื่องที่นาทีไหน",
  sc.includes("died_text(scan.last, w)") &&
    sc.includes("died_text(from, w)") &&
    sc.includes("ffmpeg หยุดถอดกลางเรื่องที่นาที"),
  null,
);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
