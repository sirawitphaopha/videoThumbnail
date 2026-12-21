// แก้บั๊กสีส้ม 5 ข้อถัดไปของรายงาน AUDIT-2026-12-12 (BUGS ข้อ 441 · เขียน 12 ธ.ค. 2569)
// ระบบจำลองหน้าโปรแกรมบนเว็บ ตรวจฝั่งหน้าจอกับอ่านซอร์ส Rust · ฝั่ง Rust ตรวจด้วยเทส
//   ข้อ 10 ทะเบียนปกอ่านไม่ได้ หน้าตรวจทานปกขึ้นแถบแดงไม่หายเอง ไม่ขึ้นเป็นรายการว่างเงียบ ๆ (เทส Rust javmeta/jsonfile_tests.rs)
//          ทะเบียนปก ที่จำการครอป คำตอบครอป ไม่เขียนด้วย fs::write ตรงแล้ว (อ่านซอร์ส)
//   ข้อ 8  ดึงข้อมูลซ้ำคงกรอบที่ทำมือ (เทส Rust javmeta/tests.rs refetch_keeps_manual_crop · อ่านซอร์สว่า prepare เรียก keep_manual)
//   ข้อ 12 ส่งออก .nfo คงแท็กเดิมและเก็บ .nfo.bak (เทส Rust nfo_export_keeps_foreign_tags · อ่านซอร์สว่า jav_nfo_export เรียก merge_nfo)
//   ข้อ 15 ตรวจไม่ผ่านหลังเปลี่ยนปก ส่ง suspect true (เทส Rust library failed_own_edit_is_not_marked_ok · อ่านซอร์ส)
//   ข้อ 7  ปิดหน้าต่างเว็บไม่ผ่านตัวถามปิดโปรแกรม (เทส Rust app/boot_tests.rs · อ่านซอร์ส · ปิดหน้าต่างจริงต้องลองบนคอม)
// node scripts/check-audit-441.mjs · ใช้เซิร์ฟเวอร์ 1420 ที่เปิดอยู่ ไม่มีก็เปิด vite เองแล้วปิดตอนจบ
import { spawn } from "child_process";
import { has } from "./lib/src-has.mjs";
import { createRequire } from "module";
import { readFileSync } from "fs";

if (process.platform === "win32") process.env.PLAYWRIGHT_BROWSERS_PATH ??= "0";
const URL = "http://127.0.0.1:1420/docs/mockups/theme-live-app.html";
const up = async () => {
  try {
    return (await fetch(URL)).ok;
  } catch {
    return false;
  }
};
let vite = null;
if (!(await up())) {
  vite = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--port", "1420", "--strictPort", "--host", "127.0.0.1"],
    { stdio: "ignore" },
  );
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 500));
}
const { chromium } = createRequire(import.meta.url)("playwright");
const results = [];
const check = (name, ok, got) => {
  results.push(ok);
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ได้ ${JSON.stringify(got)}`}`);
};
const rd = (f) => readFileSync(f, "utf8").replace(/\r\n/g, "\n");
const ERR = "อ่านไฟล์ covers.json ไม่ได้ทั้งไฟล์หลักและไฟล์สำรอง จึงยังไม่บันทึกทับ เพื่อไม่ให้ข้อมูลเดิมหาย";

// ---------------------------------------------------------------- ข้อ 10 หน้าจอ
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errs = [];
p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript((err) => {
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  window.__fxOver = {};
  window.__fxOverBase = new Proxy(
    {},
    {
      get: (_, c) => (x) => {
        const o = window.__fxOver;
        window.__fxOver = undefined;
        const r = window.__TAURI_INTERNALS__.invoke(c, x);
        window.__fxOver = o;
        return r;
      },
    },
  );
  window.__fxOver.jav_cover_list = new AF("a", `throw ${JSON.stringify(err)};`);
  window.__fxOver.get_settings = new AF(
    "a",
    `const r = await window.__fxOverBase.get_settings(a); Object.assign(r.settings, { adultFolders: ["D:\\\\AV"] }); return r;`,
  );
}, ERR);
await p.goto(URL);
await p.waitForSelector("[data-navbar]");
await p.waitForTimeout(1200);
await p.evaluate(() =>
  [...document.querySelectorAll("[data-navbar] button")]
    .find((x) => x.querySelector(".navtxt")?.textContent.trim() === "ตั้งค่า")
    ?.click(),
);
await p.waitForSelector("[data-setnav=adultCovers]", { timeout: 8000 }).catch(() => {});
await p.click("[data-setnav=adultCovers]").catch(() => {});
await p.waitForTimeout(1200);
const toast = await p.evaluate(() => [...document.querySelectorAll(".toasts > *")].map((x) => x.textContent));
check(
  "ข้อ 10 ทะเบียนปกอ่านไม่ได้ ขึ้นแถบ อ่านทะเบียนปกไม่ได้ พร้อมเหตุผล",
  toast.some((t) => t.includes("อ่านทะเบียนปกไม่ได้") && t.includes("ไม่บันทึกทับ")),
  toast,
);
await p.waitForTimeout(6500);
const still = await p.evaluate(() =>
  [...document.querySelectorAll(".toasts > *")].some((x) => x.textContent.includes("อ่านทะเบียนปกไม่ได้")),
);
check("ข้อ 10 แถบแดงยังอยู่หลัง 8 วินาที (ผิดพลาดไม่หายเอง)", still, still);
check("ไม่มีข้อผิดพลาดในหน้า", errs.length === 0, errs);
await b.close();
if (vite) vite.kill();

