// ตัวแปลงชื่อรุ่น 4 ใช้ minnano-av ยืนยันผลรุ่น 3 (BUGS ข้อ 943.8 · แผน docs/PLAN-2026-12-21-ตัวแปลงชื่อรุ่น4-minnano.md)
// ① เลือกคนจากผลรุ่น 3 ที่ป้ายไม่ใช่มั่นใจ กับเรื่องที่ไม่มีคำอ่านคานะ (--all เอาทุกคน ขั้นที่ 3 ของแผน)
// ② ดึงประวัติจาก minnano-av ผ่านหน้าต่างเว็บของโปรแกรม แบบเดียวกับปุ่มดึงประวัติ ไม่บันทึกลงคลัง เก็บผลดิบทุกคน ดึงต่อจากที่ค้างได้
// ③ ตัดสินรุ่น 4 คานะตรงกับ minnano-av แล้วใช้ชื่อโรมันของ minnano-av (นามสกุลก่อนเสมอ)
// node scripts/proto-720-names-v4.mjs <โฟลเดอร์ทั้งคลัง> [--list] [--all] [--judge]
//   --retry ค้นซ้ำคนที่เคยค้นแล้วยังไม่ได้ประวัติ · --list ดูรายชื่อที่จะดึงอย่างเดียว ไม่ออกเน็ต · --limit=10 ดึงแค่ 10 คน · --judge ตัดสินจากผลดิบที่ดึงไว้แล้ว ไม่ออกเน็ต
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildQueue, flat, hira, sameName } from "./lib/proto-720-names-queue.mjs";
import { toHtml } from "./lib/proto-report.mjs";

