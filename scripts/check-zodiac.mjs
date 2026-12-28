// ตัวตรวจราศีกับช่วงที่เล่นของนักแสดง ใช้แสดงและกรอง (BUGS ข้อ 584.193)
// ใช้: node --experimental-strip-types scripts/check-zodiac.mjs · ไม่ต้องเปิดโปรแกรม
import { readFileSync } from "node:fs";
import { flat } from "./lib/flat.mjs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const z = await import(pathToFileURL(resolve("src/lib/zodiac.ts")).href);
let bad = 0,
  n = 0;
const check = (name, ok, got) => {
  n++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : "  ได้ " + JSON.stringify(got)}`);
};
// วันเกิดจริงจากรายงาน 16 คน เทียบราศีที่ minnano-av เขียน (docs/REPORT-2026-12-15-ประวัตินักแสดง16คน.md)
for (const [birth, ja] of [
  ["2005-01-12", "やぎ座"],
  ["2001-02-08", "みずがめ座"],
  ["2001-10-14", "てんびん座"],
  ["2005-06-02", "ふたご座"],
  ["1997-11-30", "いて座"],
  ["2006-03-13", "うお座"],
  ["2002-02-14", "みずがめ座"],
  ["1999-09-09", "おとめ座"],
  ["1993-10-24", "さそり座"],
  ["1990-09-08", "おとめ座"],
  ["1997-02-25", "うお座"],
]) {
  const got = z.zodiacOfBirth(birth);
  check(`เกิด ${birth} ได้ ${ja}`, got?.ja === ja, got?.ja);
}
check("วันต่อราศี 31 ธ.ค. เป็นมังกร", z.zodiacOfBirth("2000-12-31")?.key === "capricorn", null);
check(
  "วันต่อราศี 19 ม.ค. เป็นมังกร 20 ม.ค. เป็นกุมภ์",
  z.zodiacOfBirth("2000-01-19")?.key === "capricorn" && z.zodiacOfBirth("2000-01-20")?.key === "aquarius",
  null,
);
check("วันเกิดว่าง ไม่มีราศี", z.zodiacOfBirth("") === null, null);
const base = { birth: "", active: "", periods: [] };
check("ชื่อราศีที่เว็บเขียนชนะวันเกิด", z.zodiacOf({ ...base, birth: "2005-01-12", zodiac: "うお座" })?.key === "pisces", null);
check("ประวัติเก่าไม่มีช่องราศี คิดจากวันเกิด", z.zodiacOf({ ...base, birth: "1993-10-24" })?.key === "scorpio", null);
check(
  "ไอคอนราศีเป็นสัญลักษณ์แบบตัวอักษร มีตัวเลือก U+FE0E ครบ 12",
  z.ZODIACS.length === 12 && z.ZODIACS.every((x) => /^[♈-♓]︎$/.test(x.glyph)),
  null,
);
check("ป้ายราศี ไอคอน ชื่อไทย ชื่อญี่ปุ่น", z.zodiacLabel(z.ZODIACS[0]) === "♈︎ เมษ (おひつじ座)", z.zodiacLabel(z.ZODIACS[0]));
check(
  "กรองราศี none คือยังไม่รู้ราศี",
  z.matchZodiac({ ...base }, "none") && !z.matchZodiac({ ...base, birth: "1993-10-24" }, "none"),
  null,
);
// ช่วงที่เล่น ห้าแบบจากรายงาน
const P = (periods) => ({ ...base, periods });
check("ยังเล่นอยู่ 2026-", z.matchEra(P(["2026-"]), "now") && !z.matchEra(P(["2026-"]), "retired"), null);
check("เลิกแล้ว 2020-2026", z.matchEra(P(["2020-2026"]), "retired") && !z.matchEra(P(["2020-2026"]), "now"), null);
check(
  "สองช่วง 2015-2018 2019- ยังเล่นอยู่ เริ่ม 2015",
  z.matchEra(P(["2015-2018", "2019-"]), "now") && z.matchEra(P(["2015-2018", "2019-"]), "2015-2019"),
  null,
);
check(
  "สองช่วงเลิกแล้ว 2009-2012 2014-2019 เริ่มก่อน 2015",
  z.matchEra(P(["2009-2012", "2014-2019"]), "retired") && z.matchEra(P(["2009-2012", "2014-2019"]), "-2014"),
  null,
);
check(
  "ประวัติเก่าใช้ช่องเดิม 2023-",
  z.matchEra({ ...base, active: "2023年 -" }, "2020-2023") && z.matchEra({ ...base, active: "2023年 -" }, "now"),
  null,
);
check("ไม่มีข้อมูล เข้า none อย่างเดียว", z.matchEra(P([]), "none") && !z.matchEra(P([]), "now"), null);
check(
  "กรุ๊ปเลือด O型 แสดงเป็น O ประวัติเก่าก็ตัด (ข้อ 584.202)",
  z.bloodLabel("O型") === "O" && z.bloodLabel("AB") === "AB" && z.bloodLabel(undefined) === "",
  z.bloodLabel("O型"),
);
check(
  "ช่วงที่ยังเล่นแสดง now ช่วงจบแล้วเหมือนเดิม (ข้อ 584.222)",
  z.periodLabel(["2015-2018", "2019-"]) === "2015-2018, 2019-now",
  z.periodLabel(["2015-2018", "2019-"]),
);
// Gemini รอบสอง (BUGS ข้อ 584.239) ประวัติเก่าที่ช่วงที่เล่นเป็นขยะไม่นับว่ายังเล่น ปีเดียวไม่มีขีดคือเลิกแล้ว วันเกิดผิดรูปไม่มีราศี ตัวเต็มความกว้าง
check(
  "ช่วงที่เล่นเดิม --- กับ 不明 ไม่มีช่วง เข้ากลุ่มยังไม่มีข้อมูล",
  z.periodsOf({ active: "---" }).length === 0 &&
    z.periodsOf({ active: "不明" }).length === 0 &&
    z.matchEra({ active: "---" }, "none") &&
    !z.matchEra({ active: "---" }, "now"),
  z.periodsOf({ active: "---" }),
);
check(
  "ช่วงที่เล่นเดิมปีเดียว 2014年 เลิกเล่นแล้ว 2014年 - ยังเล่น",
  z.matchEra({ active: "2014年" }, "retired") &&
    z.matchEra({ active: "2014年 -" }, "now") &&
    z.matchEra({ active: "2015年〜2018年、2019年〜" }, "now"),
  [z.periodsOf({ active: "2014年" }), z.periodsOf({ active: "2015年〜2018年、2019年〜" })],
);
check(
  "วันเกิด 2000-00-00 ไม่มีราศี",
  z.zodiacOfBirth("2000-00-00") === null && z.zodiacOfBirth("2000-13-01") === null,
  null,
);
check("กรุ๊ปเลือดตัวเต็มความกว้าง Ａ型 เป็น A", z.bloodLabel("Ａ型") === "A", z.bloodLabel("Ａ型"));
const bar = flat(readFileSync("src/pages/shelf/JavActressBar.tsx", "utf8")),
  view = flat(readFileSync("src/pages/shelf/JavActressesView.tsx", "utf8"));
check(
  "แถบกรองมีช่องช่วงที่เล่นกับราศี ล้างตัวกรองล้างด้วย",
  /label="กรองช่วงที่เล่น"/.test(bar) &&
    /label="กรองราศี"/.test(bar) &&
    /!!f\.era \|\| !!f\.zodiac/.test(bar) &&
    /era: "", zodiac: ""/.test(bar),
  null,
);
check(
  "หน้านักแสดงกรองด้วยช่วงที่เล่นกับราศีจริง",
  /matchEra\(profiles\[x\.name\.trim\(\)\], p\.filter\.era\)/.test(view) &&
    /matchZodiac\(profiles\[x\.name\.trim\(\)\], p\.filter\.zodiac\)/.test(view),
  null,
);
console.log(`\nผ่าน ${n - bad} จาก ${n}`);
process.exit(bad ? 1 : 0);
