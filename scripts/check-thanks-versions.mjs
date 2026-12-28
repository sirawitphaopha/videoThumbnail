#!/usr/bin/env node
// เลขรุ่นในหน้าขอบคุณ ชุดเทคโนโลยี และ README ตรงกับของที่ใช้จริงไหม (BUGS ข้อ 725.1)
// เคยอัปเดต Vite แล้วหน้าขอบคุณยังเขียนรุ่นเก่า · อ่านจาก package-lock.json Cargo.lock และ rustc ไม่เปิดโปรแกรม ไม่ออกเน็ต
// ใช้: node scripts/check-thanks-versions.mjs · อยู่ใน just deps แล้ว
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."),
  read = (f) => readFileSync(join(root, f), "utf8");
const npm = JSON.parse(read("package-lock.json")).packages,
  cargo = read("src-tauri/Cargo.lock").replace(/\r/g, "");
const ofNpm = (n) => npm[`node_modules/${n}`]?.version,
  ofCrate = (n) => cargo.match(new RegExp(`name = "${n}"\nversion = "([^"]+)"`))?.[1];
/** Rust อยู่ไดรฟ์ D ยังไม่อยู่ในที่อยู่ค้นหาของทุกเชลล์ (dev.ps1) · เครื่องที่ไม่มี Rust ข้าม */
function ofRust() {
  for (const exe of ["D:/dev/cargo/bin/rustc.exe", "rustc"]) {
    if (exe.includes("/") && !existsSync(exe)) continue;
    try {
      return execFileSync(exe, ["--version"], {
        encoding: "utf8",
        env: { RUSTUP_HOME: "D:/dev/rustup", CARGO_HOME: "D:/dev/cargo", ...process.env },
      }).split(" ")[1];
    } catch {
      /* ลองตัวถัดไป */
    }
  }
  return undefined;
}

/** คำสั่งที่ลงด้วย cargo install เครื่องที่ไม่มีข้าม */
const crates = ["D:/dev/cargo/.crates.toml"]
  .filter(existsSync)
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");
const ofTool = (n) => crates.match(new RegExp(`"${n} ([\\d.]+) `))?.[1];
/** ชื่อบนการ์ด กับรุ่นที่ใช้จริง */
const real = {
  Vite: ofNpm("vite"),
  React: ofNpm("react"),
  TypeScript: ofNpm("typescript"),
  Lucide: ofNpm("lucide-react"),
  "Chart.js": ofNpm("chart.js"),
  "three.js": ofNpm("three"),
  Tauri: ofCrate("tauri"),
  "image (Rust)": ofCrate("image"),
  kham: ofCrate("kham-core"),
  nlpo3: ofCrate("nlpo3"),
  Rust: ofRust(),
  Prettier: ofNpm("prettier"),
  oxlint: ofNpm("oxlint"),
  Playwright: ofNpm("playwright"),
  "fast-check": ofNpm("fast-check"),
  knip: ofNpm("knip"),
  jscpd: ofNpm("jscpd"),
  Vitest: ofNpm("vitest"),
  proptest: ofCrate("proptest"),
  just: ofTool("just"),
  typos: ofTool("typos-cli"),
  ...Object.fromEntries(
    ["nextest", "llvm-cov", "mutants", "audit", "deny", "machete"].map((n) => [`cargo-${n}`, ofTool(`cargo-${n}`)]),
  ),
};
const cards = read("src/pages/settings/thanks/build.tsx"),
  stack = cards.slice(cards.indexOf("TECH_STACK")),
  readme = read("README.md");