const dir = process.argv[2];
const flags = new Set(process.argv.slice(3));
const out = join(dir, "ตัวแปลง", "v4");
mkdirSync(out, { recursive: true });
const RAW = join(out, "minnano.jsonl");
const v3 = JSON.parse(readFileSync(join(dir, "ตัวแปลง", "v3", "ชื่อนักแสดง.json"), "utf8"));
// คิวคนที่จะค้นกับเลข DMM อยู่ lib/proto-720-names-queue.mjs (แยกตอนไฟล์เกิน 450 บรรทัด BUGS ข้อ 968)
const queue = buildQueue(dir, v3, flags.has("--all"));
console.log(
  `จะดึง ${queue.length} คน (ป้ายไม่ใช่มั่นใจ ${queue.filter((q) => q.v3).length} · ไม่มีคานะ ${queue.filter((q) => !q.v3).length})`,
);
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
  const safe = (s) =>
    String(s)
      .replace(/[\\/:*?"<>|\s]+/g, "_")
      .slice(0, 60);
  const BLOCK = /403|429|forbidden|too many|cloudflare|just a moment|access denied|captcha/i;
  let gap = 15000; // พี่กันเคาะ 15 วินาทีต่อคน เพราะเก็บหน้าเต็มใช้ 4 ถึง 8 วินาที
  const profileOf = async (want) => {
    const at = Date.now();
    const steps = {};
    const opened = await call("jav_web_open", { site: "minnano", code: want, movieId: "" });
    steps.open = (Date.now() - at) / 1000;
    if (opened.err) return { result: { kind: "error", err: opened.err }, steps };
    await sleep(2000); // หน้าโหลดเสร็จราว 2 วินาที ไม่ผูกกับจังหวะรวม
    let s = await call("jav_actress_profile_step", { want, tab: "minnano" });
    // ค้นแล้วเจอคนเดียว เว็บพาจากหน้าค้นหาไปหน้าประวัติเอง ถ้าอ่านตอนยังไม่ย้ายหน้าจะได้ว่าไม่เจอ
    // อ่านซ้ำทุก 1.5 วินาทีจนได้ผลอื่นที่ไม่ใช่ไม่เจอ ไม่เกิน 10 วินาที หน้าที่เร็วยังเร็วเท่าเดิม (24 คนในข้อ 961 BUGS ข้อ 962)
    for (let i = 0; i < 6 && s.ok?.kind === "none"; i++) {
      await sleep(1500);
      s = await call("jav_actress_profile_step", { want, tab: "minnano" });
      steps.recheck = i + 1;
    }
    steps.read = (Date.now() - at) / 1000;
    if (s.ok?.kind === "hop") {
      await sleep(1500);
      s = await call("jav_actress_profile_step", { want, tab: "minnano" });
      steps.hop = (Date.now() - at) / 1000;
    }
    // รอให้ตัวอ่านประวัติปล่อยช่องทางส่งข้อมูลก่อน แล้วเก็บหน้าเต็ม ไม่ได้ลองอีกสองครั้ง จดข้อผิดพลาดทุกครั้ง
    await sleep(1500);
    let page = await call("jav_web_html", { tab: "minnano" });
    const htmlErr = [];
    for (let i = 0; i < 2 && (page.err || !page.ok?.html); i++) {
      htmlErr.push(page.err ?? "หน้าว่าง");
      await sleep(2000);
      page = await call("jav_web_html", { tab: "minnano" });
    }
    if (page.err || !page.ok?.html) htmlErr.push(page.err ?? "หน้าว่าง");
    steps.html = (Date.now() - at) / 1000;
    // หน้ามินนาโนลิงก์ไปหน้ารวมหนังของนักแสดงที่ DMM (actress%3D1021359) ใช้ยืนยันว่าได้ถูกคน (BUGS ข้อ 966)
    const pageDmm = [...new Set([...(page.ok?.html ?? "").matchAll(/actress%3D(\d+)/g)].map((x) => Number(x[1])))];
    return {
      pageDmm,
      result: s.err ? { kind: "error", err: s.err } : s.ok,
      html: page.ok?.html ?? "",
      pageUrl: page.ok?.url ?? "",
      htmlErr,
      steps,
    };
  };
  // คนที่มีสองชื่อ เช่น 美谷朱音（美谷朱里） หรือ Reiko Sawamura (Honami Takasaka, Masumi Takasaka) ค้นชื่อนอกวงเล็บก่อน
  // ไม่ได้ค่อยค้นชื่อในวงเล็บทีละชื่อ จดไว้ว่าได้จากชื่อไหน (พี่กัน "ถ้าคนนั้นมีสองชื่อ ก้ส่งไปค้นทั้งสองชื่อได้" BUGS ข้อ 962)
  const namesOf = (want) => {
    const m = /^(.+?)\s*[（(](.+)[）)]\s*$/.exec(want);
    return m
      ? [
          m[1].trim(),
          ...m[2]
            .split(/[,、，]/)
            .map((s) => s.trim())
            .filter(Boolean),
        ]
      : [want];
  };
  /** เปิดหน้าประวัติตามลิงก์ แล้วอ่านแบบเดียวกับ profileOf */
  const profileAt = async (url, want) => {
    const at = Date.now();
    await call("jav_browser_go", { url });
    await sleep(2500);
    const s = await call("jav_actress_profile_step", { want, tab: "minnano" });
    await sleep(1500);
    const page = await call("jav_web_html", { tab: "minnano" });
    const pageDmm = [...new Set([...(page.ok?.html ?? "").matchAll(/actress%3D(\d+)/g)].map((x) => Number(x[1])))];
    return {
      result: s.err ? { kind: "error", err: s.err } : s.ok,
      html: page.ok?.html ?? "",
      pageUrl: page.ok?.url ?? url,
      htmlErr: [],
      steps: { pick: (Date.now() - at) / 1000 },
      pageDmm,
    };
  };
  /** ค้นเจอหลายคน เปิดผู้สมัครทีละคน ไม่เกิน 8 คน เลือกคนที่เลข DMM บนหน้าตรงกับเลขของเรา (BUGS ข้อ 966) */
  const pickById = async (got, want, ids) => {
    for (const cand of (got.result?.candidates ?? []).slice(0, 8)) {
      await sleep(5000);
      const one = await profileAt(cand.url, cand.name ?? want);
      if (one.pageDmm.some((id) => ids.includes(id)))
        return { ...one, pickedBy: `เลข DMM จาก ${got.result.candidates.length} คน` };
    }
    return got;
  };
  const profileOfAny = async (want, ids = []) => {
    const names = namesOf(want);
    let got = null;
    for (const [i, name] of names.entries()) {
      if (i > 0) await sleep(5000);
      got = await profileOf(name);
      got.searched = name;
      if (got.result?.kind === "many" && ids.length) got = { ...(await pickById(got, name, ids)), searched: name };
      if (got.result?.profile || BLOCK.test(got.result?.err ?? "")) break;
    }
    if (names.length > 1) got.tried = names;
    return got;
  };
  // รายงานความคืบหน้า อัปเดตทุกครั้งที่ดึงได้หนึ่งคน แบบตอนดึงข้อมูลหนัง (พี่กันสั่ง "เก็บ json เเล้วอัปเดตใน md เหมือนเดิม")
  // นับอย่างเดียว ไม่วิเคราะห์ชื่อ (BUGS ข้อ 943.9)
  const started = Date.now();
  // รหัสหนังของแต่ละคน คิดจากคิว แถวที่ดึงไปก่อนแก้ก็ขึ้นด้วย (BUGS ข้อ 962)
  const codesByKey = new Map(queue.map((q) => [q.key, q.codes ?? []]));
  const codesTxt = (r) => {
    const c = r.codes?.length ? r.codes : (codesByKey.get(r.key) ?? []);
    return c.length ? `${c.length} เรื่อง ${c.join(" ")}` : "-";
  };
  const report = (last) => {
    // แถวของรอบนี้ขึ้นบนสุด ใหม่สุดก่อน · เดิมแถวที่ค้นซ้ำไปแทนที่แถวเก่ากลางตาราง ดูเหมือนรายงานไม่ขยับ (พี่กัน "htmll มันอันเก่านี่นา" BUGS ข้อ 973)
    // ROUND_SINCE เวลาเริ่มรอบ ใช้ตอนเริ่มงานต่อ ตัวเลขนับต่อจากรอบเดิม
    const since = process.env.ROUND_SINCE || new Date(started).toISOString();
    const round = [...done.values()].filter((r) => r.at >= since).sort((a, b) => b.at.localeCompare(a.at));
    const rows = [...round, ...[...done.values()].filter((r) => !(r.at >= since))];
    const roundGot = round.filter((r) => r.result?.profile).length;
    const got = rows.filter((r) => r.result?.profile);
    const secs = rows.map((r) => r.secs).filter(Boolean);
    const avg = secs.length ? secs.reduce((a, b) => a + b, 0) / secs.length : 0;
    const left = Math.max(0, planned - round.length);
    const eta = new Date(Date.now() + left * Math.max(avg, gap / 1000) * 1000);
    const hhmm = (d) => d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
    const R = [
      "# ดึงประวัตินักแสดงจาก minnano-av (ตัวแปลงรุ่น 4)",
      "",
      `> BUGS ข้อ 943.9 · อัปเดต ${hhmm(new Date())} · ผลดิบ minnano.jsonl · หน้าเว็บ ดิบ/ · รูป รูป/ · ยังไม่วิเคราะห์จนกว่าพี่กันสั่ง`,
      "",
      `- **รอบนี้** ค้นแล้ว ${round.length} จาก ${planned} คน · ได้ประวัติ ${roundGot} · ยังไม่ได้ ${round.length - roundGot} · เหลือ ${Math.max(0, planned - round.length)} คน`,
      `- ทั้งหมด มีผลแล้ว ${rows.length} แถว คิวตอนนี้ ${queue.length} คน`,
      `- ได้ประวัติ ${got.length} · หาไม่เจอหรือผลค้นหาหลายคน ${rows.length - got.length - rows.filter((r) => r.result?.kind === "error").length} · ผิดพลาด ${rows.filter((r) => r.result?.kind === "error").length}`,
      `- หน้าดิบ ${rows.filter((r) => r.html).length} · รูป ${rows.filter((r) => r.photo).length} · เก็บหน้าไม่ได้ ${rows.filter((r) => r.htmlErr?.length && !r.html).length}`,
      `- จังหวะตอนนี้ ${gap / 1000} วินาทีต่อคน · เฉลี่ยจริง ${avg.toFixed(1)} วินาที · รอบนี้เริ่ม ${hhmm(new Date(started))} · คาดว่าเสร็จราว ${hhmm(eta)}`,
      "",
      "| ลำดับ | ค้นด้วย | รหัสหนังในคลัง | ได้ | เลข DMM | วินาที | หน้าดิบ | รูป | หมายเหตุ |",
      "|---|---|---|---|---|---|---|---|---|",
      ...rows.map(
        (r, i) =>
          `| ${i + 1} | ${r.want}${r.searched && r.searched !== r.want ? ` (ได้จาก ${r.searched})` : ""} | ${codesTxt(r)} | ${r.result?.profile?.kanji ?? r.result?.kind ?? "-"} | ${r.dmmMatch === true ? "ตรง" : r.dmmMatch === false ? "ไม่ตรง" : "-"}${r.pickedBy ? ` (${r.pickedBy})` : ""} | ${r.secs} | ${r.html ? "มี" : "ไม่มี"} | ${r.photo ? "มี" : "-"} | ${[r.result?.err, ...(r.htmlErr ?? [])].filter(Boolean).join(" · ") || "-"} |`,
      ),
    ];
    writeFileSync(join(out, "รายงาน-ดึง.md"), R.join("\n") + "\n");
    // html รีเฟรชตัวเองทุก 2 วินาที เปิดดูเลขขึ้นทีละคนได้ แบบรายงานตอนดึงหนัง
    writeFileSync(join(out, "รายงาน-ดึง.html"), toHtml(R));
    if (last) console.log(`รายงาน ${join(out, "รายงาน-ดึง.md")}`);
  };
  let n = 0;
  // จำนวนคนที่รอบนี้จะค้น ใช้บอกความคืบหน้าในรายงาน
  const planned =
    queue.filter((q) => {
      const had = done.get(q.key);
      const again = flags.has("--retry") && !had?.result?.profile;
      return !(had?.result?.kind && had.result.kind !== "error" && had.html && !again);
    }).length + [...done.values()].filter((r) => r.at >= (process.env.ROUND_SINCE || "9")).length;
  // --limit=N ดึงแค่ N คนที่ยังไม่ได้ดึง ไว้ลองเป็นตัวอย่างก่อน (พี่กัน "ลองดึง 10 คนก่อน เป้นตัวอย่าง")
  const limit = Number([...flags].find((f) => f.startsWith("--limit="))?.split("=")[1] ?? Infinity);
  for (const q of queue) {
    // ได้ประวัติและหน้าดิบแล้วข้าม · ยังไม่มีหน้าดิบดึงใหม่ แถวใหม่ต่อท้ายไฟล์ แถวหลังชนะ
    const had = done.get(q.key);
    // --retry ค้นซ้ำคนที่ยังไม่ได้ประวัติ (ไม่เจอ หลายคน อ่านเร็วเกิน) หลังมีระบบเลข DMM กับตัวรออ่านซ้ำ (พี่กันสั่ง 21 ธ.ค. 2569 BUGS ข้อ 973)
    const retry = flags.has("--retry") && !had?.result?.profile;
    if (had?.result?.kind && had.result.kind !== "error" && had.html && !retry) continue;
    if (n >= limit) break;
    for (;;) {
      const t = Date.now();
      const got = await profileOfAny(q.want, q.dmmIds ?? []);
      const blocked =
        BLOCK.test(got.result?.err ?? "") || (!got.result?.profile && BLOCK.test(got.html.slice(0, 20000)));
      if (blocked) {
        gap += 1000;
        console.log(`⚠️ ${q.want} โดนบล็อก เพิ่มจังหวะเป็น ${gap / 1000} วินาที แล้วลองคนเดิมซ้ำ`);
        await sleep(gap);
        continue;
      }
      // เลขลำดับตามจำนวนแถวในไฟล์ผลดิบ ดึงคนเดิมซ้ำก็ได้ชื่อไฟล์ใหม่ ไม่ทับของเดิม
      const idx = String(readFileSync(RAW, { flag: "a+" }).toString().split("\n").filter(Boolean).length + 1).padStart(
        4,
        "0",
      );
      const htmlFile = got.html ? `${idx}-${safe(q.want)}.html` : "";
      if (htmlFile) writeFileSync(join(RAWDIR, htmlFile), got.html);
      let photo = "";
      const purl = got.result?.profile?.photo;
      if (purl) {
        const r = await fetch(purl, { headers: { Referer: "https://www.minnano-av.com/" } }).catch((e) => ({ err: e }));
        if (r.ok) {
          const ext =
            (r.headers.get("content-type") ?? "").split("/")[1]?.split(";")[0]?.replace("jpeg", "jpg") || "img";
          photo = `${idx}-${safe(q.want)}.${ext}`;
          writeFileSync(join(PICS, photo), Buffer.from(await r.arrayBuffer()));
        }
      }
      const row = {
        key: q.key,
        want: q.want,
        codes: q.codes ?? [],
        searched: got.searched,
        tried: got.tried,
        at: new Date().toISOString(),
        secs: (Date.now() - t) / 1000,
        gap: gap / 1000,
        steps: got.steps,
        pageUrl: got.pageUrl,
        html: htmlFile,
        htmlErr: got.htmlErr,
        photo,
        result: got.result,
        // เลข DMM ของเรากับเลขบนหน้ามินนาโน ตรงกัน = ได้ถูกคนแน่นอน · ไม่ตรงแต่ชื่อเก่าตรง = เปลี่ยนชื่อแล้ว (BUGS ข้อ 966)
        dmmIds: q.dmmIds ?? [],
        pageDmm: got.pageDmm ?? [],
        dmmMatch: q.dmmIds?.length && got.pageDmm?.length ? got.pageDmm.some((id) => q.dmmIds.includes(id)) : null,
        pickedBy: got.pickedBy,
        mergedFrom: q.mergedFrom,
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
  jv.find(
    (r) => (q.kanji && (r.jp === q.kanji || hira(r.jp) === flat(q.kana))) || (!q.kanji && sameName(r.full, q.want)),
  );

// ---------------------------------------------------------------- ③ ตัดสินรุ่น 4
const rows = queue.map((q) => {
  const pr = done.get(q.key)?.result?.profile;
  const base = {
    want: q.want,
    kanji: q.kanji,
    kana: q.kana,
    v3: q.v3?.romajis?.[0] ?? "",
    v3level: q.v3?.level ?? "ไม่มีคานะ",
  };
  if (!pr) {
    const why = `minnano-av หาไม่เจอ (${done.get(q.key)?.result?.kind ?? "ยังไม่ได้ดึง"})`;
    const j = jvOf(q);
    // Javinizer ให้แค่คำใบ้ ตารางผิดเองบ้าง ป้ายสูงสุดคือต้องตรวจสอบ
    if (j)
      return {
        ...base,
        jv: `${j.full} ${j.jp}`,
        level: base.v3level === "มั่นใจ" ? "มั่นใจ" : "ต้องตรวจสอบ",
        why: `${why} · Javinizer เดา ${j.full} ${j.jp}`,
      };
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
  ...rows.map(
    (r) => `| ${r.want} | ${r.kana || "-"} | ${r.v3 || "-"} | ${r.v4 ?? "-"} | ${r.v3level} | ${r.level} | ${r.why} |`,
  ),
];
writeFileSync(join(out, "ชื่อนักแสดง.json"), JSON.stringify({ ver: 4, rows }, null, 1));
writeFileSync(join(out, "ชื่อนักแสดง.md"), L.join("\n") + "\n");
console.log(L.slice(4, 6).join("\n"));
process.exit(0);
