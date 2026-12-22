import { dirname } from "node:path"; import { fileURLToPath } from "node:url";
// รวมค่าจากซอร์สต้นทางของตัวเข้ารหัสแต่ละตัว → master.json (ชื่อ ชื่ออื่น ช่วง ค่าตั้งต้น ค่าย่อย คำอธิบายต้นฉบับไว้อ่านเท่านั้น)
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const T = dirname(fileURLToPath(import.meta.url)).replaceAll("\\", "/") + "/", SP = T + "cache/", R = (process.env.ENCODE_SRC ?? "D:/dev/encode-source/"); // ซอร์สที่แตกจาก vendor/encode-source
const base = (n) => R + n + "/" + readdirSync(R + n).find((x) => !x.startsWith(".")) + "/";
const rd = (p) => readFileSync(p, "utf8").replaceAll("\r\n", "\n");
const cstr = (t) => [...t.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join("").replaceAll("\\n", "\n").replaceAll('\\"', '"');
const M = {};

// x264 ข้อความช่วยเหลือ H0 H1 H2 ใน x264.c
{
  const s = rd(base("x264") + "x264.c"); const at = s.search(/static void help\([^;{]*\)\s*\{/); const body = s.slice(at, s.indexOf("\n}\n", at));
  let text = ""; for (const m of body.matchAll(/\bH([0-2])\(\s*((?:"(?:[^"\\]|\\.)*"\s*)+)/g)) text += cstr(m[2]);
  const out = []; let grp = "";
  for (const line of text.split("\n")) {
    const g = line.match(/^([A-Z][A-Za-z0-9 /-]+):\s*$/); if (g) { grp = g[1]; continue; }
    const m = line.match(/^\s{2,8}(?:-(\w), )?--([a-z0-9][\w-]*)( <[^>]+>| \[[^\]]+\])?\s*(.*)$/);
    if (m && line.search(/\S/) < 8) out.push({ name: m[2], short: m[1], arg: (m[3] || "").trim(), group: grp, doc: m[4] }); else if (out.length) out.at(-1).doc += "\n" + line.trim();
  }
  M.x264 = out;
}
// x265 คู่มือ cli.rst
{
  const s = rd(base("x265") + "doc/reST/cli.rst"); const out = []; let grp = "", prev = "";
  const L = s.split("\n");
  for (let i = 0; i < L.length; i++) {
    if (/^[=~-]{4,}$/.test(L[i]) && L[i - 1]?.trim()) grp = L[i - 1].trim();
    const m = L[i].match(/^\.\. option:: (.+)$/); if (!m) continue;
    const names = [...m[1].matchAll(/--([a-z0-9][\w-]*)/g)].map((x) => x[1]); let d = "", j = i + 1;
    while (j < L.length && !/^\.\. option::/.test(L[j]) && !/^[=~-]{4,}$/.test(L[j + 1] ?? "")) d += L[j++].trim() + "\n";
    if (names[0]) out.push({ name: names[0], alias: names.slice(1), arg: m[1].replace(/--[\w-]+/g, "").replace(/[,=\s]+/g, " ").trim(), group: grp, doc: d.trim() });
  }
  M.x265 = out;
}
// SVT-AV1 ตารางใน Parameters.md
{
  const s = rd(base("svt-av1") + "Docs/Parameters.md"); const out = []; let grp = "";
  for (const l of s.split("\n")) {
    const g = l.match(/^#+ (.+)/); if (g) grp = g[1];
    if (!/^\| \*\*/.test(l)) continue; const c = l.split(/(?<!\\)\|/).slice(1, -1).map((x) => x.trim());
    if (/Configuration file/.test(c[0])) continue; const n = [...c[1].matchAll(/--([\w-]+)/g)].map((x) => x[1]);
    out.push({ name: n[0] ?? c[1], alias: n.slice(1), cfg: c[0].replaceAll("*", ""), range: c[2], def: c[3], group: grp, doc: c[4] });
  }
  M["svt-av1"] = out;
}
// aom ตาราง ARG_DEF
{
  const s = rd(base("aom") + "av1/arg_defs.c"); const out = [];
  for (const m of s.matchAll(/ARG_DEF(_ENUM|_LIST)?\(\s*(NULL|"[^"]*"),\s*(NULL|"[^"]*"),\s*(-?\d+),\s*((?:"(?:[^"\\]|\\.)*"\s*)+)/g)) {
    const ln = m[3].replaceAll('"', ""), sh = m[2].replaceAll('"', ""); out.push({ name: ln !== "NULL" ? ln : sh, short: sh !== "NULL" ? sh : undefined, group: "", doc: cstr(m[5]) });
  }
  M.aom = out;
}
// rav1e ตัวเลือกบรรทัดคำสั่ง (common.rs) กับชื่อที่ ffmpeg ส่งได้ (capi.rs)
{
  const s = rd(base("rav1e") + "src/bin/common.rs"); const at = s.indexOf("pub struct CliOptions"); const body = s.slice(at, s.indexOf("\n}\n", at)); const out = [];
  for (const m of body.matchAll(/((?:\s*\/\/\/[^\n]*\n)+)((?:\s*#\[[\s\S]*?\]\n)*)\s*pub (\w+): ([^\n]+),/g)) {
    out.push({ name: m[3].replaceAll("_", "-"), arg: m[4], def: m[2].match(/default_value(?:_t)?\s*=\s*([^,)\n]+)/)?.[1], unstable: /feature = "unstable"/.test(m[2]) || undefined, group: m[2].match(/help_heading = "([^"]+)"/)?.[1] ?? "", doc: m[1].replace(/\s*\/\/\/ ?/g, " ").trim() });
  }
  const c = rd(base("rav1e") + "src/capi.rs"), a = c.indexOf("unsafe fn option_match"); const keys = [...c.slice(a < 0 ? 0 : a).matchAll(/^\s{4}"([a-z_]+)" =>/gm)].map((x) => x[1]);
  M.rav1e = out; M.rav1e_keys = [...new Set(keys)];
}
// vvenc ตารางใน VVEncAppCfg.h
{
  const s = rd(base("vvenc") + "source/Lib/apputils/VVEncAppCfg.h"); const out = []; let grp = "";
  for (const l of s.slice(s.search(/\n\s*\( *"help,h"/)).split("\n")) {
    const g = l.match(/setSubSection\("([^"]+)"\)/); if (g) grp = g[1];
    const m = l.match(/^\s*\( *"([^"]+)",\s*(.+)$/);
    if (m) out.push({ name: m[1].split(",")[0], alias: m[1].split(",").slice(1), group: grp, doc: cstr(m[2]) }); else if (out.length && /^\s*"/.test(l)) out.at(-1).doc += cstr(l);
  }
  const seen = new Map(); for (const o of out) { const k = o.name.toLowerCase(); if (!seen.has(k)) seen.set(k, o); }
  M.vvenc = [...seen.values()];
}
// NVEncC QSVEncC VCEEncC คู่มือ md พร้อมค่าย่อย
for (const [n, f] of [["nvenc", "NVEncC"], ["qsvenc", "QSVEncC"], ["vceenc", "VCEEncC"]]) {
  const s = rd(base(n) + f + "_Options.en.md").replaceAll("&lt;", "<").replaceAll("&gt;", ">"); const out = []; let grp = ""; const L = s.split("\n");
  for (let i = 0; i < L.length; i++) {
    const g = L[i].match(/^## (.+)/); if (g) { grp = g[1].trim(); }
    const h = L[i].match(/^#{2,4} (-.+)/); if (!h) continue; let d = [], j = i + 1; while (j < L.length && !/^#{1,4} /.test(L[j])) d.push(L[j++]);
    const names = [...h[1].matchAll(/--([a-z0-9][\w-]*(?:\(NVIDIA\))?)/g)].map((x) => x[1]); if (!names[0]) continue;
    const subs = [...d.join("\n").matchAll(/^\s*- ([a-z][\w-]*)=(<[^>]+>|\S+)\s*(.*(?:\n(?!\s*- |\s*$)\s+.*)*)/gm)].map((x) => ({ name: x[1], arg: x[2], doc: x[3].replace(/\s+/g, " ").trim() }));
    out.push({ name: names[0], alias: names.slice(1), arg: h[1].replace(/-+[\w-]+,? ?/g, "").trim(), group: grp, subs: subs.length ? subs : undefined, doc: d.join("\n").trim() });
  }
  const seen = new Map(); for (const o of out) { const p = seen.get(o.name); if (p) { p.doc += "\n" + o.doc; if (o.subs) p.subs = [...(p.subs ?? []), ...o.subs.filter((q) => !(p.subs ?? []).some((z) => z.name === q.name))]; } else seen.set(o.name, o); }
  M[n] = [...seen.values()];
}
for (const [k, v] of Object.entries(M)) console.log(k, v.length, Array.isArray(v[0]?.subs) || v.some?.((x) => x.subs) ? "ค่าย่อย " + v.reduce((a, x) => a + (x.subs?.length ?? 0), 0) : "", v.slice(0, 3).map((x) => x.name ?? x).join(","));
writeFileSync(SP + "master.json", JSON.stringify(M, null, 1));
