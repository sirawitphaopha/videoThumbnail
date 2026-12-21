// part-4 · ส่วนหนึ่งของ check-settings.mjs เนื้อในบล็อก try บรรทัด 682 ถึง 1011 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// มี BUGS 127 หัวข้อชนิดไฟล์ที่รองรับ (พี่กันสั่ง 15 พ.ย. 2569 "เขียนชนิดไฟล์ทั้งหมดที่โปรแกรมเรารองรับ เเล้วรายละเอียดคร่าวๆ เพราะเราจำไม่ได้") · BUGS 123 กรอบในหัวข้อเดียวกันกว้างเท่ากันและขอบตรงแนว (พี่กันสั่ง 15 พ.ย. 2569 "บางกรอบควรเรียงแนวเดียวกัน ขนาดเท่ากัน ตามที่เคยทำกับทุกส่วนของโปรแกรม") · BUGS ข้อ 137 ชื่อแถวตัวหลักสีและตัวหนาแบบหัวข้อย่อย แถวใต้หัวข้อย่อยคงสีเดิม · BUGS ข้อ 50 แถบภาพรวมทั้งไฟล์เปิดมาพับหรือกาง
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { c, check, linesOf, mkdirSync, nav, q, readFileSync, sleep, waitFor } from "./head.mjs";

