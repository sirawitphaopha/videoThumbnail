// อ่านตารางในไฟล์ฟอนต์ woff2 woff ttf ttc (BUGS ข้อ 1036) ใช้กับ scripts/font-facts.mjs
// อ่านเฉพาะตารางข้อมูล (cmap name OS/2 head hhea maxp post fvar GSUB GPOS) ไม่แกะเส้นตัวอักษร · รูปแบบไฟล์ตาม W3C WOFF2 กับ OpenType 1.9
import { brotliDecompressSync, inflateSync } from "node:zlib";

const KNOWN =
  "cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill";
/** ชื่อตารางมาตรฐาน 63 ชื่อ ชื่อละ 4 ตัวอักษร คั่นด้วยเว้นวรรคหนึ่งช่อง */
const TAGS = Array.from({ length: 63 }, (_, i) => KNOWN.slice(i * 5, i * 5 + 4));

function woff2Tables(b) {
  const n = b.readUInt16BE(12),
    packed = b.readUInt32BE(20);
  let p = 48;
  const base128 = () => {
    let v = 0;
    for (let i = 0; i < 5; i++) {
      const x = b[p++];
      v = v * 128 + (x & 127);
      if (!(x & 128)) return v;
    }
    throw new Error("เลขความยาวใน WOFF2 ผิดรูป");
  };
  const dir = [];
  for (let i = 0; i < n; i++) {
    const f = b[p++];
    let tag = TAGS[f & 63];
    if ((f & 63) === 63) {
      tag = b.toString("latin1", p, p + 4);
      p += 4;
    }
    const len = base128(),
      ver = f >> 6;
    // glyf กับ loca แปลงรูปเมื่อรุ่นเป็น 0 ตารางอื่นแปลงเมื่อรุ่นไม่เป็น 0
    const moved = tag === "glyf" || tag === "loca" ? ver !== 3 : ver !== 0;
    dir.push({ tag, len: moved ? base128() : len });
  }
  const data = brotliDecompressSync(b.subarray(p, p + packed)),
    out = new Map();
  let at = 0;
  for (const { tag, len } of dir) {
    out.set(tag, data.subarray(at, at + len));
    at += len;
  }
  return out;
}
/** WOFF รุ่นแรก บีบทีละตาราง ตารางที่บีบแล้วไม่เล็กลงเก็บดิบ */
function woffTables(b) {
  const out = new Map();
  for (let i = 0, n = b.readUInt16BE(12); i < n; i++) {
    const r = 44 + i * 20,
      off = b.readUInt32BE(r + 4),
      packed = b.readUInt32BE(r + 8),
      raw = b.subarray(off, off + packed);
    out.set(b.toString("latin1", r, r + 4), packed < b.readUInt32BE(r + 12) ? inflateSync(raw) : raw);
  }
  return out;
}
function sfntTables(b, at = 0) {
  const out = new Map();
  for (let i = 0, n = b.readUInt16BE(at + 4); i < n; i++) {
    const r = at + 12 + i * 16,
      off = b.readUInt32BE(r + 8);
    out.set(b.toString("latin1", r, r + 4), b.subarray(off, off + b.readUInt32BE(r + 12)));
  }
  return out;
}
/** ตารางของทุกฟอนต์ในไฟล์ ไฟล์ ttc มีหลายตัว */
export function tablesOf(b) {
  const sig = b.toString("latin1", 0, 4);
  if (sig === "wOF2") return [woff2Tables(b)];
  if (sig === "wOFF") return [woffTables(b)];
  if (sig === "ttcf")
    return Array.from({ length: b.readUInt32BE(8) }, (_, i) => sfntTables(b, b.readUInt32BE(12 + i * 4)));
  return [sfntTables(b)];
}

export function names(t) {
  const b = t.get("name"),
    out = {};
  if (!b) return out;
  const store = b.readUInt16BE(4);
  for (let i = 0; i < b.readUInt16BE(2); i++) {
    const r = 6 + i * 12,
      [pl, , lang, id, len, off] = [0, 2, 4, 6, 8, 10].map((k) => b.readUInt16BE(r + k));
    if (pl !== 3 || (lang !== 0x409 && out[id])) continue;
    out[id] = Buffer.from(b.subarray(store + off, store + off + len))
      .swap16()
      .toString("utf16le")
      .trim();
  }
  return out;
}

