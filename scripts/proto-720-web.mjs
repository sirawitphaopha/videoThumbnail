// ต้นแบบข้อ 720 ส่วนเว็บที่ต้องผ่านด่านในหน้าต่างเว็บของโปรแกรม (BUGS ข้อ 931.1 · 931.9 · แผน docs/PLAN-2026-12-21-ดึงคลัง-916-เรื่อง.md)
// Cloudflare ดูลายนิ้วมือของตัวเชื่อมต่อ สคริปต์กับ curl ใช้คุกกี้ต่อไม่ได้ จึงให้หน้าต่างเว็บที่พี่กันผ่านด่านแล้วเป็นคนโหลด
// เรียกคำสั่งของโปรแกรมผ่านพอร์ตดีบัก jav_web_open พาไปหน้าเรื่อง · jav_web_grab อ่านด้วยตัวแกะของโปรแกรม · jav_web_html เก็บหน้าเว็บดิบ · ไม่บันทึกลงคลัง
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
const codes = flag("--codes")
  ? readFileSync(flag("--codes"), "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l))
      .map((o) => (o.ok ? o.code : o.manualCode))
      .filter((x) => x && !/^FC2-PPV-/i.test(x))
      .slice(0, Number(flag("--limit") ?? Infinity))
  : rest;
const BATCH = 15;
const store = openStore(outDir);
const c = await connect({ guard: false });
const call = (cmd, args) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)}).then((v) => ({ ok: v }), (e) => ({ err: String(e) }))`,
  );
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** หน้าด่าน Cloudflare ไม่ใช่หน้าข้อมูลหนัง */
const isGate = (html) => /challenge-platform|cf-chl|Just a moment|Checking your browser/i.test(html);

let gated = false;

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
    got = await call("jav_web_grab", { movieId: "proto-720", code });
  }
  steps.push({ step: "อ่านข้อมูล", ok: Boolean(got?.ok), error: got?.err, ms: Math.round(performance.now() - t0) });
  // คำสั่งอ่านข้อมูลตั้งเวลาคืนชื่อหน้าเดิมไว้ 0.8 วินาที รอให้พ้นก่อน ไม่งั้นทับผลของท่อนหน้าเว็บ (ลองจริง 21 ธ.ค. 2569 ค้างทุกเรื่องที่ราว 7,000 ตัวอักษร)
  await sleep(900);
  let page = await call("jav_web_html", {});
  // หน้าค้นหาเจอหลายผลรหัสเดียวกัน เว็บไม่พาเข้าหน้าเรื่องเอง เก็บหน้าค้นหาไว้ แล้วกดเข้าผลแรกที่รหัสตรง (พี่กันเจอ CAWD-313 21 ธ.ค. 2569 BUGS ข้อ 934)
  const hits = !got?.ok && page.ok ? searchHits(page.ok.html, code) : [];
  if (hits.length) {
    store.putRaw(NAME, code, "search-html", page.ok.html);
    steps.push({ step: `หน้าค้นหามี ${hits.length} ผล เข้าผลแรก`, ok: true, hits, ms: Math.round(performance.now() - t0) });
    await call("jav_browser_go", { url: hits[0] });
    got = null;
    for (const until = performance.now() + 12000; !got?.ok && performance.now() < until;) {
      await sleep(500);
      got = await call("jav_web_grab", { movieId: "proto-720", code });
    }
    steps.push({
      step: "อ่านข้อมูลหน้าเรื่อง",
      ok: Boolean(got?.ok),
      error: got?.err,
      ms: Math.round(performance.now() - t0),
    });
    await sleep(900);
    page = await call("jav_web_html", {});
  }
  steps.push({ step: "เก็บหน้าเว็บ", ok: Boolean(page.ok), error: page.err, ms: Math.round(performance.now() - t0) });
  // หน้าปกติของ JavLibrary ก็มีสคริปต์ของ Cloudflare ฝังอยู่ นับว่าติดด่านเฉพาะตอนอ่านข้อมูลหนังไม่ได้
  if (!got?.ok && page.ok && isGate(page.ok.html)) {
    gated = true;
    return fail("ติดด่าน");
  }
  if (page.ok) store.putRaw(NAME, code, "html", page.ok.html);
  if (!got?.ok) return fail(got?.err ?? "อ่านข้อมูลไม่ได้");
  // ไม่มีหน้าเว็บดิบ นับว่ายังไม่ได้ จะได้ดึงซ้ำรอบหน้า
  if (!page.ok) return fail(`เก็บหน้าเว็บไม่ได้ ${page.err}`);
  store.putMeta(NAME, code, { ...got.ok, movieId: "", source: NAME, updatedAt: new Date().toISOString() });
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
    // เรื่องที่ได้แล้วข้ามทันที ไม่ต้องรอขั้นต่ำ 5 วินาที
    if (store.how(NAME, code)?.ok) continue;
    const began = performance.now();
    await pullOne(code);
    // ติดด่านไม่หยุดทั้งชุด พักแล้วเปิดหน้าเดิมซ้ำทุก 10 นาที ด่านบางแบบผ่านเองเมื่อรอ หรือพี่กันกลับมากดผ่านแล้วดึงต่อเอง (พี่กันสั่ง 21 ธ.ค. 2569 BUGS ข้อ 934)
    for (let tries = 1; gated; tries++) {
      const since = new Date().toISOString();
      appendFileSync(join(outDir, "ด่าน.jsonl"), JSON.stringify({ code, tries, at: since }) + "\n");
      writeReport(outDir, { total: codes.length, sites: [NAME] });
      console.log(`${code} ติดด่าน ครั้งที่ ${tries} รอ 10 นาทีแล้วลองใหม่`);
      // ระหว่างรอเช็กหน้าเดิมทุก 5 วินาที พี่กันกดผ่านด่านเมื่อไหร่ดึงต่อทันที ครบ 10 นาทีค่อยเปิดหน้าใหม่ (พี่กันทัก 21 ธ.ค. 2569 BUGS ข้อ 934)
      for (let w = 0; w < 120; w++) {
        await sleep(5000);
        const ok = await call("jav_web_grab", { movieId: "proto-720", code });
        if (ok.ok) break;
      }
      gated = false;
      await pullOne(code);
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
