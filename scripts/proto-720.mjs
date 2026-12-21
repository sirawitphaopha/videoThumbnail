// ต้นแบบดึงข้อมูลหนังผู้ใหญ่จากทุกเว็บที่ดึงได้ แล้วเทียบกันทีละช่อง (BUGS ข้อ 931.1 · ข้อ 720 · แผน docs/PLAN-2026-12-21-ดึงจาก-FANZA.md)
// ไม่ผ่านโปรแกรม ไม่แตะคลังจริง · เว็บที่ใช้ได้ตอนเปิด VPN ญี่ปุ่น FANZA ช่องทางใหม่ r18.dev Jav321 libredmm
//   JavDB กันคนจากญี่ปุ่น · JavBus JavLibrary ต้องผ่านด่านในหน้าต่างเว็บของโปรแกรม จดเป็นเว็บที่ดึงไม่ได้พร้อมเหตุผล
// node scripts/proto-720.mjs <โฟลเดอร์ผล> <รหัส…>
// ผลในโฟลเดอร์ผล (อยู่ใน test-media ไม่ขึ้น git เพราะมีชื่อเรื่องกับปกจริง) · เว็บละไฟล์ เรื่องละบรรทัด (scripts/lib/proto-store.mjs · BUGS ข้อ 931.5)
//   ดิบ/<เว็บ>.jsonl      ที่เว็บตอบมาตรงตัว แกะใหม่ได้โดยไม่ต้องดึงซ้ำ
//   ข้อมูล/<เว็บ>.jsonl   รูปแบบเดียวกับข้อมูลหนังในโปรแกรม (JavMeta) เอาเข้าโปรแกรมได้ตรง ๆ · นักแสดงมีช่อง kana เพิ่ม
//   รูป/<เว็บ>/<รหัส>.<ชนิด>  ปกตามที่เว็บส่งมา
//   สรุป.json กับ สรุป.md  เทียบทีละช่องว่าเว็บไหนตรงกัน เว็บไหนขาด
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openStore } from "./lib/proto-store.mjs";
import { noteBatch, writeReport } from "./lib/proto-report.mjs";

