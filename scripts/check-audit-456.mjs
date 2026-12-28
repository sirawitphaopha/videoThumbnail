// แก้สีเหลืองกลุ่มชั้นวาง ปก แกนกลาง 7 ข้อในรายงาน AUDIT-2026-12-12 ข้อ 38 ถึง 44 (BUGS ข้อ 456 · เขียน 12 ธ.ค. 2569)
// อ่านซอร์สอย่างเดียว ใช้ได้บนเครื่องคลาวด์ · พฤติกรรมจริงตรวจด้วยเทส Rust app/lock_tests.rs cover/pairs_tests.rs app/actlog_tests.rs app/tools_tests.rs cover/poster/state_tests.rs
// app/outfile_lock_tests.rs ต้องรันบน Windows · ของที่ต้องลองบนคอม ใส่ปกลง MKV บนไดรฟ์ช้า · โหลดไฟล์หนังลงโฟลเดอร์ที่ชั้นวางเฝ้าอยู่ (BUGS ข้อ 456 ⏳)
// node scripts/check-audit-456.mjs
import { readFileSync } from "fs";
import { has } from "./lib/src-has.mjs";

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
const R = "src-tauri/src/";
// รูปแบบที่ราวกั้น Rust ใช้ อ่านจากไฟล์ตรง ๆ (import แล้วตัวราวกั้นจะรันทั้งตัว)
const guardSrc = rd("scripts/check-rust-guard.mjs");
const reText = (guardSrc.match(/const POISON_RE =\s+(\/.*\/);/) ?? [])[1];
const POISON_RE = reText ? new Function(`return ${reText}`)() : /$^/;

const apply = rd(R + "cover/poster/apply.rs") + rd(R + "cover/poster/apply_cover.rs"),
  pmod = rd(R + "cover/poster/mod.rs");
check(
  "ข้อ 38 mkvpropedit ไม่ตัดที่ 5 นาที ใช้ PROPEDIT_LIMIT",
  apply.includes('run_tool_timeout(&d.tools, "mkvpropedit", &args, PROPEDIT_LIMIT)') &&
    !apply.includes("Duration::from_secs(300)"),
  null,
);
const lim = (pmod.match(/PROPEDIT_LIMIT: Duration = Duration::from_secs\((\d+) \* (\d+)\)/) ?? [])
  .slice(1)
  .reduce((a, b) => a * Number(b), 1);
check("ข้อ 38 เวลารอไม่ต่ำกว่า 1 ชั่วโมง", lim >= 3600, lim);
check(
  "ข้อ 38 โดนตัดแล้วบอกให้ตรวจไฟล์",
  apply.includes("PROPEDIT_CUT.into()") && pmod.includes("ไฟล์หนังอาจถูกแก้ไปบางส่วนแล้ว ตรวจไฟล์นี้ในหน้าตรวจไฟล์ก่อนใช้"),
  null,
);
const pa = slice(pmod, "pub async fn poster_apply", "\n}");
check(
  "ข้อ 39 ธงกำลังใส่โปสเตอร์คืนเองตอนพัง (Running::take ไม่คืนด้วยมือ)",
  pa.includes("Running::take(&st.running)") && !pa.includes("st.running.store(false"),
  pa,
);
const lock = rd(R + "app/lock.rs");
check(
  "ข้อ 39 Running ย้ายมาใช้ร่วมที่ app/lock.rs งานแปลงเสียงใช้ตัวเดียวกัน",
  lock.includes("pub struct Running<'a>") &&
    rd(R + "audio/convert/mod.rs").includes("pub(crate) use crate::app::lock::Running;"),
  null,
);
check(
  "ข้อ 40 lock_peek อ่านโดยไม่ล้างพิษ",
  slice(lock, "fn lock_peek(&self) -> MutexGuard<'_, T> {", "}").includes(
    "unwrap_or_else(std::sync::PoisonError::into_inner)",
  ),
  null,
);
const watch = rd(R + "app/library/watch.rs");
check(
  "ข้อ 40 ตัวเฝ้าโฟลเดอร์อ่านคลังด้วย lock_peek",
  watch.includes("lib.movies.lock_peek()") && !watch.includes("movies.lock_or_recover"),
  null,
);
const offenders = ["app/library/watch.rs", "app/boot.rs", "app/javmeta/covers.rs"].filter((f) =>
  rd(R + f)
    .split("\n")
    .some((l) => POISON_RE.test(l.replace(/\/\/.*$/, ""))),
);
check("ข้อ 40 ไม่มีที่ไหนล้างพิษของคลังหนังกับคู่รอจับคู่ปก", offenders.length === 0, offenders);
check(
  "ข้อ 40 ราวกั้น Rust ฟ้องเมื่อมีคนใช้ lock_or_recover กับข้อมูลที่ห้ามล้างพิษ",
  POISON_RE.test("let m = lib.movies.lock_or_recover();") &&
    POISON_RE.test("let mut d = store.data.lock_or_recover();") &&
    !POISON_RE.test("let g = OWN.lock_or_recover();"),
  null,
);
const out = rd(R + "app/outfile.rs");
check(
  "ข้อ 41 ตัวเฝ้าโฟลเดอร์ใช้ no_writer ที่ไม่ขวางคนอ่าน",
  watch.includes("busy: !crate::app::outfile::no_writer(p)") &&
    slice(out, "pub fn no_writer", "\n}").includes("share_mode(SHARE_READ_DELETE)"),
  null,
);
check(
  "ข้อ 41 หน้าใส่ปกยังใช้ not_in_use ก่อนแก้ไฟล์จริง",
  apply.includes("must_be_free(&src, &untouched)?;") &&
    apply.includes("if !reading::is_free(src)") &&
    rd(R + "app/reading.rs").includes("if not_in_use(path)"),
  null,
);
const pairs = rd(R + "cover/pairs.rs");
check(
  "ข้อ 42 จำนวนไฟล์ที่ส่งนับจากคำสั่งเปิดจริง",
  pairs.includes("sent_count(a, &found)") && !pairs.includes("if a.len() > 1 { found.len() } else { 0 }"),
  null,
);
const act = rd(R + "app/actlog.rs");
check(
  "ข้อ 43 บันทึกการใช้งานปิดค่าช่อง api aff proxy token password",
  act.includes("mask_secrets(&mut v);") &&
    ['"api"', '"aff"', '"proxy"', '"token"', '"password"'].every((k) =>
      slice(act, "pub fn mask_secrets", "\n}").includes(k),
    ),
  null,
);
const sweep = (rd(R + "app/tools.rs").match(/pub const TMP_SWEEP[\s\S]*?\];/) ?? [""])[0];
check(
  "ข้อ 44 รายชื่อกวาดมี poster- verify- decode-",
  ['"poster-"', '"verify-"', '"decode-"'].every((k) => sweep.includes(k)),
  sweep,
);
check(
  "ข้อ 44 ล้างโฟลเดอร์ previews ตอนเปิดโปรแกรมก่อนตั้งกติกา",
  has(rd(R + "app/boot.rs"), "if sub == PREVIEWS_SWEEP { let _ = std::fs::remove_dir_all(&d); }"),
  null,
);

const bad = results.filter((x) => !x).length;
console.log(`\nผ่าน ${results.length - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
