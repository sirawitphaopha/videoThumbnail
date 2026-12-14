// ตัวตรวจตัวอ่านคานะเป็นเฮปเบิร์น ตัวประเมินชื่อนักแสดง และตัวจัดรูปวันเกิดกับช่วงที่เล่น (BUGS ข้อ 584.133)
// ใช้: node --experimental-strip-types scripts/check-kana.mjs · ไม่ต้องเปิดโปรแกรม ไม่ต้องใช้ระบบจำลอง
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const k = await import(pathToFileURL(resolve("src/lib/kana.ts")).href);
const p = await import(pathToFileURL(resolve("src/lib/actressProfileFmt.ts")).href).catch(() => null);
let bad = 0, n = 0;
const check = (name, ok, got) => { n++; if (!ok) bad++; console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : "  ได้ " + JSON.stringify(got)}`); };
const cases = [
  ["Aizawa Miyu", "あいざわみゆ", "Aizawa Miyu", "ok"],
  ["Miyu Aizawa", "あいざわみゆ", "Aizawa Miyu", "swapped"],
  ["Kurose Mei", "くろせめい", "Kurose Mei", "ok"],
  ["Ito Mayuki", "いとうまゆき", "Ito Mayuki", "ok"],
  ["Ono Rikka", "おのりっか", "", "ok"],
  ["Shino Megumi", "あおいしの", "Aoi Shino", "spelling"],
  ["Kurose Mei", "クロセメイ", "", "ok"],
];
for (const [ours, kana, web, want] of cases) { const j = k.judgeName(ours, kana, web); check(`ตรวจชื่อ ${ours} กับ ${kana} ได้ ${want}`, j.verdict === want, j); }
check("ซ้ำพยัญชนะ っ กับ ち เป็น tch", k.kanaToHepburn("まっちゃ") === "matcha", k.kanaToHepburn("まっちゃ"));
check("เสียงควบ しょう เป็น sho (ตัดเสียงยาวแบบที่โปรแกรมเก็บชื่อ)", k.kanaToHepburn("しょう") === "sho", k.kanaToHepburn("しょう"));
check("ひゅうが เป็น hyuga", k.kanaToHepburn("ひゅうが") === "hyuga", k.kanaToHepburn("ひゅうが"));
check("てぃあら เป็น tiara", k.kanaToHepburn("てぃあら") === "tiara", k.kanaToHepburn("てぃあら"));
check("ふぁん เป็น fan", k.kanaToHepburn("ふぁん") === "fan", k.kanaToHepburn("ふぁん"));
for (const [ours, kana, web, want] of [["Satoh Shiori", "さとうしおり", "Sato Shiori", "ok"], ["Homma Yuri", "ほんまゆり", "Honma Yuri", "ok"], ["Siori Sato", "さとうしおり", "Sato Shiori", "spelling"], ["Koharu Aoi", "こはるあおい", "", "ok"]]) { const j = k.judgeName(ours, kana, web); check(`ตรวจชื่อ ${ours} ได้ ${want}`, j.verdict === want, j); }
{ const j = k.judgeName("Asaminami", "あさみなみ", "Asami Nami"); check("ชื่อติดกัน Asaminami ไม่ฟ้องสลับลำดับ ได้ unsplit", j.verdict === "unsplit", j); }
check("ตัวอ่านว่าง ได้ unknown", k.judgeName("Aizawa Miyu", "", "").verdict === "unknown", null);
if (p) {
  check("วันเกิดเรียงวัน เดือน ปี", p.fmtBirth("2001-01-25") === "25-01-2001", p.fmtBirth("2001-01-25"));
  check("ช่วงที่เล่น 2023年 - เป็น 2023-", p.fmtActive("2023年 -") === "2023-", p.fmtActive("2023年 -"));
  check("ช่วงที่เล่นสองปี 2014年 - 2020年 เป็น 2014-2020", p.fmtActive("2014年 - 2020年") === "2014-2020", p.fmtActive("2014年 - 2020年"));
  const prof = { bust: 90, waist: 56, hip: 88, height: 155, cup: "F", birth: "2001-01-25" };
  const f = (x) => ({ age: "", height: "", cup: "", bust: "", waist: "", hip: "", ...x });
  check("กรองอก 90 ขึ้นไป ผ่าน", p.matchProfile(prof, f({ bust: "90-" })), null);
  check("กรองเอว 60 ขึ้นไป ไม่ผ่าน", !p.matchProfile(prof, f({ waist: "60-" })), null);
  check("กรองสะโพก 85 ถึง 89 ผ่าน", p.matchProfile(prof, f({ hip: "85-89" })), null);
  check("กรองสะโพก ยังไม่มีข้อมูล ไม่ผ่าน", !p.matchProfile(prof, f({ hip: "none" })), null);
} else { check("อ่าน actressProfiles.ts ได้", false, "นำเข้าไม่ได้"); }
console.log(`\nผ่าน ${n - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
