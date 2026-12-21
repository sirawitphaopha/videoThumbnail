// ตัวแปลงชื่อรุ่น 4 ใช้ minnano-av ยืนยันผลรุ่น 3 (BUGS ข้อ 943.8 · แผน docs/PLAN-2026-12-21-ตัวแปลงชื่อรุ่น4-minnano.md)
// ① เลือกคนจากผลรุ่น 3 ที่ป้ายไม่ใช่มั่นใจ กับเรื่องที่ไม่มีคำอ่านคานะ (--all เอาทุกคน ขั้นที่ 3 ของแผน)
// ② ดึงประวัติจาก minnano-av ผ่านหน้าต่างเว็บของโปรแกรม แบบเดียวกับปุ่มดึงประวัติ ไม่บันทึกลงคลัง เก็บผลดิบทุกคน ดึงต่อจากที่ค้างได้
// ③ ตัดสินรุ่น 4 คานะตรงกับ minnano-av แล้วใช้ชื่อโรมันของ minnano-av (นามสกุลก่อนเสมอ)
// node scripts/proto-720-names-v4.mjs <โฟลเดอร์ทั้งคลัง> [--list] [--all] [--judge]
//   --list ดูรายชื่อที่จะดึงอย่างเดียว ไม่ออกเน็ต · --limit=10 ดึงแค่ 10 คน · --judge ตัดสินจากผลดิบที่ดึงไว้แล้ว ไม่ออกเน็ต
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { looseRomaji } from "../src/lib/kana.ts";
import { toHtml } from "./lib/proto-report.mjs";

const dir = process.argv[2];
const flags = new Set(process.argv.slice(3));
const out = join(dir, "ตัวแปลง", "v4");
mkdirSync(out, { recursive: true });
const RAW = join(out, "minnano.jsonl");
const v3 = JSON.parse(readFileSync(join(dir, "ตัวแปลง", "v3", "ชื่อนักแสดง.json"), "utf8"));
const hira = (s) => String(s ?? "").replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const flat = (s) => hira(s).replace(/\s+/g, "");
const sameName = (a, b) => {
  const w = (s) =>
    String(s ?? "")
      .split(/\s+/)
      .map((x) => looseRomaji(x).replace(/ii/g, "i"))
      .sort()
      .join(" ");
  return w(a) === w(b);
};

// ---------------------------------------------------------------- ① เลือกคน
const queue = v3.persons
  .filter((q) => flags.has("--all") || q.level !== "มั่นใจ")
  .map((q) => ({ key: `${q.kanji}|${q.kana}`, want: q.kanji, kanji: q.kanji, kana: q.kana, v3: q }));
// เรื่องที่ไม่มีคำอ่านคานะ ค้นด้วยชื่อที่เว็บอื่นให้ คันจิก่อน ไม่มีใช้ชื่อโรมัน
const SITES = ["FANZA", "r18.dev", "JavLibrary", "libredmm", "Jav321"];
const lines = Object.fromEntries(
  SITES.map((s) => [s, join(dir, "ข้อมูล", `${s}.jsonl`)])
    .filter(([, f]) => existsSync(f))
    .map(([s, f]) => [
      s,
      new Map(
        readFileSync(f, "utf8")
          .split("\n")
          .filter(Boolean)
          .map((l) => JSON.parse(l))
          .map((m) => [m.code, m]),
      ),
    ]),
);
for (const code of v3.noKana ?? []) {
  const acts = SITES.flatMap((s) => lines[s]?.get(code)?.actresses ?? []);
  const names = new Map();
  for (const a of acts) {
    const want = a.kanji && !/^[a-z\s]+$/i.test(a.kanji) ? a.kanji : a.romaji;
    if (want && ![...names.keys()].some((k) => sameName(k, want) || k === want)) names.set(want, a);
  }
  // คนที่แปลงได้แล้วในรุ่น 3 (ชื่อตรงเสียง หรือคันจิตรง) ไม่ต้องดึงซ้ำ · หนังรวมฉาก DVAJ มีนักแสดงเรื่องละ 16 ถึง 31 คน
  const known = (w) => v3.persons.some((q) => q.kanji === w || q.romajis.some((r) => sameName(r, w)));
  for (const [want] of names)
    if (!known(want) && !queue.some((q) => q.want === want))
      queue.push({ key: `ไม่มีคานะ|${code}|${want}`, want, kanji: "", kana: "", code });
}
console.log(`จะดึง ${queue.length} คน (ป้ายไม่ใช่มั่นใจ ${queue.filter((q) => q.v3).length} · ไม่มีคานะ ${queue.filter((q) => !q.v3).length})`);
if (flags.has("--list")) {
  for (const q of queue) console.log(`  ${q.want}${q.v3 ? ` · ${q.v3.level}` : ` · ${q.code}`}`);
  process.exit(0);
}

