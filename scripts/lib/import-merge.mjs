// รวมข้อมูลหนังผู้ใหญ่จากหลายเว็บเป็นเรื่องเดียว ยกกติกาจากตัวรวมของโปรแกรม src-tauri/src/app/javmeta/merge.rs (BUGS ข้อ 953)
// ใช้กับสคริปต์เอาคลังทดสอบเข้าโปรแกรม scripts/import-test-library.mjs · ไม่ได้ตั้งเว็บต่อช่องไว้ ทุกช่องใช้เว็บแรกที่มีค่าตามลำดับที่ตัวดึงถาม
// ส่วนที่ไม่ได้ยกมา: แบ่งชื่อนักแสดงที่ติดกันคำเดียวจากชื่อเรื่องอังกฤษ (names::split_from_title) กับปกความละเอียดสูง (fetch_hires.rs)

import { kanaSplit } from "../../src/lib/kana.ts";

/** ลำดับเว็บตามที่ตัวดึงของโปรแกรมถาม (fetch_sources.rs sources) ชื่อตรงกับ JavMeta.source ของโปรแกรม */
export const SITE_ORDER = ["FANZA", "libredmm", "r18.dev", "JavDB", "JavBus", "JavLibrary", "Jav321", "FC2"];
/** ชื่อแหล่งในข้อมูลดิบของสคริปต์ทดลองที่ต่างจากชื่อของโปรแกรม */
const SOURCE_NAME = { fanza: "FANZA", r18dev: "r18.dev", fc2: "FC2" };

const FIELDS = {
  actresses: ["actresses"],
  cover: ["coverUrl"],
  tags: ["tags"],
  release: ["releaseDate"],
  studio: ["studio"],
  label: ["label"],
  series: ["series"],
  director: ["director"],
  runtime: ["runtime"],
  rating: ["rating"],
  plot: ["plot"],
};
const isEmpty = (v) => (Array.isArray(v) ? v.length === 0 : !String(v ?? "").trim());
const tagKey = (s) => s.split(/\s+/).filter(Boolean).join(" ").toLowerCase();
/** ชื่อโรมันเทียบแบบยุบขีดเสียงยาวและไม่สนลำดับคำ (names_order::order_key แบบย่อ) */
const orderKey = (s) =>
  s
    .toLowerCase()
    .replace(/ou/g, "o")
    .replace(/uu/g, "u")
    .replace(/[^a-z\s]/g, "")
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");

/** ข้อมูลดิบหนึ่งแถวเป็นรูปแบบ JavMeta ของโปรแกรม ทิ้งช่องที่โปรแกรมไม่มี */
export function toMeta(raw) {
  return {
    movieId: "",
    code: raw.code ?? "",
    titleOrig: raw.titleOrig ?? "",
    titleEn: raw.titleEn ?? "",
    releaseDate: raw.releaseDate ?? "",
    studio: raw.studio ?? "",
    label: raw.label ?? "",
    series: raw.series ?? "",
    studioEn: raw.studioEn ?? "",
    labelEn: raw.labelEn ?? "",
    seriesEn: raw.seriesEn ?? "",
    director: raw.director ?? "",
    actresses: (raw.actresses ?? []).map((a) => ({ ...a, aliases: a.aliases ?? [] })),
    tags: (raw.tags ?? []).filter((t) => typeof t === "string" && t.trim()),
    coverUrl: raw.coverUrl ?? "",
    source: SOURCE_NAME[raw.source] ?? raw.source ?? "",
    updatedAt: raw.updatedAt ?? "",
    plot: raw.plot ?? "",
    runtime: raw.runtime ?? "",
    rating: raw.rating ?? "",
    covers: raw.covers ?? [],
  };
}