// node scripts/proto-720.mjs <โฟลเดอร์ผล> <รหัส…> · หรือ <โฟลเดอร์ผล> --codes <รหัส.jsonl> [--limit N]
// PULL_ONLY=1 ดึงอย่างเดียว ไม่ทำไฟล์สรุปเทียบ (แผนดึงคลัง 916 เรื่อง) · ดึงทีละชุด 15 เรื่อง ต่อจากที่ค้างได้ เรื่องที่ได้แล้วไม่ดึงซ้ำ
const [outDir, ...rest] = process.argv.slice(2);
const flag = (k) => {
  const i = rest.indexOf(k);
  return i >= 0 ? rest[i + 1] : undefined;
};
const codes = flag("--codes")
  ? readFileSync(flag("--codes"), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .map((o) => (o.ok ? o.code : o.manualCode))
      .filter(Boolean)
      .slice(0, Number(flag("--limit") ?? Infinity))
  : rest;
const BATCH = 15;
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const put = (p, data) => {
  mkdirSync(join(p, ".."), { recursive: true });
  writeFileSync(p, data);
};
const strip = (s) =>
  String(s ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .trim();
/** วันที่สิบตัว · เวลาแบบสากล (ลงท้าย Z) แปลงเป็นเวลาญี่ปุ่นก่อน FANZA ให้ 15:00Z ของวันก่อน = เที่ยงคืนญี่ปุ่น */
const day = (s) => {
  const t = String(s ?? "");
  if (/T.*Z$/.test(t)) return new Date(Date.parse(t) + 9 * 3600e3).toISOString().slice(0, 10);
  return t.replace(/\//g, "-").slice(0, 10);
};

/** ข้อมูลเปล่าแบบเดียวกับ JavMeta ของโปรแกรม */
const blank = (code, source) => ({
  movieId: "",
  code,
  titleOrig: "",
  titleEn: "",
  releaseDate: "",
  studio: "",
  label: "",
  series: "",
  // ชื่ออังกฤษของค่าย ป้าย ซีรีส์ ข้อมูลหนังในโปรแกรมยังไม่มีช่องนี้ ต้นแบบเก็บเพิ่มไว้ทำตารางชื่อสองภาษา (BUGS ข้อ 931.3)
  studioEn: "",
  labelEn: "",
  seriesEn: "",
  director: "",
  actresses: [],
  tags: [],
  coverUrl: "",
  plot: "",
  runtime: "",
  rating: "",
  source,
  updatedAt: new Date().toISOString(),
  covers: [],
});
const actress = (o) => ({ name: "", romaji: "", kanji: "", aliases: [], kunrei: "", thumb: "", kana: "", ...o });

// ---------- รหัสภายใน ----------
const PREFIX = Object.fromEntries(
  [
    ...readFileSync(new URL("../src-tauri/src/app/javmeta/prefix.rs", import.meta.url), "utf8").matchAll(
      /\("([A-Z0-9]+)", "([a-z0-9_]+)", "/g,
    ),
  ].map((m) => [m[1], m[2]]),
);
const learned = join(process.env.LOCALAPPDATA ?? "", "com.pkh.medikammer", "jav_label_prefix.json");
if (existsSync(learned))
  for (const [k, v] of Object.entries(JSON.parse(readFileSync(learned, "utf8")))) PREFIX[k] ??= v.prefix;
/** รหัสภายในที่จะลองตามลำดับ พร้อมป้ายว่าได้มาด้วยวิธีไหน */
const candidates = (code) => {
  const [a, n] = code.toLowerCase().split("-");
  const p5 = `${a}${n.padStart(5, "0")}`,
    pre = PREFIX[a.toUpperCase()];
  return [
    { id: p5, via: "เติมศูนย์ห้าหลัก" },
    ...(pre
      ? [
          { id: `${pre}${p5}`, via: `ตารางเลขค่าย ${pre} กับเติมศูนย์` },
          { id: `${pre}${a}${n}`, via: `ตารางเลขค่าย ${pre} ไม่เติมศูนย์` },
        ]
      : []),
  ];
};

// ---------- FANZA ช่องทางใหม่ ----------
const FQ = `query($id: ID!){ ppvContent(id: $id){ id makerContentId title description deliveryStartDate makerReleasedAt duration
  maker{ name } label{ name } series{ name } directors{ name } actresses{ name nameRuby imageUrl } genres{ name }
  packageImage{ largeUrl } } }`;
/** ถาม FANZA ด้วยรหัสภายในหนึ่งตัว · ได้เรื่องที่ตรงรหัสคืนผล ไม่ตรงหรือไม่มีคืน null */
async function fanzaAsk(code, id, via) {
  await sleep(1000);
  const r = await fetch("https://api.video.dmm.co.jp/graphql", {
    method: "POST",
    headers: { "Content-Type": "application/json", Referer: "https://video.dmm.co.jp/", "Fanza-Device": "BROWSER" },
    body: JSON.stringify({ query: FQ, variables: { id } }),
  });
  const raw = await r.text();
  const c = JSON.parse(raw).data?.ppvContent;
  if (!c || c.makerContentId?.toUpperCase() !== code.toUpperCase()) return null;
  return {
    raw,
    ext: "json",
    cid: c.id,
    via,
    meta: {
      ...blank(code, "fanza"),
      titleOrig: c.title ?? "",
      plot: strip(c.description),
      releaseDate: day(c.makerReleasedAt ?? c.deliveryStartDate),
      runtime: c.duration ? String(Math.round(c.duration / 60)) : "",
      studio: c.maker?.name ?? "",
      label: c.label?.name ?? "",
      series: c.series?.name ?? "",
      director: (c.directors ?? []).map((d) => d.name).join(", "),
      actresses: (c.actresses ?? []).map((x) =>
        actress({ name: x.name, kanji: x.name, kana: x.nameRuby ?? "", thumb: x.imageUrl ?? "" }),
      ),
      tags: (c.genres ?? []).map((g) => g.name),
      coverUrl: c.packageImage?.largeUrl ?? "",
    },
  };
}
/** หารหัสภายในสามวิธีเรียงกัน เติมศูนย์ ตารางเลขค่าย แล้ว r18.dev บอกรหัส */
async function fanza(code) {
  for (const { id, via } of candidates(code)) {
    const got = await fanzaAsk(code, id, via);
    if (got) return got;
  }
  // วิธีที่สาม ให้ r18.dev บอกรหัสภายใน แล้วลองทั้งตรงตัวกับแบบเติมศูนย์ห้าหลัก
  const r = await fetch(
    `https://r18.dev/videos/vod/movies/detail/-/dvd_id=${code.toLowerCase().replace("-", "")}/json`,
    {
      headers: { "User-Agent": UA },
    },
  );
  const cid = r.ok ? (JSON.parse((await r.text()).replace(/[^\P{Cc}]/gu, " ")).content_id ?? "") : "";
  const m = cid.match(/^(.*?)(\d+)$/);
  for (const id of [...new Set([cid, m ? `${m[1]}${m[2].padStart(5, "0")}` : ""])].filter(Boolean)) {
    const got = await fanzaAsk(code, id, `r18.dev บอกรหัส ${cid}`);
    if (got) return got;
  }
  throw new Error(
    `ไม่มีในร้านดิจิทัล ลอง ${candidates(code)
      .map((c) => c.id)
      .join(" ")}`,
  );
}

// ---------- r18.dev ----------
async function r18(code, cid) {
  await sleep(1000);
  const url = cid
    ? `https://r18.dev/videos/vod/movies/detail/-/combined=${cid}/json`
    : `https://r18.dev/videos/vod/movies/detail/-/dvd_id=${code.toLowerCase().replace("-", "")}/json`;
  const r = await fetch(url, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`ตอบ ${r.status}`);
  const raw = await r.text();
  const d = JSON.parse(raw.replace(/[^\P{Cc}]/gu, " "));
  if (!d || (d.dvd_id && d.dvd_id.toUpperCase() !== code.toUpperCase())) throw new Error(`ส่งเรื่องอื่นมา ${d?.dvd_id}`);
  const img = d.jacket_full_url || d.images?.jacket_image?.large2 || "";
  return {
    raw,
    ext: "json",
    meta: {
      ...blank(code, "r18dev"),
      titleOrig: d.title_ja ?? "",
      titleEn: d.title_en ?? d.title ?? "",
      releaseDate: day(d.release_date),
      runtime: d.runtime_mins ? String(d.runtime_mins) : d.runtime_minutes ? String(d.runtime_minutes) : "",
      studio: d.maker_name_ja ?? d.maker?.name ?? "",
      label: d.label_name_ja ?? d.label?.name ?? "",
      series: d.series_name_ja ?? d.series?.name ?? "",
      studioEn: d.maker_name_en ?? "",
      labelEn: d.label_name_en ?? "",
      seriesEn: d.series_name_en ?? "",
      director: (d.directors ?? []).map((x) => x.name_kanji ?? x.name_romaji).join(", ") || (d.director ?? ""),
      actresses: (d.actresses ?? []).map((x) =>
        actress({
          name: x.name_kanji ?? x.name ?? "",
          kanji: x.name_kanji ?? "",
          romaji: x.name_romaji ?? (x.name && /^[\x20-\x7e]+$/.test(x.name) ? x.name : ""),
          kana: x.name_kana ?? "",
          thumb: x.image_url ? `https://pics.dmm.co.jp/mono/actjpgs/${x.image_url}` : "",
        }),
      ),
      tags: (d.categories ?? []).map((g) => g.name_ja ?? g.name),
      coverUrl: img,
    },
  };
}

// ---------- Jav321 ----------
async function jav321(code, cid) {
  if (!cid) throw new Error("ไม่มีรหัสภายในจาก FANZA");
  await sleep(1500);
  const r = await fetch(`https://www.jav321.com/video/${cid}`, { headers: { "User-Agent": UA } });
  const raw = await r.text();
  const info = raw.split('<div class="col-md-9">')[1]?.split("</div>")[0] ?? "";
  const field = (name) => {
    const i = info.indexOf(`<b>${name}</b>`);
    if (i < 0) return "";
    return info
      .slice(i + name.length + 7)
      .replace(/^[:：\s]+/, "")
      .split("<br")[0];
  };
  const anchors = (b) => [
    ...new Set([...b.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g)].map((m) => strip(m[1])).filter(Boolean)),
  ];
  if (!strip(field("品番"))) throw new Error("ไม่มีเรื่องนี้");
  const names = anchors(field("出演者"));
  const head = strip((raw.split('<div class="panel-heading"><h3>')[1] ?? "").split("<small>")[0]);
  const cover = ((raw.split('<div class="col-md-3">')[1] ?? "").match(/<img[^>]*src="([^"]+)"/)?.[1] ?? "")
    .replace("http://", "https://")
    .replace("ps.jpg", "pl.jpg");
  return {
    raw,
    ext: "html",
    meta: {
      ...blank(strip(field("品番")).toUpperCase(), "Jav321"),
      titleOrig: names.reduce((t, n) => (t.endsWith(n) ? t.slice(0, -n.length).trim() : t), head),
      releaseDate: day(strip(field("配信開始日") || field("発売日"))),
      studio: strip(field("メーカー")),
      label: strip(field("レーベル")),
      series: strip(field("シリーズ")),
      runtime: strip(field("収録時間")).replace(/\D/g, ""),
      actresses: names.map((n) => actress({ name: n, kanji: n })),
      tags: anchors(field("ジャンル")),
      coverUrl: cover,
    },
  };
}

// ---------- libredmm ----------
async function libredmm(code) {
  for (let i = 0; i < 3; i++) {
    await sleep(i ? 3000 : 1000);
    const r = await fetch(`https://www.libredmm.com/api/v1/movies/${encodeURIComponent(code)}`, {
      headers: { "User-Agent": UA },
    });
    const raw = await r.text();
    const v = JSON.parse(raw);
    const m = v.movie;
    if (!m) {
      const err = String(v.err ?? v.detail ?? "");
      if (/process|queue/i.test(err) || r.status === 202) continue;
      throw new Error(err || `ไม่มีเรื่องนี้ ตอบ ${r.status}`);
    }
    const first = (k) => (m[k] ?? []).map((x) => x.name).find(Boolean) ?? "";
    return {
      raw,
      ext: "json",
      meta: {
        ...blank(String(m.code ?? code).toUpperCase(), "libredmm"),
        titleOrig: m.title ?? "",
        plot: strip(m.description),
        releaseDate: day(m.release_date),
        runtime: m.runtime_minutes ? String(m.runtime_minutes) : "",
        studio: first("makers"),
        label: first("labels"),
        series: first("series"),
        director: first("directors"),
        actresses: (m.actresses ?? [])
          .filter((x) => x.name)
          .map((x) => actress({ name: x.name, kanji: x.name, thumb: x.image_url ?? "" })),
        tags: (m.genres ?? []).map((g) => g.name),
        coverUrl: m.cover?.url ?? "",
      },
    };
  }
  throw new Error("ยังเตรียมข้อมูลไม่เสร็จหลังถามสามรอบ");
}

// ---------- JavLibrary (คุกกี้ที่พี่กันผ่านด่านในหน้าต่างเว็บของโปรแกรม ต้องใช้ชื่อเบราว์เซอร์เดียวกับหน้าต่างนั้น) ----------
const COOKIES = join(process.env.LOCALAPPDATA ?? "", "com.pkh.medikammer", "jav_web_cookies.json");
const WEB_UA = process.env.WEB_UA ?? UA;
const cookieOf = (host) => (existsSync(COOKIES) ? (JSON.parse(readFileSync(COOKIES, "utf8"))[host]?.cookie ?? "") : "");
const between = (s, a, b) => {
  const i = s.indexOf(a);
  if (i < 0) return "";
  const j = s.indexOf(b, i + a.length);
  return j < 0 ? "" : s.slice(i + a.length, j);
};
const links = (b) => [...new Set([...b.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g)].map((m) => strip(m[1])).filter(Boolean))];
async function javlibrary(code) {
  const ck = cookieOf("javlibrary.com");
  if (!ck) throw new Error("ยังไม่มีคุกกี้ ต้องผ่านด่านในหน้าต่างเว็บของโปรแกรมก่อน");
  const get = async (u) => {
    await sleep(3000);
    const r = await fetch(u, { headers: { "User-Agent": WEB_UA, Cookie: `${ck}; over18=18` } });
    const t = await r.text();
    if (r.status === 403 || /Just a moment/.test(t)) throw new Error("ติดด่าน Cloudflare คุกกี้หมดอายุ");
    return t;
  };
  let raw = await get(`https://www.javlibrary.com/ja/vl_searchbyid.php?keyword=${encodeURIComponent(code)}`);
  if (!raw.includes('id="video_id"')) {
    const want = code.toUpperCase();
    const hit = [...raw.matchAll(/href="\.\/\?v=([a-z0-9]+)"[\s\S]*?class="id">([^<]+)</g)].find(
      (m) => m[2].trim().toUpperCase() === want,
    );
    if (!hit) throw new Error("ไม่มีเรื่องนี้");
    raw = await get(`https://www.javlibrary.com/ja/?v=${hit[1]}`);
  }
  const row = (id) => between(raw, `id="${id}"`, "</tr>");
  const got = strip(between(row("video_id"), 'class="text">', "</td>")).toUpperCase();
  let title = links(between(raw, 'id="video_title"', "</h3>"))[0] ?? "";
  if (title.toUpperCase().startsWith(got)) title = title.slice(got.length).trim();
  const cover = (
    raw.match(/<img[^>]*id="video_jacket_img"[^>]*src="([^"]+)"/)?.[1] ??
    raw.match(/src="([^"]+)"[^>]*id="video_jacket_img"/)?.[1] ??
    ""
  ).replace(/^\/\//, "https://");
  const cast = [...row("video_cast").matchAll(/class="star">([\s\S]*?)<\/span>([\s\S]*?)(?=class="star"|$)/g)].map(
    (m) => {
      const name = links(m[1])[0] ?? strip(m[1]);
      const aliases = [...m[2].matchAll(/<span[^>]*(?:id="alias|class="alias)[^>]*>([^<]*)<\/span>/g)]
        .map((x) => x[1].replace(/[()（）]/g, "").trim())
        .filter(Boolean);
      return actress({ name, kanji: name, aliases });
    },
  );
  return {
    raw,
    ext: "html",
    meta: {
      ...blank(got || code, "JavLibrary"),
      titleOrig: title,
      releaseDate: day(strip(between(row("video_date"), 'class="text">', "</td>"))),
      runtime: strip(between(row("video_length"), 'class="text">', "</span>")).replace(/\D/g, ""),
      director: links(row("video_director"))[0] ?? "",
      studio: links(row("video_maker"))[0] ?? "",
      label: links(row("video_label"))[0] ?? "",
      actresses: cast,
      tags: links(row("video_genres")),
      coverUrl: cover,
    },
  };
}

// ---------- FC2 (หนัง FC2 ไม่มีใน FANZA r18.dev Jav321 libredmm) ----------
// เก็บหน้าเว็บดิบอย่างเดียว ตัวแกะของโปรแกรม (fetch_uncensored.rs parse_fc2) แกะทีหลัง ไม่เขียนตัวแกะซ้ำในสคริปต์
async function fc2(code) {
  await sleep(1000);
  const num = code.match(/(\d+)$/)?.[1];
  const r = await fetch(`https://adult.contents.fc2.com/article/${num}/`, { headers: { "User-Agent": UA } });
  if (!r.ok) throw new Error(`ตอบ ${r.status}`);
  const raw = await r.text();
  return {
    raw,
    ext: "html",
    meta: { ...blank(code, "fc2"), titleOrig: strip(raw.match(/<title>([^<]*)<\/title>/i)?.[1]) },
  };
}
const isFc2 = (code) => /^FC2-PPV-/i.test(code);

const SITES = [
  ["FANZA", (code) => fanza(code)],
  ["r18.dev", (code, cid) => r18(code, cid)],
  ["Jav321", (code, cid) => jav321(code, cid)],
  ["libredmm", (code) => libredmm(code)],
  ["JavLibrary", (code) => javlibrary(code)],
  ["FC2", (code) => fc2(code)],
];
const CANT = {
  JavDB: "กันคนที่ออกเน็ตจากญี่ปุ่นเพราะลิขสิทธิ์ (เปิด VPN อยู่)",
};

// ---------- ดึง ----------
// SUMMARY_ONLY=1 ไม่ดึงใหม่ อ่านจากชั้นข้อมูลที่มีแล้ว · เว็บที่อ่านผ่านหน้าต่างเว็บ (proto-720-web.mjs) อ่านจากไฟล์เสมอ
const ONLY = process.env.SUMMARY_ONLY === "1";
const WEB_SITES = ["JavLibrary"];
const store = openStore(outDir);
// จดทุกคำขอที่ส่งไปเว็บระหว่างดึงเรื่องหนึ่งจากเว็บหนึ่ง · ส่งอะไร ไปที่ไหน เว็บตอบรหัสอะไร (BUGS ข้อ 931.6)
let trail = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const t0 = performance.now();
  const r = await realFetch(url, opts);
  const isImg = /\.(jpe?g|png|webp|gif)(\?|$)/i.test(String(url));
  if (!isImg)
    trail.push({
      url: String(url),
      sent: opts.body ? (JSON.parse(opts.body).variables ?? opts.body) : undefined,
      status: r.status,
      ms: Math.round(performance.now() - t0),
    });
  return r;
};
const fromFile = (code, site) => {
  const meta = store.meta(site, code);
  if (!meta) throw new Error(WEB_SITES.includes(site) ? "ยังไม่ได้อ่านผ่านหน้าต่างเว็บ" : "ยังไม่มีไฟล์");
  const img = store.cover(site, code);
  if (img) meta.coverBytes = readFileSync(img).length;
  return meta;
};
/** โหลดปกแล้วเก็บตามชนิดที่เว็บส่งมา · คืนขนาด ไม่ได้คืน 0 */
const grabCover = async (site, code, url) => {
  const img = await fetch(url, { headers: { "User-Agent": UA, Referer: "https://www.dmm.co.jp/" } });
  const buf = Buffer.from(await img.arrayBuffer());
  if (!img.ok || buf.length <= 2000) return 0;
  store.putCover(site, code, buf);
  return buf.length;
};
const all = {};
const PULL = process.env.PULL_ONLY === "1";
const pullSites = SITES.map(([s]) => s).filter((s) => !WEB_SITES.includes(s));
/** เว็บนี้ไม่มีหนังแบบนี้ ไม่ยิง จดว่าข้าม */
const notHere = (site, code) => (isFc2(code) ? site !== "FC2" : site === "FC2");
async function pullOne(code) {
  all[code] = {};
  let cid = "";
  for (const [site, run] of SITES) {
    try {
      if (ONLY || WEB_SITES.includes(site)) {
        if (PULL) continue; // เว็บที่ผ่านหน้าต่างเว็บดึงด้วย proto-720-web.mjs
        const meta = fromFile(code, site);
        if (WEB_SITES.includes(site) && !ONLY && meta.coverUrl && !store.cover(site, code))
          meta.coverBytes = await grabCover(site, code, meta.coverUrl);
        all[code][site] = meta;
        console.log(`${code} ${site} ได้ (จากไฟล์)`);
        continue;
      }
      const done = store.how(site, code);
      if (done?.ok || done?.skipped) {
        if (done.id && site === "FANZA") cid = done.id;
        continue; // ได้แล้วหรือข้ามแล้ว ไม่ดึงซ้ำ
      }
      if (notHere(site, code)) {
        store.putHow(site, code, {
          ok: false,
          skipped: true,
          error: "ไม่ใช่หนังของเว็บนี้",
          ms: 0,
          at: new Date().toISOString(),
        });
        continue;
      }
      trail = [];
      const t0 = performance.now();
      const got = await run(code, cid).catch((e) => {
        store.putHow(site, code, {
          ok: false,
          error: e.message,
          tried: trail,
          ms: Math.round(performance.now() - t0),
          at: new Date().toISOString(),
        });
        throw e;
      });
      if (got.cid) cid = got.cid;
      store.putRaw(site, code, got.ext, got.raw);
      store.putMeta(site, code, got.meta);
      if (got.meta.coverUrl) got.meta.coverBytes = await grabCover(site, code, got.meta.coverUrl);
      // วิธีที่ได้ · FANZA บอกเองว่ารหัสภายในมาจากวิธีไหน เว็บอื่นใช้รหัสภายในจาก FANZA หรือรหัสปกติ
      const via = got.via ?? (cid && trail.some((t) => t.url.includes(cid)) ? `รหัสภายในจาก FANZA ${cid}` : "รหัสปกติ");
      store.putHow(site, code, {
        ok: true,
        via,
        id: got.cid ?? cid ?? code,
        tried: trail,
        ms: Math.round(performance.now() - t0),
        at: new Date().toISOString(),
      });
      all[code][site] = got.meta;
      console.log(`${code} ${site} ได้ ${Math.round(performance.now() - t0)} ms`);
    } catch (e) {
      all[code][site] = { error: e.message };
      console.log(`${code} ${site} ไม่ได้ ${e.message}`);
    }
  }
  if (PULL) writeReport(outDir, { total: codes.length, sites: pullSites });
}
// ดึงทีละชุด 15 เรื่อง จบชุดจดสรุปของชุด
for (let b = 0; b < codes.length; b += BATCH) {
  const part = codes.slice(b, b + BATCH),
    start = new Date().toISOString(),
    t0 = performance.now();
  for (const code of part) await pullOne(code);
  if (PULL) {
    const got = Object.fromEntries(pullSites.map((s) => [s, part.filter((c) => store.how(s, c)?.ok).length]));
    noteBatch(outDir, {
      no: b / BATCH + 1,
      codes: part,
      start,
      end: new Date().toISOString(),
      ms: Math.round(performance.now() - t0),
      got,
    });
    writeReport(outDir, { total: codes.length, sites: pullSites });
    console.log(`จบชุด ${b / BATCH + 1} · ${part.length} เรื่อง`);
  }
}
if (PULL) process.exit(0);

