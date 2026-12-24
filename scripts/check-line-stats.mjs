// ตัวตรวจตัวนับบรรทัดโค้ด (BUGS ข้อ 160 · docs/PLAN-2026-11-27-นับบรรทัด.md)
// ใช้:  node scripts/check-line-stats.mjs          ตรวจกติกาการนับกับผลของตัวนับ
//       node scripts/check-line-stats.mjs --live   ตรวจการนับใหม่เองระหว่างเปิดโหมดพัฒนา (BUGS ข้อ 165) เปิด vite พอร์ต 1421 ของตัวเอง
//       node scripts/check-line-stats.mjs --ui     ตรวจแท็บบรรทัดโค้ดในหน้าตั้งค่าผ่านระบบจำลองหน้าโปรแกรมบนเว็บด้วย (ต้องมี Playwright)
// ไม่ต้องเปิดโปรแกรม ใช้ได้ทั้งคอม Windows และเครื่องคลาวด์
// พิสูจน์ว่าแดง ส่ง LINECOUNT_LIB=<ไฟล์กติกาที่แก้ให้ผิด> ตัวตรวจจะใช้ไฟล์นั้นแทน
import { execFileSync } from "child_process";
import { existsSync, readFileSync } from "fs";
import { dirname, join, resolve } from "path";
import { fileURLToPath, pathToFileURL } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIB = process.env.LINECOUNT_LIB ? pathToFileURL(resolve(process.env.LINECOUNT_LIB)).href : "./lib/line-count.mjs";
const { kinds, countFile, groupOf, GROUPS } = await import(LIB);
const { classOf } = await import("./lib/file-class.mjs");

let pass = 0;
const fails = [];
export const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fails.push(`${name}${info ? `  (${info})` : ""}`);
  console.log(`${ok ? "ผ่าน" : "ตก  "} ${name}${!ok && info ? `  ${info}` : ""}`);
};
const K = (text, lang) => kinds(text, lang).join("");

