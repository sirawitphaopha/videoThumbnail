#!/usr/bin/env node
// ถามรุ่นล่าสุดของเครื่องมือที่แนบมากับของที่ใช้สร้างโปรแกรม จากที่ทางการของแต่ละตัว (BUGS ข้อ 729.2) อ่านอย่างเดียว ไม่โหลดไม่อัปเดต
// ออกเน็ต จึงรันเมื่อพี่กันสั่งเท่านั้น · node scripts/new-versions.mjs หรือ just new-versions · รุ่นที่ใช้อยู่อ่านจากการ์ดหน้าขอบคุณ
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./lib/edited-files.mjs";

const card = (f) => readFileSync(join(ROOT, `src/pages/settings/thanks/${f}.tsx`), "utf8");
const using = Object.fromEntries(
  [...(card("tools") + card("build") + card("quality")).matchAll(/name: "([^"]+)",\s*ver: "([^"]+)"/g)].map((m) => [
    m[1],
    m[2],
  ]),
);

const get = async (url) => {
  const r = await fetch(url, {
    headers: {
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
      accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.9",
    },
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok)
    throw new Error(
      r.status === 403 && url.includes("api.github.com")
        ? "GitHub ให้ถามชั่วโมงละ 60 ครั้ง รอแล้วลองใหม่"
        : `เว็บตอบ ${r.status}`,
    );
  return r.text();
};
const ver = (s) => s?.match(/\d+(?:\.\d+)+/)?.[0];
const key = (v) => v.split(".").map(Number);
const cmp = (a, b) => {
  const x = key(a),
    y = key(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++)
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};
const top = (all) => all.filter(Boolean).sort(cmp).pop();
/** รุ่นที่หน้า GitHub ติดป้ายว่าล่าสุด */
const github = (repo) => async () =>
  ver(JSON.parse(await get(`https://api.github.com/repos/${repo}/releases/latest`)).tag_name);
const npm = (name) => async () => JSON.parse(await get(`https://registry.npmjs.org/${name}/latest`)).version;
const crate = (name) => async () =>
  JSON.parse(await get(`https://crates.io/api/v1/crates/${name}`)).crate.max_stable_version;
const page = (url, re) => async () => top([...(await get(url)).matchAll(re)].map((m) => m[1]));

/** ชื่อบนการ์ด กับวิธีถาม · ตัวที่ผู้ทำไม่ออกรุ่นใหม่แล้วหรือต้องใช้รุ่นตามที่แนบ ไม่อยู่ในนี้ */
const ASK = {
  FFmpeg: async () => ver(await get("https://www.gyan.dev/ffmpeg/builds/release-version")),
  MKVToolNix: page("https://mkvtoolnix.download/latest-release.xml", /<version>([\d.]+)/g),
  MediaInfo: page("https://mediaarea.net/download/binary/mediainfo/", /href="([\d.]+)\//g),
  FLAC: github("xiph/flac"),
  WavPack: github("dbry/WavPack"),
  "qaac กับ refalac": github("nu774/qaac"),
  "Monkey's Audio": page("https://www.monkeysaudio.com/download.html", /Monkey's Audio (\d+\.\d+)/g),
  "LAME กับ libmpg123": page("https://www.rarewares.org/files/mp3/", /lame-([\d.]+)-x64\.zip/g),
  TAK: page("http://www.thbeck.de/Tak/Tak.html", /TAK_([\d.]+)\.zip/g),
  "mpv (libmpv)": github("mpv-player/mpv"),
  SUPer: github("cubicibo/SUPer"),
  "Subtitle Edit": github("SubtitleEdit/subtitleedit"),
  "BDSup2Sub++": github("TheGreatMcPain/BDSup2SubPlusPlus"),
  "ONNX Runtime": github("microsoft/onnxruntime"),
  Rust: github("rust-lang/rust"),
  Tauri: crate("tauri"),
  "image (Rust)": crate("image"),
  kham: crate("kham-core"),
  nlpo3: crate("nlpo3"),
  proptest: crate("proptest"),
  just: crate("just"),
  typos: crate("typos-cli"),
  ...Object.fromEntries(
    ["nextest", "llvm-cov", "mutants", "audit", "deny", "machete"].map((n) => [`cargo-${n}`, crate(`cargo-${n}`)]),
  ),
  ...Object.fromEntries(
    Object.entries({
      TypeScript: "typescript",
      Vite: "vite",
      React: "react",
      Lucide: "lucide-react",
      Prettier: "prettier",
      oxlint: "oxlint",
      Playwright: "playwright",
      "fast-check": "fast-check",
      knip: "knip",
      jscpd: "jscpd",
      Vitest: "vitest",
    }).map(([k, n]) => [k, npm(n)]),
  ),
};
const rows = await Promise.all(
  Object.entries(ASK)
    .filter(([name]) => using[name])
    .map(async ([name, ask]) => {
      const now = ver(using[name].split(", ")[0]);
      try {
        const v = await ask();
        return { name, now, v, state: !v ? "อ่านรุ่นไม่เจอ" : cmp(v, now) > 0 ? "ใหม่" : "ล่าสุด" };
      } catch (e) {
        return { name, now, state: e.message ?? String(e) };
      }
    }),
);
const fresh = rows.filter((r) => r.state === "ใหม่"),
  lost = rows.filter((r) => !["ใหม่", "ล่าสุด"].includes(r.state));
for (const r of fresh) console.log(`🆕 ${r.name} ${r.now} → ${r.v}`);
for (const r of lost) console.log(`⚠️ ${r.name} ถามไม่ได้ ${r.state}`);
console.log(
  `ถาม ${rows.length} ตัว รุ่นล่าสุดแล้ว ${rows.length - fresh.length - lost.length} มีรุ่นใหม่ ${fresh.length} ถามไม่ได้ ${lost.length}`,
);
const not = Object.keys(using).filter((n) => !ASK[n]);
if (not.length) console.log(`ไม่ได้ถาม ดูเอง ${not.join(" · ")}`);
