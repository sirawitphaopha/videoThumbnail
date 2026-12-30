// ดึงจริงในโปรแกรมจริง แล้วเทียบกับที่สคริปต์รอบ 916 เก็บไว้ ทีละเว็บทีละช่อง (BUGS ข้อ 1417.5 1417.6)
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-jav-fetch-live.mjs [รหัส รหัส …] หรือ --random=30 --seed=916 สุ่มจากชุด 916 · --list ดูรายชื่อที่สุ่มได้โดยไม่ดึง
// กดในหน้าต่างดึงของโปรแกรม ไม่กดยืนยันบันทึก ข้อมูลหนังในคลังไม่เปลี่ยน · ข้อมูลแยกเว็บกับรูปเขียนใหม่ตั้งแต่ตอนดึง
// ต้องมีผลของสคริปต์ใน test-media/ผลลอง-720 (มีเฉพาะคอมบ้าน) · SHOT=<โฟลเดอร์> เก็บภาพ OUT=<ไฟล์> เก็บผลเทียบ ทั้งสองอย่างมีของจริง ห้ามขึ้น git
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";

const OLD = "test-media/ผลลอง-720/ทั้งคลัง/ข้อมูล";
const SITES = ["FANZA", "libredmm", "r18.dev", "Jav321", "FC2"];
const FIELDS = ["titleOrig", "titleEn", "plot", "releaseDate", "runtime", "studio", "label", "series", "director"];
const EN = ["studioEn", "labelEn", "seriesEn"];
const PERSON = ["kanji", "kana", "romaji", "dmmId", "thumb"];

/** รหัส → เว็บ → ข้อมูลที่สคริปต์เก็บ บรรทัดหลังสุดของรหัสคือรอบล่าสุด */
const old = new Map();
for (const site of SITES) {
  const file = readdirSync(OLD).find((f) => f === `${site}.jsonl`);
  for (const line of file ? readFileSync(join(OLD, file), "utf8").split("\n").filter(Boolean) : []) {
    const d = JSON.parse(line),
      m = d.meta ?? d.data ?? d;
    // หน้าที่เรื่องถูกลบ สคริปต์เก็บข้อความบอกว่าไม่เจอไว้เป็นชื่อเรื่อง ไม่มีช่องอื่น ไม่ใช่ข้อมูลหนัง (BUGS ข้อ 1417.6)
    if (m.code && (m.releaseDate || m.studio || m.actresses?.length || m.coverUrl))
      old.set(m.code, { ...old.get(m.code), [site]: m });
  }
}
const args = process.argv.slice(2),
  opt = (name, or) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? or);
/** สุ่มแบบกำหนดเลขตั้งต้น เลขเดิมได้เรื่องชุดเดิม เทียบซ้ำหลังแก้ได้ */
let seed = opt("seed", 916);
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
const cast = (s) => Object.values(s).flatMap((m) => m.actresses ?? []);
/** แบบที่ต้องมีในชุดสุ่มเสมอ แบบละไม่เกินสองเรื่อง ที่เหลือสุ่มล้วน */
const KINDS = [
  (s) => s.FC2,
  (s) => !s.FANZA && !s.FC2,
  (s) => cast(s).length >= 20,
  (s) => cast(s).some((a) => /[（(]/.test(a.kanji ?? "")),
  (s) => cast(s).some((a) => !a.kanji && a.romaji),
  (s) => s["r18.dev"]?.series,
  (s) => s["r18.dev"] && !s["r18.dev"].series,
];
const pick = (n) => {
  const pool = [...old].map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]);
  const out = new Set();
  for (const is of KINDS)
    for (const [, [code]] of pool.filter(([, x]) => is(x[1])).slice(0, 2)) if (out.size < n) out.add(code);
  for (const [, [code]] of pool) if (out.size < n) out.add(code);
  return [...out];
};
const named = args.filter((a) => !a.startsWith("--")),
  codes = named.length ? named : pick(opt("random", 1));
if (args.includes("--list")) {
  console.log(codes.join(" "));
  process.exit(0);
}