// ---------------------------------------------------------------- กติกาการนับ (0 โค้ด 1 คอมเมนต์ 2 ว่าง)
check(
  "js คอมเมนต์บรรทัด บล็อก บรรทัดว่าง โค้ดที่มีคอมเมนต์ต่อท้ายนับเป็นโค้ด",
  K("const a = 1;\n// c\n\n/* a\n b */\nconst h = 2; // tail\n", "js") === "012110",
  K("const a = 1;\n// c\n\n/* a\n b */\nconst h = 2; // tail\n", "js"),
);
check(
  "js สตริงที่มี /* ไม่ทำให้บรรทัดถัดไปเป็นคอมเมนต์",
  K('const g = "src/**/*.ts";\nconst x = 1;\n', "js") === "00" &&
    K('const g = "src/*";\nconst x = 1;\n', "js") === "00" &&
    K("const g = 'a/*';\nx;\n", "js") === "00",
); // ตัวอย่างหลังสองตัวมีแต่ตัวเปิด (ตัวแรกบังเอิญมีตัวปิดในสตริงเดียวกัน ตัวนับที่ไม่รู้จักสตริงก็รอด เจอตอนพิสูจน์แดง)
check("js ที่อยู่เว็บ https:// ในสตริงไม่ใช่คอมเมนต์", K('const u = "https://a.b";\n', "js") === "0");
check(
  "jsx คอมเมนต์ในวงเล็บปีกกาบรรทัดเดียวและหลายบรรทัด",
  K("{/* note */}\n  {/*\n  x\n  */}\n<div />\n", "js") === "11110",
  K("{/* note */}\n  {/*\n  x\n  */}\n<div />\n", "js"),
);
check("jsx ข้อความที่มีเครื่องหมาย ' ไม่ค้างเป็นสตริงข้ามบรรทัด", K("<p>Don't</p>\n// c\n", "js") === "01");
check(
  "js template หลายบรรทัด บรรทัดว่างกับ // ข้างในนับเป็นโค้ด",
  K("const t = `a\n\n// no\n`;\nx;\n", "js") === "00000",
  K("const t = `a\n\n// no\n`;\nx;\n", "js"),
);
check("js regex ที่มี / * กับเครื่องหมายคำพูด ไม่ทำให้นับผิด", K('const r = /\\/\\*/;\nconst q = /a"b/;\n// c\n', "js") === "001");
check("js ตัวหาร a / b / c ไม่ถือเป็น regex", K("const z = a / b / c;\n// c\n", "js") === "01");
check("rust /// กับ //! เป็นคอมเมนต์", K("/// doc\n//! mod\nfn a() {}\n", "rust") === "110");
check('rust สตริงดิบ r#"…"# ที่มี /* ไม่เปิดคอมเมนต์', K('let s = r#"/* not"#;\nlet y = 1;\n', "rust") === "00");
check(
  "rust ตัวอักษร '\"' กับอายุตัวแปร 'a ไม่ทำให้นับผิด",
  K("let c = '\"';\nlet l: &'a str = \"x\";\n// c\n", "rust") === "001",
);
check("rust สตริงข้ามบรรทัด บรรทัดว่างข้างในนับเป็นโค้ด", K('let s = "a\n\nb";\n// c\n', "rust") === "0001");
check("css คอมเมนต์ทั้งบรรทัด กฎที่มีคอมเมนต์ต่อท้ายนับเป็นโค้ด", K("/* a */\n.a { color: red; } /* t */\n\n", "css") === "102");
check("md ข้อความ บรรทัดว่าง คอมเมนต์ <!-- -->", K("# Title\n\ntext\n<!-- c -->\n<!--\nlong\n-->\n", "md") === "0201111");
check(
  "html คอมเมนต์ <!-- --> กับคอมเมนต์ js ในบล็อก script ข้อความที่มี ' ไม่ทำให้นับผิด",
  K("<!-- c -->\n<script>\n// js c\nlet a=1;\n</script>\n<p>it's</p>\n<!-- d -->\n", "html") === "1010001",
  K("<!-- c -->\n<script>\n// js c\nlet a=1;\n</script>\n<p>it's</p>\n<!-- d -->\n", "html"),
);
check("sh บรรทัด #! แรกเป็นโค้ด # เป็นคอมเมนต์", K("#!/bin/sh\n# c\necho x\n", "hash") === "010");
check("ps1 บล็อก <# #> กับ # ต่อท้ายโค้ด", K("<#\nblock\n#>\nWrite-Host x # t\n", "ps1") === "1110");
check("บรรทัดจบแบบ CRLF กับบรรทัดที่มีแต่เว้นวรรค", K("a\r\n   \r\nb\r\n", "js") === "020");
check("ขึ้นบรรทัดใหม่ท้ายไฟล์ไม่นับเป็นบรรทัดว่างเพิ่ม", K("a\n", "js") === "0" && K("a", "js") === "0");
{
  const r = countFile("src-tauri/src/x.rs", "fn a() {}\n\n#[cfg(test)]\nmod tests {\n    #[test]\n    fn t() {}\n}\n");
  check(
    "rust โมดูลเทสที่เขียนในไฟล์ไปอยู่กลุ่มเทส Rust",
    JSON.stringify(r) === JSON.stringify({ rust: [1, 0, 1], test: [5, 0, 0] }),
    JSON.stringify(r),
  );
  const r2 = countFile("src-tauri/src/y.rs", 'fn a() {}\n#[cfg(test)]\n#[path = "y_tests.rs"]\nmod tests;\n');
  check(
    "rust mod tests; ที่ชี้ไฟล์เทสแยก ยังนับเป็น Rust",
    JSON.stringify(r2) === JSON.stringify({ rust: [4, 0, 0] }),
    JSON.stringify(r2),
  );
}