const quality = read("src/pages/settings/thanks/quality.tsx");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let pass = 0;
const bad = [];
const check = (where, name, shown) => {
  if (shown === undefined) return;
  if (shown === real[name]) pass++;
  else bad.push(`${where} เขียน ${name} ${shown} ใช้จริง ${real[name]}`);
};
for (const name of Object.keys(real)) {
  if (!real[name]) {
    console.log(`⏭️ ${name} อ่านรุ่นที่ใช้จริงไม่ได้ ข้าม`);
    continue;
  }
  const card = (cards + quality).match(new RegExp(`name: "${esc(name)}",\\s*ver: "([^"]+)"`))?.[1];
  if (card) check("หน้าขอบคุณ", name, card);
  else bad.push(`หน้าขอบคุณไม่มีการ์ด ${name}`);
  check("ชุดเทคโนโลยี", name, stack.match(new RegExp(`\\b${esc(name)} (\\d+\\.\\d+\\.\\d+)`))?.[1]);
  check("README", name, readme.match(new RegExp(`^\\| ${esc(name)} \\| (\\d[^ |]*)`, "m"))?.[1]);
}
// ---- ทุกการ์ดที่มีเลขรุ่น ตรงกับ README และแถวล่าสุดของประวัติรุ่นในหน้าขอบคุณ (BUGS ข้อ 728.2) เคยอัปเดต Monkey's Audio แล้ว README ค้างรุ่นเก่า
const dir = "src/pages/settings/",
  all = [
    ...(read(`${dir}thanks/tools.tsx`) + read(`${dir}thanks/toolsAi.tsx`) + cards + quality).matchAll(
      /name: "([^"]+)",\s*ver: "([^"]+)"/g,
    ),
  ].map((m) => [m[1], m[2]]);
/** ชื่อบนการ์ดที่รวมหลายตัว หรือเรียกต่างจากประวัติ */
const inHistory = {
  FLAC: ["flac"],
  "LAME กับ libmpg123": ["lame"],
  "opus-tools": ["opusenc"],
  WavPack: ["wavpack"],
  "qaac กับ refalac": ["qaac", "refalac"],
  "libheif กับ libde265": ["libheif", "libde265"],
  "aom, dav1d, libsharpyuv": ["aom", "dav1d", "libsharpyuv"],
};
const parts = (s) =>
  s
    .split(/ ?[,·] ?/)
    .filter((x) => !x.startsWith("ชุด"))
    .join(", ");
const days = [
  ...(read(`${dir}encHistoryData.ts`) + read(`${dir}thanks/versions.ts`)).matchAll(
    /iso: "([\d-]+)"|tool: "([^"]+)"(?:, from: "([^"]+)")?, to: "([^"]+)"/g,
  ),
];
const hist = [];
let iso = "";
for (const [, d, tool, from, to] of days)
  if (d) iso = d;
  else hist.push({ iso, tool, from, to });
hist.sort((a, b) => b.iso.localeCompare(a.iso));
const ok = (good, msg) => {
  if (good) pass++;
  else bad.push(msg);
};
for (const [name, ver] of all) {
  const shown = readme.match(new RegExp(`^\\| ${esc(name).replaceAll(", ", "[, ·]+")} \\| (\\d[^|]*) \\|`, "m"))?.[1];
  ok(shown && parts(shown) === parts(ver), `README เขียน ${name} ${shown ?? "ไม่มี"} การ์ดเขียน ${ver}`);
  for (const tool of inHistory[name] ?? [name]) {
    const last = hist.find((h) => h.tool === tool);
    ok(last && ver.split(", ").includes(last.to), `ประวัติรุ่นล่าสุดของ ${tool} ${last?.to ?? "ไม่มี"} การ์ดเขียน ${ver}`);
  }
}
// รุ่นเดิมของแถวหนึ่ง คือรุ่นใหม่ของแถวก่อนหน้า
for (const h of hist.filter((x) => x.from)) {
  const prev = hist.find((x) => x.tool === h.tool && x.iso < h.iso);
  ok(prev?.to === h.from, `ประวัติ ${h.tool} ${h.iso} เขียนรุ่นเดิม ${h.from} แถวก่อนหน้าเป็น ${prev?.to ?? "ไม่มี"}`);
}
// ---- ไฟล์ที่ fetch-tools.ps1 แตกมาแนบ เป็นรุ่นเดียวกับที่การ์ดเขียน (BUGS ข้อ 729.2) ชื่อไฟล์ที่ไม่มีเลขรุ่นอ่านจากคอมเมนต์ข้างบนบรรทัดนั้น
const fetchTools = read("scripts/fetch-tools.ps1").replace(/\r/g, ""),
  shown = Object.fromEntries(all);
