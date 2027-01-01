// ตัวตรวจของคำสั่งเทสตามระดับ scripts/test/ (BUGS ข้อ 852)
// รัน node scripts/check-test-levels.mjs · ตรวจตารางหน้ากับตัวตรวจ การเลือกหน้า การนับข้อ การรันซ้ำ · ไม่เปิดโปรแกรม ไม่รันตัวตรวจจริง
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inCommandHead, parse } from "./lib/clippy-count.mjs";
import { PRETTIER_FILES, allFiles } from "./lib/edited-files.mjs";
import { MAP, areasOf, checksOf, everyCheck, importers, pick } from "./test/pick.mjs";
import { judge, kindOf, runChecks, threeLines } from "./test/run.mjs";
import { choose, moduleOf } from "./test/rust-filter.mjs";

const results = [];
const check = (name, pass, detail = "") => {
  results.push(!!pass);
  console.log(`${pass ? "✅" : "❌"} ${name}${pass ? "" : ` · ${detail}`}`);
};
const same = (name, got, want) =>
  check(name, JSON.stringify(got) === JSON.stringify(want), `ได้ ${JSON.stringify(got)} ควรได้ ${JSON.stringify(want)}`);

// ตาราง map.json ครบ
const have = readdirSync("scripts")
  .filter((f) => /^check-.*\.mjs$/.test(f))
  .map((f) => f.slice(6, -4));
const groups = ["shared", "deepOnly", "built", "install", "tools", "elsewhere"].flatMap((k) => MAP[k].checks);
const listed = new Set([...MAP.areas.flatMap((a) => a.checks), ...groups]);
same(
  "ตัวตรวจทุกไฟล์มีที่อยู่ในตาราง",
  have.filter((n) => !listed.has(n)),
  [],
);
same(
  "ตารางไม่มีชื่อตัวตรวจที่ไม่มีไฟล์",
  [...listed].filter((n) => !have.includes(n)),
  [],
);
same(
  "ค่าที่ส่งให้ตัวตรวจ ชี้ตัวที่มีจริง",
  Object.keys(MAP.args).filter((n) => !have.includes(n)),
  [],
);
const code = allFiles(["src", "src-tauri/src"]);
same(
  "ไฟล์ของทุกหน้ามีเจ้าของ",
  code.filter((f) => f.startsWith("src/pages/") && !/\/dev\/|lines\/fmtStatus/.test(f) && !areasOf(f).length),
  [],
);
same(
  "นิพจน์ในตารางทุกตัวยังเจอไฟล์จริง",
  MAP.areas.flatMap((a) =>
    a.files.filter((r) => !allFiles(["src", "src-tauri"]).some((f) => new RegExp(`^${r}`).test(f))),
  ),
  [],
);

// เลือกหน้าจากไฟล์ที่แก้
const map = {
  areas: ["a", "b", "c", "d", "e", "f", "g"].map((id) => ({
    id,
    name: id,
    files: [`src/pages/${id}/`],
    checks: [`c-${id}`],
  })),
  shared: { checks: ["กลาง"] },
};
const src = {
  "src/App.tsx": 'import A from "./pages/a/A"; import T from "./components/Title";',
  "src/pages/a/A.tsx":
    'import { x } from "../../lib/x"; import B from "../b/Part"; import Btn from "../../components/Btn";',
  "src/pages/b/Part.tsx": 'import { y } from "../../lib/deep";',
  "src/lib/x.ts": 'import { y } from "./deep";',
  "src/lib/deep.ts": "",
  "src/components/Title.tsx": "",
  "src/components/Btn.tsx": "",
  "src/pages/a/A.test.ts": 'import { z } from "../c/C";',
  "src/pages/c/C.tsx": "",
};
for (const id of ["b", "c", "d", "e", "f", "g"])
  src[`src/pages/${id}/P.tsx`] = 'import Btn from "../../components/Btn";';
