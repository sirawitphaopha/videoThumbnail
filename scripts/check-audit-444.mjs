// แก้บั๊กสีส้มที่ตอนแรกแคลร์บอกให้ลองบนคอมก่อน (BUGS ข้อ 444 · เขียน 12 ธ.ค. 2569 · พี่กันสั่งแก้เลยแล้วค่อยเทสบนคอม)
// อ่านซอร์สอย่างเดียว ใช้ได้บนเครื่องคลาวด์ · พฤติกรรมจริงตรวจด้วยเทส Rust · ภาพกับสีจริงต้องลองบนคอม
//   ข้อ 9  รหัสเดียวกันหลายไฟล์ จับคู่ปกทุกไฟล์ (เทส Rust javmeta/tests.rs cover_rec_keeps_every_file_of_code)
//   ข้อ 17 ภาพตรงเฟรมใช้แปลงแสง HDR เมทริกซ์สี และแก้ SAR ชุดเดียวกับภาพเล็ก (เทส Rust video/vidframes_tests.rs)
//   ข้อ 19 ไฟล์ไม่ติดป้ายเมทริกซ์ เดาแบบ mpv (เทส Rust grab/hdr_tests.rs untagged_matrix_guessed_like_mpv)
//   ข้อ 25 PNG พื้นทึบ พื้นกลายเป็นใสก่อนแบ่งบรรทัด (เทส Rust ocr/ocrsrc_tests.rs solid_black_png_splits_into_two_lines)
// node scripts/check-audit-444.mjs
import { readFileSync } from "fs";
import { has } from "./lib/src-has.mjs";

const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const rd = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const slice = (s, a, b) => {
  const i = s.indexOf(a);
  return i < 0 ? "" : s.slice(i, b ? s.indexOf(b, i + a.length) : undefined);
};

const J9 = "src-tauri/src/app/javmeta/",
  cov = rd(J9 + "covers.rs"),
  covPrep = rd(J9 + "covers_prepare.rs"),
  covLink = rd(J9 + "covers_link.rs"); // แยกไฟล์ตอน BUGS ข้อ 694
check("ข้อ 9 รายการปกมีช่อง movie_ids เก็บทุกไฟล์ของรหัส", /pub movie_ids: Vec<String>,/.test(cov), null);
check(
  "ข้อ 9 เตรียมปกรวมไฟล์เดิมของรหัสไว้ ไม่ทับด้วยไฟล์ล่าสุด",
  covPrep.includes("rec.movie_ids = merge_ids(old.as_ref(), movie_id);"),
  null,
);
const link = slice(covLink, "pub(super) async fn link(", "\n}\n");
check("ข้อ 9 จับคู่ปกวนทุกไฟล์ของรหัสที่ยังอยู่ในคลัง", link.includes("for id in &ids") && link.includes("all_ids(&rec)"), null);
check("ข้อ 9 รายการปกในตั้งค่าเห็นเรื่องที่มีไฟล์ใดไฟล์หนึ่งในคลัง", cov.includes("all_ids(r).iter().any(|i| ids.contains(i))"), null);
// ตัวบันทึกแยกไป javBatchSave.ts ตอนแบ่งก้อนยาว (BUGS ข้อ 454.1) อ่านสองไฟล์รวมกัน (แก้ตัวตรวจตาม BUGS ข้อ 464)
const batch =
  rd("src/pages/shelf/JavBatchDialog.tsx") +
  rd("src/pages/shelf/javBatchSave.ts") +
  rd("src/pages/shelf/useJavBatch.ts");
check(
  "ข้อ 9 หน้าดึงหลายเรื่องจับคู่ปกครั้งเดียวต่อรหัส และทุกไฟล์เห็นปก",
  has(batch, "linkedCodes.has(c.code)") && has(batch, "...(c.movieIds ?? [])"),
  null,
);

const hdr = rd("src-tauri/src/grab/hdr.rs");
const pre = slice(hdr, "pub fn sdr_pre", "\n}\n");
check(
  "ข้อ 19 ไฟล์ไม่ติดป้ายเมทริกซ์ ใส่ in_color_matrix ที่เดาได้",
  pre.includes("scale=in_color_matrix={}:in_range={range},format=rgb24,") && pre.includes("guess_matrix(c)"),
  pre,
);
check(
  "ข้อ 19 เดาแบบ mpv กว้าง 1280 ขึ้นไปหรือสูงเกิน 576 เป็น BT.709",
  slice(hdr, "pub fn guess_matrix", "\n}").includes(
    'if c.width >= 1280 || c.height > 576 { "bt709" } else { "bt601" }',
  ),
  null,
);
check("ข้อ 19 ffprobe อ่านกว้างกับสูงมาด้วย", hdr.includes("color_space,color_range,width,height"), null);

const vf = rd("src-tauri/src/video/vidframes.rs");
check(
  "ข้อ 17 ภาพตรงเฟรมใช้ frames_filter ไม่ย่อตรง ๆ",
  vf.includes("frames_filter(&crate::grab::hdr::color_of(tools, movie), h)") &&
    !vf.includes('format!("scale=-2:{h}").into()'),
  null,
);
check(
  "ข้อ 17 frames_filter แปลงแสง แก้ SAR ก่อนย่อ",
  slice(vf, "pub fn frames_filter", "\n}").includes(
    'format!("{}{},scale=-2:{h}", crate::grab::hdr::sdr_pre(c), crate::grab::calc::full_filter())',
  ),
  null,
);

const src = rd("src-tauri/src/ocr/ocrsrc.rs");
const fp = slice(src, "pub fn from_pngs", "\n}\n");
check("ข้อ 25 นำเข้า PNG ทำพื้นทึบให้ใสก่อนเก็บ", fp.includes("clear_solid_bg(&mut img);"), null);
check(
  "ข้อ 25 ภาพที่มีส่วนใสอยู่แล้วไม่แตะ",
  slice(src, "pub fn clear_solid_bg", "\n}\n").includes("if edge.iter().any(|p| p[3] < 200) { return false; }"),
  null,
);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