// ---------------------------------------------------------------- ② ดึง ข้ามคนที่ดึงแล้ว
const done = new Map(
  existsSync(RAW)
    ? readFileSync(RAW, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l))
        .map((r) => [r.key, r])
    : [],
);
if (!flags.has("--judge")) {
  // จังหวะเริ่ม 5 วินาทีต่อคน เว็บบล็อกเพิ่มทีละ 1 วินาทีแล้วลองคนเดิมซ้ำ (BUGS ข้อ 943.9 พี่กัน "ลอง 5 วิ" "ถ้ามันบล็อค ค่อยเพิ่มทีละ 1 วิ")
  // เก็บผลที่ตัวอ่านประวัติอ่านได้ หน้าเว็บดิบทั้งหน้า (ช่องที่ตัวอ่านยังไม่อ่าน เช่น น้ำหนัก ขนาดรองเท้า) และรูปนักแสดง
  const { connect } = await import("./lib/cdp-client.mjs");
  const c = await connect({ guard: false });
  const call = (cmd, args) =>
    c.evaluate(
      `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args ?? {})}).then((v) => ({ ok: v }), (e) => ({ err: String(e) }))`,
    );
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const RAWDIR = join(out, "ดิบ"),
    PICS = join(out, "รูป");
  mkdirSync(RAWDIR, { recursive: true });
  mkdirSync(PICS, { recursive: true });
  const safe = (s) => String(s).replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 60);
  const BLOCK = /403|429|forbidden|too many|cloudflare|just a moment|access denied|captcha/i;
  let gap = 15000; // พี่กันเคาะ 15 วินาทีต่อคน เพราะเก็บหน้าเต็มใช้ 4 ถึง 8 วินาที
  const profileOf = async (want) => {
    const at = Date.now();
    const steps = {};
    const opened = await call("jav_web_open", { site: "minnano", code: want, movieId: "" });
    steps.open = (Date.now() - at) / 1000;
    if (opened.err) return { result: { kind: "error", err: opened.err }, steps };
    await sleep(2000); // หน้าโหลดเสร็จราว 2 วินาที ไม่ผูกกับจังหวะรวม
    let s = await call("jav_actress_profile_step", { want });
    steps.read = (Date.now() - at) / 1000;
    if (s.ok?.kind === "hop") {
      await sleep(1500);
      s = await call("jav_actress_profile_step", { want });
      steps.hop = (Date.now() - at) / 1000;
    }
    // รอให้ตัวอ่านประวัติปล่อยช่องทางส่งข้อมูลก่อน แล้วเก็บหน้าเต็ม ไม่ได้ลองอีกสองครั้ง จดข้อผิดพลาดทุกครั้ง
    await sleep(1500);
    let page = await call("jav_web_html");
    const htmlErr = [];
    for (let i = 0; i < 2 && (page.err || !page.ok?.html); i++) {
      htmlErr.push(page.err ?? "หน้าว่าง");
      await sleep(2000);
      page = await call("jav_web_html");
    }
    if (page.err || !page.ok?.html) htmlErr.push(page.err ?? "หน้าว่าง");
    steps.html = (Date.now() - at) / 1000;
    return {
      result: s.err ? { kind: "error", err: s.err } : s.ok,
      html: page.ok?.html ?? "",
      pageUrl: page.ok?.url ?? "",
      htmlErr,
      steps,
    };
  };
  // รายงานความคืบหน้า อัปเดตทุกครั้งที่ดึงได้หนึ่งคน แบบตอนดึงข้อมูลหนัง (พี่กันสั่ง "เก็บ json เเล้วอัปเดตใน md เหมือนเดิม")
  // นับอย่างเดียว ไม่วิเคราะห์ชื่อ (BUGS ข้อ 943.9)
  const started = Date.now();
  const report = (last) => {
    const rows = [...done.values()];
    const got = rows.filter((r) => r.result?.profile);
    const secs = rows.map((r) => r.secs).filter(Boolean);
    const avg = secs.length ? secs.reduce((a, b) => a + b, 0) / secs.length : 0;
    const left = queue.length - rows.length;
    const eta = new Date(Date.now() + left * Math.max(avg, gap / 1000) * 1000);
    const hhmm = (d) => d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
    const R = [
      "# ดึงประวัตินักแสดงจาก minnano-av (ตัวแปลงรุ่น 4)",
      "",
      `> BUGS ข้อ 943.9 · อัปเดต ${hhmm(new Date())} · ผลดิบ minnano.jsonl · หน้าเว็บ ดิบ/ · รูป รูป/ · ยังไม่วิเคราะห์จนกว่าพี่กันสั่ง`,
      "",
      `- ดึงแล้ว ${rows.length} จาก ${queue.length} คน · เหลือ ${left} คน`,
      `- ได้ประวัติ ${got.length} · หาไม่เจอหรือผลค้นหาหลายคน ${rows.length - got.length - rows.filter((r) => r.result?.kind === "error").length} · ผิดพลาด ${rows.filter((r) => r.result?.kind === "error").length}`,
      `- หน้าดิบ ${rows.filter((r) => r.html).length} · รูป ${rows.filter((r) => r.photo).length} · เก็บหน้าไม่ได้ ${rows.filter((r) => r.htmlErr?.length && !r.html).length}`,
      `- จังหวะตอนนี้ ${gap / 1000} วินาทีต่อคน · เฉลี่ยจริง ${avg.toFixed(1)} วินาที · รอบนี้เริ่ม ${hhmm(new Date(started))} · คาดว่าเสร็จราว ${hhmm(eta)}`,
      "",
      "| ลำดับ | ค้นด้วย | ได้ | วินาที | หน้าดิบ | รูป | หมายเหตุ |",
      "|---|---|---|---|---|---|---|",
      ...rows.map(
        (r, i) =>
          `| ${i + 1} | ${r.want} | ${r.result?.profile?.kanji ?? r.result?.kind ?? "-"} | ${r.secs} | ${r.html ? "มี" : "ไม่มี"} | ${r.photo ? "มี" : "-"} | ${[r.result?.err, ...(r.htmlErr ?? [])].filter(Boolean).join(" · ") || "-"} |`,
      ),
    ];
    writeFileSync(join(out, "รายงาน-ดึง.md"), R.join("\n") + "\n");
    // html รีเฟรชตัวเองทุก 2 วินาที เปิดดูเลขขึ้นทีละคนได้ แบบรายงานตอนดึงหนัง
    writeFileSync(join(out, "รายงาน-ดึง.html"), toHtml(R));
    if (last) console.log(`รายงาน ${join(out, "รายงาน-ดึง.md")}`);
  };
  let n = 0;
  // --limit=N ดึงแค่ N คนที่ยังไม่ได้ดึง ไว้ลองเป็นตัวอย่างก่อน (พี่กัน "ลองดึง 10 คนก่อน เป้นตัวอย่าง")
  const limit = Number([...flags].find((f) => f.startsWith("--limit="))?.split("=")[1] ?? Infinity);
  for (const q of queue) {
    // ได้ประวัติและหน้าดิบแล้วข้าม · ยังไม่มีหน้าดิบดึงใหม่ แถวใหม่ต่อท้ายไฟล์ แถวหลังชนะ
    const had = done.get(q.key);
    if (had?.result?.kind && had.result.kind !== "error" && had.html) continue;
    if (n >= limit) break;
    for (;;) {
      const t = Date.now();
      const got = await profileOf(q.want);
      const blocked =
        BLOCK.test(got.result?.err ?? "") || (!got.result?.profile && BLOCK.test(got.html.slice(0, 20000)));
      if (blocked) {
        gap += 1000;
        console.log(`⚠️ ${q.want} โดนบล็อก เพิ่มจังหวะเป็น ${gap / 1000} วินาที แล้วลองคนเดิมซ้ำ`);
        await sleep(gap);
        continue;
      }
      // เลขลำดับตามจำนวนแถวในไฟล์ผลดิบ ดึงคนเดิมซ้ำก็ได้ชื่อไฟล์ใหม่ ไม่ทับของเดิม
      const idx = String(readFileSync(RAW, { flag: "a+" }).toString().split("\n").filter(Boolean).length + 1).padStart(4, "0");
      const htmlFile = got.html ? `${idx}-${safe(q.want)}.html` : "";
      if (htmlFile) writeFileSync(join(RAWDIR, htmlFile), got.html);
      let photo = "";
      const purl = got.result?.profile?.photo;
      if (purl) {
        const r = await fetch(purl, { headers: { Referer: "https://www.minnano-av.com/" } }).catch((e) => ({ err: e }));
        if (r.ok) {
          const ext = (r.headers.get("content-type") ?? "").split("/")[1]?.split(";")[0]?.replace("jpeg", "jpg") || "img";
          photo = `${idx}-${safe(q.want)}.${ext}`;
          writeFileSync(join(PICS, photo), Buffer.from(await r.arrayBuffer()));
        }
      }
      const row = {
        key: q.key,
        want: q.want,
        at: new Date().toISOString(),
        secs: (Date.now() - t) / 1000,
        gap: gap / 1000,
        steps: got.steps,
        pageUrl: got.pageUrl,
        html: htmlFile,
        htmlErr: got.htmlErr,
        photo,
        result: got.result,
      };
      appendFileSync(RAW, JSON.stringify(row) + "\n");
      done.set(q.key, row);
      const name = got.result?.profile?.kanji ?? got.result?.kind ?? "?";
      console.log(`${done.size}/${queue.length} ${q.want} → ${name} · ${row.secs} วินาที${photo ? " · มีรูป" : ""}`);
      n++;
      report(false);
      const left = gap - (Date.now() - t);
      if (left > 0) await sleep(left);
      break;
    }
  }
  // ดึงอย่างเดียว ยังไม่วิเคราะห์จนกว่าพี่กันสั่ง (BUGS ข้อ 943.9)
  report(true);
  console.log(`ดึงครบ ${done.size} คน`);
  process.exit(0);
}