const packed = Object.fromEntries(
  [...fetchTools.matchAll(/^((?:#.*\n)*)\$\w+\s*=\s*@\{ path = 'vendor\\([\w-]+)\\([^']+)'/gm)].map((m) => [
    m[2],
    { file: m[3], note: m[1] },
  ]),
);
const CARD = {
  mkvtoolnix: "MKVToolNix",
  ffmpeg: "FFmpeg",
  nnedi3: "nnedi3",
  mediainfo: "MediaInfo",
  flac: "FLAC",
  "opus-tools": "opus-tools",
  lame: "LAME กับ libmpg123",
  wavpack: "WavPack",
  "monkeys-audio": "Monkey's Audio",
  qaac: "qaac กับ refalac",
  mpv: "mpv (libmpv)",
  tak: "TAK",
  super: "SUPer",
  seconv: "Subtitle Edit",
  bdsup2sub: "BDSup2Sub++",
  gifski: "gifski",
};
/** ตัดนามสกุล · 1361 ในชื่อไฟล์ของ Monkey's Audio คือ 13.61 */
const inName = (dir, f) =>
  (dir === "monkeys-audio" ? f.replace(/_(\d\d)(\d\d)_/, "_$1.$2_") : f).replace(/\.(7z|zip|exe|tar\.xz)$/, "");
for (const [dir, p] of Object.entries(packed)) {
  const card = CARD[dir],
    ver = shown[card];
  if (!card) {
    ok(false, `fetch-tools.ps1 มี vendor/${dir} แต่ตัวเช็กไม่รู้ว่าเป็นการ์ดไหน เติมใน CARD`);
    continue;
  }
  const named = /\d+\.\d/.test(inName(dir, p.file)),
    text = named ? inName(dir, p.file) : (p.note.match(/รุ่น [\d.]+\d/)?.[0] ?? ""),
    has = (v) => new RegExp(`(?<![\\d.])v?${esc(v)}(?![\\d]|\\.\\d)`).test(text);
  // ชุดของ mpv ตั้งชื่อตามวันที่ รุ่นอยู่ใน README บรรทัดเดียวกัน
  if (dir === "mpv") {
    const day = p.file.match(/\d{8}/)?.[0];
    ok(readme.includes(`${ver} · ชุด ${day}`), `mpv ที่แตกเป็นชุด ${day} README ต้องเขียน ${ver} · ชุด ${day}`);
    continue;
  }
  ok(
    ver.split(", ").every((v) => has(v.replace(/^libopus /, ""))),
    `${card} การ์ดเขียน ${ver} แต่ไฟล์ที่แตกคือ ${p.file}`,
  );
}
for (const dir of Object.keys(CARD)) ok(packed[dir], `การ์ด ${CARD[dir]} มี แต่ fetch-tools.ps1 ไม่ได้แตก vendor/${dir}`);
// ---- เลขรุ่นของโปรแกรมเองตรงกันห้าที่ (BUGS ข้อ 729.1 ข้อ 11 ของรายงาน) ขยับรุ่นแล้วลืมที่ใดที่หนึ่ง ตัวติดตั้งจะได้ชื่อกับเลขคนละรุ่น
const own = JSON.parse(read("package.json")).version,
  lock = JSON.parse(read("package-lock.json"));
const places = {
  "package-lock.json": lock.version,
  "package-lock.json packages": lock.packages[""].version,
  "tauri.conf.json": JSON.parse(read("src-tauri/tauri.conf.json")).version,
  "Cargo.toml": read("src-tauri/Cargo.toml").match(/^version = "([^"]+)"/m)?.[1],
  "Cargo.lock": ofCrate("medikammer"),
};
for (const [where, v] of Object.entries(places))
  ok(v === own, `เลขรุ่นโปรแกรมใน ${where} ${v} แต่ package.json เป็น ${own}`);
// ลิงก์บนการ์ดกดได้ก็ต่อเมื่ออยู่ในรายชื่อฝั่ง Rust ไม่มีแล้วกดเงียบ (BUGS ข้อ 1328)
const allowed = read("src-tauri/src/app/thank_links.rs");
for (const name of readdirSync(join(root, "src/pages/settings/thanks")).filter((n) => n.endsWith(".tsx")))
  for (const [, urls] of read(`src/pages/settings/thanks/${name}`).matchAll(/^\s*url: "([^"]+)"/gm))
    for (const u of urls.split(", "))
      ok(allowed.includes(`"${u}"`), `การ์ดใน ${name} มีลิงก์ ${u} แต่กดไม่ได้ เติมใน thank_links.rs`);
for (const b of bad) console.log(`❌ ${b}`);
console.log(`ผ่าน ${pass} ตก ${bad.length}`);
process.exit(bad.length ? 1 : 0);