// ---------------------------------------------------------------- อ่านซอร์ส Rust
const J = "src-tauri/src/app/javmeta/";
const covers = rd(J + "covers.rs"),
  auto = rd(J + "autocrop.rs"),
  mod = rd(J + "mod.rs");
check(
  "ข้อ 10 ทะเบียนปกบันทึกผ่าน jsonfile::update ไม่ใช้ fs::write ตรง",
  covers.includes("jsonfile::update::<BTreeMap<String, CoverRec>>") && !/fs::write\(list_file/.test(covers),
  null,
);
check(
  "ข้อ 10 ที่จำการครอปกับคำตอบครอปบันทึกผ่าน jsonfile::update ไม่มี fs::write เหลือ",
  (auto.match(/jsonfile::update/g) ?? []).length === 3 && !auto.includes("fs::write"),
  (auto.match(/jsonfile::update/g) ?? []).length,
);
check(
  "ข้อ 10 jav_cover_list ตอบข้อผิดพลาดเมื่อทะเบียนเสีย",
  /pub fn jav_cover_list\(app: AppHandle\) -> Result<Vec<CoverRec>, String>/.test(covers),
  null,
);
const prepSrc = rd(J + "covers_prepare.rs"),
  prep = prepSrc.slice(prepSrc.indexOf("fn prepare(")); // แยกไฟล์ตอน BUGS ข้อ 694
check(
  "ข้อ 8 prepare อ่านรายการเดิมแล้วเรียก keep_manual ก่อนบันทึก",
  prep.includes("let old = read_all(app).remove(&code);") &&
    prep.indexOf("keep_manual(o, &mut rec)") < prep.lastIndexOf("save_rec(app, &rec)?"),
  null,
);
check(
  "ข้อ 8 ดึงซ้ำแล้วโหลดปกไม่ได้ คงของเดิม",
  has(prepSrc, "ดึงซ้ำแล้วโหลดปกใหม่ไม่ได้ ใช้ปกเดิม") && has(prep, "return nothing_loaded(app, rec, old, np, &notes);"),
  null,
);
const exp = mod.slice(mod.indexOf("pub fn jav_nfo_export("));
check(
  "ข้อ 12 ส่งออก .nfo เก็บสำเนา .nfo.bak ครั้งแรกและรวมแท็กเดิม",
  exp.includes("if !bak.exists()") && exp.includes("nfo::merge_nfo("),
  null,
);
// ทางเปลี่ยนปกในไฟล์เดิมแยกไป apply_cover.rs ตอนแบ่ง apply.rs (BUGS ข้อ 456) อ่านต่อกันตามลำดับ (แก้ตัวตรวจตาม BUGS ข้อ 464)
const apply = rd("src-tauri/src/cover/poster/apply_cover.rs") + rd("src-tauri/src/cover/poster/apply.rs");
const calls = [...apply.matchAll(/refresh_own_edit\(app, &?target, (true|false)/g)].map((m) => m[1]);
check("ข้อ 15 ทางตรวจไม่ผ่านหลังเปลี่ยนปกส่ง suspect true ทางปกติส่ง false", calls.join(",") === "true,false", calls);
const boot = rd("src-tauri/src/app/boot.rs");
check(
  "ข้อ 7 ปิดหน้าต่างที่ไม่ใช่หน้าต่างหลัก ข้ามตัวถามปิดโปรแกรมก่อนจำขนาดและ guard_close",
  boot.indexOf("if !guards_close(window.label()) { return; }") > 0 &&
    boot.indexOf("if !guards_close(window.label()) { return; }") < boot.indexOf("remember_maximized"),
  null,
);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