const by = importers(Object.keys(src), (f) => src[f]);
const ids = (f) => [...pick([f], { by, map }).areas.keys()].sort();
same("แก้ไฟล์ของหน้า ได้หน้านั้น", ids("src/pages/a/A.tsx"), ["a"]);
same("แก้ชิ้นของหน้าอื่นที่หน้านี้ยืมใช้ ได้ทั้งสองหน้า", ids("src/pages/b/Part.tsx"), ["a", "b"]);
same("แก้ของกลางที่ใช้ผ่านอีกไฟล์ ไล่ถึงหน้าที่ใช้", ids("src/lib/deep.ts"), ["a", "b"]);
same("ไฟล์เทสที่เรียกใช้ ไม่นับเป็นหน้าที่ใช้", ids("src/pages/c/C.tsx"), ["c"]);
same("ชิ้นที่เกือบทุกหน้าใช้ รันชุดกลาง ไม่ไล่ทั้งโปรแกรม", pick(["src/components/Btn.tsx"], { by, map }).checks, ["กลาง"]);
same("ชิ้นที่ไม่มีหน้าไหนใช้ตรง ๆ รันชุดกลาง", pick(["src/components/Title.tsx"], { by, map }).checks, ["กลาง"]);
same(
  "แก้เอกสารหรือสคริปต์ ไม่เลือกหน้าไหน",
  pick(["docs/a.md", "scripts/x.mjs", "src/pages/a/A.test.ts"], { by, map }).checks,
  [],
);
check("ของจริง แก้หน้ากราฟได้ตัวตรวจกราฟ", pick(["src/pages/graph/GraphPage.tsx"]).checks.includes("graph"));
check("ของจริง แก้ตัวอ่านซับภาพฝั่ง Rust ได้ตัวตรวจ OCR", pick(["src-tauri/src/ocr/ocrfix/line.rs"]).checks.includes("ocr"));
check("ของจริง แก้ตัวดูรูปเต็มจอ ได้มากกว่าหน้าคลังภาพหน้าเดียว", pick(["src/components/ImageViewer.tsx"]).areas.size > 1);

// เทสลึกครบทุกไฟล์ ยกเว้นพวกที่ตารางบอกว่าอยู่ที่อื่น
const every = new Set(everyCheck()),
  apart = new Set([...MAP.built.checks, ...MAP.install.checks, ...MAP.elsewhere.checks]);
same(
  "เทสลึกไม่ตกหล่นตัวตรวจไหน",
  have.filter((n) => !every.has(n) && !apart.has(n)),
  [],
);
same(
  "เลือกหน้าซ้ำกันไม่รันตัวตรวจซ้ำ",
  checksOf(["graph", "av"]).filter((x, i, a) => a.indexOf(x) !== i),
  [],
);

// นับข้อและตัดสิน
const j = (c, o, l) => judge(c, o, l);
check("ผ่านครบ", j(0, "✅ ก\nผ่าน 12 จาก 12 ข้อ").ok && j(0, "ผ่าน 12 จาก 12 ข้อ").pass === 12);
check("ตกหนึ่งข้อ แม้จบรหัสศูนย์", !j(0, "❌ ก\nผ่าน 11 จาก 12").ok && j(0, "ผ่าน 11 จาก 12").fail === 1);
check("รูปแบบ ผ่าน ตก", j(0, "ผ่าน 197 ตก 0").ok && !j(1, "ผ่าน 5 ตก 2").ok);
check("หยุดกลางทาง ไม่นับว่าผ่าน", !j(1, "✅ ก\n✅ ข").ok);
check("จบเงียบไม่ได้ตรวจอะไร ไม่นับว่าผ่าน", !j(0, "เปิดหน้าแล้ว").ok);
check("เกินเวลา ไม่นับว่าผ่าน", !j(0, "ผ่าน 3 จาก 3", true).ok);
same(
  "แยกพวกของตัวตรวจ",
  [kindOf('from "./lib/cdp-client.mjs"'), kindOf("playwright"), kindOf("readFileSync")],
  ["live", "sim", "read"],
);

