// ต้นแบบข้อ 720 ส่วนเว็บที่ต้องผ่านด่านในหน้าต่างเว็บของโปรแกรม (BUGS ข้อ 931.1 · 931.9 · แผน docs/PLAN-2026-12-21-ดึงคลัง-916-เรื่อง.md)
// Cloudflare ดูลายนิ้วมือของตัวเชื่อมต่อ สคริปต์กับ curl ใช้คุกกี้ต่อไม่ได้ จึงให้หน้าต่างเว็บที่พี่กันผ่านด่านแล้วเป็นคนโหลด
// เรียกคำสั่งของโปรแกรมผ่านพอร์ตดีบัก jav_web_open พาไปหน้าเรื่อง · jav_web_grab อ่านด้วยตัวแกะของโปรแกรม · jav_web_html เก็บหน้าเว็บดิบ · ไม่บันทึกลงคลัง · ทุกคำสั่งอ่านบอกแท็บของเว็บนี้ (tab) ดึงพร้อมกับเว็บอื่นได้ BUGS ข้อ 968
// ดึงทีละชุด 15 เรื่อง ต่อจากที่ค้างได้ จดเวลาทุกเรื่อง · เจอด่านหยุดทันที จดเรื่องที่ค้างว่าติดด่าน ไม่ยิงซ้ำ
// node scripts/proto-720-web.mjs <โฟลเดอร์ผล> javlibrary <รหัส…> · หรือ --codes <รหัส.jsonl> [--limit N]
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "./lib/cdp-client.mjs";
import { openStore } from "./lib/proto-store.mjs";
import { noteBatch, writeReport } from "./lib/proto-report.mjs";

const [outDir, site, ...rest] = process.argv.slice(2);
const NAME = { javlibrary: "JavLibrary", javdb: "JavDB" }[site];
const flag = (k) => {
  const i = rest.indexOf(k);
  return i >= 0 ? rest[i + 1] : undefined;
};
// รหัสไม่ซ้ำ ไฟล์ซ้ำของรหัสเดียวกัน (MIDV-286 สามไฟล์) ดึงครั้งเดียว รายงานนับเป็นรหัส ไม่นับเป็นไฟล์ (BUGS ข้อ 969)
const codes = flag("--codes")
  ? [
      ...new Set(
        readFileSync(flag("--codes"), "utf8")
          .split("\n")
          .filter(Boolean)
          .map((l) => JSON.parse(l))
          .map((o) => (o.ok ? o.code : o.manualCode))
          .filter(Boolean),
      ),
    ].slice(0, Number(flag("--limit") ?? Infinity))
  : rest;
const BATCH = 15;
const store = openStore(outDir);
const c = await connect({ guard: false });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** สั่งคำสั่งของโปรแกรม · หน้าหลักของโปรแกรมโหลดใหม่ระหว่างสั่ง (Execution context was destroyed) รอแล้วลองใหม่ ไม่ให้ทั้งรอบล้ม (ล้มที่ IPZZ-022 BUGS ข้อ 960) */
async function call(cmd, args) {
  const js = `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then((v) => ({ ok: v }), (e) => ({ err: String(e) }))`;
  for (let tries = 1; ; tries++) {
    try {
      return await c.evaluate(js);
    } catch (e) {
      if (tries >= 5 || !/context was destroyed|Cannot find context|Target closed/i.test(String(e))) throw e;
      console.log(`หน้าหลักของโปรแกรมโหลดใหม่ระหว่างสั่ง ${cmd} รอ 5 วินาทีแล้วลองใหม่ ครั้งที่ ${tries}`);
      await sleep(5000);
    }
  }
}
/** หน้าด่าน Cloudflare ไม่ใช่หน้าข้อมูลหนัง */
const isGate = (html) => /challenge-platform|cf-chl|Just a moment|Checking your browser/i.test(html);

/** ตัวอ่านของโปรแกรมบอกว่าหน้ายังติด Cloudflare (IPX-814 ติดด่านแต่เก็บหน้าเว็บไม่ได้ ตัวเช็กจากหน้าเว็บอย่างเดียวจึงพลาด BUGS ข้อ 960) */
const gateErr = (err) => /cloudflare/i.test(String(err ?? ""));
/** ที่เก็บหน้าเว็บดิบของผลที่สองขึ้นไป แยกจากเว็บหลัก รายชื่อเรื่องกับรายงานจะได้ไม่นับซ้ำ */
const OTHERS = `${NAME}-ผลอื่น`;

