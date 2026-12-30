// ตัวดึงฝั่ง Rust ในโปรแกรมจริง เว็บที่ต่อไม่ได้ไม่ถ่วงทุกเรื่อง ค่ายไม่เซ็นเซอร์ได้ชื่ออังกฤษ ชื่อนักแสดงสะกดเสียงยาวแบบเดียว ไฟล์ WMV ขึ้นคลัง (BUGS ข้อ 1424.3)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-jav-ask-live.mjs [รหัส Caribbeancom รหัส 1Pondo]
// ถามเว็บจริงสองเรื่อง ไม่บันทึกลงคลัง ข้อมูลหนังทุกเรื่องต้องเหมือนเดิมทุกตัวอักษร
import { readFileSync } from "node:fs";
import { connect } from "./lib/cdp-client.mjs";

const [carib = "010115-772", pondo = "041614_791"] = process.argv.slice(2);
const c = await connect();
let bad = 0;
const check = (name, ok, got = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const metas = async () => JSON.stringify(await inv("jav_meta_list"));
const ask = async (code) => {
  const t0 = Date.now(),
    m = await inv("jav_fetch_one", { movieId: "", code, force: true, quick: false });
  return { m, secs: (Date.now() - t0) / 1000, why: Object.fromEntries(m.asked.map((a) => [a.site, a.err])) };
};

/** ที่เก็บปกใหญ่ หาแต่รูป ไม่มีข้อมูลหนังให้บอกเหตุผล */
const HIRES = ["FANZA รูปใหญ่", "XCITY", "av-channel"];
const before = await metas();
const one = await ask(carib),
  two = await ask(pondo);
const who = (m) => m.actresses.map((a) => `${a.romaji} ${a.kanji}`);
check(
  `${carib} ได้ชื่อเรื่องอังกฤษจากหน้าอังกฤษของค่าย`,
  /[a-z]{3}/i.test(one.m.titleEn) && !one.m.titleEn.includes("\ufffd"),
  one.m.titleEn,
);
check(`${carib} นักแสดงมีชื่อโรมัน`, one.m.actresses.length > 0 && one.m.actresses.every((a) => a.romaji), who(one.m));
check(
  "ชื่อนักแสดงไม่มีเสียงโอยาวกับอูยาว",
  [...one.m.actresses, ...two.m.actresses].every((a) => !/oo|uu|oh(?![aiueo])/i.test(a.romaji)),
  who(two.m),
);
const shop = "AVEntertainment";
console.log(`   ${shop} ตอบว่า ${one.why[shop] || "ได้ข้อมูล"} แล้ว ${two.why[shop] || "ได้ข้อมูล"}`);
check(
  "ร้านที่ให้ยืนยันว่าเป็นคน บอกตรง ๆ แล้วเรื่องถัดไปไม่ถามซ้ำ",
  !/ยืนยันว่าเป็นคน/.test(one.why[shop]) || /พักเว็บนี้ไว้/.test(two.why[shop]),
);
check(
  "เว็บที่ไม่ได้ข้อมูลบอกเหตุผลทุกเว็บ",
  [one, two].every(({ m }) => m.asked.every((a) => a.err || a.cover || HIRES.includes(a.site))),
);
check("เรื่องหนึ่งใช้ไม่เกิน 15 วินาที", one.secs < 15 && two.secs < 15, { [carib]: one.secs, [pondo]: two.secs });

const lib = await inv("get_library").catch(() => null);
const wmv = (lib?.movies ?? []).filter((m) => m.ext === "wmv");
check(
  "ไฟล์ WMV ที่ขึ้นคลังอ่านข้อมูลได้ทุกไฟล์",
  wmv.every((m) => !m.error && m.video),
  { ไฟล์: wmv.length, ช่องวิดีโอ: wmv[0]?.video },
);
const ts = readFileSync("src/lib/api/files.ts", "utf8");
check("หน้าจอรับ WMV", /MOVIE_EXT = \[[^\]]*"wmv"/.test(ts));
check("ข้อมูลหนังในคลังไม่เปลี่ยน", (await metas()) === before);
console.log(bad ? `❌ ไม่ผ่าน ${bad} ข้อ` : "✅ ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);
