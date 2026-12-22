// ลองตัวเลือกการ์ดจอของ ffmpeg ที่แนบกับการ์ดในเครื่องนี้ (NVIDIA กับ AMD) ภาพทดสอบ 5 เฟรม ไม่เขียนไฟล์ → cache/ffgpu.json
import { spawnSync } from "node:child_process"; import { writeFileSync } from "node:fs"; import { dirname } from "node:path"; import { fileURLToPath } from "node:url";
const T = dirname(fileURLToPath(import.meta.url)).replaceAll("\\", "/") + "/", FF = T + "../../../../src-tauri/tools/ffmpeg.exe";
const help = (e) => spawnSync(FF, ["-hide_banner", "-h", "encoder=" + e], { encoding: "utf8", windowsHide: true }).stdout;
const run = (e, pf, a) => { const p = spawnSync(FF, ["-hide_banner", "-nostdin", "-loglevel", "warning", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=24", "-frames:v", "5", "-pix_fmt", pf, "-c:v", e, ...a, "-f", "null", "-"], { encoding: "utf8", windowsHide: true, timeout: 25000 }); return { rc: p.status, m: (p.stderr ?? "").split("\n").filter((l) => l.trim()).slice(0, 2).join(" | ").replace(/@ [0-9a-f]+/g, "").slice(0, 170) }; };
const out = {};
for (const [e, pf] of [["hevc_nvenc", "p010le"], ["h264_nvenc", "yuv420p"], ["hevc_amf", "nv12"], ["h264_amf", "nv12"]]) {
  out[e] = {}; const L = help(e).split(/\r?\n/);
  for (let i = 0; i < L.length; i++) {
    const m = L[i].match(/^  -([\w-]+)\s+<(\w+)>\s+E\S*\s+(.*)$/); if (!m) continue; let v = m[2] === "boolean" ? "1" : null;
    if (!v) { const en = []; for (let j = i + 1; /^     \S/.test(L[j] ?? ""); j++) en.push(L[j].trim().split(/\s+/)[0]); v = en.length ? en[Math.min(1, en.length - 1)] : null; }
    if (!v) { const r = m[3].match(/from (-?\d+) to (\S+?)\)/); v = r ? String(Math.max(+r[1], 1)) : "1"; } if (m[1] === "gpu" || m[1] === "surfaces") v = m[1] === "gpu" ? "any" : "8";
    const r = run(e, pf, ["-" + m[1], v]); out[e][m[1]] = { v, ok: r.rc === 0, m: r.m || undefined };
  }
  const a = Object.entries(out[e]); console.log(e, "ลอง", a.length, "ผ่าน", a.filter(([, x]) => x.ok).length, "| ไม่ผ่าน", a.filter(([, x]) => !x.ok).map(([k, x]) => k + "=" + x.v + " (" + (x.m ?? "").slice(0, 95) + ")").join(" ; "));
}
writeFileSync(T + "cache/ffgpu.json", JSON.stringify(out, null, 1));