let gated = false;

/** พาไปหน้าเรื่องที่ลิงก์นั้น แล้วอ่านข้อมูลกับหน้าเว็บ */
async function readAt(url, code, t0, steps, label) {
  await call("jav_browser_go", { url });
  let got = null;
  for (const until = performance.now() + 12000; !got?.ok && performance.now() < until;) {
    await sleep(500);
    got = await call("jav_web_grab", { movieId: "proto-720", code, tab: site });
  }
  steps.push({
    step: `อ่านข้อมูล${label}`,
    ok: Boolean(got?.ok),
    error: got?.err,
    url,
    ms: Math.round(performance.now() - t0),
  });
  await sleep(900);
  const page = await call("jav_web_html", { tab: site });
  return { got, page };
}

/** หน้าค้นหาเจอหลายผลรหัสเดียวกัน อ่านผลที่สองขึ้นไปทุกผล เก็บไว้ในช่อง others ของเรื่องนั้น (พี่กันสั่ง "ถ้ามันขึ้นสองเรื่องใน 1 รหัส ก็ให้มันอ่านทั้งคู่" BUGS ข้อ 941 960) */
async function pullOthers(code, hits, t0, steps) {
  const others = [];
  for (const [i, url] of hits.slice(1).entries()) {
    await sleep(5000);
    const { got, page } = await readAt(url, code, t0, steps, ` ผลที่ ${i + 2}`);
    if (!got?.ok && (gateErr(got?.err) || (page.ok && isGate(page.ok.html)))) {
      gated = true;
      return null;
    }
    if (page.ok) store.putRaw(OTHERS, `${code} ${i + 2}`, "html", page.ok.html);
    others.push(got?.ok ? { url, ...got.ok } : { url, error: got?.err ?? "อ่านข้อมูลไม่ได้" });
  }
  return others;
}

/** เรื่องที่ได้แล้วแต่เจอหลายผลและยังไม่ได้อ่านผลอื่น (ดึงก่อนแก้ BUGS ข้อ 960) */
function missingOthers(code) {
  const how = store.how(NAME, code);
  const hits = how?.ok ? (how.tried ?? []).find((s) => s.hits?.length > 1)?.hits : null;
  return hits && !store.meta(NAME, code)?.others ? hits : null;
}

async function fillOthers(code, hits) {
  const t0 = performance.now();
  const how = store.how(NAME, code);
  const steps = [...how.tried];
  const others = await pullOthers(code, hits, t0, steps);
  if (!others) return;
  store.putMeta(NAME, code, { ...store.meta(NAME, code), others });
  store.putHow(NAME, code, { ...how, tried: steps, othersAt: new Date().toISOString() });
  console.log(`${code} ${NAME} อ่านผลอื่นเพิ่ม ${others.length} ผล ${Math.round(performance.now() - t0)} ms`);
}

