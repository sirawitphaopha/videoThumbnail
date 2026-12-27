// เอาของที่ดึงไว้ของคลังทดสอบ 914 เรื่องเข้าโปรแกรมที่เปิดอยู่ (BUGS ข้อ 953 พี่กัน "เอาข้อมุลเข้า")
// ข้อมูลดิบจากสคริปต์ทดลองข้อ 931 อยู่ test-media/ผลลอง-720/ทั้งคลัง ไม่ขึ้น git · ทุกอย่างบันทึกผ่านคำสั่งของโปรแกรมเอง ไม่เขียนไฟล์ของโปรแกรมตรง
//   meta      รวมข้อมูลหนังหลายเว็บ (lib/import-merge.mjs) แล้วบันทึกด้วย jav_meta_save
//   profiles  ประวัตินักแสดงจากมินนาโน (ตัวแปลง/v4/minnano.jsonl) บันทึกใต้ชื่อที่โปรแกรมใช้ (actressLabel ของโปรแกรมเอง) รูปจากในเครื่องด้วย jav_save_actress_photo
//   covers    ให้ตัวเตรียมปกของโปรแกรมครอปจากรูปที่โหลดไว้ในเครื่อง (jav_cover_prepare_local) ไม่ออกเน็ต ทีละ 4 เรื่อง
//   names     ย้ายประวัติที่เคยบันทึกใต้ชื่อลำดับผิดไปชื่อที่จัดแล้ว (ตัวย้ายชื่อหลักของโปรแกรม)
//   sites     ข้อมูลของแต่ละเว็บแยกกันพร้อมหน้าเว็บดิบ ให้หน้าเทียบข้อมูลจากเว็บ (jav_site_put BUGS ข้อ 987.5) เรียกแยกได้ ไม่แตะข้อมูลหนัง
//   link      ผูกปกที่ระบบมั่นใจ ที่ไม่มั่นใจเอาออกจากชั้นรอตรวจทาน แบบหน้าต่างดึงทีละหลายเรื่อง
// ใช้: node scripts/import-test-library.mjs meta|names|profiles|covers|link|sites [จำนวนเรื่องที่ลอง] [--dry] [--reader=ts4] ลำดับ meta names profiles covers link
// ต่อโปรแกรมแบบปิดตัวกันค่าตั้ง (settings-guard.mjs) เพราะขั้น profiles ตั้งรูปหลักของนักแสดงในค่าตั้ง ตัวกันจะคืนค่าทิ้ง
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "./lib/cdp-client.mjs";
import { SITE_ORDER, mergeMeta, toMeta } from "./lib/import-merge.mjs";

const ROOT = "test-media/ผลลอง-720/ทั้งคลัง";
const LIB = "E:\\AV เทส2";
const args = process.argv.slice(2);
const [step, limitArg] = args.filter((a) => !a.startsWith("--"));
const limit = Number(limitArg) || Infinity;
/** --dry คำนวณแล้วเทียบกับของเดิม ไม่บันทึก · --reader=ts4 ใช้ตัวแปลงชื่อรุ่นนี้เฉพาะรอบนี้ ไม่แก้ค่าตั้ง (BUGS ข้อ 953.5) */
const dry = args.includes("--dry");
const readerArg = args.find((a) => a.startsWith("--reader="))?.slice(9);
const jsonl = (p) =>
  readFileSync(p, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));

/** กุญแจเทียบชื่อนักแสดง คันจิ (ตัดช่องว่าง แยกชื่อหน้าวงเล็บกับในวงเล็บ) คำอ่าน และโรมันจิสองคำขึ้นไปแบบไม่สนลำดับคำ · เรียงคันจิก่อน */
function keysOf(kanjis, kanas, romans) {
  const out = new Set();
  for (const s of kanjis.filter(Boolean))
    for (const part of s.split(/[（）()]/)) {
      const k = part.replace(/\s+/g, "");
      if (k) out.add(`k:${k}`);
    }
  for (const s of kanas.filter(Boolean)) out.add(`y:${s.replace(/\s+/g, "")}`);
  for (const s of romans.filter(Boolean)) {
    const k = s
      .toLowerCase()
      .replace(/[^a-z\s]/g, "")
      .split(/\s+/)
      .filter(Boolean)
      .sort()
      .join(" ");
    if (k.includes(" ")) out.add(`r:${k}`);
  }
  return [...out];
}