// ---------------------------------------------------------------- ตาราง Javinizer เดาอีกทอดให้คนที่ minnano-av หาไม่เจอ
// พี่กันบอก "รุ่น 4 อ่ะ ก็ยังสามารถใช้คลังของ javinizer ช่วยเดาอีกทอดได้นะ" · ชื่อจากเรื่องไม่มีคานะเป็นโรมันล้วน ตารางให้ชื่อญี่ปุ่นกลับมาได้
const { loadJavinizer } = await import("./lib/proto-720-names-jv.mjs");
const jv = loadJavinizer().filter((r) => r.full.includes(" "));
const jvOf = (q) =>
  jv.find((r) => (q.kanji && (r.jp === q.kanji || hira(r.jp) === flat(q.kana))) || (!q.kanji && sameName(r.full, q.want)));

// ---------------------------------------------------------------- ③ ตัดสินรุ่น 4
const rows = queue.map((q) => {
  const pr = done.get(q.key)?.result?.profile;
  const base = { want: q.want, kanji: q.kanji, kana: q.kana, v3: q.v3?.romajis?.[0] ?? "", v3level: q.v3?.level ?? "ไม่มีคานะ" };
  if (!pr) {
    const why = `minnano-av หาไม่เจอ (${done.get(q.key)?.result?.kind ?? "ยังไม่ได้ดึง"})`;
    const j = jvOf(q);
    // Javinizer ให้แค่คำใบ้ ตารางผิดเองบ้าง ป้ายสูงสุดคือต้องตรวจสอบ
    if (j) return { ...base, jv: `${j.full} ${j.jp}`, level: base.v3level === "มั่นใจ" ? "มั่นใจ" : "ต้องตรวจสอบ", why: `${why} · Javinizer เดา ${j.full} ${j.jp}` };
    return { ...base, level: base.v3level, why };
  }
  const kanaOk = !q.kana || flat(pr.kana) === flat(q.kana);
  const roman = String(pr.roman ?? "").trim();
  const changed = q.kanji && pr.kanji && pr.kanji !== q.kanji ? `ชื่อปัจจุบัน ${pr.kanji}` : "";
  if (!kanaOk) return { ...base, level: "ต้องตรวจสอบ", why: `คานะไม่ตรง minnano-av ${pr.kana} ${changed}`.trim() };
  if (!/\s/.test(roman)) return { ...base, level: base.v3level, why: `minnano-av ไม่มีชื่อโรมันสองคำ ${changed}`.trim() };
  const v3same = base.v3 && sameName(base.v3, roman);
  return {
    ...base,
    v4: roman,
    level: "มั่นใจ",
    why: `minnano-av ยืนยัน${v3same ? " ตรงกับรุ่น 3" : base.v3 ? ` รุ่น 3 ได้ ${base.v3}` : ""} ${changed}`.trim(),
  };
});
const count = (f) => rows.filter(f).length;
const L = [
  "# ตัวแปลงชื่อรุ่น 4 ยืนยันด้วย minnano-av",
  "",
  `> BUGS ข้อ 943.8 · ${new Date().toISOString().slice(0, 16)} · ดึงแล้ว ${count((r) => !r.why.includes("ยังไม่ได้ดึง"))} จาก ${rows.length} คน`,
  "",
  `- minnano-av ยืนยัน ${count((r) => r.v4)} คน · รุ่น 3 ถูก ${count((r) => r.why.includes("ตรงกับรุ่น 3"))} · รุ่น 3 แบ่งหรือสะกดต่าง ${count((r) => r.v4 && r.v3 && !r.why.includes("ตรงกับรุ่น 3"))}`,
  `- minnano-av หาไม่เจอแต่ Javinizer เดาให้ ${count((r) => r.jv)} คน`,
  `- เปลี่ยนชื่อแล้ว ${count((r) => r.why.includes("ชื่อปัจจุบัน"))} คน · คานะไม่ตรง ${count((r) => r.why.includes("คานะไม่ตรง"))} · หาไม่เจอหรือยังไม่ได้ดึง ${count((r) => r.why.startsWith("minnano-av หาไม่เจอ"))}`,
  "",
  "| ค้นด้วย | คานะ | รุ่น 3 | รุ่น 4 | ป้ายรุ่น 3 | ป้ายรุ่น 4 | เหตุผล |",
  "|---|---|---|---|---|---|---|",
  ...rows.map((r) => `| ${r.want} | ${r.kana || "-"} | ${r.v3 || "-"} | ${r.v4 ?? "-"} | ${r.v3level} | ${r.level} | ${r.why} |`),
];
writeFileSync(join(out, "ชื่อนักแสดง.json"), JSON.stringify({ ver: 4, rows }, null, 1));
writeFileSync(join(out, "ชื่อนักแสดง.md"), L.join("\n") + "\n");
console.log(L.slice(4, 6).join("\n"));
process.exit(0);
