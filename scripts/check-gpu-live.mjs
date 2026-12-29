// ตัวตรวจในโปรแกรมจริงว่าหน้าจอวาดบนการ์ดที่ Windows จัดว่าแรงที่สุดในเครื่อง (BUGS ข้อ 1390.5)
// ไม่มีชื่อยี่ห้อในข้อตรวจ เทียบรหัสการ์ดที่ Windows ตอบกับการ์ดที่หน้าจอใช้จริง ใช้ได้ทุกเครื่องรวมเครื่องที่มีการ์ดเดียว
// ใช้: node scripts/check-gpu-live.mjs · โปรแกรมต้องเปิดผ่าน dev-app.ps1
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { connect } from "./lib/cdp-client.mjs";

const ps = (...args) =>
  execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", ...args], {
    encoding: "utf8",
    windowsHide: true,
  }).trim();
let bad = 0;
const ok = (pass, name, more = "") => {
  console.log(`${pass ? "✅" : "❌"} ${name}${more && `  ${more}`}`);
  if (!pass) bad++;
};

const { best, cards } = JSON.parse(ps("-File", fileURLToPath(new URL("./lib/gpu-best.ps1", import.meta.url)))),
  c = await connect();
const used = await c.evaluate(`(() => {
  const g = document.createElement("canvas").getContext("webgl2"),
    name = g.getParameter(g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL);
  g.getExtension("WEBGL_lose_context").loseContext();
  return name;
})()`);
console.log(`การ์ดในเครื่อง ${cards.map((x) => `${x.name} ต่อจอ ${x.screens} จอ`).join(" · ")}`);
ok(used.toLowerCase().includes(`0x${best}`), "หน้าจอวาดบนการ์ดที่แรงที่สุดในเครื่อง", used);

const lines = ps(
    "-Command",
    `Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -match 'webview-exe-name=medikammer' -and $_.CommandLine -notmatch '--type=' } | ForEach-Object CommandLine`,
  ).split(/\r?\n/),
  need = ["msSmartScreenProtection", "msWebOOUI", "msPdfOOUI", "--autoplay-policy=no-user-gesture-required"];
ok(
  lines[0] && lines.every((l) => need.every((n) => l.includes(n))),
  "ค่าตั้งต้นเดิมของ WebView ยังอยู่ครบ",
  `${lines.length} ชุด`,
);
c.close();
console.log(bad ? `ตก ${bad} ข้อ` : "ผ่านทุกข้อ");
process.exitCode = bad ? 1 : 0;