const c = await connect({ guard: false });
const invoke = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);

/** ไฟล์หนังในคลังทดสอบ จับคู่กับเรื่องในคลังของโปรแกรมด้วยชื่อไฟล์ ได้ { id, path, code } */
async function movies() {
  const lib = await invoke("get_library");
  const byFile = new Map(
    lib.movies.filter((m) => m.path.startsWith(LIB + "\\")).map((m) => [m.path.slice(LIB.length + 1), m]),
  );
  const out = [];
  for (const r of jsonl(join(ROOT, "รหัส.jsonl"))) {
    const m = byFile.get(r.file);
    const code = (r.code || r.manualCode || "").toUpperCase();
    if (m && code) out.push({ id: m.id, path: m.path, code, tags: r.tags ?? [] });
  }
  return out;
}

/** ประวัติจากมินนาโนที่ดึงสำเร็จ */
const minnano = () => jsonl(join(ROOT, "ตัวแปลง/v4/minnano.jsonl")).filter((r) => r.result?.kind === "profile");

/** ข้อมูลรวมของทุกเรื่อง เรียงเว็บตามลำดับของตัวดึง */
function merged() {
  const bySite = new Map();
  for (const f of ["FANZA", "r18.dev", "JavLibrary", "Jav321", "libredmm", "FC2"]) {
    const p = join(ROOT, "ข้อมูล", `${f}.jsonl`);
    // แถวที่ไม่มีข้อมูลจริง (เว็บตอบหน้าแจ้งว่าหาไม่เจอ ไม่มีปก วันออก ค่าย นักแสดง) ไม่นับเป็นผลของเว็บนั้น แบบตัวดึงของโปรแกรมที่คืนข้อผิดพลาด
    if (existsSync(p))
      for (const r of jsonl(p))
        if (r.coverUrl || r.releaseDate || r.studio || r.actresses?.length)
          bySite.set(`${f}|${r.code.toUpperCase()}`, toMeta(r));
  }
  return (code) => mergeMeta(SITE_ORDER.map((s) => bySite.get(`${s}|${code}`)).filter(Boolean));
}

/** รูปปกที่สคริปต์ทดลองโหลดเก็บไว้ รูป/<เว็บ>/<รหัส>.jpg คู่กับลิงก์ปกของเว็บนั้น · รหัส ไป { ลิงก์: ไฟล์ } (BUGS ข้อ 953.1) */
function localCovers() {
  const out = new Map();
  for (const site of ["FANZA", "r18.dev", "Jav321", "libredmm"]) {
    const p = join(ROOT, "ข้อมูล", `${site}.jsonl`);
    if (!existsSync(p)) continue;
    for (const r of jsonl(p)) {
      const code = r.code.toUpperCase();
      const file = join(process.cwd(), ROOT, "รูป", site, `${code}.jpg`);
      if (!r.coverUrl?.startsWith("http") || !existsSync(file)) continue;
      out.set(code, { ...out.get(code), [r.coverUrl]: file });
    }
  }
  return out;
}

