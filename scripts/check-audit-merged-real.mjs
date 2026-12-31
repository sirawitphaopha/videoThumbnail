// ตัวตรวจข้อที่แก้จากรายงานตรวจรวม 1 ม.ค. 2570 ในโปรแกรมจริง (BUGS ข้อ 1505 ถึง 1509)
// ฟอนต์ของซับ ASS กับป้ายแทร็ก ถามก่อนรวม รวมจริงแล้วเปิดไฟล์ที่ได้ดู · งาน OCR ที่ทำค้าง · รหัสอักษรกับเก็บฟอนต์ในหน้าแก้ซับ
// กล่องเลือกสี · หน้าต่างซ้อนใต้แถบชื่อ · สีพื้นก่อนโปรแกรมโหลด
// ใช้: เปิด scripts/dev-app.ps1 ก่อน แล้ว node scripts/check-audit-merged-real.mjs [ชื่อหัวข้อ av ocr sub color paint]
// ไฟล์ทดสอบอยู่ D:\dev\tmp\ชั้นเทสตรวจรวม ลบตอนจบ ไม่แตะไฟล์หนังของผู้ใช้ ไม่ส่งอะไรออกเน็ต
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const TOOLS = "D:/movie-shelf/src-tauri/tools";
const MEDIA = "D:\\movie-shelf\\test-media\\สร้าง";
const DIR = "D:\\dev\\tmp\\ชั้นเทสตรวจรวม";
const SHOTS = `D:\\dev\\tmp\\night\\ตรวจรวม`;
const want = process.argv.slice(2);
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
mkdirSync(SHOTS, { recursive: true });

const c = await connect();
const q = (js) => c.evaluate(`(async () => { ${js} })()`);
const inv = (cmd, a = {}) =>
  c.evaluate(
    `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)}).then((r) => r, (e) => ({ error: String(e) }))`,
  );
let fail = 0,
  pass = 0;
