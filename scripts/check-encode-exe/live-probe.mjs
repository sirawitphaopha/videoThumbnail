// รู้ว่าไฟล์ exe เป็นตัวเข้ารหัสไหน รุ่นอะไร มีค่าอะไรเพิ่ม ของเครื่องยนต์ตัวแทน (live-engine.mjs)
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { fieldsOf } from "../check-encode/adv-data.mjs";

const KNOWN = [
  ["x264", /^x264 (0\.\d+\.\S+(?: [0-9a-f]{7})?)( \[Mod by Patman\])?/m],
  ["x265", /HEVC encoder version (\S+)( \[Mod by Patman\])?/],
  ["svt-av1", /^SVT-AV1(-HDR)? v(\S+)/m],
  ["aom", /AV1 Encoder v(\S+)/],
  ["rav1e", /^rav1e (\S+)/m],
];
const NAME = { x264: "x264", x265: "x265", "svt-av1": "SVT-AV1", aom: "aomenc", rav1e: "rav1e" };
/** ข้อมูลของ exe ไม่ใช่ตัวที่ใช้ได้คืนเหตุผลในช่อง why */
export function recognize(path, wrong) {
  if (!existsSync(path)) return { why: "หาไฟล์ไม่เจอ" };
  const ask = (flag) => {
    const r = spawnSync(path, [flag], { encoding: "utf8", windowsHide: true, timeout: 20_000 });
    return `${r.stdout ?? ""}\n${r.stderr ?? ""}`;
  };
  const about = ask("--version") + ask("--help"),
    hit = KNOWN.map(([codec, p]) => [codec, p.exec(about)]).find(([, m]) => m);
  if (!hit) return { why: "ไฟล์นี้ไม่ใช่ตัวเข้ารหัสที่โปรแกรมใช้ได้" };
  const [codec, m] = hit,
    hdr = codec === "svt-av1" && !!m[1],
    mod = hdr || /Patman/.test(m[0]),
    help = mod ? ask("--fullhelp") + ask("--help") : "",
    OURS = {
      x264: ["aq-bias-strength"],
      x265: ["aq-bias-strength", "auto-aq", "intra-rd-refine"],
      "svt-av1": ["noise", "tx-bias", "kf-tf-strength"],
    },
    all = [...new Set([...help.matchAll(/--(?:\[no-\])?([a-z][\w-]+)/g)].map((x) => x[1]))].filter(
      (n) => !fieldsOf(codec).has(n),
    ),
    { size, mtimeMs } = statSync(path);
  return {
    codec,
    path,
    name: `${NAME[codec]}${hdr ? "-HDR" : mod ? " Mod by Patman" : ""}`,
    version: codec === "svt-av1" ? m[2] : m[1],
    mod,
    adds: !mod ? [] : wrong === "adds" ? all : OURS[codec],
    bytes: size,
    modified: mtimeMs,
    tried: String(Date.now()),
  };
}