const dir = mkdtempSync(join(tmpdir(), "check-levels-"));
try {
  const calls = [],
    resets = [];
  const run = async (name) => {
    calls.push(name);
    const ok = name !== "เสีย" && !(name === "ฟลุก" && calls.filter((x) => x === name).length === 1);
    return { name, seconds: 1, pass: ok ? 2 : 1, fail: ok ? 0 : 1, ok, why: ok ? "" : "มีข้อตก" };
  };
  const names = ["เสีย", "ฟลุก", "ดี"];
  const r = await runChecks(names, dir, {
    log: () => {},
    reset: async () => resets.push(1),
    run,
    kind: () => "live",
    keepTime: () => {},
  });
  same("ไฟล์ที่ตกรันซ้ำครั้งเดียว ไม่วน", calls, ["เสีย", "เสีย", "ฟลุก", "ฟลุก", "ดี"]);
  same(
    "ตกแล้วรันไฟล์ถัดไปต่อจนจบ",
    r.map((x) => x.ok),
    [false, true, true],
  );
  check("คืนค่าตั้งก่อนทุกครั้งที่รันบนโปรแกรมจริง", resets.length === calls.length);
  const s = JSON.parse(readFileSync(join(dir, "สรุป.json"), "utf8"));
  check(
    "ผลลงไฟล์ระหว่างทาง รอบหน้ารันเฉพาะที่ตกได้",
    s.results.length === 3 && s.left.length === 0 && existsSync(join(dir, "สรุป.json")),
  );
  same(
    "สามบรรทัดรายงาน",
    threeLines(r.slice(0, 2), names, { ดี: { items: 7 } }),
    "① ทั้งหมด 11 ข้อ (3 ไฟล์)\n② ทำไปแล้ว 4 ข้อ (2 ไฟล์) ผ่าน 3 ตก 1\n③ เหลือ 7 ข้อ (1 ไฟล์)",
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// เทส Rust ของไฟล์ที่แตะ
same(
  "ที่อยู่ไฟล์เป็นชื่อโมดูล",
  ["ocr/ocrfix/line.rs", "merge/mod.rs", "merge/tests.rs", "app/store_tests.rs", "lib.rs"].map((f) =>
    moduleOf(`src-tauri/src/${f}`),
  ),
  ["ocr::ocrfix::line", "merge", "merge", "app::store", null],
);
const tests = ["ocr::ocrfix::tests::a", "ocr::ocrfix::tests::b", "app::store::tests::c", "app::lock::tests::d"];
same("ไฟล์ย่อยไม่มีเทสของตัวเอง ใช้เทสของโฟลเดอร์แม่", choose(["src-tauri/src/ocr/ocrfix/line.rs"], tests), {
  none: [],
  filters: ["ocr::ocrfix::"],
  count: 2,
});
same("ไม่มีเทสเลย บอกชื่อไฟล์ ไม่รันทั้งระบบแทน", choose(["src-tauri/src/app/trash.rs"], tests), {
  none: ["src-tauri/src/app/trash.rs"],
  filters: [],
  count: 0,
});

// clippy ต้องเป็น 0 กับกฎ pedantic ที่เปิด (BUGS ข้อ 853 981)
const rs = [
  "#[tauri::command]",
  "#[allow(x)]",
  "pub async fn go(",
  "    app: AppHandle, name: String, idx: Vec<u8>,",
  ") {}",
  "",
  "/// ช่วย",
  "fn help(a: String) {}",
];
const msg = (line, rule = "needless_pass_by_value", level = "warning", type = "AppHandle") =>
  JSON.stringify({
    reason: "compiler-message",
    message: {
      level,
      message: "m",
      code: { code: `clippy::${rule}` },
      spans: [
        {
          is_primary: true,
          file_name: "src\\a.rs",
          line_start: line,
          column_start: 1 + rs[line - 1].indexOf(type),
          text: [{ text: rs[line - 1], highlight_start: 1 + rs[line - 1].indexOf(type) }],
        },
      ],
    },
  });
const p = parse([msg(4), msg(8), msg(8), msg(8, "map_unwrap_or"), msg(1, "unwrap_used", "error")].join("\n"), () => rs);
same("ข้ามเฉพาะค่าที่คำสั่งหน้าจอต้องรับ ฟังก์ชันช่วยยังนับ", [p.skipped, p.warnings.length, p.errors.length], [1, 2, 1]);
const clippySrc = readFileSync("scripts/check-clippy.mjs", "utf8");
same(
  "มีคำเตือน clippy จุดเดียวก็ไม่ผ่าน ไม่มีรายการฐานให้เทียบ",
  [
    /if \(warnings\.length\) \{[^}]*process\.exit\(1\)/s.test(clippySrc.replace(/\$\{[^}]*\}/g, "")),
    /baseline|--update|--edited/.test(clippySrc),
  ],
  [true, false],
);
const levelSrc = readFileSync("scripts/test/level.mjs", "utf8");
same("เทสไฟล์กับเทสคอมมิตใช้กฎ clippy ตัวเดียวกัน", levelSrc.match(/node\("scripts\/check-clippy\.mjs"[^)]*\)/g), [
  'node("scripts/check-clippy.mjs")',
  'node("scripts/check-clippy.mjs")',
]);
const own = parse(
  [msg(4, undefined, undefined, "String"), msg(4, undefined, undefined, "Vec<u8>")].join("\n"),
  () => rs,
);
same("คำสั่งหน้าจอที่รับข้อความหรือรายการทั้งก้อนโดยไม่จำเป็น ไม่ข้าม", [own.skipped, own.warnings.length], [0, 2]);
// ป้ายหลายบรรทัดหลัง rustfmt ระหว่าง #[tauri::command] กับ fn ยังนับเป็นหัวคำสั่ง (BUGS ข้อ 977.1)
const multi = [
  "#[tauri::command]",
  "#[allow(",
  "    clippy::unwrap_used,",
  '    reason = "ของเดิม"',
  ")]",
  "pub fn get_library(",
  "    lib: State<'_, Arc<LibraryStore>>,",
  ") {}",
];
same("ป้ายหลายบรรทัดไม่ตัดหัวคำสั่ง", [inCommandHead(multi, 7)], [true]);
same("ฟังก์ชันธรรมดาที่มีป้ายหลายบรรทัด ยังนับ", [inCommandHead(multi.slice(1), 6)], [false]);
const cargo = readFileSync("src-tauri/Cargo.toml", "utf8");
same(
  "กฎ pedantic ที่เคาะเปิดครบ",
  [
    "needless_pass_by_value",
    "map_unwrap_or",
    "redundant_closure_for_method_calls",
    "assigning_clones",
    "format_push_string",
    "explicit_iter_loop",
    "explicit_into_iter_loop",
  ].filter((r) => !new RegExp(`^${r} = "(warn|deny)"`, "m").test(cargo)),
  [],
);

