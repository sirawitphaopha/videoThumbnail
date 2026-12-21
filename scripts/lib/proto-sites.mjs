// ตัวดึงแต่ละเว็บของต้นแบบดึงคลังทดสอบ FANZA r18.dev Jav321 libredmm JavLibrary FC2 (แยกจาก scripts/proto-720.mjs BUGS ข้อ 936)
// ทุกตัวเรียก fetch ของเครื่อง สคริปต์หลักห่อ fetch ไว้จดทุกคำขอ จึงใช้ได้เหมือนตอนอยู่ไฟล์เดียว
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { UA, actress, between, blank, day, links, sleep, strip } from "./proto-meta.mjs";

// ---------- รหัสภายใน ----------
const PREFIX = Object.fromEntries(
  [
    ...readFileSync(new URL("../../src-tauri/src/app/javmeta/prefix.rs", import.meta.url), "utf8").matchAll(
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
    const m = v?.movie;
    if (!m) {
      const err = String(v?.err ?? v?.detail ?? "");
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
export const isFc2 = (code) => /^FC2-PPV-/i.test(code);

export const SITES = [
  ["FANZA", (code) => fanza(code)],
  ["r18.dev", (code, cid) => r18(code, cid)],
  ["Jav321", (code, cid) => jav321(code, cid)],
  ["libredmm", (code) => libredmm(code)],
  ["JavLibrary", (code) => javlibrary(code)],
  ["FC2", (code) => fc2(code)],
];
export const CANT = {
  JavDB: "กันคนที่ออกเน็ตจากญี่ปุ่นเพราะลิขสิทธิ์ (เปิด VPN อยู่)",
};