/** รหัสอักษรทุกตัวที่ชี้ไปหารูปจริง (ไม่นับรูปหมายเลข 0) */
export function codes(t) {
  const b = t.get("cmap"),
    set = new Set();
  const subs = Array.from({ length: b.readUInt16BE(2) }, (_, i) => b.readUInt32BE(8 + i * 8));
  for (const at of new Set(subs)) {
    const f = b.readUInt16BE(at);
    if (f === 12)
      for (let i = 0, n = b.readUInt32BE(at + 12); i < n; i++) {
        const [a, z, g] = [0, 4, 8].map((k) => b.readUInt32BE(at + 16 + i * 12 + k));
        for (let c = a; c <= z; c++) if (g + c - a) set.add(c);
      }
    else if (f === 4) {
      const n = b.readUInt16BE(at + 6) / 2,
        u = (k, i) => at + 14 + k * n * 2 + (k ? 2 : 0) + i * 2;
      for (let i = 0; i < n; i++) {
        const z = b.readUInt16BE(u(0, i)),
          a = b.readUInt16BE(u(1, i)),
          d = b.readUInt16BE(u(2, i)),
          ro = b.readUInt16BE(u(3, i));
        for (let c = a; c <= z && c !== 0xffff; c++) {
          const g = ro ? b.readUInt16BE(u(3, i) + ro + (c - a) * 2) : c;
          if (ro ? g : (g + d) & 0xffff) set.add(c);
        }
      }
    }
  }
  return set;
}

/** ป้ายความสามารถ OpenType ในตาราง GSUB หรือ GPOS */
export function features(t, name) {
  const b = t.get(name);
  if (!b) return [];
  const at = b.readUInt16BE(6);
  return [
    ...new Set(
      Array.from({ length: b.readUInt16BE(at) }, (_, i) => b.toString("latin1", at + 2 + i * 6, at + 6 + i * 6)),
    ),
  ];
}

/** แกนปรับค่าของฟอนต์แบบปรับได้ */
export function axes(t) {
  const b = t.get("fvar");
  if (!b) return [];
  const at = b.readUInt16BE(4),
    size = b.readUInt16BE(10),
    fx = (p) => b.readInt32BE(p) / 65536;
  return Array.from({ length: b.readUInt16BE(8) }, (_, i) => {
    const p = at + i * size;
    return { tag: b.toString("latin1", p, p + 4), min: fx(p + 4), def: fx(p + 8), max: fx(p + 12) };
  });
}

export function metrics(t) {
  const h = t.get("head"),
    hh = t.get("hhea"),
    o = t.get("OS/2"),
    day = (p) => new Date((Number(h.readBigUInt64BE(p)) - 2082844800) * 1000).toISOString().slice(0, 10);
  const v = o.readUInt16BE(0);
  return {
    upm: h.readUInt16BE(18),
    revision: +(h.readInt32BE(4) / 65536).toFixed(3),
    created: day(20),
    modified: day(28),
    ascent: hh.readInt16BE(4),
    descent: hh.readInt16BE(6),
    gap: hh.readInt16BE(8),
    cap: v >= 2 ? o.readInt16BE(88) : 0,
    x: v >= 2 ? o.readInt16BE(86) : 0,
    avg: o.readInt16BE(2),
    fsType: o.readUInt16BE(8),
    panose: [...o.subarray(32, 42)].join(" "),
    vendor: o.toString("latin1", 58, 62).trim(),
    angle: +(t.get("post").readInt32BE(4) / 65536).toFixed(2),
    mono: t.get("post").readUInt32BE(12) !== 0,
    glyphs: t.get("maxp").readUInt16BE(4),
    outline: t.has("CFF ") ? "CFF" : t.has("CFF2") ? "CFF2" : "TrueType",
    hinted: t.has("fpgm") || t.has("prep"),
    vertical: t.has("vhea"),
    kern: t.has("kern"),
    weight: o.readUInt16BE(4),
  };
}
