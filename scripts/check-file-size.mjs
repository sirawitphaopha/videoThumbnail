// ตัวตรวจของตัวเฝ้าขนาดไฟล์ scripts/file-size.mjs (BUGS ข้อ 155 ขั้น 13 ผู้ช่วยตรวจทานเจอ)
// สร้างไฟล์ทดลองห้าแบบที่ตัวเฝ้าแบบเดิมนับพลาด รันตัวเฝ้า แล้วลบไฟล์ทดลองทิ้งทุกครั้ง (แม้ตัวตรวจล้ม)
// ก. ฟังก์ชันที่มีเนื้อเทมเพลตชิดซ้าย · ข. ฟังก์ชันในตัวห่อที่ปิดด้วย "  });" ที่ย่อหน้า · ค. ของที่ไม่ใช่ฟังก์ชันกับหน้าจอ React ไม่นับ (BUGS ข้อ 1270.4)
// ง. ส่วนเทส Rust อยู่ต้นไฟล์แล้วมีโค้ดจริงต่อ (เดิมไม่นับส่วนหลัง ไฟล์เกิน 600 หลุดตัวกัน) · จ. ฟังก์ชัน Rust ปิดด้วย } // ความเห็น (เดิมนับเลยไปถึง } ถัดไป)
// ใช้: node scripts/check-file-size.mjs · ไม่ต้องเปิดโปรแกรม
import { copyFileSync, writeFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, existsSync } from "fs";
import { homedir, tmpdir } from "os";
import { execFileSync } from "child_process";
import { join } from "path";
import { fileURLToPath } from "url";
import { CSS_MAX, CSS_WARN, cssRules } from "./lib/css-rules.mjs";

const ROOT = join(fileURLToPath(import.meta.url), "../..");
const rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("\n");
const T = {
  dir: join(ROOT, "src/__fstest"),
  rs1: join(ROOT, "src-tauri/src/__fstest.rs"),
  rs2: join(ROOT, "src-tauri/src/__fstest2.rs"),
};
const clean = () => {
  rmSync(T.dir, { recursive: true, force: true });
  rmSync(T.rs1, { force: true });
  rmSync(T.rs2, { force: true });
};
let pass = 0,
  fail = 0;
