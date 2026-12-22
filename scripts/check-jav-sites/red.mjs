// พิสูจน์ว่าทุกข้อของ check-jav-sites.mjs ฟ้องเมื่อโค้ดพังจริง (BUGS ข้อ 987.6) ทำโค้ดให้พังในสำเนา ไม่แตะโค้ดจริง
// ใช้: node scripts/check-jav-sites/red.mjs <โฟลเดอร์สำเนา> [คำในชื่อข้อ] · รันพร้อมกันสี่ชุด ชุดละสำเนากับเซิร์ฟเวอร์ของตัวเอง
// แต่ละแถว ข้อที่ต้องฟ้อง · ไฟล์ · โค้ดเดิม · โค้ดที่พัง · โค้ดเดิมต้องเจอที่เดียวพอดี เปลี่ยนโค้ดแล้วแถวนี้หาไม่เจอจะบอก
import { spawn, spawnSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const TABLE = "src/pages/settings/sites/SitesTable.tsx";
const PAGE = "src/pages/settings/sites/SetSites.tsx";
const DLG = "src/components/sites/SiteDialog.tsx";
const HOOK = "src/components/sites/useSiteDialog.ts";
const VIEW = "src/components/sites/SitePageView.tsx";
const HTML = "src/lib/sitePage.ts";
const RULE = "src/lib/siteCompare.ts";
const CSS = "src/styles/sites.css";
const WEEK = '<= WEEK ? "unknown"';
export const BREAKS = [
  ["นับเรื่องตามตัวกรองถูก", RULE, WEEK, '<= 0 ? "unknown"'],
  ["หน้าไม่ล้น", CSS, "height: calc(100vh - var(--jcmp-top, 35px));", "height: auto;"],
  ["ภาพรวมบอกเว็บที่ใช้อยู่", RULE, 'if (r === "same") used ??= s;', 'if (r === "same") used = s;'],
  ["กรองไม่ตรงกัน", RULE, 'if (keep === "diff") return states.some((x) => x.kind === "diff");', ""],
  ["ค่าที่แก้เอง", RULE, 'else if (f === "actresses") unsure = true;', "else unsure = true;"],
  ["ค้นชื่อนักแสดง", RULE, "[a.kanji, a.kana ??", "[a.kana ??"],
  ["ค้นไม่เจอ", PAGE, "rows.length === 0 ?", "false ?"],
  ["ไม่มีแถวว่าง (all)", TABLE, "i >= a && i < b ?", 'i < b - (view === "all" ? 12 : 0) && i >= a ?'],
  ["ไม่มีแถวว่าง (actresses)", TABLE, "i >= a && i < b ?", 'i < b - (view === "all" ? 0 : 12) && i >= a ?'],
  ["กดหัวรหัสซ้ำ", TABLE, "root.current?.parentElement?.scrollTo(0, 0);", ""],
  ["เรียงตามเว็บ", RULE, "if (!a.k || !b.k) return", "if (false) return"],
  ["เว็บนอกห้าเว็บหลัก", TABLE, '<div className="yomi">{s}</div>', ""],
  ["กล่องอธิบายสี", "src/components/sites/SiteValue.tsx", 'tip("SiteLegend.colors")', 'tip("ไม่มีรหัสนี้")'],
  ["csv มีครบ", PAGE, "siteCsv(rows)", "siteCsv(rows.slice(0, 50))"],
  ["เว็บที่ดึงไม่ได้", DLG, "const why = row.book?.errs[s];", "const why = undefined;"],
  ["ยังไม่เลือก", DLG, "              title={why}\n", ""],
  ["แถวปก", HOOK, "c.sites.includes(s)", "c.sites[0] === s"],
  ["เลือกสองช่อง", DLG, 'all={["บันทึกค่าที่เลือก (9)"]}', "all={[]}"],
  ["กดเว็บเดิม", HOOK, "if (row?.f[f].used === s) delete next[f];", "if (false) delete next[f];"],
  ["กดข้างนอกไม่ปิด", DLG, 'kind={n ? "work" : "menu"}', 'kind="menu"'],
  ["เหลือเฉพาะข้อมูลเรื่อง", HTML, "...(parts.length ? parts :", "...(false ? parts :"],
  ["ไม่มีสคริปต์", HTML, 'if (!["class", "colspan", "rowspan"].includes(a)) el.removeAttribute(a);', ";"],
  // กันไว้สองชั้น ตัดแท็กกับตัดลิงก์ในแท็ก ต้องพังพร้อมกันถึงออกเน็ตได้
  [
    "ไม่ออกเน็ตเลย",
    HTML,
    [
      ["root.querySelectorAll(DROP).forEach((x) => x.remove());", ""],
      ['if (!["class", "colspan", "rowspan"].includes(a)) el.removeAttribute(a);', ";"],
    ],
  ],
  ["เปิดเว็บจริง", HTML, 'if (site === "FANZA" && cid)', "if (false)"],
  ["เว็บที่ส่งเป็นรายการข้อมูล", VIEW, ".filter(([, x]) => !isEmpty(x))", ""],
  ["กดชื่อเว็บซ้ำ", DLG, "p.onSite(on ? null : s)", "p.onSite(s)"],
  ["บันทึกเฉพาะช่องที่เลือก", HOOK, "picks as Record<string, string>)", '{ ...picks, label: "FANZA" })'],
  ["บันทึกแล้วช่อง", HOOK, "await save({ ...m, actresses });", "void javApi.save({ ...m, actresses }), void save;"],
  ["ระหว่างดึง", DLG, 'busy ? "กำลังทำงานอยู่ รอสักครู่" : n === 0', "n === 0"],
  ["ดึงไม่สำเร็จ", HOOK, "title: `ดึง ${code} ไม่สำเร็จ`, detail: String(e)", "title: `ดึง ${code} ไม่สำเร็จ`"],
  ["ดึงใหม่สำเร็จ", HOOK, "await reloadSiteBook(code);", "void reloadSiteBook;"],
  ["จอ 2K", DLG, 'height="min(100%, 860px)"', 'height="100%"'],
  ["Esc ปิดหน้าต่าง", DLG, "      onClose={onClose}\n      title=", "      onClose={() => {}}\n      title="],
  ["ถามก่อน กดยกเลิก", PAGE, "onClick={() => setAsk(true)}", "onClick={() => void clear()}"],
  ["ยืนยันแล้วลบ", PAGE, "    await loadSiteBooks();\n", ""],
  ["คลิกขวาที่หนัง", "src/pages/shelf/movieMenuAct.ts", "c.setSitesFor(", "void ("],
  [
    "ไม่มีข้อผิดพลาดบนหน้า",
    PAGE,
    "const put = (x: Partial<Look>) =>",
    'setTimeout(() => { throw new Error("พัง"); });\n  const put = (x: Partial<Look>) =>',
  ],
];

const [work, only = ""] = process.argv.slice(2);
if (!work) {
  console.log("ใช้: node scripts/check-jav-sites/red.mjs <โฟลเดอร์สำเนา> [คำในชื่อข้อ]");
  process.exit(1);
}
const root = process.cwd();
const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? "0" };
const todo = BREAKS.filter((x) => x[0].includes(only));
const bad = [];
let done = 0;