// ---------- BUGS 127 หัวข้อชนิดไฟล์ที่รองรับ (พี่กันสั่ง 15 พ.ย. 2569 "เขียนชนิดไฟล์ทั้งหมดที่โปรแกรมเรารองรับ เเล้วรายละเอียดคร่าวๆ เพราะเราจำไม่ได้") ----------
// ป้ายนามสกุลต้องตรงกับรายการใน api.ts ที่ทุกหน้าใช้ (cargo test file_types_match_frontend ตรวจว่า api.ts ตรงกับฝั่ง Rust) · คำอธิบายบรรทัดเดียวทุกแถว ไม่ถ่าง
{
  const api = readFileSync("src/lib/api/files.ts", "utf8").replace(/\r\n/g, "\n"); // รายการนามสกุลอยู่ api/files.ts ตั้งแต่แบ่งไฟล์ขั้น 6.1
  const apiList = (name) => {
    const k = `export const ${name} = [`;
    const s = api.indexOf(k) + k.length;
    return api
      .slice(s, api.indexOf("]", s))
      .split(",")
      .map((x) => x.trim().replace(/"/g, ""))
      .filter(Boolean)
      .map((x) => x.toUpperCase());
  };
  await c.setNav("types");
  await sleep(400);
  const ft = await q(
    "return [...document.querySelectorAll('[data-ft-group]')].map((g) => ({ g: g.getAttribute('data-ft-group'), t: g.querySelector('h4').innerText.trim(), rows: [...g.querySelectorAll('[data-ft-row]')].map((r) => ({ k: r.getAttribute('data-ft-row'), chips: [...r.querySelectorAll('.ftchip')].map((x) => x.innerText.trim()), over: r.scrollWidth - r.clientWidth })) }));",
  );
  const row = (k) => ft.flatMap((g) => g.rows).find((r) => r.k === k);
  check(
    "เมนูตั้งค่ามีหัวข้อชนิดไฟล์ กลุ่มวิดีโอ เสียง รูป ซับ อื่น ๆ ครบ 19 แถว รวมไฟล์ที่แยกจาก MKV (BUGS 130)",
    JSON.stringify(ft.map((g) => g.t)) === JSON.stringify(["วิดีโอ", "เสียง", "รูป", "ซับ", "อื่น ๆ"]) &&
      ft.flatMap((g) => g.rows).length === 19 &&
      JSON.stringify(row("mkv-extra")?.chips) === JSON.stringify(["XML", "TXT", "CUE"]),
    JSON.stringify(ft.map((g) => [g.t, g.rows.length])),
  );
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const [k, name] of [
    ["movie", "MOVIE_EXT"],
    ["audio", "AUDIO_EXT"],
    ["audio-out", "ENCODE_OUT_EXT"],
    ["image", "IMAGE_EXT"],
    ["font", "FONT_EXT"],
    ["keyframe", "KEYFRAME_EXT"],
  ])
    check(`ป้ายแถว ${k} ตรงกับ ${name} ใน api.ts`, same(row(k)?.chips, apiList(name)), JSON.stringify(row(k)?.chips));
  const subAll = [...row("sub-text").chips, ...row("sub-other").chips, ...row("sub-image").chips];
  check(
    "ซับสามแถวรวมกันตรงกับ SUB_EXT ไม่ขาดไม่ซ้ำ",
    same([...subAll].sort(), [...apiList("SUB_EXT")].sort()),
    JSON.stringify(subAll),
  );
  const add = apiList("ADD_EXT").filter((e) => !apiList("SUB_EXT").includes(e) && e !== "MKS");
  check(
    "แถวเสียงที่ใส่เข้าหนังได้ตรงกับ ADD_EXT ที่ไม่ใช่ซับ",
    same(row("audio-add")?.chips, add),
    JSON.stringify(row("audio-add")?.chips),
  );
  check(
    "ไม่มีแถวไหนล้นขวา",
    ft.flatMap((g) => g.rows).every((r) => r.over <= 1),
  );
  const cardText = await q("return document.querySelector('[data-setcard=types]').innerText;");
  check("ข้อความในหัวข้อชนิดไฟล์ไม่มีจุดกลางคั่น", !cardText.includes("·"));
  const multi = [];
  for (const r of ft.flatMap((g) => g.rows)) {
    await q(
      `document.querySelectorAll('[data-lt127]').forEach((x) => x.removeAttribute('data-lt127')); document.querySelector('[data-ft-row="${r.k}"]').setAttribute('data-lt127', '');`,
    );
    const d = (await linesOf(q, "[data-lt127] .ftbody .small"))?.[0] ?? "";
    const n = (await linesOf(q, "[data-lt127] .ftname"))?.[0] ?? "";
    if (d.includes("⏎") || n.includes("⏎") || !d) multi.push({ k: r.k, n, d });
  }
  await q("document.querySelectorAll('[data-lt127]').forEach((x) => x.removeAttribute('data-lt127'));");
  check(
    "ชื่อแถวกับคำอธิบายทุกแถวอยู่บรรทัดเดียวที่หน้าต่าง 1280 × 800 ไม่ตกบรรทัดจนบรรทัดบนถ่าง",
    multi.length === 0,
    JSON.stringify(multi),
  );
  const chipRows = await q(
    "return [...document.querySelectorAll('[data-ft-row]')].map((r) => ({ k: r.getAttribute('data-ft-row'), lines: new Set([...r.querySelectorAll('.ftchip')].map((x) => Math.round(x.getBoundingClientRect().top))).size, last: (() => { const cs = [...r.querySelectorAll('.ftchip')]; const t = Math.round(cs.at(-1).getBoundingClientRect().top); return cs.filter((x) => Math.round(x.getBoundingClientRect().top) === t).length; })() })).filter((x) => x.lines > 1 && x.last < 2)",
  );
  check("ป้ายนามสกุลที่ตกบรรทัดไม่เหลือป้ายเดียวโดด ๆ ในแถวล่าง", chipRows.length === 0, JSON.stringify(chipRows));
  // กดป้ายนามสกุลแล้วกางกล่องบอกว่าคืออะไร (พี่กันสั่ง 15 พ.ย. 2569 "ตอนเอาเมาส์ไปกด มันจะขึ้น popup คล้ายๆดรอปดาวขึ้นมา ว่านามสกุลนี้ คืออะไรยังไง")
  mkdirSync("docs/report-2026-11-15/ชนิดไฟล์", { recursive: true });
  const chipInfo = await q(
    "return [...document.querySelectorAll('[data-setcard=types] .ftchip')].map((x) => ({ t: x.innerText.trim(), btn: x.tagName === 'BUTTON', info: x.getAttribute('data-info') }))",
  );
  check(
    "ป้ายนามสกุลทุกป้ายเป็นปุ่มที่มีคำอธิบาย ไม่มีป้ายไหนกดแล้วไม่มีอะไรขึ้น",
    chipInfo.length > 70 &&
      chipInfo.every((x) => x.btn && (x.info?.toUpperCase() === x.t || x.info?.startsWith(x.t + " ("))),
    JSON.stringify(chipInfo.filter((x) => !x.btn || !x.info)),
  );
  const tipOf = () =>
    q(
      `const b = document.querySelector('.infotip'); if (!b) return null; const r = b.getBoundingClientRect(), top = document.querySelector('[data-setcard=types] h3').closest('.setcard')?.parentElement?.getBoundingClientRect().top ?? 0; return { title: b.querySelector('.tiph b').innerText.trim(), w: b.querySelector('.tw').innerText.trim(), inScreen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, side: b.getAttribute('data-side'), chip: document.querySelector('[data-setcard=types] .ftchip[aria-expanded=true]')?.innerText.trim() ?? null };`,
    );
  const clickChip = async (row, t) => {
    await q(
      `document.querySelectorAll('[data-clk127]').forEach((x) => x.removeAttribute('data-clk127')); const x = [...document.querySelectorAll('[data-ft-row="${row}"] .ftchip')].find((b) => b.innerText.trim() === '${t}'); x.setAttribute('data-clk127', ''); x.scrollIntoView({ block: 'nearest' });`,
    );
    await sleep(150);
    await c.click("[data-clk127]");
    await sleep(250);
  };
  await q(
    "const s = document.querySelector('[data-setcard=types]'); let p = s; while (p && getComputedStyle(p).overflowY !== 'auto') p = p.parentElement; if (p) p.scrollTop = 0;",
  );
  await sleep(200);
  await clickChip("movie", "MKV");
  const mkv = await tipOf();
  check(
    "กดป้าย MKV กางกล่องใต้ป้าย หัวกล่องเป็นชื่อเต็ม ป้ายเข้มค้างตอนเปิด",
    mkv?.title === "MKV (Matroska)" &&
      mkv.w.startsWith("คอนเทนเนอร์แบบเปิด") &&
      mkv.inScreen &&
      mkv.side === "ล่าง" &&
      mkv.chip === "MKV",
    JSON.stringify(mkv),
  );
  await c.shot(`docs/report-2026-11-15/ชนิดไฟล์/07-กดป้าย-MKV.png`, "[data-ft-group=video]", 140);
  await c.key("Escape");
  await sleep(200);
  check(
    "กด Esc ปิดกล่อง หน้าตั้งค่ายังอยู่",
    !(await tipOf()) &&
      (await q(
        "return !!document.querySelector('[data-setcard=types]') && !document.querySelector('[data-setcard=types]').hidden",
      )),
  );
  // ป้ายล่างสุดของจอ กล่องต้องพลิกขึ้นหรือเลื่อนให้พอดี ไม่จมใต้ขอบล่าง (popup-fit)
  await q(
    "const s = document.querySelector('[data-setcard=types]'); let p = s; while (p && getComputedStyle(p).overflowY !== 'auto') p = p.parentElement; if (p) p.scrollTop = p.scrollHeight;",
  );
  await sleep(250);
  await clickChip("player", "EXE");
  const exe = await tipOf();
  check(
    "ป้ายแถวล่างสุดของหน้า กล่องยังอยู่ในจอทั้งกล่อง",
    exe?.title === "EXE (โปรแกรมของ Windows)" && exe.inScreen,
    JSON.stringify(exe),
  );
  await c.shot(`docs/report-2026-11-15/ชนิดไฟล์/08-กดป้ายล่างสุด-EXE.png`);
  await c.click("[data-setcard=types] h3");
  await sleep(200);
  check("กดที่อื่นปิดกล่อง", !(await tipOf()));
  await clickChip("sub-image", "SUB");
  const s1 = await tipOf();
  await clickChip("sub-image", "IDX");
  const s2 = await tipOf();
  check(
    "กดป้ายอื่นตอนกล่องเปิดอยู่ เปิดได้ทีละกล่อง",
    s1?.title.startsWith("SUB (") &&
      s2?.title.startsWith("IDX (") &&
      (await q("return document.querySelectorAll('.infotip').length")) === 1,
    JSON.stringify([s1?.title, s2?.title]),
  );
  await c.key("Escape");
  await sleep(150);
  // อ่านจุดตัดบรรทัดทุกกล่อง · บรรทัดสุดท้ายต้องไม่เหลือคำโดดสั้น ๆ (DUMP=1 พิมพ์ทุกกล่องไว้อ่าน)
  const orphans = [];
  for (const r of ft.flatMap((g) => g.rows)) {
    for (const t of r.chips) {
      await clickChip(r.k, t);
      const l = (await linesOf(q, ".infotip .tw"))?.[0] ?? "";
      const last = l.split(" ⏎ ").at(-1);
      if (process.env.DUMP) console.log(`   ${r.k} ${t} | ${l}`);
      if (!l || (l.includes("⏎") && last.length <= 8)) orphans.push(`${t} ${l}`);
      await c.key("Escape");
      await sleep(80);
    }
  }
  check("คำอธิบายนามสกุลทุกกล่องไม่มีบรรทัดสุดท้ายที่เหลือคำโดดสั้น ๆ", orphans.length === 0, JSON.stringify(orphans));
  const OUT127 = "docs/report-2026-11-15/ชนิดไฟล์";
  mkdirSync(OUT127, { recursive: true });
  for (const [i, g] of ["video", "audio", "image", "subtitle", "other"].entries()) {
    await q(`document.querySelector('[data-ft-group=${g}]').scrollIntoView({ block: 'center' });`);
    await sleep(250);
    await c.shot(`${OUT127}/0${i + 2}-${g}.png`, `[data-ft-group=${g}]`, 16);
  }
  await q(
    "const s = document.querySelector('[data-setcard=types]'); let p = s; while (p && getComputedStyle(p).overflowY !== 'auto') p = p.parentElement; if (p) p.scrollTop = 0;",
  );
  await sleep(250);
  await c.shot(`${OUT127}/01-หัวข้อชนิดไฟล์.png`);
}

// ---------- BUGS 123 กรอบในหัวข้อเดียวกันกว้างเท่ากันและขอบตรงแนว (พี่กันสั่ง 15 พ.ย. 2569 "บางกรอบควรเรียงแนวเดียวกัน ขนาดเท่ากัน ตามที่เคยทำกับทุกส่วนของโปรแกรม") ----------
// เดิม ใส่โปสเตอร์ ปุ่มเลือกกว้าง 165 220 165 · ตรวจไฟล์ ปุ่มเลือก 242 ดรอปดาวน์ 117 · กราฟเสียง ละเอียด ภาพรวม 148 ขณะแถวอื่น 165 · ป้ายสถานะกว้างไม่เท่ากัน
{
  const boxOf = (sel) =>
    `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width)]; })()`;
  await c.setNav("poster");
  await sleep(300);
  const pw = await q(
    `return [...document.querySelectorAll('[data-setcard=poster] [data-seg260] .seg')].map((s) => { const r = s.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.width)]; })`,
  );
  check(
    "ใส่โปสเตอร์ ปุ่มเลือกสามแถวกว้าง 260 เท่ากัน ขอบซ้ายขวาตรงแนว",
    pw.length === 3 && pw.every((b) => b[2] === 260 && b[0] === pw[0][0] && b[1] === pw[0][1]),
    JSON.stringify(pw),
  );
  // คำบนปุ่มเลือกห่างขอบปุ่มอย่างน้อย 6 จุดทั้งสองข้าง (คำ ลบเมื่อตรวจผ่าน ห่างขอบ 0 จุดที่กว้าง 225 และ 4 จุดที่กว้าง 240)
  const tight = await q(
    "return [...document.querySelectorAll('[data-setcard=poster] [data-seg260] .seg button')].map((b) => { const r = b.getBoundingClientRect(); const rg = document.createRange(); rg.selectNodeContents(b); const t = rg.getBoundingClientRect(); return { t: b.innerText.trim(), gap: Math.round(Math.min(t.left - r.left, r.right - t.right)) }; }).filter((x) => x.gap < 6)",
  );
  check("ใส่โปสเตอร์ คำบนปุ่มเลือกห่างขอบปุ่มอย่างน้อย 6 จุด ไม่เบียด", tight.length === 0, JSON.stringify(tight));
  // ปุ่มเปลี่ยนโฟลเดอร์กว้างครึ่งแถบ ขอบซ้ายตรงช่องขวาของแถบ (พี่กันเคาะ 9 พ.ย. 2569 "แนวเดียวกัน")
  const oc = await q(`return ${boxOf("[data-setcard=poster] .btn[data-orig-change]")}`);
  check(
    "ใส่โปสเตอร์ ปุ่มเปลี่ยนโฟลเดอร์กว้างครึ่งแถบ ขอบซ้ายตรงช่องขวาของแถบ ขอบขวาตรงแถบ",
    !!oc && oc[2] === 130 && oc[0] === pw[0][0] + 130 && oc[1] === pw[0][1],
    JSON.stringify(oc),
  );
  await c.setNav("check");
  await sleep(300);
  const cs = await q(
    `return [${boxOf("[data-setcard=check] [data-seg260] .seg")}, ${boxOf("[data-setcard=check] [data-recheck] .dd")}]`,
  );
  check(
    "ตรวจไฟล์ ปุ่มเลือกแบบตรวจกับดรอปดาวน์เตือนตรวจซ้ำกว้าง 260 เท่ากัน ขอบตรงแนว",
    cs[0] && cs[1] && cs[0][2] === 260 && cs[1][2] === 260 && cs[0][0] === cs[1][0] && cs[0][1] === cs[1][1],
    JSON.stringify(cs),
  );
  await c.setNav("graph");
  await sleep(300);
  const gs = await q(
    `return [${boxOf("[data-spekres-default] .seg")}, ${boxOf("[data-img-row=bits] .seg")}, ${boxOf("[data-img-row=gray] .seg")}]`,
  );
  check(
    "กราฟเสียง แถวกราฟความถี่เปิดมาแบบกว้าง 165 เท่าแถวความลึกสีกับชุดสี ขอบตรงแนว",
    gs.every((b) => b && b[2] === 165 && b[0] === gs[0][0]),
    JSON.stringify(gs),
  );
  // ---------- BUGS ข้อ 137 ชื่อแถวตัวหลักสีและตัวหนาแบบหัวข้อย่อย แถวใต้หัวข้อย่อยคงสีเดิม ----------
  const st137 = await q(
    `const sty = (e) => { const cs = getComputedStyle(e); return [cs.fontWeight, cs.color]; }; const row = (t) => [...document.querySelectorAll('[data-setcard=graph] .setrow > .lbl')].find((l) => l.textContent.startsWith(t)); const head = document.querySelector('[data-setcard=graph] .imghead'); const sm = row('ซูมเหมือนกัน').querySelector('.small'); return { head: sty(head), main: sty(row('ซูมเหมือนกัน')), cache: sty(row('ผลอ่านคลื่น')), sub: sty(row('ความกว้างรูป')), small: sty(sm), txt: getComputedStyle(document.querySelector('[data-setcard=graph]')).color };`,
  );
  check(
    "ข้อ 137 ชื่อแถวตัวหลักสีและน้ำหนักเท่าหัวข้อย่อย รูปกราฟที่บันทึก รวมแถวหลักที่อยู่ต่อท้ายกลุ่ม",
    st137.main[0] === "700" &&
      st137.main[1] === st137.head[1] &&
      st137.cache[0] === "700" &&
      st137.cache[1] === st137.head[1],
    JSON.stringify(st137),
  );
  check(
    "ข้อ 137 แถวใต้หัวข้อย่อยคงสีและน้ำหนักเดิม คำอธิบายตัวเล็กไม่หนา",
    st137.sub[0] === "400" && st137.sub[1] === st137.txt && st137.small[0] === "400",
    JSON.stringify(st137),
  );
  // ---------- BUGS ข้อ 50 แถบภาพรวมทั้งไฟล์เปิดมาพับหรือกาง ----------
  const ovBox = await q(`return ${boxOf("[data-ovstart] .seg")}`);
  check(
    "ข้อ 50 แถวแถบภาพรวมเปิดมาแบบ ปุ่มเลือกกว้าง 165 ขอบตรงแนวแถวกราฟความถี่",
    !!ovBox && ovBox[2] === 165 && ovBox[0] === gs[0][0],
    JSON.stringify(ovBox),
  );
  const ovWas = await q("return localStorage.getItem('graph-ov-start');");
  const ovPick = async (label) => {
    await q(
      `[...document.querySelectorAll('[data-ovstart] .seg button')].find((b) => b.innerText.trim() === ${JSON.stringify(label)}).click(); return 1;`,
    );
    await sleep(250);
    return q(
      "return { now: window.__ovFold(), saved: localStorage.getItem('graph-ov-start'), on: document.querySelector('[data-ovstart] .seg [aria-pressed=true], [data-ovstart] .seg [aria-checked=true], [data-ovstart] .seg .on')?.innerText.trim() };",
    );
  };
  const f1 = await ovPick("พับไว้");
  check("ข้อ 50 เลือกพับไว้ แถบในหน้ากราฟพับทันที และเก็บค่าไว้", f1.now === true && f1.saved === "fold", JSON.stringify(f1));
  await q("location.reload();");
  await sleep(2500);
  await waitFor("return !!document.querySelector('.side .nav');", 30000);
  const f2 = await q("return { now: window.__ovFold(), saved: localStorage.getItem('graph-ov-start') };");
  check("ข้อ 50 เปิดโปรแกรมใหม่หลังเลือกพับไว้ แถบเริ่มที่พับ", f2.now === true, JSON.stringify(f2));
  await nav("ตั้งค่า");
  await sleep(300);
  await c.setNav("graph");
  await sleep(300);
  const f3 = await ovPick("กางไว้");
  check("ข้อ 50 เลือกกางไว้ แถบกางทันที และเก็บค่าไว้", f3.now === false && f3.saved === "open", JSON.stringify(f3));
  const ovSmall = (await linesOf(q, "[data-ovstart] .lbl .small"))?.[0] ?? "";
  check("ข้อ 50 คำใต้ชื่อแถวอยู่บรรทัดเดียวที่ 1280 กว้าง", ovSmall !== "" && !ovSmall.includes("⏎"), ovSmall);
  const OV_TIP_WANT = [
    "แถบเตี้ยใต้หัวกราฟที่ย่อคลื่นเสียงของทั้งไฟล์ไว้ในแถบเดียว ⏎ และกดที่แถบเพื่อเลื่อนกราฟไปยังช่วงนั้นได้",
    "กางไว้ เห็นคลื่นของทั้งไฟล์ตั้งแต่เปิดหน้ากราฟ ⏎ พร้อมกรอบบอกช่วงที่ซูมดูอยู่ ⏎ ข้อดีรู้ตลอดว่ากำลังดูช่วงไหนของไฟล์ ⏎ ข้อเสียกราฟหลักเตี้ยลงราว 44 จุด",
    "พับไว้ แถบเหลือเส้นเดียวที่มีขีดบอกช่วงที่ดูอยู่ กดที่เส้นเพื่อกางได้ ⏎ ข้อดีกราฟหลักได้ที่สูงเพิ่ม ⏎ ข้อเสียไม่เห็นคลื่นของทั้งไฟล์",
    "แนะนำกางไว้เมื่อซูมดูทีละช่วงบ่อย และพับไว้เมื่อจอเตี้ย",
  ];
  // ชื่อแถวกับคำใต้ชื่อเป็นภาษาทางการ ไม่ใช้คำว่าเปิดมาแบบ (พี่กันทัก 15 พ.ย. 2569 "มาแบบ ไม่ทางการเลย ไปเกลามาหม่")
  const formal = await q(
    "return [...document.querySelectorAll('[data-spekres-default] .lbl, [data-ovstart] .lbl')].map((e) => e.innerText);",
  );
  check(
    "ข้อ 50 ชื่อแถวกราฟความถี่กับแถบภาพรวมไม่ใช้ภาษาพูด (เปิดมาแบบ ค่านี้)",
    formal.length === 2 && formal.every((t) => !/เปิดมาแบบ|ค่านี้/.test(t)),
    JSON.stringify(formal),
  );
  await q("document.querySelector('[data-spekres-default] .lbl button').click(); return 1;");
  await sleep(400);
  const spTip = await linesOf(q, ".infotip");
  check(
    "ข้อ 50 กล่อง ⓘ ความละเอียดกราฟความถี่ ย่อหน้าแรกตัดบรรทัดตรงคำว่า และ",
    spTip?.[0] === "ระดับความละเอียดที่กราฟความถี่ใช้อ่านเสียง ⏎ และตั้งค่าตั้งต้นได้ที่หน้าตั้งค่า",
    JSON.stringify(spTip?.[0]),
  );
  await q("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return 1;");
  await sleep(300);
  await q("document.querySelector('[data-ovstart] .lbl button').click(); return 1;");
  await sleep(400);
  const ovTip = await linesOf(q, ".infotip");
  check(
    "ข้อ 50 กล่อง ⓘ แถบภาพรวม ตัดบรรทัดตรงรอยต่อของความหมายทุกย่อหน้า",
    JSON.stringify(ovTip) === JSON.stringify(OV_TIP_WANT),
    JSON.stringify(ovTip),
  );
  await q("document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return 1;");
  await sleep(300);
  if (ovWas !== "open")
    await q(
      `${ovWas == null ? "localStorage.removeItem('graph-ov-start')" : `localStorage.setItem('graph-ov-start', ${JSON.stringify(ovWas)})`}; return 1;`,
    );
  for (const id of ["tools", "encoders"]) {
    await c.setNav(id);
    await sleep(600);
    const chips = await q(
      `return [...document.querySelectorAll('[data-setcard=${id}] .toolok, [data-setcard=${id}] .toolwarn, [data-setcard=${id}] .toolbad')].filter((e) => !e.nextElementSibling).map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText, l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) }; })`,
    );
    const minW = Math.min(...chips.map((x) => x.w));
    const sameW = chips.filter((x) => x.w === minW);
    check(
      `${id === "tools" ? "เครื่องมือเบื้องหลัง" : "ตัวแปลงเสียง"} ป้ายสถานะกว้างอย่างน้อย 88 ป้ายที่คำสั้นกว้างเท่ากัน ขอบซ้ายตรงแนว`,
      chips.length >= 3 && minW >= 88 && new Set(sameW.map((x) => x.l)).size === 1,
      JSON.stringify(chips),
    );
  }
}