const check = (name, ok, detail = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : " · " + detail}`);
};

clean();
let out = "",
  code = null;
try {
  mkdirSync(T.dir, { recursive: true });
  writeFileSync(
    join(T.dir, "tpl.ts"),
    `export function tpl() {\n  const s = \`ก\n${rep(300, (i) => "บรรทัด" + i)}\n\`;\n  return s;\n}\n`,
  );
  // หน้าจอ React 440 บรรทัด ไม่ถึง 450 ต้องไม่ถูกเตือนอะไรเลย
  writeFileSync(
    join(T.dir, "Page.tsx"),
    `export function Page() {\n  return (\n    <div>\n${rep(434, (i) => "      <p>" + i + "</p>")}\n    </div>\n  );\n}\n`,
  );
  writeFileSync(
    join(T.dir, "close.ts"),
    `declare const make: (f: () => void) => void;\nexport const big = make(() => {\n${rep(300, (i) => "  const v" + i + " = " + i + ";")}\n  });\n`,
  );
  writeFileSync(join(T.dir, "iface.ts"), `export interface Big {\n${rep(250, (i) => "  f" + i + ": number;")}\n}\n`);
  writeFileSync(join(T.dir, "near.ts"), `${rep(500, (i) => "export const n" + i + " = " + i + ";")}\n`);
  writeFileSync(
    T.rs1,
    `#[cfg(test)]\nmod helpers {\n}\n${rep(700, (i) => "pub const C" + i + ": u32 = " + i + ";")}\n`,
  );
  writeFileSync(
    T.rs2,
    `fn small() {\n    let a = 1;\n} // จบ\n${rep(250, (i) => "// เว้น " + i)}\nfn other() {\n    let b = 2;\n}\n`,
  );
  try {
    out = execFileSync(process.execPath, [join(ROOT, "scripts/file-size.mjs"), "--blocks"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    code = 0;
  } catch (e) {
    out = String(e.stdout ?? "") + String(e.stderr ?? "");
    code = e.status ?? 1;
  }
} finally {
  clean();
}
check("ก. ฟังก์ชันที่มีเนื้อเทมเพลตชิดซ้าย วัดได้ 305 บรรทัด", /src\/__fstest\/tpl\.ts tpl บรรทัด 1 ยาว 305 บรรทัด/.test(out));
check('ข. ก้อนที่ปิดด้วย "  });" วัดได้ 302 บรรทัด', /src\/__fstest\/close\.ts big บรรทัด 2 ยาว 302 บรรทัด/.test(out));
check("ค. interface ยาว 252 บรรทัดไม่ใช่ฟังก์ชัน ไม่ถูกนับ", !/__fstest\/iface\.ts/.test(out));
check("ค2. หน้าจอ React ก้อนเดียว 440 บรรทัด ไม่ถูกเตือน", !/__fstest\/Page\.tsx/.test(out));
check("ค3. ไฟล์ 500 บรรทัดขึ้นในกลุ่มเกิน 450", /เกิน 450 บรรทัด[^\n]*\n(  .*\n)*  src\/__fstest\/near\.ts 500 บรรทัด/.test(out));
check("ค4. ไม่ชวนตัดตามเลขบรรทัด", !/จุดตัด/.test(out));
check(
  "ง. ส่วนเทส Rust ต้นไฟล์ ไม่ทำให้โค้ดข้างหลังหลุดการนับ ไฟล์ 703 บรรทัดขึ้นในกลุ่มเกิน 600",
  /src-tauri\/src\/__fstest\.rs 703 บรรทัด เกิน 600/.test(out),
);
check("จ. ฟังก์ชัน Rust ที่ปิดด้วย } // ความเห็น ไม่ถูกนับเกิน", !/__fstest2\.rs small/.test(out));
check(
  "ฉ. เตือนอย่างเดียว มีไฟล์เกิน 600 แล้วตัวเฝ้ายังจบด้วยรหัส 0 ไม่กัน commit (พี่กันเคาะ 24 พ.ย. ยืนยัน 26 พ.ย. 2569)",
  code === 0,
  `จบด้วยรหัส ${code}`,
);
check("ลบไฟล์ทดลองแล้ว ไม่มีไฟล์ __fstest ค้าง", !existsSync(T.dir) && !existsSync(T.rs1) && !existsSync(T.rs2));
// ช. ถึง ฌ. ตัวเฝ้าเป็นไฟล์กลางของสกิล file-split ใช้ได้ทุกโปรเจกต์ (BUGS ข้อ 1270.7) ลองกับโปรเจกต์จำลองนอกที่เก็บนี้
const lf = (p) => readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const own = join(ROOT, "scripts/file-size.mjs");
check("ช. ตัวเฝ้าตรงกับฉบับกลางในสกิลทุกตัวอักษร", lf(own) === lf(join(ROOT, ".claude/skills/file-split/tools/file-size.mjs")));
const other = mkdtempSync(join(tmpdir(), "fstest-"));
try {
  const put = (rel, text) => {
    mkdirSync(join(other, rel, ".."), { recursive: true });
    writeFileSync(join(other, rel), text);
  };
  const lines = (n) => `${rep(n, (i) => "// " + i)}\n`;
  const css = `${rep(160, (i) => ".a" + i + " { top: 0 }")}\n@media print { .b { top: 1px } }\n`;
  put("crates/a/src/near.rs", lines(500));
  put("crates/a/src/target/deep.rs", lines(500)); // โฟลเดอร์โค้ดที่ชื่อ target
  put("crates/a/Cargo.toml", "");
  put("crates/a/target/built.rs", lines(900)); // ผลคอมไพล์
  put("web/src/a.css", css);
  put("scripts/tool.mjs", lines(700));
  put("scripts/hooks/guard.mjs", lines(700));
  copyFileSync(own, join(other, "scripts/file-size.mjs"));
  execFileSync("git", ["init", "-q"], { cwd: other });
  const run = () =>
    execFileSync(process.execPath, [join(other, "scripts/file-size.mjs")], { cwd: other, encoding: "utf8" });
  const plain = run();
  check(
    "ซ. ไม่มีไฟล์ตั้งค่า หาโฟลเดอร์โค้ดเอง ข้ามผลคอมไพล์ ไม่ข้ามโค้ดที่ชื่อ target",
    /near\.rs 500/.test(plain) && /target\/deep\.rs 500/.test(plain) && !/built\.rs|tool\.mjs/.test(plain),
    plain,
  );
  check(
    "ซ2. CSS นับกฎได้เท่ากับตัวจัดบรรทัด",
    plain.includes(`a.css ${cssRules(css)} กฎ`) && plain.includes(`CSS เกิน ${CSS_WARN} กฎ`) && CSS_MAX === 200,
    plain,
  );
  put("scripts/file-size-allow.json", JSON.stringify({ scripts: true, skip: ["web/"] }));
  const tuned = run();
  check(
    "ฌ. เปิดนับ scripts แล้วนับ เว้น hooks และข้ามที่สั่งให้ข้าม",
    /tool\.mjs 700/.test(tuned) && !/guard\.mjs|a\.css/.test(tuned),
    tuned,
  );
  check("ฌ2. สำเนาที่ตรงกับฉบับกลางไม่ถูกทัก", !/ไม่ตรงกับฉบับกลาง/.test(tuned));
  writeFileSync(join(other, "scripts/file-size.mjs"), `${lf(own)}// แก้เอง\n`);
  check(
    "ฌ3. มีคนแก้สำเนาในโปรเจกต์ ตัวเฝ้าบอก",
    /ไม่ตรงกับฉบับกลาง/.test(run()) || !existsSync(join(homedir(), ".claude/skills/file-split")),
  );
} finally {
  rmSync(other, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