// ---------------------------------------------------------------- กลุ่มของไฟล์
const WANT = {
  // BUGS ข้อ 229 สกิลกับบันทึกคำด่าไม่นับ
  ".claude/skills/working-with-gun/SCOLDING-LOG.md": null,
  ".claude/skills/web-craft/SKILL.md": null,
  ".claude/hooks/thai-guard.mjs": null,
  "src/pages/settings/SettingsPage.tsx": "ui",
  "src/lib/api/core.ts": "ui",
  "src/styles/app/base.css": "style",
  ".agents/skills/rust-review/SKILL.md": null,
  "src/lib/langs.ts": "ui",
  "src/lib/tips/files.json": "data",
  "src/lib/vidFrames.test.ts": "test",
  "src/pages/settings/lines/fmtStatus.json": null,
  "src-tauri/src/lib.rs": "rust",
  "src-tauri/build.rs": "rust",
  "src-tauri/src/app/latest_tests.rs": "test",
  "src-tauri/src/cover/link/tests.rs": "test",
  "scripts/check-ocr.mjs": "check",
  // ส่วนย่อยของตัวตรวจอยู่ในโฟลเดอร์ เคยนับไปอยู่กลุ่ม Other scripts 70,084 บรรทัด (BUGS ข้อ 1179)
  "scripts/check-link/part-1.mjs": "check",
  "scripts/check-skills.sh": "check",
  "scripts/check-line-stats-ui/step-1.mjs": "check",
  "scripts/lib/cdp-client/mouse.mjs": "tool",
  "scripts/web-shots.mjs": "tool",
  "scripts/fetch-tools.ps1": "gen",
  "scripts/run-av-all.sh": "tool",
  "scripts/nsis-extract.py": "trial",
  "vite.config.ts": "care",
  "dev.ps1": "care",
  "scripts/hooks/test-order-guard.mjs": "care",
  "scripts/lib/line-count.mjs": "care",
  "scripts/make-encode-fields/layout/x265.mjs": "gen",
  "scripts/lib/sfnt.mjs": "gen",
  "scripts/make-test-media/part-1.mjs": "media",
  "scripts/lib/sample-adult.mjs": "media",
  "scripts/lib/proto-sites.mjs": "trial",
  "docs/research/encode/tools/4-build.mjs": "trial",
  "docs/mockups/theme-live-app.html": "mock",
  "src/mockups/ocr/OcrMock.tsx": "mock",
  "CLAUDE.md": "doc",
  "docs/BUGS.md": "doc",
  "vendor/README.md": "doc",
  "src/generated/lineStats.json": null,
  "package.json": null,
  "docs/report-2026-11-09/a.png": null,
  "vendor/x.zip": null,
  "src/assets/thanks/ffmpeg.png": null,
  "node_modules/a/b.js": null,
};
const badG = Object.entries(WANT)
  .filter(([p, g]) => groupOf(p) !== g)
  .map(([p, g]) => `${p} ได้ ${groupOf(p)} ควรเป็น ${g}`);
check(`จัดกลุ่มไฟล์ถูก ${Object.keys(WANT).length} ตัวอย่าง`, !badG.length, badG.join(" | "));
check(
  "มี 13 กลุ่ม อยู่ในโปรแกรมสี่กลุ่ม เป็นตัวโปรแกรมจริงสามกลุ่ม ข้อความไม่นับเป็นโค้ด",
  GROUPS.length === 13 &&
    GROUPS.filter((g) => g.live)
      .map((g) => g.id)
      .join() === "ui,style,rust,data" &&
    GROUPS.filter((g) => g.live && g.code)
      .map((g) => g.id)
      .join() === "ui,style,rust",
);
// ชนิดของไฟล์ หน้าที่|นามสกุล|อยู่ในโปรแกรมไหม (BUGS ข้อ 1178)
const CLASS = {
  "src/App.tsx": "ui|tsx|1",
  "src/assets/thanks/ffmpeg.png": "appimg|png|1",
  "docs/report-2026-11-09/a.png": "shot|png|0",
  "src-tauri/tools/licenses/mpv.txt": "raw|txt|1",
  "docs/research/encode/x.tsv": "raw|tsv|0",
  "src-tauri/Cargo.toml": "conf|toml|0",
  ".gitignore": "conf|dot|0",
  ".prettierrc.json": "raw|json|0",
  justfile: "conf|none|0",
  "src/generated/lineStats.json": null,
  ".claude/settings.json": null,
};
const badC = Object.entries(CLASS)
  .filter(([p, c]) => classOf(p) !== c)
  .map(([p, c]) => `${p} ได้ ${classOf(p)} ควรเป็น ${c}`);
check(`จัดชนิดไฟล์ถูก ${Object.keys(CLASS).length} ตัวอย่าง ทั้งรูป ข้อมูล และไฟล์ตั้งค่า`, !badC.length, badC.join(" | "));

