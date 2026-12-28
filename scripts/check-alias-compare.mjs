// ตัวตรวจเทียบชื่ออื่นของนักแสดง minnano-av กับ JavLibrary (BUGS ข้อ 584.229)
// ใช้: node --experimental-strip-types scripts/check-alias-compare.mjs · ไฟล์ใน src/lib ดึงกันโดยไม่เขียนนามสกุล ตัวช่วยข้างล่างเติม .ts ให้
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { flat } from "./lib/flat.mjs";
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (spec.startsWith(".") && !/\.[a-z]+$/i.test(spec)) return next(spec + ".ts", ctx);
      throw e;
    }
  },
});
const m = await import(pathToFileURL(resolve("src/lib/aliasCompare.ts")).href);
let bad = 0,
  n = 0;
const check = (name, ok, got) => {
  n++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : "  ได้ " + JSON.stringify(got)}`);
};
const prof = {
  kanji: "向井藍",
  roman: "Mukai Ai",
  aliases: [],
  aliasNotes: [
    { name: "羽田真里", kana: "", roman: "Haneda Mari", note: "東京熱" },
    { name: "羽田真理", kana: "", roman: "Haneda Mari", note: "" },
    { name: "速水桃", kana: "", roman: "Hayami Momo", note: "" },
    { name: "向井ａｉ", kana: "", roman: "Mukai Ai", note: "" },
  ],
};
const r = m.aliasCandidates({
  name: "Mukai Ai",
  prof,
  javlibrary: ["Mari Haneda", "Ai Mukai", "Momo Hayamii", "Rin Only"],
  manual: ["Aiko Test"],
});
const by = Object.fromEntries(r.map((x) => [x.main, x.src.join("+")]));
check("ชื่อสองเว็บตรงกันแม้ลำดับคำต่าง รวมเป็นแถวเดียว ที่มาสองเว็บ", by["Haneda Mari"] === "minnano+javlibrary", by);
check(
  "ชื่อหลักตอนนี้ไม่อยู่ในรายการ ทั้งของ minnano-av และ JavLibrary กลับลำดับ",
  !r.some((x) => m.aliasKey(x.main) === m.aliasKey("Mukai Ai")),
  by,
);
check("ชื่อที่มีแค่ JavLibrary อยู่ในรายการ ที่มา JavLibrary", by["Rin Only"] === "javlibrary", by);
check("ชื่อที่ตั้งเอง ที่มา ตั้งเอง", by["Aiko Test"] === "manual", by);
check(
  "สะกดต่างกันคนละชื่อ ไม่รวม (Hayamii ไม่ใช่ Hayami)",
  by["Hayami Momo"] === "minnano" && by["Momo Hayamii"] === "javlibrary",
  by,
);
check(
  "กุญแจไม่สนลำดับคำ เสียงยาว ตัวพิมพ์",
  m.aliasKey("Satou Shiori") === m.aliasKey("shiori SATO"),
  m.aliasKey("Satou Shiori"),
);
check(
  "ชื่อญี่ปุ่นเทียบตรงตัว ตัดวรรค",
  m.aliasKey("羽田 真里") === "羽田真里" && m.aliasKey("羽田真里") !== m.aliasKey("羽田真理"),
  null,
);
check(
  "ประวัติเก่าไม่มี aliasNotes ใช้ช่อง aliases",
  m
    .aliasCandidates({
      name: "X Y",
      prof: { kanji: "", roman: "", aliases: ["篠めぐみ (Shino Megumi)"] },
      javlibrary: ["Megumi Shino"],
      manual: [],
    })
    .some((x) => x.main === "Shino Megumi" && x.src.join("+") === "minnano+javlibrary"),
  null,
);
const ui = flat(readFileSync("src/pages/shelf/JavMainNames.tsx", "utf8"));
check(
  "หน้าจอขึ้นป้ายยืนยันสองเว็บ มีไอคอน ชื่อจาก minnano-av อย่างเดียวไม่มีป้าย หัวรายการบอก",
  /<IbTick size=\{10\} \/>ยืนยันสองเว็บ/.test(ui) &&
    /it\.src ?\.filter\(\(s\) => s !== "minnano"\)/.test(ui) &&
    /ไม่มีป้ายคือชื่อจาก minnano-av/.test(ui) &&
    /a\.aliases \?\? \[\]/.test(ui),
  null,
);
console.log(`\nผ่าน ${n - bad} จาก ${n}`);
process.exit(bad ? 1 : 0);
