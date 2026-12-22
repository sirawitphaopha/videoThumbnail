// ข้อมูลของฟอนต์ทุกตัวในโปรแกรม อ่านจากไฟล์ฟอนต์จริง ใช้ในหน้าอวดฟอนต์ของหน้าตั้งค่า (BUGS ข้อ 1036)
// ใช้: node scripts/font-facts.mjs · รันใหม่ทุกครั้งที่อัปเดตแพ็กเกจ @fontsource · ได้ src/lib/fontShow/facts/<ฟอนต์>.json
//      node scripts/font-facts.mjs --check ไม่เขียนไฟล์ บอกว่าข้อมูลตรงกับไฟล์ฟอนต์ที่ใช้อยู่ไหม
// Yu Gothic เป็นฟอนต์ของ Windows อ่านจากเครื่องที่รันสคริปต์ ไม่ได้แนบไปกับโปรแกรม
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { axes, codes, features, metrics, names, tablesOf } from "./lib/sfnt.mjs";

const CHECK = process.argv.includes("--check"),
  OUT = "src/lib/fontShow/facts/";
/** main คือชุดอักษรหลักที่ใช้อ่านชื่อและค่าวัด */
const PACKS = [
  { id: "sarabun", pkg: "@fontsource/sarabun", main: "thai" },
  { id: "roboto", pkg: "@fontsource/roboto", main: "latin" },
  { id: "fraunces", pkg: "@fontsource-variable/fraunces", main: "latin", axis: "full" },
  { id: "gloock", pkg: "@fontsource/gloock", main: "latin" },
  { id: "dmserif", pkg: "@fontsource/dm-serif-display", main: "latin" },
  { id: "zenkaku", pkg: "@fontsource/zen-kaku-gothic-new", main: "japanese" },
  { id: "plex", pkg: "@fontsource/ibm-plex-sans-jp", main: "japanese" },
  { id: "shippori", pkg: "@fontsource/shippori-mincho", main: "japanese" },
  { id: "zenold", pkg: "@fontsource/zen-old-mincho", main: "japanese" },
];
const YU = [
  ["YuGothL.ttc", 300],
  ["YuGothR.ttc", 400],
  ["YuGothM.ttc", 500],
  ["YuGothB.ttc", 700],
];

/** ช่วงอักษรแบบ U+0E01-0E5B,U+25CC */
const inRange = (text) => {
  const l = text.split(",").map((s) =>
    s
      .replace("U+", "")
      .split("-")
      .map((x) => parseInt(x, 16)),
  );
  return (c) => l.some(([a, z = a]) => c >= a && c <= z);
};
/** รหัสอักษรเรียงแล้วเป็นข้อความสั้น ช่วงละ ระยะจากตัวก่อนหน้า.จำนวนตัวที่ต่อกัน ฐาน 36 */
function packCodes(set) {
  const l = [...set].sort((a, b) => a - b),
    out = [];
  let was = 0;
  for (let i = 0; i < l.length;) {
    let j = i;
    while (l[j + 1] === l[j] + 1) j++;
    out.push((l[i] - was).toString(36) + (j > i ? "." + (j - i).toString(36) : ""));
    was = l[j];
    i = j + 1;
  }
  return out.join(" ");
}
const facts = (t) => {
  const n = names(t);
  return {
    name: {
      family: n[16] ?? n[1],
      full: n[4],
      ps: n[6],
      version: n[5]?.replace(/^Version /, ""),
      unique: n[3],
      copyright: n[0],
      trademark: n[7],
      maker: n[8],
      license: n[13],
      licenseUrl: n[14],
    },
    ...metrics(t),
    gsub: features(t, "GSUB"),
    gpos: features(t, "GPOS"),
    axes: axes(t),
  };
};