// คำสั่ง just
const jf = readFileSync("justfile", "utf8");
for (const [name, level] of [
  ["test-file", "file"],
  ["test-page", "page"],
  ["test-commit", "commit"],
  ["test-release", "release"],
  ["test-deep", "deep"],
])
  check(
    `มีคำสั่ง just ${name}`,
    new RegExp(`^${name}\\b[^\\n]*:\\n[^\\n]*scripts/test/level\\.mjs ${level}\\b`, "m").test(jf),
  );
const planned = spawnSync(process.execPath, ["scripts/test/level.mjs", "deep", "--plan"], {
  encoding: "utf8",
  windowsHide: true,
}).stdout;
same(
  "เทสลึกรันครบทุกอย่างที่เคาะ",
  [
    "check-install",
    "oxlint",
    "knip",
    "jscpd",
    "typos",
    "ห้องสมุด",
    "cargo llvm-cov",
    "แกล้งโค้ดผิด",
    "ตัวตรวจทุกหน้า",
    "ตัวโปรแกรมที่สร้างจริง",
    ...MAP.built.checks,
  ].filter((w) => !planned.includes(w)),
  [],
);

const dry = (level, ...more) =>
  spawnSync(process.execPath, ["scripts/test/level.mjs", level, "--plan", ...more], {
    encoding: "utf8",
    windowsHide: true,
  }).stdout;