function sameActress(a, w) {
  if (a.dmmId && a.dmmId === w.dmmId) return true;
  // อีกเว็บมีแต่ชื่อโรมัน เทียบกับคำอ่านคานะ (BUGS ข้อ 986.3)
  if (!w.kanji?.trim() && a.kana && kanaSplit(a.kana.split(/[（(]/)[0], w.romaji || w.name || "", a.kanji)) return true;
  if (a.kanji?.trim() && w.kanji?.trim() && a.kanji.trim() !== w.kanji.trim()) return false;
  const own = [a.name, a.romaji, a.kanji].filter((k) => k?.trim());
  return [w.name, w.romaji, w.kanji].some(
    (n) =>
      n?.trim() && own.some((k) => k.trim().toLowerCase() === n.trim().toLowerCase() || orderKey(k) === orderKey(n)),
  );
}

/** เติมชื่ออื่น รูป คันจิ โรมันจิ ของคนเดียวกันจากเว็บอื่น (merge::merge_actresses) */
function mergeActresses(old, web) {
  for (const a of old) {
    const w = web.find((x) => sameActress(a, x));
    if (!w) continue;
    for (const al of (w.aliases ?? []).map((x) => x.trim()).filter(Boolean)) {
      const own = [a.name, a.romaji, a.kanji].some((k) => k?.trim().toLowerCase() === al.toLowerCase());
      if (!own && !a.aliases.some((x) => x.toLowerCase() === al.toLowerCase())) a.aliases.push(al);
    }
    if (!a.thumb?.trim() && w.thumb?.trim()) a.thumb = w.thumb;
    if (!a.kanji?.trim() && w.kanji?.trim()) a.kanji = w.kanji;
    if (!a.romaji?.trim() && w.romaji?.trim()) a.romaji = w.romaji;
    if (!a.kana?.trim() && w.kana?.trim()) a.kana = w.kana;
    a.dmmId ||= w.dmmId;
  }
  return old;
}

/** ปกของทุกเว็บ ลิงก์ซ้ำรวมชื่อเว็บ (merge::cover_sources) */
function coverSources(results) {
  const out = [];
  const add = (site, url) => {
    url = (url ?? "").trim();
    if (!url.startsWith("http")) return;
    const c = out.find((x) => x.url === url);
    if (!c) out.push({ site, url });
    else if (site && !c.site.split(" + ").includes(site)) c.site = `${c.site} + ${site}`;
  };
  for (const m of results) {
    for (const s of m.source
      .split(" + ")
      .map((x) => x.trim())
      .filter(Boolean))
      add(s, m.coverUrl);
    if (!m.source.trim()) add("", m.coverUrl);
    for (const c of m.covers ?? []) for (const s of c.site.split(" + ")) add(s, c.url);
  }
  return out;
}

/** รวมผลหลายเว็บที่เรียงตามลำดับที่ตัวดึงถามแล้ว เป็นเรื่องเดียว (merge::merge ไม่มีเว็บต่อช่อง) */
export function mergeMeta(results) {
  if (!results.length) return null;
  const out = structuredClone(results[0]);
  for (const [field, keys] of Object.entries(FIELDS)) {
    // วันวางขายของ libredmm คนละแบบกับ FANZA ใช้เมื่อเว็บอื่นไม่มี (merge.rs last_resort)
    const has = results.filter((m) => !isEmpty(m[keys[0]]));
    const src = has.find((m) => field !== "release" || m.source !== "libredmm") ?? has[0];
    if (src) for (const k of keys) out[k] = structuredClone(src[k]);
  }
  for (const m of results)
    for (const tag of m.tags) {
      const k = tagKey(tag);
      if (k && !out.tags.some((x) => tagKey(x) === k)) out.tags.push(tag.trim());
    }
  out.titleOrig = results.find((m) => m.titleOrig.trim())?.titleOrig ?? "";
  out.titleEn = results.find((m) => m.titleEn.trim())?.titleEn ?? "";
  for (const m of results) out.actresses = mergeActresses(out.actresses, m.actresses);
  out.source = [...new Set(results.map((m) => m.source).filter(Boolean))].join(" + ");
  out.covers = coverSources(results);
  return out;
}