const c = await connect();
let bad = 0;
const check = (name, ok, got = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : "  " + JSON.stringify(got)}`);
};
const inv = (cmd, args = {}) =>
  c.evaluate(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const until = async (js, ms) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) {
    const r = await c.evaluate(js).catch(() => null);
    if (r) return r;
  }
  return null;
};
/** ชื่อไฟล์ของลิงก์ ตรงกับ web_file_name ใน actress_photos.rs */
const webHash = (url) => {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(url.trim())) h = ((h ^ BigInt(b)) * 0x100000001b3n) & 0xffffffffffffffffn;
  return h.toString(16).padStart(16, "0");
};
const empty = (v) => (Array.isArray(v) ? !v.length : !String(v ?? "").trim() || v === 0);
const text = (v) => JSON.stringify(Array.isArray(v) ? [...v].map(String).sort() : String(v ?? "").trim());
const bare = (s) => (s ?? "").split(/[（(]/)[0].trim();
const same = (a, x) =>
  (a.dmmId && a.dmmId === x.dmmId) ||
  (bare(a.kanji) && bare(a.kanji) === bare(x.kanji)) ||
  (a.romaji && a.romaji === x.romaji);
/** เทียบเว็บเดียวกันสองรอบ lost สคริปต์ได้โปรแกรมไม่ได้ · more โปรแกรมได้เพิ่ม · diff ได้ทั้งคู่แต่ค่าต่าง */
const compare = (was, now) => {
  const out = { lost: [], more: [], diff: [] };
  const one = (name, a, b) => {
    if (!empty(a) && empty(b)) out.lost.push(name);
    else if (empty(a) && !empty(b)) out.more.push(name);
    else if (!empty(a) && text(a) !== text(b)) out.diff.push({ name, was: a, now: b });
  };
  for (const f of [...FIELDS, ...EN, "tags", "coverUrl"]) one(f, was[f], now[f]);
  const before = was.actresses ?? [],
    after = now.actresses ?? [];
  for (const a of before) {
    const twin = after.find((x) => same(a, x));
    if (!twin) out.lost.push("นักแสดงหนึ่งคน");
    else for (const f of PERSON) one(`นักแสดง ${f}`, a[f], twin[f]);
  }
  for (const x of after) if (!before.some((a) => same(a, x))) out.more.push("นักแสดงหนึ่งคน");
  return out;
};

/** ปุ่มเปิดหน้าต่างดึงที่เห็นอยู่ จอแคบกับจอใหญ่อยู่คนละแถบ */
const OPEN = `[...document.querySelectorAll("[data-jav-open-batch]")].find((x) => x.getClientRects().length)`;
const TIMES = [],
  REPORT = [];
try {
  await c.evaluate(`document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click()`);
  await until(`!!${OPEN}`, 20000);
  const { root } = await inv("jav_home_info");
  const dir = join(root, "cache/javmeta/actresses");
  for (const code of codes) {
    const was = old.get(code);
    if (!was) {
      check(`${code} มีผลของสคริปต์ให้เทียบ`, false);
      continue;
    }
    await c.evaluate(`(() => { const e = [...document.querySelectorAll('input[aria-label="ค้นหาคลังหนังผู้ใหญ่"]')].find((x) => x.getClientRects().length);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, ${JSON.stringify(code)});
      e.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await sleep(1200);
    await c.evaluate(`${OPEN}.click()`);
    const row = `[...document.querySelectorAll("[data-jav-batch-wrap] tbody tr")].find((t) => t.innerText.toUpperCase().includes(${JSON.stringify(code)}) || [...t.querySelectorAll("input")].some((i) => i.value.toUpperCase() === ${JSON.stringify(code)}))`;
    if (!(await until(`!!(${row})`, 10000))) {
      check(`${code} ขึ้นในหน้าต่างดึง`, false);
      continue;
    }
    const at = Date.now();
    await c.evaluate(`(${row}).querySelector("[data-jav-refetch]").click()`);
    const busy = `(${row})?.querySelector('[data-jav-refetch][aria-disabled="true"]')`;
    await until(`!!${busy}`, 5000);
    const done = await until(`!!(${row}) && !${busy}`, 180000);
    const book = await inv("jav_site_one", { code });
    if (!done || !Object.values(book.sites).some((s) => Number(s.at) >= at)) {
      check(`${code} ดึงแล้วได้ข้อมูลใหม่`, false, book.errs);
      continue;
    }
    TIMES.push((Date.now() - at) / 1000);
    for (const site of SITES.filter((s) => was[s])) {
      const now = book.sites[site];
      if (!now || Number(now.at) < at) {
        check(`${code} ${site} ตอบรอบนี้`, false, book.errs[site] ?? "");
        REPORT.push({ code, site, silent: book.errs[site] ?? "ไม่ได้ถาม" });
        continue;
      }
      const { lost, more, diff } = compare(was[site], now.meta);
      REPORT.push({ code, site, lost, more, diff });
      check(`${code} ${site} ได้ครบทุกช่องที่สคริปต์เคยได้`, !lost.length, lost.length ? lost : "");
      check(`${code} ${site} เก็บหน้าเว็บดิบไว้`, now.pageBytes > 0);
    }
    const urls = [
      ...new Set(
        SITES.flatMap((s) => (book.sites[s]?.meta.actresses ?? []).map((a) => a.thumb ?? "")).filter((u) =>
          u.startsWith("http"),
        ),
      ),
    ];
    const have = () => {
      const names = existsSync(dir) ? readdirSync(dir) : [];
      return urls.filter((u) => names.some((n) => n.includes(`--web-${webHash(u)}.`)));
    };
    for (const t = Date.now(); Date.now() - t < 60000 && have().length < urls.length;) await sleep(500);
    check(`${code} รูปนักแสดงเก็บครบทุกลิงก์`, have().length === urls.length, `${have().length}/${urls.length}`);
    const seen = new Set();
    const twins = readdirSync(dir).filter((n) => {
      if (!urls.some((u) => n.includes(webHash(u))) || n.endsWith(".same")) return false;
      const k =
        n.split("--")[0] +
        createHash("sha256")
          .update(readFileSync(join(dir, n)))
          .digest("hex");
      return seen.has(k) || !seen.add(k);
    });
    check(`${code} รูปที่เป็นไฟล์เดียวกันเหลือใบเดียว`, !twins.length, `ไฟล์รูป ${seen.size} จาก ${urls.length} ลิงก์`);
    // สองบรรทัด หัวบนค่าล่าง ไม่พอดีต้องย่อตัว ตัดท้ายได้เฉพาะตอนเล็กสุดแล้ว วันวางขายห้ามโดนตัด (BUGS ข้อ 1420)
    const cards = await c.evaluate(`[...(${row}).querySelectorAll("[data-jav-card]")].map((e) => {
      const k = e.querySelector(".jinfo-k").getBoundingClientRect(), v = e.querySelector(".jinfo-v"), r = v.getBoundingClientRect();
      return { card: e.dataset.javCard, below: r.top >= k.bottom - 1, high: Math.round(r.height), size: parseFloat(getComputedStyle(v).fontSize), cut: v.scrollWidth > v.clientWidth };
    })`);
    const good = (x) => x.below && x.high <= 24 && (!x.cut || (x.size <= 10 && x.card !== "release"));
    check(
      `${code} การ์ดสองบรรทัด อ่านได้ครบ`,
      cards.length === 3 && cards.every(good),
      cards.map((x) => `${x.card} ${x.size}`),
    );
    if (process.env.SHOT) await c.shot(`${process.env.SHOT}/${code}.png`, "[data-jav-batch-wrap]");
    await until(`!document.querySelector("[data-jav-close]")?.matches('[aria-disabled="true"]')`, 30000);
    await c.evaluate(`document.querySelector("[data-jav-close]").click()`);
    await sleep(500);
  }
} finally {
  await c.close();
}
/** นับว่าช่องไหนโดนกี่ครั้ง เรียงมากไปน้อย */
const tally = (kind) => {
  const n = {};
  for (const r of REPORT)
    for (const x of r[kind] ?? []) n[`${r.site} ${x.name ?? x}`] = (n[`${r.site} ${x.name ?? x}`] ?? 0) + 1;
  return Object.entries(n)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
    .join(" · ");
};
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(REPORT, null, 1));
console.log(
  `โปรแกรมขาด ${tally("lost") || "ไม่มี"}\nโปรแกรมได้เพิ่ม ${tally("more") || "ไม่มี"}\nค่าต่างกัน ${tally("diff") || "ไม่มี"}`,
);
if (TIMES.length)
  console.log(
    `เวลาดึงจนครบต่อเรื่อง เฉลี่ย ${(TIMES.reduce((a, b) => a + b, 0) / TIMES.length).toFixed(1)} วินาที ช้าสุด ${Math.max(...TIMES).toFixed(1)}`,
  );
console.log(bad ? `❌ ตก ${bad} ข้อ` : "✅ ผ่านทุกข้อ");
process.exit(bad ? 1 : 0);