// ---------- สรุป ----------
// FANZA ขึ้นก่อนในตาราง r18.dev ตามด้วยเว็บอื่น
const FIELDS = [
  ["titleOrig", "ชื่อเรื่องญี่ปุ่น"],
  ["releaseDate", "วันออก"],
  ["runtime", "ความยาว (นาที)"],
  ["studio", "ค่าย"],
  ["label", "ป้าย"],
  ["series", "ซีรีส์"],
  ["director", "ผู้กำกับ"],
  ["actresses", "นักแสดง"],
  ["tags", "แท็ก"],
  ["coverUrl", "ปก"],
];
const valOf = (m, f) =>
  f === "actresses"
    ? m.actresses
        .map((a) => a.kanji || a.name)
        .sort()
        .join(" · ")
    : f === "tags"
      ? m.tags.length
      : f === "coverUrl"
        ? m.coverBytes
          ? `${Math.round(m.coverBytes / 1024)} KB`
          : ""
        : m[f];
const sum = { สร้างเมื่อ: new Date().toISOString(), เว็บที่ดึงไม่ได้ตอนนี้: CANT, เรื่อง: {} };
const L = [
  `# ต้นแบบ ดึง ${codes.length} เรื่องจากทุกเว็บที่ดึงได้ แล้วเทียบทีละช่อง`,
  "",
  `> BUGS ข้อ 931.1 · ${sum.สร้างเมื่อ.slice(0, 16)} · ไม่ผ่านโปรแกรม · มีชื่อเรื่องจริง ไม่ขึ้น git`,
  "",
  "## เว็บที่ดึงไม่ได้ตอนนี้",
  "",
  ...Object.entries(CANT).map(([k, v]) => `- **${k}** ${v}`),
  "",
];
const tally = Object.fromEntries(SITES.map(([s]) => [s, { ได้: 0, ช่องว่าง: {} }]));
for (const code of codes) {
  const row = all[code],
    ok = SITES.map(([s]) => s).filter((s) => !row[s].error);
  sum.เรื่อง[code] = {};
  L.push(
    `## ${code}`,
    "",
    `| ช่อง | ${SITES.map(([s]) => s).join(" | ")} | ตรงกันไหม |`,
    `|---|${SITES.map(() => "---").join("|")}|---|`,
  );
  for (const [f, th] of FIELDS) {
    const vals = SITES.map(([s]) => (row[s].error ? null : valOf(row[s], f)));
    const have = vals.filter((v) => v !== null && v !== "" && v !== 0);
    const same =
      f === "tags" || f === "coverUrl"
        ? "-"
        : new Set(have.map(String)).size <= 1
          ? have.length > 1
            ? "ตรง"
            : "-"
          : "ต่าง";
    // สรุป.json เก็บค่าจริงทุกช่อง แท็กกับนักแสดงเก็บเป็นรายการครบ ไว้ให้สคริปต์วิเคราะห์ต่อ · ตารางใน md ย่อเป็นจำนวน
    sum.เรื่อง[code][f] = Object.fromEntries(
      SITES.map(([s], i) => [
        s,
        row[s].error ? null : f === "tags" ? row[s].tags : f === "actresses" ? row[s].actresses : vals[i],
      ]),
    );
    for (const [s] of SITES)
      if (!row[s].error && !valOf(row[s], f)) tally[s].ช่องว่าง[th] = (tally[s].ช่องว่าง[th] ?? 0) + 1;
    // แท็ก บอกจำนวนกับจำนวนที่ตรงกับคำของ FANZA
    const fz = new Set(row.FANZA?.tags ?? []);
    const shown =
      f === "tags"
        ? SITES.map(([s]) =>
            row[s].error
              ? null
              : row[s].tags.length
                ? `${row[s].tags.length} คำ ตรง FANZA ${row[s].tags.filter((t) => fz.has(t)).length}`
                : "",
          )
        : vals;
    L.push(
      `| ${th} | ${shown.map((v) => (v === null ? "ดึงไม่ได้" : v === "" || v === 0 ? "ว่าง" : String(v).replace(/\|/g, "/").slice(0, 60))).join(" | ")} | ${same} |`,
    );
  }
  const kana = row.FANZA?.actresses?.map((a) => `${a.kanji} (${a.kana})`).join(" · ");
  if (kana) L.push("", `คำอ่านนักแสดงจาก FANZA ${kana}`);
  const errs = SITES.filter(([s]) => row[s].error).map(([s]) => `${s} ${row[s].error}`);
  if (errs.length) L.push("", `ดึงไม่ได้ ${errs.join(" · ")}`);
  L.push("");
  for (const s of ok) tally[s].ได้ += 1;
}
L.push("## รวมทุกเรื่อง", "", "| เว็บ | ได้กี่เรื่อง | ช่องที่ว่าง (กี่เรื่อง) |", "|---|---|---|");
for (const [s, t] of Object.entries(tally))
  L.push(
    `| ${s} | ${t.ได้} จาก ${codes.length} | ${
      Object.entries(t.ช่องว่าง)
        .map(([k, v]) => `${k} ${v}`)
        .join(" · ") || "ไม่มี"
    } |`,
  );
sum.รวม = tally;
put(join(outDir, "สรุป.json"), JSON.stringify(sum, null, 1));
put(join(outDir, "สรุป.md"), L.join("\n") + "\n");
console.log(`เขียน ${join(outDir, "สรุป.md")}`);
