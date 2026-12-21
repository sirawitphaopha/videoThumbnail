// ตัวตรวจตัวอ่านคานะเป็นเฮปเบิร์น ตัวประเมินชื่อนักแสดง และตัวจัดรูปวันเกิดกับช่วงที่เล่น (BUGS ข้อ 584.133)
// ใช้: node --experimental-strip-types scripts/check-kana.mjs · ไม่ต้องเปิดโปรแกรม ไม่ต้องใช้ระบบจำลอง
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const k = await import(pathToFileURL(resolve("src/lib/kana.ts")).href);
const p = await import(pathToFileURL(resolve("src/lib/actressProfileFmt.ts")).href).catch(() => null);
let bad = 0,
  n = 0;
const check = (name, ok, got) => {
  n++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : "  ได้ " + JSON.stringify(got)}`);
};
// Gemini รอบสอง (BUGS ข้อ 584.239) ชื่อคำเดียวที่เว็บก็เขียนคำเดียวถูกแล้ว · ชื่อในคลังที่ไม่มีอักษรโรมันเทียบไม่ได้
check(
  "ชื่อคำเดียว Minamo ตรงเว็บ ไม่ฟ้องยังไม่แบ่ง",
  k.judgeName("Minamo", "みなも", "Minamo").verdict === "ok",
  k.judgeName("Minamo", "みなも", "Minamo"),
);
check(
  "ชื่อติดกันที่เว็บเขียนสองคำ ยังฟ้องยังไม่แบ่ง",
  k.judgeName("Asaminami", "あさみなみ", "Asami Nami").verdict === "unsplit",
  k.judgeName("Asaminami", "あさみなみ", "Asami Nami"),
);
check(
  "ชื่อในคลังเป็นคันจิ เว็บเป็นขีด ไม่นับว่าตรง",
  k.judgeName("葵つかさ", "あおいつかさ", "---").verdict === "unknown",
  k.judgeName("葵つかさ", "あおいつかさ", "---"),
);
const cases = [
  ["Aizawa Miyu", "あいざわみゆ", "Aizawa Miyu", "ok"],
  ["Miyu Aizawa", "あいざわみゆ", "Aizawa Miyu", "swapped"],
  ["Kurose Mei", "くろせめい", "Kurose Mei", "ok"],
  ["Ito Mayuki", "いとうまゆき", "Ito Mayuki", "ok"],
  ["Ono Rikka", "おのりっか", "", "ok"],
  ["Shino Megumi", "あおいしの", "Aoi Shino", "spelling"],
  ["Kurose Mei", "クロセメイ", "", "ok"],
];
for (const [ours, kana, web, want] of cases) {
  const j = k.judgeName(ours, kana, web);
  check(`ตรวจชื่อ ${ours} กับ ${kana} ได้ ${want}`, j.verdict === want, j);
}
check("ซ้ำพยัญชนะ っ กับ ち เป็น tch", k.kanaToHepburn("まっちゃ") === "matcha", k.kanaToHepburn("まっちゃ"));
check(
  "เสียงควบ しょう เป็น sho (ตัดเสียงยาวแบบที่โปรแกรมเก็บชื่อ)",
  k.kanaToHepburn("しょう") === "sho",
  k.kanaToHepburn("しょう"),
);
check("ひゅうが เป็น hyuga", k.kanaToHepburn("ひゅうが") === "hyuga", k.kanaToHepburn("ひゅうが"));
check("てぃあら เป็น tiara", k.kanaToHepburn("てぃあら") === "tiara", k.kanaToHepburn("てぃあら"));
check("ふぁん เป็น fan", k.kanaToHepburn("ふぁん") === "fan", k.kanaToHepburn("ふぁん"));
for (const [ours, kana, web, want] of [
  ["Satoh Shiori", "さとうしおり", "Sato Shiori", "ok"],
  ["Homma Yuri", "ほんまゆり", "Honma Yuri", "ok"],
  ["Siori Sato", "さとうしおり", "Sato Shiori", "spelling"],
  ["Koharu Aoi", "こはるあおい", "", "ok"],
]) {
  const j = k.judgeName(ours, kana, web);
  check(`ตรวจชื่อ ${ours} ได้ ${want}`, j.verdict === want, j);
}
{
  const j = k.judgeName("Asaminami", "あさみなみ", "Asami Nami");
  check("ชื่อติดกัน Asaminami ไม่ฟ้องสลับลำดับ ได้ unsplit", j.verdict === "unsplit", j);
}
// เทียบชื่อโรมันของเว็บกับชื่ออื่นด้วย (BUGS ข้อ 584.185 คานะ ありす ได้ arisu แต่เว็บเขียน Alice · 碧しの ชื่อในคลังเป็นชื่อเก่า)
check(
  "Alice Nanase กับเว็บ Nanase Alice ได้ swapped ไม่ใช่ spelling",
  k.judgeName("Alice Nanase", "ななせありす", "Nanase Alice").verdict === "swapped",
  k.judgeName("Alice Nanase", "ななせありす", "Nanase Alice"),
);
check("Nanase Alice ตรงเว็บ ได้ ok", k.judgeName("Nanase Alice", "ななせありす", "Nanase Alice").verdict === "ok", null);
check(
  "Shino Megumi อยู่ในชื่ออื่นของ 碧しの ได้ alias",
  k.judgeName("Shino Megumi", "あおいしの", "Aoi Shino", ["Shino Megumi", "Mine Kurumi"]).verdict === "alias",
  null,
);
check(
  "Megumi Shino สลับลำดับของชื่ออื่น ได้ alias",
  k.judgeName("Megumi Shino", "あおいしの", "Aoi Shino", ["Shino Megumi"]).verdict === "alias",
  null,
);
check(
  "ชื่อไม่อยู่ในชื่ออื่น ยังได้ spelling",
  k.judgeName("Hatano Yui", "あおいしの", "Aoi Shino", ["Shino Megumi"]).verdict === "spelling",
  null,
);
// ตารางตัวสะกดแบบฝรั่ง เทียบจากตัวอ่านได้โดยไม่ต้องมีชื่อโรมันของเว็บ (BUGS ข้อ 584.191)
check(
  "Alice Nanase ไม่มีชื่อเว็บ ตัวอ่าน ななせありす ได้ swapped",
  k.judgeName("Alice Nanase", "ななせありす", "").verdict === "swapped",
  null,
);
check("Nanase Alice ไม่มีชื่อเว็บ ได้ ok", k.judgeName("Nanase Alice", "ななせありす", "").verdict === "ok", null);
check(
  "คาตาคานะ ヴィクトリア ได้ Victoria",
  k.judgeName("Victoria Hoshino", "ほしのゔぃくとりあ", "").verdict === "swapped",
  null,
);
check("ชื่อคนละคนยังได้ spelling ไม่ถูกจับคู่มั่ว", k.judgeName("Alice Kato", "ななせありす", "").verdict === "spelling", null);
// ตัวอ่านภาษาอังกฤษ นามสกุลก่อน (ข้อ 584.190)
check(
  "ตัวอ่าน ななせありす เทียบ Alice Nanase ได้ Nanase Alice",
  k.englishReading("ななせありす", "Alice Nanase") === "Nanase Alice",
  k.englishReading("ななせありす", "Alice Nanase"),
);
check(
  "ตัวอ่าน むかいあい เทียบ Ai Mukai ได้ Mukai Ai",
  k.englishReading("むかいあい", "Ai Mukai") === "Mukai Ai",
  k.englishReading("むかいあい", "Ai Mukai"),
);
check(
  "ชื่อในคลังไม่ตรง ใช้ชื่อเว็บแบ่ง あおいしの ได้ Aoi Shino",
  k.englishReading("あおいしの", "Shino Megumi", "Aoi Shino") === "Aoi Shino",
  k.englishReading("あおいしの", "Shino Megumi", "Aoi Shino"),
);
check("แบ่งไม่ได้ ได้เฮปเบิร์นติดกัน", k.englishReading("あおいしの") === "Aoishino", k.englishReading("あおいしの"));
{
  const { readFileSync } = await import("node:fs");
  const sp = JSON.parse(readFileSync("src/lib/nameSpellings.json", "utf8"));
  check(
    "ตารางตัวสะกดไม่มีแถวเพี้ยนที่คัดออก (あざみ かもめ このみ ちょこ)",
    !["あざみ", "かもめ", "このみ", "ちょこ"].some((x) => x in sp.map),
    Object.keys(sp.map).length,
  );
  check(
    "ทุกแถวของตารางบอกที่มา",
    Object.keys(sp.map).every((x) => (sp.source[x] ?? []).length > 0),
    null,
  );
}
check("ตัวอ่านว่าง ได้ unknown", k.judgeName("Aizawa Miyu", "", "").verdict === "unknown", null);
if (p) {
  check("วันเกิดเรียงวัน เดือน ปี", p.fmtBirth("2001-01-25") === "25-01-2001", p.fmtBirth("2001-01-25"));
  check("ช่วงที่เล่น 2023年 - เป็น 2023-", p.fmtActive("2023年 -") === "2023-", p.fmtActive("2023年 -"));
  check(
    "ช่วงที่เล่นสองปี 2014年 - 2020年 เป็น 2014-2020",
    p.fmtActive("2014年 - 2020年") === "2014-2020",
    p.fmtActive("2014年 - 2020年"),
  );
  const prof = { bust: 90, waist: 56, hip: 88, height: 155, cup: "F", birth: "2001-01-25" };
  const f = (x) => ({ age: "", height: "", cup: "", bust: "", waist: "", hip: "", ...x });
  check("กรองอก 90 ขึ้นไป ผ่าน", p.matchProfile(prof, f({ bust: "90-" })), null);
  check("กรองเอว 60 ขึ้นไป ไม่ผ่าน", !p.matchProfile(prof, f({ waist: "60-" })), null);
  check("กรองสะโพก 85 ถึง 89 ผ่าน", p.matchProfile(prof, f({ hip: "85-89" })), null);
  check("กรองสะโพก ยังไม่มีข้อมูล ไม่ผ่าน", !p.matchProfile(prof, f({ hip: "none" })), null);
  // คัพทีละตัว ไม่เป็นช่วง (BUGS ข้อ 584.236.1) · ส่วนสูง 165 ถึง 169 กับ 170 ขึ้นไป (ข้อ 584.236.2)
  check(
    "กรองคัพ F ผ่าน คัพ E ไม่ผ่าน ตัวพิมพ์เล็กก็ได้",
    p.matchProfile(prof, f({ cup: "F" })) &&
      !p.matchProfile(prof, f({ cup: "E" })) &&
      p.matchProfile({ ...prof, cup: "f" }, f({ cup: "F" })),
    null,
  );
  check(
    "กรองคัพ ยังไม่มีข้อมูล ไม่ผ่านคนที่มีคัพ ผ่านคนที่ไม่มี",
    !p.matchProfile(prof, f({ cup: "none" })) && p.matchProfile({ ...prof, cup: "" }, f({ cup: "none" })),
    null,
  );
  check(
    "ส่วนสูง 170 ขึ้นไป ผ่าน 172 ไม่ผ่าน 168 · 165 ถึง 169 ผ่าน 168",
    p.matchProfile({ ...prof, height: 172 }, f({ height: "170-" })) &&
      !p.matchProfile({ ...prof, height: 168 }, f({ height: "170-" })) &&
      p.matchProfile({ ...prof, height: 168 }, f({ height: "165-169" })) &&
      !p.matchProfile({ ...prof, height: 170 }, f({ height: "165-169" })),
    null,
  );
} else {
  check("อ่าน actressProfiles.ts ได้", false, "นำเข้าไม่ได้");
}
console.log(`\nผ่าน ${n - bad} ตก ${bad}`);
process.exit(bad ? 1 : 0);
