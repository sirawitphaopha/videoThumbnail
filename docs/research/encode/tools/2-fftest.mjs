import { dirname } from "node:path"; import { fileURLToPath } from "node:url";
// ลบ cache/fftest.json ก่อนรันเมื่อเปลี่ยนรุ่น ffmpeg ไม่งั้นข้ามค่าที่เคยลองแล้ว
// ป้อนทีละค่าให้ ffmpeg ที่แนบ ภาพทดสอบ 3 เฟรม ไม่เขียนไฟล์ผลลัพธ์ → fftest.json
import { spawn } from "node:child_process"; import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const T = dirname(fileURLToPath(import.meta.url)).replaceAll("\\", "/") + "/", SP = T + "cache/", W = SP + "ffwork"; mkdirSync(W, { recursive: true });
const FF = T + "../../../../src-tauri/tools/ffmpeg.exe"; const M = JSON.parse(readFileSync(SP + "master.json", "utf8"));
const E = { x264: ["libx264", "x264-params"], x265: ["libx265", "x265-params"], "svt-av1": ["libsvtav1", "svtav1-params"], aom: ["libaom-av1", "aom-params"], vvenc: ["libvvenc", "vvenc-params"] };
const run = async (enc, key, kv) => { for (let t = 0; t < 8; t++) { try { return await run1(enc, key, kv); } catch { await new Promise((r) => setTimeout(r, 1500)); } } return { c: 0, o: 'spawnfail out of range' }; };
const run1 = (enc, key, kv) => new Promise((ok, no) => {
  const p = spawn(FF, ["-hide_banner", "-nostdin", "-loglevel", "warning", "-f", "lavfi", "-i", "color=gray:s=128x128:r=24", "-frames:v", "3", "-pix_fmt", "yuv420p10le", "-c:v", enc, ...(enc === "libaom-av1" ? ["-cpu-used", "8"] : enc === "libsvtav1" ? ["-preset", "10"] : enc === "libvvenc" ? ["-preset", "faster"] : []), "-" + key, kv, "-f", "null", "-"], { cwd: W, windowsHide: true });
  p.on("error", no); let o = ""; p.stderr.on("data", (d) => { if (o.length < 9000) o += d; }); const t = setTimeout(() => p.kill(), 25000);
  p.on("close", (c) => { clearTimeout(t); ok({ c, o }); });
});
const UNK = (n, k, o) => n === "x264" ? new RegExp(`Error parsing option '${k} =`).test(o) : n === "x265" ? /Unknown option/.test(o) : n === "aom" ? /Cannot find aom option/.test(o) : n === "vvenc" ? /Unknown vvenc option/.test(o) : /Error parsing option|failed to parse|[Uu]nrecogni|not (?:a )?valid|invalid (?:parameter|option)/.test(o);
const BAD = (o, c) => c !== 0 || /Invalid value|Invalid vvenc value|out of range|Error parsing/.test(o);
const cands = (x) => { const e = [...(x.doc ?? "").matchAll(/^\s*-?\s*([a-z0-9][\w.-]*)(?::| - |,)/gm)].map((m) => m[1]).slice(0, 4); return [...new Set(["1", "0", "2", "1,1", "auto", "true", "64", "16", "undef", ...e, "1:1", "main", "none"])]; };
const jobs = []; for (const n of Object.keys(E)) for (const x of M[n]) for (const k of n === "vvenc" ? [x.name] : [x.name]) if (/^[A-Za-z0-9][\w-]*$/.test(k) && !["help", "fullhelp", "longhelp", "version"].includes(k)) jobs.push([n, k, x]);
let out = {}; try { out = JSON.parse(readFileSync(SP + "fftest.json", "utf8")); } catch {} let i = 0, done = 0;
const work = async () => { while (i < jobs.length) { const [n, k, x] = jobs[i++]; if (out[n]?.[k]) { done++; continue; } const [enc, key] = E[n]; let res = { s: "badvalue" };
  for (const v of cands(x)) { const { c, o } = await run(enc, key, `${k}=${v}`); const m = o.split("\n").filter((l) => !/Too few rows|height < 720p|Neither bitrate|Svt\[info\]/.test(l) && l.trim()).slice(0, 2).join(" | ").replace(/@ [0-9a-f]+/g, "").slice(0, 220);
    if (n !== "x264" && UNK(n, k, o)) { res = { s: "unknown", m }; if (n !== "svt-av1") break; continue; }
    if (!BAD(o, c)) { res = { s: "ok", v, m: m || undefined }; break; } res = { s: res.s === "unknown" ? "unknown" : "badvalue", v, m }; if (c === null) { res.s = "timeout"; break; } }
  (out[n] ??= {})[k] = res; if (++done % 50 === 0) { writeFileSync(SP + "fftest.json", JSON.stringify(out, null, 1)); console.log(done, "/", jobs.length); } } };
await Promise.all(Array.from({ length: 4 }, work));
writeFileSync(SP + "fftest.json", JSON.stringify(out, null, 1));
for (const [n, r] of Object.entries(out)) { const g = {}; for (const [k, v] of Object.entries(r)) (g[v.s] ??= []).push(k); console.log("##", n, Object.entries(g).map(([a, b]) => a + " " + b.length).join(" · ")); for (const s of ["unknown", "badvalue", "timeout"]) if (g[s]) console.log("  ", s, g[s].join(" ")); }