/** ลิงก์หน้าเรื่องในหน้าค้นหาของ JavLibrary ที่รหัสตรงกับที่ขอ */
function searchHits(html, code) {
  const out = [];
  const re = /<a href="\.\/(jav[a-z0-9]+\.html)"[^>]*>\s*<div class="id">([^<]+)<\/div>/gi;
  for (const m of html.matchAll(re))
    if (m[2].trim().toUpperCase() === code.toUpperCase()) out.push(`https://www.javlibrary.com/en/${m[1]}`);
  return out;
}
async function pullOne(code) {
  if (store.how(NAME, code)?.ok) return;
  const t0 = performance.now();
  const steps = [];
  const fail = (error) =>
    store.putHow(NAME, code, {
      ok: false,
      error,
      tried: steps,
      ms: Math.round(performance.now() - t0),
      at: new Date().toISOString(),
    });
  const opened = await call("jav_web_open", { site, code, movieId: "proto-720" });
  steps.push({ step: "เปิดหน้า", ok: !opened.err, ms: Math.round(performance.now() - t0) });
  if (opened.err) return fail(`เปิดไม่ได้ ${opened.err}`);
  let got = null;
  // เช็กทุกครึ่งวินาทีแทนการรอตายตัว หน้าโหลดเสร็จเมื่อไหร่อ่านทันที (พี่กันสั่ง 5 วินาทีต่อเรื่อง BUGS ข้อ 934)
  for (const until = performance.now() + 12000; !got?.ok && performance.now() < until;) {
    await sleep(500);
    got = await call("jav_web_grab", { movieId: "proto-720", code, tab: site });
  }
  steps.push({ step: "อ่านข้อมูล", ok: Boolean(got?.ok), error: got?.err, ms: Math.round(performance.now() - t0) });
  // คำสั่งอ่านข้อมูลตั้งเวลาคืนชื่อหน้าเดิมไว้ 0.8 วินาที รอให้พ้นก่อน ไม่งั้นทับผลของท่อนหน้าเว็บ (ลองจริง 21 ธ.ค. 2569 ค้างทุกเรื่องที่ราว 7,000 ตัวอักษร)
  await sleep(900);
  let page = await call("jav_web_html", { tab: site });
  // หน้าค้นหาเจอหลายผลรหัสเดียวกัน เว็บไม่พาเข้าหน้าเรื่องเอง เก็บหน้าค้นหาไว้ แล้วกดเข้าผลแรกที่รหัสตรง (พี่กันเจอ CAWD-313 21 ธ.ค. 2569 BUGS ข้อ 934)
  // หน้าค้นหาเจอหลายผลรหัสเดียวกัน เลือกเฉพาะผลที่รหัสตรงทุกตัวอักษร (ค้น CAWD-044 แล้วเจอ CAWD-144 447 448 344 ไม่นับ BUGS ข้อ 960) แล้วอ่านทุกผล
  const hits = !got?.ok && page.ok ? searchHits(page.ok.html, code) : [];
  if (hits.length) {
    store.putRaw(NAME, code, "search-html", page.ok.html);
    steps.push({ step: `หน้าค้นหามี ${hits.length} ผล อ่านทุกผล`, ok: true, hits, ms: Math.round(performance.now() - t0) });
    ({ got, page } = await readAt(hits[0], code, t0, steps, "หน้าเรื่อง ผลที่ 1"));
  }
  steps.push({ step: "เก็บหน้าเว็บ", ok: Boolean(page.ok), error: page.err, ms: Math.round(performance.now() - t0) });
  // หน้าปกติของ JavLibrary ก็มีสคริปต์ของ Cloudflare ฝังอยู่ นับว่าติดด่านเฉพาะตอนอ่านข้อมูลหนังไม่ได้
  // ตัวอ่านของโปรแกรมบอกว่าติด Cloudflare ก็นับเป็นด่าน แม้เก็บหน้าเว็บไม่ได้ (IPX-814 BUGS ข้อ 960)
  if (!got?.ok && (gateErr(got?.err) || (page.ok && isGate(page.ok.html)))) {
    gated = true;
    return fail("ติดด่าน");
  }
  if (page.ok) store.putRaw(NAME, code, "html", page.ok.html);
  if (!got?.ok) return fail(got?.err ?? "อ่านข้อมูลไม่ได้");
  // ไม่มีหน้าเว็บดิบ นับว่ายังไม่ได้ จะได้ดึงซ้ำรอบหน้า
  if (!page.ok) return fail(`เก็บหน้าเว็บไม่ได้ ${page.err}`);
  // เช็กรหัสบนหน้าเรื่องซ้ำ ตัวอ่านของโปรแกรมใช้รหัสที่ขอแทนเมื่อหน้าไม่มีรหัส ห้ามเชื่อแทน (พี่กันสั่ง "ระบบต้องรู้ว่าตอนกดเข้าไปดึงถูกเรื่องไหม" BUGS ข้อ 941 960)
  const onPage = /<div id="video_id"[\s\S]*?<td class="text">([^<]+)<\/td>/i.exec(page.ok.html)?.[1]?.trim() ?? "";
  if (onPage.toUpperCase() !== code.toUpperCase()) return fail(`รหัสบนหน้าเรื่องไม่ตรง ได้ ${onPage || "ไม่มีรหัส"}`);
  const others = hits.length > 1 ? await pullOthers(code, hits, t0, steps) : null;
  if (gated) return fail("ติดด่านตอนอ่านผลอื่น");
  store.putMeta(NAME, code, {
    ...got.ok,
    movieId: "",
    source: NAME,
    updatedAt: new Date().toISOString(),
    ...(others ? { others } : {}),
  });
  store.putHow(NAME, code, {
    ok: true,
    via: "หน้าต่างเว็บของโปรแกรม",
    url: page.ok?.url ?? "",
    tried: steps,
    ms: Math.round(performance.now() - t0),
    at: new Date().toISOString(),
  });
  console.log(`${code} ${NAME} ได้ ${Math.round(performance.now() - t0)} ms`);
}