const INSTALL = ["สร้างตัวติดตั้ง", "check-install"];
same(
  "เทสรุ่นสร้างและเทสตัวติดตั้งต่อท้าย เทสคอมมิตไม่สร้าง (BUGS ข้อ 1512.1)",
  ["release", "commit"].map((l) => INSTALL.filter((w) => dry(l).includes(`จะรัน ${w}`))),
  [INSTALL, []],
);
same(
  "สั่งว่าไม่ต้องสร้างตัวติดตั้ง เทสรุ่นหยุดที่เทสโค้ด",
  INSTALL.filter((w) => dry("release", "--no-install").includes(`จะรัน ${w}`)),
  [],
);
const inFile = [
  "guard",
  "contract",
  "rustfmt",
  "clippy",
  "cargo test",
  "Prettier",
  "oxlint",
  "ตัวนับโค้ดหน้าจอ",
  "tsc",
  "Vitest",
];
// Prettier เคยดูแค่โค้ดหน้าจอ สคริปต์ที่แก้หลุดไป 4 ไฟล์ (BUGS ข้อ 1058)
check(
  "Prettier ครอบทั้งโค้ดหน้าจอและสคริปต์",
  ["src/*.ts", "src/*.tsx", "src/*.css", "scripts/*.mjs"].every((g) => PRETTIER_FILES.includes(g)) &&
    /editedFiles\(PRETTIER_FILES\)/.test(readFileSync("scripts/fmt-edited-ui.mjs", "utf8")),
);
check(
  "hook ก่อน commit เตือนไฟล์ที่ Prettier ยังไม่จัด",
  /^node scripts\/fmt-edited-ui\.mjs --staged$/m.test(readFileSync(".githooks/pre-commit", "utf8")),
);
same(
  "เทสคอมมิตครอบเทสไฟล์ทุกตัว",
  inFile.filter((w) => !dry("commit").includes(`จะรัน ${w}`)),
  [],
);
same(
  "เทสรุ่นครอบเทสคอมมิต บวกช่องโหว่ห้องสมุด",
  [...inFile, "cargo audit", "npm audit"].filter((w) => !dry("release").includes(w)),
  [],
);
same(
  "เทสลึกครอบเทสรุ่นทุกขั้น",
  [...inFile, "cargo audit", "npm audit"].filter((w) => !planned.includes(`จะรัน ${w}`)),
  [],
);
same(
  "ตัวตรวจหน้าจอทั้งชุดอยู่เทสลึกที่เดียว",
  ["commit", "release"].filter((l) => /ตัวตรวจหน้า|เทสหน้าจอ/.test(dry(l))),
  [],
);
const part = spawnSync(process.execPath, ["scripts/test/level.mjs", "deep", "code", "--plan"], {
  encoding: "utf8",
  windowsHide: true,
}).stdout;
check("สั่งเทสลึกบางส่วน ไม่พ่วงเทสคอมมิต", part.includes("knip") && !part.includes("cargo test"));

const ok = results.filter(Boolean).length;
console.log(`\nผ่าน ${ok} จาก ${results.length} ข้อ`);
process.exit(ok === results.length ? 0 : 1);