const CHECKED = [
  "titleOrig",
  "titleEn",
  "releaseDate",
  "studio",
  "label",
  "series",
  "director",
  "runtime",
  "rating",
  "plot",
  "coverUrl",
  "tags",
];
const filled = (v) => (Array.isArray(v) ? v.length > 0 : !!String(v ?? "").trim());
/** จดว่าเรื่องนี้ต่างจากของเดิมช่องไหน ช่องไหนเคยมีแล้วจะหาย และชื่อโรมันของคันจิเดียวกันเปลี่ยนไหม */
function tally(t, old, next) {
  const add = (k, v) => (t[k] ??= []).push(v);
  if (!old) return add("เรื่องใหม่", next.code);
  for (const k of CHECKED) {
    if (JSON.stringify(old[k]) === JSON.stringify(next[k])) continue;
    add(`เปลี่ยน ${k}`, next.code);
    if (filled(old[k]) && !filled(next[k])) add(`หาย ${k}`, next.code);
  }
  if (next.actresses.length < old.actresses.length) add("นักแสดงน้อยลง", next.code);
  for (const a of next.actresses) {
    add("แถวนักแสดง", 1);
    if (a.dmmId) add("มีเลข DMM", 1);
    if (/[（(]/.test(a.kanji)) add("ยังมีวงเล็บ", next.code);
    const was = a.kanji && old.actresses.find((x) => x.kanji.split(/[（(]/)[0].trim() === a.kanji);
    if (was && was.romaji !== a.romaji) add("ชื่อโรมันเปลี่ยน", `${a.kanji} ${was.romaji} → ${a.romaji}`);
  }
}
function report(t, reader) {
  console.log(`ตัวแปลงชื่อ ${reader}`);
  for (const [k, v] of Object.entries(t)) {
    const uniq = [...new Set(v)];
    const list = typeof v[0] === "string" ? ` · ${uniq.slice(0, k === "ชื่อโรมันเปลี่ยน" ? 200 : 6).join(" | ")}` : "";
    console.log(
      `  ${k} ${v.length}${uniq.length > 1 && uniq.length !== v.length ? ` (ไม่ซ้ำ ${uniq.length})` : ""}${list}`,
    );
  }
}

// ทำตามทางของหน้าต่างดึงทีละหลายเรื่อง (useJavBatch.ts กับ javBatchSave.ts) ทุกขั้น (BUGS ข้อ 953.4 พี่กัน "มึงเเค่ทำตามโฟลโปรแกรม")
// รวมผลหลายเว็บ → ขั้นหลังรวมผลของตัวดึง (jav_meta_tidy จัดชื่อนักแสดงนามสกุลก่อน ล้างชื่อค่าย แก้คำเซ็นเซอร์) → เติมแท็กเวอร์ชันจากชื่อไฟล์ → บันทึก
async function stepMeta() {
  const get = merged();
  const label = await c.evaluate(`import("/src/lib/api/jav.ts").then((j) => j.EDITION_LABEL)`);
  const reader = readerArg ?? (await invoke("get_settings")).settings.javNameReader ?? "ts4";
  // ตัวแปลงชื่อใช้ประวัติของทุกคนที่ดึงได้ รวมคนที่ยังไม่ได้เอาเข้าโปรแกรม ไม่ต้องรอขั้น profiles
  const known = { ...(await invoke("jav_actress_profiles")) };
  for (const r of minnano()) known[r.pageUrl] = r.result.profile;
  await c.evaluate(`(window.__importProfiles = ${JSON.stringify(known)}, true)`);
  const before = new Map((await invoke("jav_meta_list")).map((m) => [m.movieId, m]));
  const changed = {};
  let ok = 0,
    none = 0;
  const list = (await movies()).slice(0, limit);
  for (const m of list) {
    const meta = get(m.code);
    if (!meta) {
      none++;
      continue;
    }
    const base = await invoke("jav_meta_tidy", { meta: { ...meta, movieId: m.id, code: m.code } });
    // ตัวแปลงชื่อรุ่นฝั่ง TS ที่เลือกในหน้าตั้งค่า แบบ javApi.fetchOne · รุ่นฝั่ง Rust jav_meta_tidy ทำให้แล้ว (BUGS ข้อ 954)
    base.actresses = await c.evaluate(
      `import("/src/lib/nameReaders.ts").then((nr) => { return nr.applyNameReader(${JSON.stringify(base.actresses)}, ${JSON.stringify(reader)}, async () => window.__importProfiles); })`,
    );
    const extra = m.tags.map((t) => label[t] ?? t).filter((t) => !base.tags.includes(t));
    const next = { ...base, tags: [...extra, ...base.tags], code: m.code, updatedAt: new Date().toISOString() };
    tally(changed, before.get(m.id), next);
    if (!dry) await invoke("jav_meta_save", { meta: next });
    ok++;
  }
  await c.evaluate(`delete window.__importProfiles`);
  report(changed, reader);
  console.log(`ข้อมูลหนัง ${dry ? "จะบันทึก" : "บันทึก"} ${ok} เรื่อง ไม่มีข้อมูลจากเว็บไหนเลย ${none} เรื่อง จาก ${list.length} เรื่อง`);
}

async function stepProfiles() {
  const rows = minnano();
  const metas = await invoke("jav_meta_list");
  const cast = metas.flatMap((m) => m.actresses);
  // ชื่อที่โปรแกรมแสดงและใช้เก็บประวัติ เรียกตัวทำชื่อของโปรแกรมในหน้าที่เปิดอยู่ (โหมดพัฒนาโหลดโมดูลจาก Vite ตัวเดียวกับหน้าจอ)
  const settings = (await invoke("get_settings")).settings;
  const labels = await c.evaluate(`import("/src/lib/javMeta.tsx").then((j) => {
    const cast = ${JSON.stringify(cast)};
    return cast.map((a) => [a.kanji, j.actressLabel(a, ${JSON.stringify(settings.javNameMode ?? "romaji")})]);
  })`);
  // จับคู่คนในข้อมูลหนังกับประวัติหลายทาง (BUGS ข้อ 953.2 พี่กัน "เอาข้อมุลเข้าให้ครบ")
  // เว็บเขียนชื่อต่างกัน เช่น ひなたなつ（日向なつ） หรือมีแค่โรมันจิ เทียบทั้งคันจิที่ตัดวงเล็บกับช่องว่าง คำอ่าน และโรมันจิแบบไม่สนลำดับคำ
  const nameOf = new Map();
  cast.forEach((a, i) => {
    for (const k of keysOf([a.kanji, a.name], [a.kana], [a.romaji, a.name, ...(a.aliases ?? [])]))
      if (!nameOf.has(k)) nameOf.set(k, labels[i][1]);
  });
  let photos = settings.javActressPhotos ?? {};
  let saved = 0,
    skipped = 0,
    pics = 0;
  for (const r of rows.slice(0, limit)) {
    const p = r.result.profile;
    const notes = p.aliasNotes ?? [];
    const keys = keysOf(
      [p.kanji, r.want, ...notes.map((n) => n.name), ...(p.aliases ?? [])],
      [p.kana, ...notes.map((n) => n.kana)],
      notes.map((n) => n.roman),
    );
    const name = keys.map((k) => nameOf.get(k)).find(Boolean);
    if (!name) {
      skipped++;
      continue;
    }
    await invoke("jav_actress_profile_save", { name, profile: p });
    saved++;
    const file = r.photo && join(process.cwd(), ROOT, "ตัวแปลง/v4/รูป", r.photo);
    // คนที่มีรูปในโปรแกรมแล้วไม่เพิ่มซ้ำ ตัวบันทึกรูปเก็บทุกรูปเป็นไฟล์ใหม่ รันซ้ำแล้วรูปเดิมงอกเพิ่ม
    const has = (await invoke("jav_actress_photo_list", { name })) ?? [];
    if (file && existsSync(file) && !has.length) {
      const path = await invoke("jav_save_actress_photo", { name, srcPath: file });
      // ยังไม่มีรูปหลักตั้งให้ใช้รูปนี้ มีแล้วไม่เปลี่ยน แบบหน้าต่างดึงประวัติหลายคน (profileBulkSave.ts)
      if (!photos[name]) photos = { ...photos, [name]: path };
      pics++;
    }
  }
  await invoke("set_settings", { patch: { javActressPhotos: photos } });
  console.log(`ประวัตินักแสดง บันทึก ${saved} คน รูป ${pics} รูป ไม่มีในคลัง ${skipped} คน จาก ${rows.length} คน`);
}

async function stepCovers() {
  const metas = new Map((await invoke("jav_meta_list")).map((m) => [m.movieId, m]));
  const local = localCovers();
  const t0 = Date.now();
  const list = (await movies()).filter((m) => metas.get(m.id)?.coverUrl).slice(0, limit);
  let done = 0,
    bad = 0;
  const errs = [];
  const one = async (m) => {
    const meta = metas.get(m.id);
    try {
      // รูปโหลดไว้ในเครื่องแล้ว ใช้คำสั่งเตรียมปกจากไฟล์ ไม่ออกเน็ต (พี่กัน "รูปเราโหลดมาหมดเเล้วนี่")
      await invoke("jav_cover_prepare_local", {
        movieId: m.id,
        code: meta.code,
        coverUrl: meta.coverUrl,
        covers: meta.covers ?? [],
        local: local.get(meta.code.toUpperCase()) ?? {},
      });
      done++;
    } catch (e) {
      bad++;
      errs.push(`${meta.code} ${String(e.message ?? e).slice(0, 120)}`);
    }
    if ((done + bad) % 20 === 0) console.log(`ปก ทำแล้ว ${done + bad} จาก ${list.length} ไม่สำเร็จ ${bad}`);
  };
  for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(one));
  console.log(
    `ปก สำเร็จ ${done} ไม่สำเร็จ ${bad} จาก ${list.length} เรื่อง ใช้ ${((Date.now() - t0) / 1000).toFixed(1)} วินาที`,
  );
  for (const e of errs.slice(0, 20)) console.log("  " + e);
}

// ประวัติที่เคยบันทึกใต้ชื่อลำดับผิด (รอบแรกข้ามขั้นจัดชื่อ) ย้ายไปชื่อที่จัดแล้ว ด้วยตัวย้ายชื่อหลักของโปรแกรม แบบ fixOrderStep ใน lib/actressOrder.ts
// ย้ายประวัติกับไฟล์รูป แล้วรูปที่เลือกใช้กับคนที่ชอบตามไปชื่อใหม่ (BUGS ข้อ 953.4)
// ตัวแปลงรุ่นใหม่สะกดชื่อต่างจากเดิม เทียบคนด้วยคันจิอย่างเดียว ชื่อเดิมที่ยังมีคนในคลังใช้อยู่ไม่ย้าย (BUGS ข้อ 953.5)
async function stepNames() {
  // หน้าจอยังถือข้อมูลชุดก่อนเอาเข้า โหลดใหม่ก่อนให้ตัวทำชื่อเห็นชื่อปัจจุบัน
  await c.evaluate(`import("/src/lib/javMeta.tsx").then((j) => j.reloadJavMeta())`);
  const prof = await invoke("jav_actress_profiles");
  const cast = (await invoke("jav_meta_list")).flatMap((m) => m.actresses);
  const settings = (await invoke("get_settings")).settings;
  const pairs =
    await c.evaluate(`Promise.all([import("/src/lib/javMeta.tsx"), import("/src/lib/actressPeople.ts")]).then(([j, { bareKanji }]) => {
    const prof = ${JSON.stringify(prof)}, cast = ${JSON.stringify(cast)};
    const mode = ${JSON.stringify(settings.javNameMode ?? "romaji")};
    const used = new Set(cast.map((a) => j.actressLabel(a, mode)));
    const out = [];
    for (const [old, p] of Object.entries(prof)) {
      const k = bareKanji(p.kanji);
      const a = !used.has(old) && k && cast.find((x) => bareKanji(x.kanji) === k);
      const next = a && j.actressLabel(a, mode);
      if (next && next !== old && !prof[next] && !out.some((x) => x[1] === next)) out.push([old, next]);
    }
    return out;
  })`);
  console.log(pairs.map((x) => x.join(" → ")).join(" | "));
  if (dry) return console.log(`จะย้ายประวัติ ${pairs.length} คน`);
  let cur = { photos: settings.javActressPhotos ?? {}, favs: settings.javFavActresses ?? [] };
  for (const [old, next] of pairs) {
    const moved = await invoke("jav_actress_set_main", { old, new: next });
    cur = await c.evaluate(`import("/src/lib/actressMain.ts").then((am) => {
      const p = am.mainPatch(${JSON.stringify(cur)}, ${JSON.stringify(old)}, ${JSON.stringify(next)}, [], ${JSON.stringify(moved ?? [])});
      return { photos: p.javActressPhotos, favs: p.javFavActresses };
    })`);
  }
  await invoke("set_settings", { patch: { javActressPhotos: cur.photos, javFavActresses: cur.favs } });
  console.log(`ย้ายประวัติไปชื่อที่จัดแล้ว ${pairs.length} คน`);
}

// ผูกปกแบบหน้าต่างดึงทีละหลายเรื่อง (javBatchSave.ts saveRows) ระบบมั่นใจผูกเลย ไม่มั่นใจไม่ผูก เอาออกจากชั้นรอตรวจทาน
async function stepLink() {
  const recs = await invoke("jav_cover_list");
  const list = (Array.isArray(recs) ? recs : Object.values(recs)).filter(
    (r) => r.movieIds?.some?.(Boolean) || r.movieId,
  );
  const ids = new Set((await movies()).map((m) => m.id));
  const mine = list.filter((r) => ids.has(r.movieId) && !r.nowPrinting && (r.digital || r.dvd));
  const can = await c.evaluate(
    `import("/src/pages/settings/coverState.ts").then((s) => ${JSON.stringify(mine)}.map((r) => r.linked || s.canPair(r)))`,
  );
  let linked = 0;
  const review = [];
  for (let i = 0; i < mine.length; i++) {
    const r = mine[i];
    if (!can[i]) {
      review.push(r.code);
      await invoke("jav_cover_off_shelf", { code: r.code }).catch(() => 0);
      continue;
    }
    try {
      await invoke("jav_cover_link", { code: r.code });
      linked++;
    } catch {
      review.push(r.code);
    }
  }
  console.log(`ผูกปก ${linked} เรื่อง รอตรวจทาน ${review.length} เรื่อง จาก ${mine.length} เรื่อง`);
}

/** ข้อมูลกับหน้าเว็บดิบของแต่ละเว็บ เฉพาะเรื่องที่อยู่ในโปรแกรม · ที่อยู่หน้าเว็บเอาจากบันทึกวิธีดึง */
async function stepSites() {
  const mine = new Set((await invoke("jav_meta_list")).map((m) => m.code.toUpperCase()));
  let n = 0;
  for (const site of ["FANZA", "r18.dev", "JavLibrary", "Jav321", "libredmm", "FC2"]) {
    const by = (kind) => new Map(jsonl(join(ROOT, kind, `${site}.jsonl`)).map((r) => [r.code.toUpperCase(), r]));
    const [raw, via] = [by("ดิบ"), by("วิธีดึง")];
    const rows = [...by("ข้อมูล")].filter(
      ([code, r]) => mine.has(code) && (r.coverUrl || r.releaseDate || r.studio || r.actresses?.length),
    );
    for (const [code, r] of rows.slice(0, limit)) {
      const v = via.get(code),
        page = raw.get(code)?.raw ?? null,
        meta = { ...toMeta(r), code };
      // ตอนดึงรอบนั้นปุ่มอ่านทั้งหน้ายังไม่อ่านความยาว หยิบจากหน้าเว็บที่เก็บไว้ (BUGS ข้อ 987.8)
      if (site === "JavLibrary" && !meta.runtime)
        meta.runtime = page?.match(/id="video_length"[\s\S]{0,300}?class="text">\s*(\d+)/)?.[1] ?? "";
      await invoke("jav_site_put", { meta, url: v?.url ?? v?.tried?.at(-1)?.url ?? "", page });
      n++;
    }
    console.log(`${site} เก็บแยกเว็บแล้ว ${Math.min(rows.length, limit)} เรื่อง`);
  }
  console.log(`รวม ${n} รายการ`);
}

const run = {
  meta: stepMeta,
  sites: stepSites,
  names: stepNames,
  profiles: stepProfiles,
  covers: stepCovers,
  link: stepLink,
}[step];
if (!run) {
  console.log("ใช้: node scripts/import-test-library.mjs meta|names|profiles|covers|link|sites [จำนวนเรื่องที่ลอง]");
  process.exit(1);
}
await run();
process.exit(0);