function fromPack({ id, pkg, main, axis }) {
  const dir = `node_modules/${pkg}/`,
    uni = JSON.parse(readFileSync(dir + "unicode.json", "utf8")),
    base = pkg.split("/")[1],
    set = new Set(),
    styles = new Map(),
    subsets = {};
  let head;
  // ฟอนต์ญี่ปุ่นมีไฟล์ย่อยหมายเลขอีกร้อยกว่าไฟล์ เนื้อหาซ้ำกับไฟล์ japanese ที่ใช้อยู่
  const re = new RegExp(`^${base}-([a-z-]+?)-(${axis ?? "[1-9]00"})-(normal|italic)\\.woff2$`);
  for (const f of readdirSync(dir + "files")) {
    const m = f.match(re);
    if (!m) continue;
    const [, sub, w, st] = m,
      b = readFileSync(`${dir}files/${f}`),
      [t] = tablesOf(b),
      ok = uni[sub] ? inRange(uni[sub]) : () => true,
      mine = [...codes(t)].filter(ok);
    subsets[sub] = uni[sub] ?? "";
    const key = (axis ? 0 : +w) + (st === "italic" ? "i" : "");
    if (!styles.has(key)) styles.set(key, { w: axis ? 0 : +w, italic: st === "italic", files: [] });
    styles.get(key).files.push({ sub, file: f, size: b.length, glyphs: metrics(t).glyphs });
    if (st === "normal") mine.forEach((c) => set.add(c));
    if (sub === main && st === "normal" && (axis || w === "400")) head = { file: f, ...facts(t) };
    // ชุดละตินมักมีความสามารถที่ไฟล์หลักไม่มี รวมไว้ด้วย
    if (sub === "latin" && st === "normal" && w === "400") styles.latin = [features(t, "GSUB"), features(t, "GPOS")];
  }
  const [gsub = [], gpos = []] = styles.latin ?? [];
  head.gsub = [...new Set([...head.gsub, ...gsub])].sort();
  head.gpos = [...new Set([...head.gpos, ...gpos])].sort();
  return {
    id,
    pkg,
    pkgVersion: JSON.parse(readFileSync(dir + "package.json", "utf8")).version,
    container: "WOFF2",
    subsets,
    styles: [...styles.values()].sort((a, b) => a.italic - b.italic || a.w - b.w),
    ...head,
    count: set.size,
    codes: packCodes(set),
  };
}

function yuGothic() {
  const set = new Set(),
    styles = [];
  let head;
  for (const [file, w] of YU) {
    const b = readFileSync("C:/Windows/Fonts/" + file),
      t = tablesOf(b).find((x) => {
        const n = names(x);
        return (n[16] ?? n[1]) === "Yu Gothic";
      });
    styles.push({ w, italic: false, files: [{ sub: "windows", file, size: b.length, glyphs: metrics(t).glyphs }] });
    codes(t).forEach((c) => set.add(c));
    if (w === 400) head = { file, ...facts(t) };
  }
  return {
    id: "yugothic",
    pkg: "",
    pkgVersion: "",
    container: "TrueType Collection",
    subsets: {},
    styles,
    ...head,
    count: set.size,
    codes: packCodes(set),
  };
}

let bad = 0;
const put = (f) => {
  const path = `${OUT}${f.id}.json`,
    text = JSON.stringify(f, null, 1) + "\n";
  if (CHECK) {
    const same = existsSync(path) && readFileSync(path, "utf8").replace(/\r\n/g, "\n") === text;
    if (!same) bad++;
    console.log(`${same ? "✅" : "❌"} ${f.id}`);
    return;
  }
  writeFileSync(path, text);
  const size = f.styles.flatMap((s) => s.files).reduce((a, x) => a + x.size, 0);
  console.log(
    f.id.padEnd(9),
    `อักษร ${f.count}`.padEnd(14),
    `แบบ ${f.styles.length}`.padEnd(7),
    `${(size / 1048576).toFixed(2)} MiB`.padEnd(10),
    f.name.full,
    "|",
    f.gsub.length + f.gpos.length,
    "ความสามารถ",
  );
};
PACKS.map(fromPack).forEach(put);
if (existsSync("C:/Windows/Fonts/YuGothR.ttc")) put(yuGothic());
else console.log("➖ เครื่องนี้ไม่มี Yu Gothic ใช้ข้อมูลเดิม");
process.exit(bad ? 1 : 0);