// ---------------------------------------------------------------- ผลของตัวนับ (ไม่ใช้เมื่อพิสูจน์แดงด้วยไฟล์กติกาที่ผิด)
if (!process.env.LINECOUNT_LIB) {
  execFileSync(
    "node",
    [process.env.LINESTATS_SCRIPT ? resolve(process.env.LINESTATS_SCRIPT) : join(ROOT, "scripts/line-stats.mjs")],
    { cwd: ROOT, stdio: "ignore" },
  ); // LINESTATS_SCRIPT ใช้พิสูจน์ว่าแดงกับตัวนับที่ผิด
  const d = JSON.parse(readFileSync(join(ROOT, "src/generated/lineStats.json"), "utf8").replace(/\r\n/g, "\n"));
  const git = (...a) =>
    execFileSync("git", ["-c", "core.quotepath=off", ...a], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 });
  const commits = git("rev-list", "--first-parent", "--count", "HEAD").trim();
  check("นับครบทุก commit ของสายหลัก", d.ok && String(d.points.length) === commits, `${d.points.length} กับ ${commits}`);
  // บรรทัดรวม (โค้ด คอมเมนต์ ว่าง) ของ HEAD เท่าจำนวนบรรทัดจริงของไฟล์ในแต่ละกลุ่ม นับแยกจากตัวนับ
  // อ่านเนื้อทุกไฟล์จาก git ครั้งเดียว เดิมเรียก git ทีละไฟล์ สี่พันไฟล์ใช้เวลาหลายนาที
  const blobs = new Map();
  {
    const list = git("ls-tree", "-r", "-z", "HEAD")
      .split("\0")
      .filter(Boolean)
      .map((l) => ({ hash: l.split("\t")[0].split(" ")[2], p: l.slice(l.indexOf("\t") + 1) }))
      .filter((x) => groupOf(x.p));
    const buf = execFileSync("git", ["cat-file", "--batch"], {
      cwd: ROOT,
      input: list.map((x) => x.hash).join("\n") + "\n",
      maxBuffer: 1 << 30,
    });
    let pos = 0;
    for (const x of list) {
      const nl = buf.indexOf(10, pos),
        n = Number(buf.subarray(pos, nl).toString().split(" ")[2]);
      blobs.set(x.p, buf.subarray(nl + 1, nl + 1 + n).toString("utf8"));
      pos = nl + n + 2;
    }
  }
  const head = d.points.at(-1).n,
    real = {};
  for (const p of git("ls-tree", "-r", "-z", "--name-only", "HEAD").split("\0").filter(Boolean)) {
    const g = groupOf(p);
    if (!g) continue;
    const t = blobs.get(p) ?? "";
    const n = t === "" ? 0 : t.replace(/\r\n?/g, "\n").replace(/\n$/, "").split("\n").length;
    const key = g === "rust" || g === "test" ? "rs" : g;
    real[key] = (real[key] ?? 0) + n;
  }
  const got = {};
  for (const [g, v] of Object.entries(head)) {
    const key = g === "rust" || g === "test" ? "rs" : g;
    got[key] = (got[key] ?? 0) + v[0] + v[1] + v[2];
  }
  const bad = Object.keys({ ...real, ...got })
    .filter((k) => real[k] !== got[k])
    .map((k) => `${k} ${got[k]} กับ ${real[k]}`);
  check("บรรทัดรวมของ HEAD ทุกกลุ่มเท่าบรรทัดจริงของไฟล์", !bad.length, bad.join(" | "));
  // Other scripts เคยเป็นก้อนเดียว แยกเป็นห้ากลุ่มตามหน้าที่ ทุกกลุ่มต้องมีไฟล์ และไม่มีกลุ่มไหนกลืนกลุ่มอื่น (BUGS ข้อ 1179)
  const kinds5 = ["tool", "care", "gen", "media", "trial"].map(
    (id) =>
      git("ls-files", "-z")
        .split("\0")
        .filter((p) => p && groupOf(p) === id).length,
  );
  check(
    "สคริปต์อื่นแยกครบห้ากลุ่ม กลุ่มใหญ่สุดไม่เกินครึ่งของทั้งหมด",
    kinds5.every((x) => x >= 10) && Math.max(...kinds5) * 2 <= kinds5.reduce((x, y) => x + y, 0),
    kinds5.join(" "),
  );
  // ---- หน้าไฟล์กับเวลา (BUGS ข้อ 1178 1179)
  const cur = [];
  for (const p of d.points) for (const [i, ...v] of p.f) cur[i] = v;
  const sumF = cur.reduce((a, v) => a.map((x, i) => x + (v?.[i] ?? 0)), [0, 0, 0]);
  const tree = git("ls-tree", "-r", "-l", "-z", "HEAD")
    .split("\0")
    .filter(Boolean)
    .map((l) => ({ size: Number(l.split("\t")[0].trim().split(/ +/)[3]), p: l.slice(l.indexOf("\t") + 1) }))
    .filter((x) => classOf(x.p));
  const wantF = [tree.length, tree.reduce((a, x) => a + x.size, 0)];
  check(
    "จำนวนไฟล์กับขนาดของ HEAD ตรงกับที่ git บอก บรรทัดรวมตรงกับหน้าบรรทัด",
    sumF[0] === wantF[0] &&
      sumF[1] === wantF[1] &&
      sumF[2] === Object.values(head).reduce((a, v) => a + v[0] + v[1] + v[2], 0),
    `${sumF} กับ ${wantF}`,
  );
  const thai = (ms) => new Date(ms + 7 * 3600_000).toISOString().slice(0, 16);
  const when = git("log", "--first-parent", "--reverse", "--format=%ct%x09%s", "HEAD").trim().split("\n");
  const badT = d.points.filter((p, i) => p.d !== thai(Number(when[i].split("\t")[0]) * 1000));
  check(
    "เวลาของทุก commit เป็นเวลาไทย รวม commit จากเครื่องคลาวด์",
    !badT.length,
    badT
      .slice(0, 3)
      .map((p) => p.h)
      .join(" "),
  );
  const cut = d.points.filter((p, i) => p.s !== when[i].slice(when[i].indexOf("\t") + 1));
  check("ข้อความ commit เก็บครบทั้งประโยค ไม่ตัดท้าย", !cut.length, `${cut.length} commit`);
  check(
    "แถวตอนนี้เป็นเวลาไทย ไม่เก่ากว่า commit ล่าสุด",
    d.now.d >= d.points.at(-1).d && Math.abs(Date.parse(d.now.d + "Z") - 7 * 3600_000 - Date.now()) < 300_000,
    d.now.d,
  );
  // หมุดรุ่นตรงกับ commit ที่ขึ้นต้นด้วย vX.Y ทุกตัว
  const vCommits = git("log", "--first-parent", "--format=%h %s", "HEAD")
    .split("\n")
    .filter((l) => /^\w+ v\d+\.\d+/.test(l))
    .map((l) => l.split(" ")[0].slice(0, 7));
  const marks = new Set(d.points.filter((p) => p.vm).map((p) => p.h));
  const miss = vCommits.filter((h) => !marks.has(h));
  check(`หมุดรุ่นครบทุก commit ที่ขยับรุ่น (${vCommits.length} รุ่นที่ชื่อขึ้นต้นด้วย v)`, !miss.length, miss.join(" "));
  check(
    "มีแถวงานในเครื่องตอนนี้ พร้อมเลขรุ่นจาก package.json",
    !!d.now?.n?.ui &&
      d.now.v === JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8").replace(/\r\n/g, "\n")).version,
  );
}