const run = (args, more) =>
  new Promise((ok) => {
    const c = spawn(process.execPath, args, { cwd: root, env: { ...env, ...more }, windowsHide: true });
    let out = "";
    c.stdout.on("data", (d) => (out += d));
    c.stderr.on("data", (d) => (out += d));
    c.on("close", () => ok(out));
  });

async function worker(k) {
  const dir = join(work, `ชุด${k}`),
    port = 1440 + k;
  rmSync(dir, { recursive: true, force: true });
  for (const f of ["src", "public", "docs/mockups", "index.html", "package.json", "tsconfig.json", "src-tauri/data"])
    cpSync(join(root, f), join(dir, f), { recursive: true });
  writeFileSync(
    join(dir, "vite.config.mjs"),
    `import react from "@vitejs/plugin-react";
export default { plugins: [react()], cacheDir: "แคช", server: { port: ${port}, strictPort: true, host: "127.0.0.1", hmr: false } };`,
  );
  const vite = spawn(process.execPath, [join(process.env.NODE_DIR ?? join(root, "node_modules"), "vite/bin/vite.js")], {
    cwd: dir,
    env,
    windowsHide: true,
    stdio: "ignore",
  });
  await new Promise((r) => setTimeout(r, 5000));
  // โค้ดที่ยังไม่พังต้องผ่านครบก่อน ไม่งั้นตัวลองเองที่พัง (22 ธ.ค. 2569 สำเนาขาดไฟล์ข้อมูล หน้าไม่ขึ้น ทุกแบบขึ้นว่าไม่ฟ้อง)
  const clean = await run([join(root, "scripts/check-jav-sites.mjs")], { BASE: `http://127.0.0.1:${port}` });
  if (!/ผ่าน (\d+) จาก \1 ข้อ/.test(clean)) {
    bad.push(`สำเนาชุด ${k} ยังไม่ได้ทำให้พังก็ไม่ผ่าน ${clean.trim().split("\n").slice(-3).join(" / ").slice(0, 300)}`);
    todo.length = 0;
  }
  for (let job = todo.shift(); job; job = todo.shift()) {
    const [name, file, from, to] = job;
    const edits = Array.isArray(from) ? from : [[from, to]];
    const path = join(dir, file),
      src = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
    if (edits.some(([x]) => src.split(x).length !== 2)) {
      bad.push(`${name} หาโค้ดเดิมไม่เจอหรือเจอหลายที่`);
      continue;
    }
    writeFileSync(
      path,
      edits.reduce((s, [x, y]) => s.replace(x, () => y), src),
    );
    await new Promise((r) => setTimeout(r, 500));
    const out = await run([join(root, "scripts/check-jav-sites.mjs")], { BASE: `http://127.0.0.1:${port}` });
    writeFileSync(path, src);
    await new Promise((r) => setTimeout(r, 300));
    const red = out.split("\n").filter((l) => l.startsWith("✗"));
    const hit = red.some((l) => l.includes(name));
    done++;
    if (!hit)
      bad.push(
        `${name} ไม่ฟ้อง · ที่ฟ้อง ${red.length} ข้อ ${red.join(" / ").slice(0, 200)} · ท้ายผล ${out.trim().split("\n").at(-1).slice(0, 120)}`,
      );
    console.log(`${hit ? "✓ ฟ้อง" : "✗ ไม่ฟ้อง"} ${name} (ฟ้องทั้งหมด ${red.length} ข้อ)`);
  }
  spawnSync("taskkill", ["/PID", String(vite.pid), "/T", "/F"], { windowsHide: true });
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
await Promise.all([1, 2, 3, 4].map(worker));
console.log(`\nลองทำให้พัง ${done} แบบ ฟ้องถูกข้อ ${done - bad.filter((x) => x.includes("ไม่ฟ้อง")).length} แบบ`);
for (const x of bad) console.log("  " + x);
process.exit(bad.length ? 1 : 0);
