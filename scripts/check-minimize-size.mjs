// ตัวตรวจ ย่อหน้าต่างลงแถบงานแล้วเปิดกลับ หน้าโปรแกรมต้องคงขนาดเดิม เมนูซ้ายไม่ยืดหด (BUGS ข้อ 574.1)
// ต้นเหตุเดิม ตัวเลือก unstable ของ Tauri ทำให้หน้าเว็บหลักหดเหลือ 144 × 19 ตอนย่อ เปิดกลับแล้วเมนูยืดแวบหนึ่ง
// แก้ที่ src-tauri/src/app/winutil.rs keep_size_when_minimized
// ใช้โปรแกรมจริงผ่าน CDP (เปิดด้วย scripts/dev-app.ps1) · ย่อกับเปิดหน้าต่างจริง ใช้ตอนพี่กันอยู่หน้าคอมเท่านั้น
// node scripts/check-minimize-size.mjs        ลองทั้งขนาดที่เปิดอยู่ และขยายเต็มจอ แล้วคืนสภาพเดิม
import { connect, sleep } from "./lib/cdp-client.mjs";
import { execFileSync } from "node:child_process";

const c = await connect();
const ev = c.evaluate;
let pass = 0,
  fail = 0;
const check = (ok, msg) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${msg}`);
};

// คุมหน้าต่างหลักด้วย Win32 หาจากชื่อ Medikammer (หน้าต่างเว็บชื่อ Medikammer · <รหัส> ไม่โดน)
// 🔴 ส่งชื่อคลาสเป็น [NullString]::Value ห้าม $null PowerShell แปลง $null เป็นข้อความว่าง หาหน้าต่างไม่เจอ
const ps = (code) =>
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-Command",
      `
Add-Type -Namespace W -Name U -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int c); [DllImport("user32.dll")] public static extern bool IsZoomed(System.IntPtr h); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern System.IntPtr FindWindow(string c, string n);'
$h = [W.U]::FindWindow([NullString]::Value, "Medikammer")
if ($h -eq [System.IntPtr]::Zero) { 'no window'; exit }
${code}`,
    ],
    { encoding: "utf8" },
  ).trim();

const zoomed0 = ps("[W.U]::IsZoomed($h)");
if (zoomed0 === "no window") {
  console.log("❌ หาหน้าต่าง Medikammer ไม่เจอ");
  process.exit(1);
}

// ตัวจดทุกเฟรม ความสูงหน้าเว็บกับความสูงปุ่มเมนูปุ่มแรก
await ev(`(() => {
  if (window.__minRec) return true;
  window.__minLog = []; const t0 = performance.now();
  const rec = (why) => { const n = document.querySelector('.navlist > .nav'); window.__minLog.push({ t: Math.round(performance.now() - t0), why, ih: innerHeight, iw: innerWidth, nav: n ? Math.round(n.getBoundingClientRect().height * 10) / 10 : -1 }); };
  window.__minRec = rec;
  addEventListener('resize', () => rec('resize'));
  let last = '';
  const loop = () => { const n = document.querySelector('.navlist > .nav'); const k = innerWidth + 'x' + innerHeight + ':' + (n ? n.getBoundingClientRect().height : 0); if (k !== last) { last = k; rec('frame'); } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  return true; })()`);

async function round(label) {
  await sleep(600);
  await ev("window.__minLog.length = 0, window.__minRec('start'), true");
  const [before] = await ev("window.__minLog");
  ps("[void][W.U]::ShowWindow($h, 6)");
  await sleep(1500);
  ps("[void][W.U]::ShowWindow($h, 9)");
  await sleep(1500);
  const log = await ev("window.__minLog");
  const after = log[log.length - 1];
  const tiny = log.filter((r) => r.ih < 300 || r.iw < 600);
  check(
    tiny.length === 0,
    `${label} ตอนย่อหน้าเว็บไม่หด (เล็กสุดที่เห็น ${Math.min(...log.map((r) => r.iw))} × ${Math.min(...log.map((r) => r.ih))} · ก่อนย่อ ${before.iw} × ${before.ih})`,
  );
  check(after.iw === before.iw && after.ih === before.ih, `${label} เปิดกลับขนาดเท่าเดิม ${after.iw} × ${after.ih}`);
  const navs = [...new Set(log.map((r) => r.nav))];
  check(navs.length === 1 && navs[0] > 0, `${label} ปุ่มเมนูสูงคงที่ทุกเฟรม (ที่เห็น ${navs.join(", ")} จุด)`);
}

await round(zoomed0 === "True" ? "ขยายเต็มจอ" : "ขนาดที่เปิดอยู่");
if (zoomed0 !== "True") {
  ps("[void][W.U]::ShowWindow($h, 3)");
  await sleep(1500);
  await round("ขยายเต็มจอ");
  ps("[void][W.U]::ShowWindow($h, 9)"); // คืนขนาดเดิมก่อนรัน
}
console.log(`\nผ่าน ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
