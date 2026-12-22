// พิสูจน์ว่าทุกข้อของ check-jav-sites.mjs ฟ้องเมื่อโค้ดพังจริง (BUGS ข้อ 987.6) ทำโค้ดให้พังในสำเนา ไม่แตะโค้ดจริง
// ใช้: node scripts/check-jav-sites/red.mjs <โฟลเดอร์สำเนา> [คำในชื่อข้อ|อีกข้อ] · รันพร้อมกันสี่ชุด ชุดละสำเนากับเซิร์ฟเวอร์ของตัวเอง
// แต่ละแถว ข้อที่ต้องฟ้อง · ไฟล์ · โค้ดเดิม · โค้ดที่พัง · โค้ดเดิมต้องเจอที่เดียวพอดี เปลี่ยนโค้ดแล้วแถวนี้หาไม่เจอจะบอก
import { spawn, spawnSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const TABLE = "src/pages/settings/sites/SitesTable.tsx";
const PAGE = "src/pages/settings/sites/SetSites.tsx";
const DLG = "src/components/sites/SiteDialog.tsx";
const HOOK = "src/components/sites/useSiteDialog.ts";
const COV = "src/components/sites/SiteCovers.tsx";
const DATA = "src/components/sites/SiteData.tsx";
const PICS = "src/components/sites/useSiteCovers.ts";
const VIEW = "src/components/sites/SitePageView.tsx";
const HTML = "src/lib/sitePage.ts";
const RULE = "src/lib/siteCompare.ts";
const CSS = "src/styles/sites.css";
const WEEK = '<= WEEK ? "unknown"';
const HOME = "src/pages/settings/SetJavHome.tsx";
const TAG = "src/lib/nameTag.ts";
const TAGS = "src/components/sites/NameTags.tsx";
const KJ = "check-kanji-dict.mjs";
const INFO = "check-jav-info.mjs";
const COUNT = "src/lib/charCount.ts";
const DICT = "src/lib/kanjiDict.ts";
const READ = "src/lib/kanjiReading.ts";
const KANJI = "src/pages/settings/kanji/SetKanji.tsx";
const GRID = "src/pages/settings/kanji/KanjiGrid.tsx";
const KCSS = "src/styles/kanji.css";
// ช่องที่ห้าคือตัวตรวจที่ต้องฟ้อง ไม่ใส่คือ check-jav-sites.mjs
export const BREAKS = [
  // หัวการ์ดข้อมูลกับชิปคันจิในหน้ารายละเอียด (BUGS ข้อ 1040 1042) กับหน้าต่างอ่านพิเศษ (ข้อ 1039.1)
  [
    "ชื่อคันจิมีเส้นประ",
    "src/styles/app/jav-shelf.css",
    "  padding-bottom: 4px;\n  text-decoration: underline dotted;",
    "  text-decoration: underline dotted;",
    INFO,
  ],
  ["กดคันจิแล้วบอกเสียงทีละตัว", READ, "used.find((x) => x.odd)?.sound.length ?? 0", "0", INFO],
  ["บอกว่าชื่อนี้อ่านพิเศษ", "src/components/kanji/NameKanji.tsx", 'kind === "odd" && (', 'kind === "fits" && (', INFO],
  [
    "กดคันจิไม่ไปกรอง",
    "src/pages/shelf/JavActressChips.tsx",
    "onClick={() => setWho(",
    "onClick={() => p.onFilter?.(lbl) ?? setWho(",
    INFO,
  ],
  [
    "กดรหัสกับวันวางขาย",
    "src/pages/shelf/JavInfoHead.tsx",
    "onClick={() => onSites(code)}",
    'onClick={() => key === "title" && onSites(code)}',
    INFO,
  ],
  [
    "กดชื่อเรื่อง",
    "src/pages/shelf/JavParts.tsx",
    "<SiteDialog code={sitesFor}",
    '<SiteDialog code={sitesFor + "x"}',
    INFO,
  ],
  [
    "เลือกวันจาก libredmm",
    "src/components/sites/useSiteDialog.ts",
    "await save({ ...m, actresses });",
    "void javApi.save({ ...m, actresses }), void save;",
    INFO,
  ],
  // หน้าพจนานุกรมคันจิ (BUGS ข้อ 1037)
  [
    "นับ の ในชื่อเรื่อง",
    COUNT,
    "if (!titleOf.has(code)) titleOf.set(code, m.titleOrig);",
    "titleOf.set(titleOf.has(code) ? code + titleOf.size : code, m.titleOrig);",
    KJ,
  ],
  ["花 รวมชื่อคน 75", COUNT, "for (const name of people)", "for (const name of [...people].slice(1))", KJ],
  ["กรองคาตาคานะ รวมขีด", COUNT, "\\u30faー]$/", "\\u30fa]$/", KJ],
  ["เรียงตามชื่อคน", KANJI, 'sort === "names" ? u.names.length', 'sort === "names" ? totalOf(u)', KJ],
  ["ค้น no ได้ทั้ง", DICT, '.replace(/\\(.*?\\)/g, "")', "", KJ],
  ["ค้น kari เจอ", DICT, "sounds.add(nameSound(roman(r)));", "", KJ],
  ["ค้น ดอกไม้ เจอ", DICT, "k?.th.some((x) => x.includes(t))", "k?.th.some((x) => x === t + t)", KJ],
  ["เลื่อนกลางกับท้ายสุด", GRID, "r < to &&", "r < to - 12 &&", KJ],
  ["วาดเฉพาะแถวใกล้จอ", GRID, "{r >= from &&\n              r < to &&", "{r >= 0 &&\n              r < 1e9 &&", KJ],
  ["เปลี่ยนการเรียงแล้วกลับ", GRID, "root.current?.parentElement?.scrollTo(0, 0);", "", KJ],
  ["ลูกศรขวาไปตัวถัดไป", GRID, "ArrowRight: 1", "ArrowRight: 0", KJ],
  ["จอ 1280 × 800 ไม่ล้น", KCSS, "  height: calc(100vh - 35px);", "  height: auto;", KJ],
  ["หน้าต่างคันจิขนาดเท่ากัน", "src/components/kanji/NameKanji.tsx", "width={1400}", "width={400 + parts.length * 200}", KJ],
  [
    "กด Esc อีกครั้ง",
    "src/components/sites/SiteValue.tsx",
    '(e.key === "Enter" || e.key === " ") && e.stopPropagation()',
    "e.stopPropagation()",
    KJ,
  ],
  ["แถวเดียวกันของทุกการ์ด", KCSS, "  grid-template-rows: subgrid;\n", "  align-content: start;\n", KJ],
  ["แถบเน้นเสียงสูงบรรทัดเดียว", KCSS, "  align-content: flex-start;\n  align-items: flex-start;\n", "", KJ],
  ["คันจิหายากมีความหมาย", DICT, 'by === "en" || by === "kun" ? [by] : []', "[]", KJ],
  ["光 แปลว่าแสง", DICT, 'th: list(meanTh, ", "),', 'th: ["ปลากระเบน"],', KJ],
  ["คำแปลที่ยังไม่แน่ใจ", DICT, 'unsure: unsure === "?",', "unsure: false,", KJ],
  ["กดชื่อ 辻真希", READ, 'const out = [{ say: raw, skip: "" }];', 'const out = [{ say: raw + "x", skip: "" }];', KJ],
  ["Esc ปิดเฉพาะหน้าต่างคันจิ", "src/components/sites/SiteValue.tsx", "                  e.stopPropagation();\n", "", KJ],
  ["แถบเน้นเสียงเป็นสีอ่อน", KCSS, "  text-align: left;\n}\n.kj-line .k", "}\n.kj-line .k", KJ],
  ["กดป้าย อ่านคันจิผิด", TAG, 'if (kanji && readsAs(kanji, roman)) return "misread";', ""],
  ["กดป้าย เทียบไม่ได้", "src/lib/castTags.ts", 'tags[i] = "unknown";', "tags[i] = null;"],
  ["กดป้าย อีกชื่อ", "src/lib/castTags.ts", "...(known.get(key) ?? []), ", ""],
  ["หกป้ายหกสี", CSS, "--tag-a: #e6f2ff;\n  --tag-b: #a6c9f7;", "--tag-a: #ffe6e8;\n  --tag-b: #f6a9b4;"],
  ["ป้ายทุกใบไล่โทนสี", CSS, "linear-gradient(100deg, var(--tag-a), var(--tag-b)) border-box", "var(--tag-b)"],
  ["ภาพรวมไม่มีแถบป้ายชื่อ", PAGE, 'view === "actresses" && all &&', "all &&"],
  ["กดป้ายซ้ำเลิกกรอง", TAGS, "p.pick(p.on === t.id ? null : t.id)", "p.pick(t.id)"],
  [
    "จอเล็กสุดแถบป้ายไม่ล้น",
    CSS,
    ".jcmp-tags {\n  display: flex;",
    ".jcmp-tags {\n  gap: 200px !important;\n  display: flex;",
  ],
  ["csv มีป้ายชื่อ", RULE, "...sites.map((s) => tagOf(r.code, s)),", '...sites.map(() => ""),'],
  ["ตัวกรองมีเว็บเดียว", RULE, "hasValue(m, f)).length === 1", "hasValue(m, f)).length >= 1"],
  ["หน้าต่างเทียบมีป้าย", DLG, ' tags={f === "actresses" ? p.tags?.[s] : undefined}', ""],
  ["สองปุ่มแบ่งครึ่ง", "src/styles/jav-home.css", "  flex: 1 1 0;", "  flex: none;", "check-jav-home.mjs"],
  ["ระหว่างย้ายบอกขั้น", HOME, "setMoving((m) => m && e.payload)", "setMoving((m) => m)", "check-jav-home.mjs"],
  ["ถึงขั้นเปลี่ยนที่เก็บ", HOME, 'moving?.phase === "copy" || moving?.phase === "check"', "!!moving", "check-jav-home.mjs"],
  ["เข้าหน้าใหม่อ่านที่เก็บใหม่", HOME, "  }, [on]);", "  }, []);", "check-jav-home.mjs"],
  ["แถบกว้างคงที่", CSS, "content: attr(data-most);", 'content: "";'],
  ["เส้นแบ่งสองแถบ", CSS, "    border-left: 1px solid var(--line);", ""],
  [
    "จอ 2K หน้าต่างกว้าง 1800 อยู่กลาง ปกขยาย",
    CSS,
    ".jcmp-p tr:not(.covrow) {\n  height: 1px;",
    ".jcmp-p tr:not(.covrow) {\n  height: 60px;",
  ],
  ["แถบกับช่องค้นหาสูงเท่ากัน", CSS, ".jcmp-bar .search {\n  height: 32px;", ".jcmp-bar .search {\n  height: 38px;"],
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
  ["แถวปก", PICS, "if (!urls.includes(url)) return null;", "if (url !== base) return null;"],
  ["ใต้ปกบอกว่าใกล้", PICS, "if (cmp) put(u, { cmp });", ""],
  ["ปกที่ดึงไว้แล้วไม่โหลดซ้ำ", PICS, "c.urls.includes(u)", "false"],
  ["จอ 1280 ตารางไม่ล้นข้าง", CSS, "  table-layout: fixed;\n", "  min-width: 1400px;\n"],
  ["ปุ่มเปิดโฟลเดอร์", "src/lib/api/javSites.ts", 'call<void>("jav_home_open")', 'call<void>("jav_home_stop")'],
  ["หัวหน้าต่าง รหัสกับชื่อ", CSS, "  font-size: 30px;", "  font-size: 15px;"],
  ["ลูกศรเลื่อนไปทีละเว็บ", "src/components/FullView.tsx", "    last.current = { onPrev, onNext };\n", ""],
  [
    "Esc ปิดเฉพาะรูปเต็มจอ",
    COV,
    "onChange={setView}",
    'onChange={(v) => (v ? setView(v) : document.querySelector<HTMLElement>("[data-site-close]")?.click())}',
  ],
  ["ปกโหลดไม่ได้บอกเหตุผล", PICS, "put(u, { err: String(e) });", ""],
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
  ["ลิงก์ในข้อมูลกดแล้ว", DATA, "onClick={() => t?.go(url)}", ""],
  ["ลิงก์รูปขึ้นเป็นรูปครบ", "src/lib/siteData.ts", "  return Object.keys(out).length ? out : null;", "  return null;"],
  ["กดรูปในข้อมูลดูเต็มจอ", DATA, "            counter\n", ""],
  ["รหัสกับชื่อนักแสดงในตาราง", TABLE, "<JavCode>{row.code}</JavCode>", '<span className="jcode-x">{row.code}</span>'],
  ["กดชื่อเว็บซ้ำ", DLG, "p.onSite(on ? null : s)", "p.onSite(s)"],
  ["บันทึกเฉพาะช่องที่เลือก", HOOK, "picks as Record<string, string>)", '{ ...picks, label: "FANZA" })'],
  ["บันทึกแล้วช่อง", HOOK, "await save({ ...m, actresses });", "void javApi.save({ ...m, actresses }), void save;"],
  ["ระหว่างดึง", DLG, 'busy ? "กำลังทำงานอยู่ รอสักครู่" : n === 0', "n === 0"],
  ["ดึงไม่สำเร็จ", HOOK, "title: `ดึง ${code} ไม่สำเร็จ`, detail: String(e)", "title: `ดึง ${code} ไม่สำเร็จ`"],
  ["ดึงใหม่สำเร็จ", HOOK, "await reloadSiteBook(code);", "void reloadSiteBook;"],
  ["จอ 2K", DLG, "width={1800}", "width={1200}"],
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
  console.log("ใช้: node scripts/check-jav-sites/red.mjs <โฟลเดอร์สำเนา> [คำในชื่อข้อ|อีกข้อ]");
  process.exit(1);
}
const root = process.cwd();
const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH ?? "0" };
const todo = BREAKS.filter((x) => only.split("|").some((w) => x[0].includes(w)));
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
    const [name, file, from, to, by = "check-jav-sites.mjs"] = job;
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
    const out = await run([join(root, "scripts", by)], { BASE: `http://127.0.0.1:${port}` });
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