for (let b = 0; b < codes.length; b += BATCH) {
  const part = codes.slice(b, b + BATCH),
    start = new Date().toISOString(),
    t0 = performance.now();
  for (const code of part) {
    // JavLibrary ไม่มีหนัง FC2 จดว่าข้ามแบบเดียวกับเว็บอื่น รายงานทุกเว็บจะนับจากรหัสชุดเดียวกัน (BUGS ข้อ 969)
    if (/^FC2-PPV-/i.test(code)) {
      if (!store.how(NAME, code))
        store.putHow(NAME, code, {
          ok: false,
          skipped: true,
          error: "ไม่ใช่หนังของเว็บนี้",
          ms: 0,
          at: new Date().toISOString(),
        });
      continue;
    }
    // เรื่องที่ได้แล้วข้ามทันที ไม่ต้องรอขั้นต่ำ 5 วินาที · เว้นเรื่องที่เจอหลายผลแต่ยังไม่ได้อ่านผลอื่น (BUGS ข้อ 960)
    const lack = missingOthers(code);
    if (store.how(NAME, code)?.ok && !lack) continue;
    const began = performance.now();
    if (lack) await fillOthers(code, lack);
    else await pullOne(code);
    // ติดด่านไม่หยุดทั้งชุด พักแล้วเปิดหน้าเดิมซ้ำทุก 10 นาที ด่านบางแบบผ่านเองเมื่อรอ หรือพี่กันกลับมากดผ่านแล้วดึงต่อเอง (พี่กันสั่ง 21 ธ.ค. 2569 BUGS ข้อ 934)
    for (let tries = 1; gated; tries++) {
      const since = new Date().toISOString();
      appendFileSync(join(outDir, "ด่าน.jsonl"), JSON.stringify({ code, tries, at: since }) + "\n");
      writeReport(outDir, { total: codes.length, sites: [NAME] });
      console.log(`${code} ติดด่าน ครั้งที่ ${tries} รอ 10 นาทีแล้วลองใหม่`);
      // ระหว่างรอเช็กหน้าเดิมทุก 5 วินาที พี่กันกดผ่านด่านเมื่อไหร่ดึงต่อทันที ครบ 10 นาทีค่อยเปิดหน้าใหม่ (พี่กันทัก 21 ธ.ค. 2569 BUGS ข้อ 934)
      for (let w = 0; w < 120; w++) {
        await sleep(5000);
        const ok = await call("jav_web_grab", { movieId: "proto-720", code, tab: site });
        if (ok.ok) break;
      }
      gated = false;
      if (lack) await fillOthers(code, lack);
      else await pullOne(code);
    }
    writeReport(outDir, { total: codes.length, sites: [NAME] });
    // ทั้งเรื่องไม่เร็วกว่า 5 วินาที (พี่กันสั่ง 21 ธ.ค. 2569 BUGS ข้อ 934)
    await sleep(Math.max(0, began + 5000 - performance.now()));
  }
  noteBatch(outDir, {
    no: b / BATCH + 1,
    site: NAME,
    codes: part,
    start,
    end: new Date().toISOString(),
    ms: Math.round(performance.now() - t0),
    got: { [NAME]: part.filter((x) => store.how(NAME, x)?.ok).length },
  });
  writeReport(outDir, { total: codes.length, sites: [NAME] });
  console.log(`จบชุด ${b / BATCH + 1} · ${part.length} เรื่อง`);
}
process.exit(0);
