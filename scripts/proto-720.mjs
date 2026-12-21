// ต้นแบบดึงข้อมูลหนังผู้ใหญ่จากทุกเว็บที่ดึงได้ แล้วเทียบกันทีละช่อง (BUGS ข้อ 931.1 · ข้อ 720 · แผน docs/PLAN-2026-12-21-ดึงจาก-FANZA.md)
// ไม่ผ่านโปรแกรม ไม่แตะคลังจริง · เว็บที่ใช้ได้ตอนเปิด VPN ญี่ปุ่น FANZA ช่องทางใหม่ r18.dev Jav321 libredmm
//   JavDB กันคนจากญี่ปุ่น · JavBus JavLibrary ต้องผ่านด่านในหน้าต่างเว็บของโปรแกรม จดเป็นเว็บที่ดึงไม่ได้พร้อมเหตุผล
// node scripts/proto-720.mjs <โฟลเดอร์ผล> <รหัส…>
// ผลในโฟลเดอร์ผล (อยู่ใน test-media ไม่ขึ้น git เพราะมีชื่อเรื่องกับปกจริง) · เว็บละไฟล์ เรื่องละบรรทัด (scripts/lib/proto-store.mjs · BUGS ข้อ 931.5)
//   ดิบ/<เว็บ>.jsonl      ที่เว็บตอบมาตรงตัว แกะใหม่ได้โดยไม่ต้องดึงซ้ำ
//   ข้อมูล/<เว็บ>.jsonl   รูปแบบเดียวกับข้อมูลหนังในโปรแกรม (JavMeta) เอาเข้าโปรแกรมได้ตรง ๆ · นักแสดงมีช่อง kana เพิ่ม
//   รูป/<เว็บ>/<รหัส>.<ชนิด>  ปกตามที่เว็บส่งมา
//   สรุป.json กับ สรุป.md  เทียบทีละช่องว่าเว็บไหนตรงกัน เว็บไหนขาด
import { readFileSync } from "node:fs";
import { openStore } from "./lib/proto-store.mjs";
import { noteBatch, writeReport } from "./lib/proto-report.mjs";
import { UA } from "./lib/proto-meta.mjs";
import { CANT, SITES, isFc2 } from "./lib/proto-sites.mjs";
import { writeSummary } from "./lib/proto-summary.mjs";
// ตัวดึงแต่ละเว็บอยู่ lib/proto-sites.mjs · สรุปเทียบอยู่ lib/proto-summary.mjs (แบ่งไฟล์ BUGS ข้อ 936)

// node scripts/proto-720.mjs <โฟลเดอร์ผล> <รหัส…> · หรือ <โฟลเดอร์ผล> --codes <รหัส.jsonl> [--limit N]
// PULL_ONLY=1 ดึงอย่างเดียว ไม่ทำไฟล์สรุปเทียบ (แผนดึงคลัง 916 เรื่อง) · ดึงทีละชุด 15 เรื่อง ต่อจากที่ค้างได้ เรื่องที่ได้แล้วไม่ดึงซ้ำ
const [outDir, ...rest] = process.argv.slice(2);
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
/** รหัสภายในจากข้อมูลดิบของ r18.dev · ไม่มีคืนค่าว่าง */
const r18Cid = (raw) => {
  try {
    return JSON.parse(String(raw ?? "").replace(/[^\P{Cc}]/gu, " ")).content_id ?? "";
  } catch {
    return "";
  }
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
        // FANZA ไม่มีเรื่องนี้แล้ว ใช้รหัสภายในที่ r18.dev บอก Jav321 จะได้หาเจอ (พี่กันสั่ง 21 ธ.ค. 2569 BUGS ข้อ 939)
        if (site === "r18.dev" && !cid) cid = r18Cid(store.raw(site, code)?.raw);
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
      if (site === "r18.dev" && !cid) cid = r18Cid(got.raw);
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

writeSummary(outDir, codes, all, SITES, CANT);
