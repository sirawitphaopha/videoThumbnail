// ตัวตรวจตั้งชื่ออื่นเป็นชื่อหลักของนักแสดง ส่วนค่าตั้ง (BUGS ข้อ 584.188) · ฝั่งย้ายประวัติกับรูปอยู่ actress_rename_tests.rs
// ใช้: node --experimental-strip-types scripts/check-actress-main.mjs
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const m = await import(pathToFileURL(resolve("src/lib/actressMain.ts")).href);
let bad = 0,
  n = 0;
const check = (name, ok, got) => {
  n++;
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : "  ได้ " + JSON.stringify(got)}`);
};
const cur = {
  aliases: { "Shino Megumi": ["Megumi Shino"], "Hatano Yui": ["Yui Hatano"] },
  photos: { "Shino Megumi": "C:/a/shino_megumi--web-1.jpg", "Hatano Yui": "C:/a/hatano.jpg" },
  favs: ["Shino Megumi", "Hatano Yui"],
};
const moved = [["C:/a/shino_megumi--web-1.jpg", "C:/a/aoi_shino--web-1.jpg"]];
const p = m.mainPatch(cur, "Shino Megumi", "Aoi Shino", ["Mine Kurumi", "Aoi Shino"], moved);
check(
  "แถวของกลุ่มรวมเป็นแถวเดียว หัวแถวคือชื่อใหม่",
  JSON.stringify(Object.keys(p.javActressAliases).sort()) === JSON.stringify(["Aoi Shino", "Hatano Yui"]),
  p.javActressAliases,
);
check(
  "ชื่อเดิม ชื่ออื่นเดิม และชื่ออื่นจากเว็บอยู่ในแถว ไม่มีชื่อใหม่ซ้ำ",
  JSON.stringify(p.javActressAliases["Aoi Shino"]) === JSON.stringify(["Shino Megumi", "Mine Kurumi", "Megumi Shino"]),
  p.javActressAliases["Aoi Shino"],
);
check(
  "แถวของคนอื่นคงเดิม",
  JSON.stringify(p.javActressAliases["Hatano Yui"]) === JSON.stringify(["Yui Hatano"]),
  p.javActressAliases,
);
check(
  "รูปที่เลือกใช้ย้ายไปชื่อใหม่ ที่อยู่ไฟล์ตามที่ย้าย",
  p.javActressPhotos["Aoi Shino"] === "C:/a/aoi_shino--web-1.jpg" && !("Shino Megumi" in p.javActressPhotos),
  p.javActressPhotos,
);
check("รูปของคนอื่นไม่เปลี่ยน", p.javActressPhotos["Hatano Yui"] === "C:/a/hatano.jpg", p.javActressPhotos);
check(
  "คนที่ชอบเปลี่ยนเป็นชื่อใหม่ ตำแหน่งเดิม",
  JSON.stringify(p.javFavActresses) === JSON.stringify(["Aoi Shino", "Hatano Yui"]),
  p.javFavActresses,
);
const back = m.mainPatch(
  { aliases: p.javActressAliases, photos: p.javActressPhotos, favs: p.javFavActresses },
  "Aoi Shino",
  "Shino Megumi",
  [],
  [],
);
check(
  "ตั้งชื่อเดิมกลับได้ ชื่ออื่นไม่หาย",
  JSON.stringify(back.javActressAliases["Shino Megumi"]?.slice().sort()) ===
    JSON.stringify(["Aoi Shino", "Megumi Shino", "Mine Kurumi"]),
  back.javActressAliases,
);
const keep = m.mainPatch(
  { photos: { "Shino Megumi": "x.jpg", "Aoi Shino": "mine.jpg" } },
  "Shino Megumi",
  "Aoi Shino",
  [],
);
check("ชื่อใหม่มีรูปที่เลือกไว้แล้ว คงรูปของชื่อใหม่", keep.javActressPhotos["Aoi Shino"] === "mine.jpg", keep.javActressPhotos);
console.log(`\nผ่าน ${n - bad} จาก ${n}`);
process.exit(bad ? 1 : 0);
