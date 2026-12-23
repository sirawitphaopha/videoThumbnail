// พิสูจน์ว่าตัวตรวจแดงกับโค้ดที่พัง โดยทำพังเฉพาะในชุดที่รวมไว้ตรวจ (BUGS ข้อ 1069) · ไฟล์จริงไม่ถูกแตะ รันได้แม้มีคนแก้หน้าอยู่
// หนึ่งแบบคือ { name, scene, want } กับจุดเดียวในไฟล์ (file from to) หรือกฎ css ที่เติมท้ายสไตล์ของหน้า · scene คือฉากที่ต้องจับได้ want คือคำในข้อที่ต้องแดง
import { spawn } from "node:child_process";

/** รันตัวตรวจกับแบบหนึ่ง คืนข้อที่แดง */
const run = (script, i, scene) =>
  new Promise((done) => {
    const args = [script, `--case=${i}`, ...(scene ? [`--only=${scene}`] : [])],
      child = spawn(process.execPath, args, { windowsHide: true });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", () => done({ red: out.split("\n").filter((l) => l.startsWith("✗")), out }));
  });

/** คืนจำนวนแบบที่ตัวตรวจจับไม่ได้ · ทำพร้อมกันสามแบบ */
export async function proveRed(script, cases) {
  const queue = cases.map((_, i) => i);
  let missed = 0;
  const worker = async () => {
    while (queue.length) {
      const i = queue.shift(),
        { name, scene, want } = cases[i],
        { red, out } = await run(script, i, scene),
        ok = red.some((l) => l.includes(want));
      if (!ok) missed++;
      const said = red[0] ?? out.trim().split("\n").at(-1) ?? "";
      console.log(
        `${ok ? "✓" : "✗"} ${name} · แดง ${red.length} ข้อ${ok ? "" : ` ไม่มีข้อที่คาด "${want}" ได้ ${said.slice(0, 200)}`}`,
      );
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  console.log(
    missed
      ? `\nตัวตรวจจับไม่ได้ ${missed} จาก ${cases.length} แบบ`
      : `\nทำพัง ${cases.length} แบบ แดงครบทุกแบบ ไม่ได้แตะไฟล์จริง`,
  );
  return missed;
}