const check = (name, ok, note = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${note === "" ? "" : " · " + note}`);
};
const until = async (js, ms = 15000) => {
  for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) {
    const v = await q(`return ${js};`).catch(() => null);
    if (v) return v;
  }
  return null;
};
const S = (v) => JSON.stringify(v);
const menu = async (name) => {
  await q(
    `[...document.querySelectorAll('[data-navbar] button')].find((b) => b.querySelector('.navtxt')?.textContent.trim() === ${S(name)}).click();`,
  );
  await sleep(500);
};
const press = (sel) => q(`document.querySelector(${S(sel)}).click();`);
const run = (tool, args) => execFileSync(`${TOOLS}/${tool}.exe`, args, { encoding: "utf8", maxBuffer: 1 << 26 });
const head = (font) =>
  `[Script Info]\nScriptType: v4.00+\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, Bold, Italic\nStyle: Default,${font},40,0,0\n\n[Events]\nFormat: Layer, Start, End, Style, Text\n`;
const line = (t) => `Dialogue: 0,0:00:01.00,0:00:03.00,Default,${t}\n`;

const PARTS = {
  async av() {
    const one = `${DIR}\\หนึ่ง.ass`,
      two = `${DIR}\\สอง.ass`,
      movie = `${DIR}\\หนังลอง.mkv`;
    writeFileSync(one, head("Courier New") + line("{\\fnGeorgia}สวัสดี"));
    writeFileSync(two, head("ฟอนต์สมมติ") + line("ลาก่อน"));
    run("mkvmerge", ["-o", movie, `${MEDIA}\\เสียงซับ\\ดาวตก (2024).mkv`, one, two]);
    await menu("เสียงและซับ");
    await until("!!window.__avDrop");
    await q("window.__avJobLib.set({ once: { original: 'keep' } });");
    await q(`window.__avDrop([${S(movie)}], 500, 300);`);
    await until(`window.__avJobLib.get().movie?.path === ${S(movie)}`);
    const fonts = await until(
      `(() => { const r = [...document.querySelectorAll('[data-font]')].map((x) => x.dataset.font + ' ' + x.dataset.fontState); return r.some((x) => x.startsWith('Georgia')) && r; })()`,
    );
    check(
      "ซับที่อยู่ในหนังแล้วได้ฟอนต์ครบ ทั้งในสไตล์และกลางบรรทัด",
      !!fonts && ["Courier New on", "Georgia on", "ฟอนต์สมมติ missing"].every((x) => fonts.includes(x)),
      S(fonts),
    );
    const key = await q(
      "const t = window.__avJobLib.get().tracks.filter((x) => x.codec === 'ass').at(-1); window.__avJobLib.set({ sel: t.key }); return t.key;",
    );
    await until("!!document.querySelector('[data-flags]')");
    await press("[data-flag='forced']");
    await press("[data-flag='hearingImpaired']");
    await sleep(200);
    const track = await q(
      `const t = window.__avJobLib.get().tracks.find((x) => x.key === ${S(key)}); return [t.forced, t.hearingImpaired, document.querySelectorAll('[data-flag] [aria-checked=true], [data-flag][aria-checked=true]').length];`,
    );
    check("กดป้ายซับบังคับกับซับคนหูหนวกแล้วติด", S(track) === "[true,true,2]", S(track));
    await c.shot(`${SHOTS}\\ป้ายแทร็ก.png`, ".avdetail", 12);
    await q(
      "[...document.querySelectorAll('button')].find((b) => b.offsetParent && /^รวม/.test(b.innerText.trim()) && b.classList.contains('btn-main')).click();",
    );
    const asked = await until("document.querySelector('[data-font-ask]')?.innerText");
    check("หาฟอนต์ไม่เจอ ถามก่อนรวม บอกชื่อฟอนต์", !!asked && asked.includes("ฟอนต์สมมติ"), S(asked));
    const layer = await q(
      `const b = document.querySelector('.dlg-back').getBoundingClientRect(), m = document.querySelector('.titlebar .ctl button').getBoundingClientRect();
       return [b.top, Math.round(b.bottom - innerHeight), !!document.elementFromPoint(m.x + m.width / 2, m.y + m.height / 2)?.closest('.titlebar .ctl')];`,
    );
    check("หน้าต่างซ้อนเปิดอยู่ ปุ่มย่อขยายปิดบนแถบชื่อยังกดได้", S(layer) === "[34,0,true]", S(layer));
    await sleep(400);
    await c.shot(`${SHOTS}\\ถามฟอนต์.png`, ".dlg", 20);
    await press("[data-font-ask-ok]");
    const out = await until(
      "(() => { const r = window.__avJobLib.get().run; return r.state === 'done' ? r.result.output : r.state === 'failed' ? 'ล้ม ' + JSON.stringify(r.problem) : null; })()",
      60000,
    );
    if (!out || !existsSync(out)) return check("รวมไฟล์สำเร็จ", false, String(out));
    const j = JSON.parse(run("mkvmerge", ["-J", out]));
    const names = j.attachments.map((a) => a.file_name.toLowerCase());
    check(
      "ไฟล์ใหม่มีฟอนต์ที่ซับใช้แนบไปด้วย",
      ["cour.ttf", "georgia.ttf"].every((f) => names.includes(f)),
      S(names),
    );
    const last = j.tracks.at(-1).properties;
    check("ป้ายที่ติ๊กไปถึงไฟล์ใหม่", last.forced_track === true && last.flag_hearing_impaired === true);
    await q("window.__avJobLib.set({ movie: null, tracks: [], run: { state: 'idle' }, once: {}, sel: null });");
  },

  async ocr() {
    const sup = `${DIR}\\ซับลอง.sup`;
    copyFileSync(`${MEDIA}\\ocr\\th.sup`, sup);
    const open = async () => {
      await menu("ซับไตเติล");
      await until("!!window.__subOpen");
      await q(`window.__subClear(); window.__subOpen(${S(sup)});`);
      await until("!!document.querySelector('[data-ocr-open]') || !!document.querySelector('[data-ocr-table]')", 30000);
      if (!(await q("return !!document.querySelector('[data-ocr-table]');"))) await press("[data-ocr-open]");
      return until(
        `(() => { const j = window.__ocrJob.get(); return j.path && !j.opening && j.rows.length; })()`,
        30000,
      );
    };
    const total = await open();
    await q("for (const [i, t] of ['หนึ่ง', 'สอง', 'สาม'].entries()) window.__ocrJob.setText(i, t);");
    await sleep(4500);
    await q("location.reload();").catch(() => {});
    await sleep(2500);
    await open();
    const back = await q(
      "const j = window.__ocrJob.get(); return [j.rows.length, j.restored?.n, j.rows.slice(0, 4).map((r) => r.text)];",
    );
    check(
      "ปิดหน้ากลางงาน OCR แล้วเปิดซับเดิม ข้อความที่ทำไว้กลับมา",
      S(back) === S([total, 3, ["หนึ่ง", "สอง", "สาม", ""]]),
      S(back),
    );
    check("บอกว่านำผลเดิมกลับมากี่ภาพ", !!(await until("!!document.querySelector('[data-ocr-restored=\"3\"]')", 3000)));
    await c.shot(`${SHOTS}\\OCR-ทำต่อ.png`);
    await press("[data-ocr-restored-drop]");
    await sleep(200);
    check(
      "กดล้างแล้วเริ่มใหม่ ทุกภาพกลับเป็นรออ่าน",
      await q("return window.__ocrJob.get().rows.every((r) => r.state === 'wait' && !r.text);"),
    );
    // สองตัวอ่านคู่กัน ให้อ่านไม่กี่ภาพ แล้วแก้ข้อความให้ต่างหนึ่งตัว
    const cfg = await q("return window.__ocrJob.get().cfg;");
    try {
      await q(
        "window.__ocrJob.setCfg({ engine: 'paddle', helpers: ['tesseract'], paddle: { ...window.__ocrJob.get().cfg.paddle, lang: 'th' }, tess: { ...window.__ocrJob.get().cfg.tess, lang: 'tha' } }); void window.__ocrJob.start([0, 1, 2]);",
      );
      await until(
        "window.__ocrJob.get().rows.slice(0, 3).every((r) => r.state === 'done' || r.state === 'fail')",
        60000,
      );
      // ภาพที่สองตัวช่วยอ่านวรรณยุกต์ตก เลือกบรรทัดนั้นก่อน
      await q("document.querySelectorAll('[data-ocr-table] tbody tr')[1].click();");
      const seen = await until("document.querySelector('[data-ocr-diff]')?.innerHTML", 4000);
      const marks = seen ? /<mark|<del/.test(seen) : false;
      check(
        "ชี้ตัวอักษรที่ตัวช่วยอ่านต่างจากตัวหลัก",
        marks,
        seen ??
          `ไม่มีผลของตัวช่วย ${await q("return JSON.stringify(window.__ocrJob.get().rows.slice(0,3).map((r) => [r.state, r.error, r.text, r.line?.helpers]));")}`,
      );
      await c.shot(`${SHOTS}\\OCR-ต่างกัน.png`);
    } finally {
      await q(`window.__ocrJob.setCfg(${S(cfg)});`);
    }
  },

  async sub() {
    const ass = `${DIR}\\แก้ซับ.ass`;
    writeFileSync(ass, head("Courier New") + line("สวัสดี"));
    const jp = `${DIR}\\ญี่ปุ่น.srt`;
    writeFileSync(
      jp,
      Buffer.concat([
        Buffer.from("1\r\n00:00:01,000 --> 00:00:02,000\r\n"),
        Buffer.from([0x82, 0xa0, 0x82, 0xa2]),
        Buffer.from("\r\n"),
      ]),
    );
    const r = await inv("subdoc_open", { path: jp, inMovie: false, tid: 0, ff: 0, charset: "Shift_JIS" });
    check("เปิดซับด้วยรหัส Shift_JIS ที่เลือกเอง", r?.events?.[0]?.text === "あい", r?.error ?? S(r?.events?.[0]?.text));
    await menu("ซับไตเติล");
    await until("!!window.__subOpen");
    await q(`window.__subClear(); window.__subOpen(${S(ass)});`);
    await sleep(1500);
    if (!(await q("return !!document.querySelector('[data-se-tools]');")))
      await q(
        "[...document.querySelectorAll('button')].find((b) => b.offsetParent && b.innerText.trim() === 'แก้ซับ')?.click();",
      );
    if (!(await until("!!document.querySelector('[data-se-tools]')", 8000))) return check("เปิดหน้าแก้ซับ", false);
    await q("document.querySelector('.se-enc button').click();");
    await sleep(300);
    const list = await q("return [...document.querySelectorAll('[role=option]')].map((x) => x.innerText.trim());");
    check(
      "รายการรหัสอักษรมีญี่ปุ่น จีน เกาหลี",
      ["Shift_JIS ญี่ปุ่น", "Big5 จีนตัวเต็ม", "EUC-KR เกาหลี"].every((x) => list.includes(x)),
      S(list),
    );
    await c.shot(`${SHOTS}\\รหัสอักษร.png`);
    await c.key("Escape");
    await press("[data-se-saveas]");
    await until("!!document.querySelector('[data-se-fonts]')");
    const was = await q("return localStorage.getItem('ms.se.fonts');");
    try {
      if (was !== "1") await q("document.querySelector('[data-se-saveas-dlg] .switch').click();");
      await sleep(200);
      await c.shot(`${SHOTS}\\เก็บฟอนต์.png`);
      await c.key("Escape");
      await q(`await window.__subEditSaveNew('ass', ${S(`${DIR}\\ส่งต่อ\\ซับ.ass`)});`).catch(() => {});
      mkdirSync(`${DIR}\\ส่งต่อ`, { recursive: true });
      if (!existsSync(`${DIR}\\ส่งต่อ\\ซับ.ass`))
        await q(`await window.__subEditSaveNew('ass', ${S(`${DIR}\\ส่งต่อ\\ซับ.ass`)});`);
      const got = existsSync(`${DIR}\\ส่งต่อ\\fonts`) ? readdirSync(`${DIR}\\ส่งต่อ\\fonts`) : [];
      check(
        "บันทึกซับแล้วมีฟอนต์ในโฟลเดอร์ fonts ข้างกัน",
        got.some((f) => f.toLowerCase() === "cour.ttf"),
        S(got),
      );
    } finally {
      await q(
        was == null ? "localStorage.removeItem('ms.se.fonts');" : `localStorage.setItem('ms.se.fonts', ${S(was)});`,
      );
      await q("window.__subClear();");
    }
  },

  async color() {
    const film = `${DIR}\\กราฟลอง.flac`;
    run("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=f=440:d=20", film]);
    const was = await q("return localStorage.getItem('graph-recent');");
    try {
      const item = {
        path: film,
        name: "กราฟลอง",
        size: 1,
        duration: 20,
        audioOnly: true,
        layout: "1.0",
        at: Date.now(),
      };
      await q(`localStorage.setItem('graph-recent', ${S(S([item]))}); location.reload();`).catch(() => {});
      await sleep(2500);
      await menu("กราฟเสียง");
      await until("!!document.querySelector('[data-graphrecentpick=\"กราฟลอง\"]')", 8000);
      await press('[data-graphrecentpick="กราฟลอง"]');
      const btn = "[data-colorpick] button";
      if (!(await until(`!!document.querySelector('${btn}')`, 30000))) return check("เปิดกราฟแล้วมีปุ่มเลือกสี", false);
      await sleep(800);
      const theme =
        "document.querySelector('[data-theme][aria-pressed=true], [data-theme].on')?.dataset.theme ?? 'custom'";
      const before = await q(`return ${theme};`);
      await c.click(btn);
      await until("!!document.querySelector('[data-pad-rgb]')", 4000);
      await sleep(300);
      const box = await q(
        "const r = document.querySelector('[data-pad-rgb]').getBoundingClientRect(); return [r.left >= 0, r.top >= 34, r.right <= innerWidth, r.bottom <= innerHeight];",
      );
      check("กล่องเลือกสีอยู่ในจอครบทุกด้าน", box.every(Boolean), S(box));
      await c.shot(`${SHOTS}\\เลือกสี.png`);
      await q("document.querySelectorAll('[data-pad-rgb] .honeyrow button')[5].click();");
      await sleep(200);
      const tried = await q(`return ${theme};`);
      await c.click("[data-plot]");
      await sleep(300);
      const after = await q(`return [${theme}, !!document.querySelector('[data-pad-rgb]')];`);
      check("ลองสีแล้วกดข้างนอก กล่องปิดและคืนสีเดิม", after[0] === before && !after[1], S([before, tried, ...after]));
    } finally {
      await q(
        was == null ? "localStorage.removeItem('graph-recent');" : `localStorage.setItem('graph-recent', ${S(was)});`,
      );
    }
  },

  async paint() {
    const before = await q(
      "return [localStorage.getItem('ms.tone.bg'), getComputedStyle(document.body).backgroundColor];",
    );
    await c.send("Page.enable");
    const { identifier } = await c.send("Page.addScriptToEvaluateOnNewDocument", {
      // ตัวโปรแกรมทาสีเองก่อน DOMContentLoaded จึงต้องจับตอนแท็ก body เพิ่งเกิด
      source: `new MutationObserver((_, o) => { if (document.body) { window.__firstBg = getComputedStyle(document.body).backgroundColor; o.disconnect(); } }).observe(document, { childList: true, subtree: true });`,
    });
    const keep = before[0];
    await q("localStorage.setItem('ms.tone.bg', '#1b0f15'); location.reload();").catch(() => {});
    await sleep(3000);
    const first = await q("return window.__firstBg;");
    await c.send("Page.removeScriptToEvaluateOnNewDocument", { identifier });
    check("สีพื้นของโทนกลางคืนมาก่อนโปรแกรมโหลดเสร็จ", first === "rgb(27, 15, 21)", first);
    const now = await q(
      "return [localStorage.getItem('ms.tone.bg'), getComputedStyle(document.body).backgroundColor];",
    );
    check("โหลดเสร็จแล้วกลับเป็นสีของโทนที่เลือกจริง", now[1] === before[1] && (keep == null || now[0] === keep), S(now));
  },
};

try {
  for (const [name, part] of Object.entries(PARTS)) if (!want.length || want.includes(name)) await part();
} finally {
  rmSync(DIR, { recursive: true, force: true });
}
console.log(`ผ่าน ${pass} ข้อ ตก ${fail} ข้อ`);
process.exit(fail ? 1 : 0);