// ---------------------------------------------------------------- หน้าต่างไฟล์ที่จัดบรรทัดแล้ว
// เคยนับไฟล์ที่จบบรรทัดแบบ Windows ว่ายังไม่จัด Rust ขึ้น 571 จาก 580 ทั้งที่ครบ (BUGS ข้อ 1060) · เครื่องที่ไม่มี rustfmt ข้าม
const RUSTFMT = "D:/dev/cargo/bin/rustfmt.exe";
if (existsSync(RUSTFMT)) {
  const { rust } = JSON.parse(readFileSync(join(ROOT, "src/pages/settings/lines/fmtStatus.json"), "utf8"));
  const lying = rust
    .filter((r) => !r.at)
    .filter((r) => {
      const src = readFileSync(join(ROOT, "src-tauri/src", r.f), "utf8").replace(/\r\n/g, "\n");
      const out = execFileSync(RUSTFMT, ["--edition", "2024", "--emit", "stdout"], { input: src, windowsHide: true });
      return out.toString("utf8") === src;
    });
  check("ไฟล์ Rust ที่ขึ้นว่ายังไม่จัด ต้องยังไม่จัดจริง", rust.length > 0 && !lying.length, lying.map((r) => r.f).join(" "));
}

if (process.argv.includes("--live")) {
  const { liveChecks } = await import("./check-line-stats-live.mjs");
  await liveChecks(check);
}
if (process.argv.includes("--ui")) {
  const { uiChecks } = await import("./check-line-stats-ui.mjs");
  await uiChecks(check);
}
console.log(`\nผ่าน ${pass} จาก ${pass + fails.length}`);
if (fails.length) {
  console.log("ข้อที่ตก");
  for (const f of fails) console.log("  " + f);
  process.exit(1);
}
