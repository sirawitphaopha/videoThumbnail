// กดปกในคลังหนังผู้ใหญ่ แผงรายละเอียดขึ้น คลังข้างหลังต้องไม่กระพริบและไม่ขยับ (BUGS ข้อ 1023) · กดในโปรแกรมจริงที่เปิดอยู่
// ถ่ายจอทุกเฟรมที่เปลี่ยน แล้วเทียบเป็นตัวเลขเฉพาะส่วนของคลังที่แผงไม่ทับ · ไม่เก็บภาพลงเครื่อง ไม่เปลี่ยนค่าตั้ง
// node scripts/check-detail-live.mjs [--at กลาง] เลื่อนไปกลางคลังก่อน
import { spawnSync } from "node:child_process";
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect({ guard: false }),
  FF = "src-tauri/tools/ffmpeg.exe",
  live = `[...document.querySelectorAll('[data-pageslot="adult"] .shelfwrap')].find((w) => w.clientHeight)`,
  shut = `document.querySelector('[data-pageslot="adult"] [data-detailclose]')`;
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const js = async (code) =>
  JSON.parse(await c.evaluate(`(async () => JSON.stringify(await (async () => { ${code} })()))()`));

/** ถ่ายจอระหว่างทำ act คืนภาพขาวดำทีละเฟรม */
async function film(act) {
  const shots = [],
    off = c.on("Page.screencastFrame", (e) => {
      shots.push(Buffer.from(e.data, "base64"));
      void c.send("Page.screencastFrameAck", { sessionId: e.sessionId });
    });
  await c.send("Page.startScreencast", { format: "png", maxWidth: 1280, maxHeight: 1280, everyNthFrame: 1 });
  await sleep(250);
  const r = await act();
  await sleep(150);
  await c.send("Page.stopScreencast");
  off();
  const w = shots[0].readUInt32BE(16),
    h = shots[0].readUInt32BE(20);
  const same = shots.filter((s) => s.readUInt32BE(16) === w && s.readUInt32BE(20) === h);
  const raw = spawnSync(
    FF,
    ["-v", "error", "-f", "image2pipe", "-c:v", "png", "-i", "-", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
    { input: Buffer.concat(same), maxBuffer: 1 << 30, windowsHide: true },
  ).stdout;
  return { r, w, h, frames: same.map((_, i) => raw.subarray(i * w * h, (i + 1) * w * h)) };
}
/** จุดภาพในกรอบที่ต่างจากภาพอ้างอิงชัดเจน เป็นร้อยละ · skip กรอบที่ไม่นับ (การ์ดที่กด มีกรอบเลือกขึ้น) */
function differ(f, a, b, box, skip) {
  let n = 0,
    all = 0;
  for (let y = box.y0; y < box.y1; y++)
    for (let x = box.x0; x < box.x1; x++) {
      if (x >= skip.x0 && x < skip.x1 && y >= skip.y0 && y < skip.y1) continue;
      all++;
      if (Math.abs(a[y * f.w + x] - b[y * f.w + x]) > 24) n++;
    }
  return +((100 * n) / all).toFixed(2);
}

await js(
  `document.querySelector('button.nav[aria-label="คลังหนังผู้ใหญ่"]').click(); await new Promise((r) => setTimeout(r, 600)); ${shut}?.click(); await new Promise((r) => setTimeout(r, 500)); return 0;`,
);
const was = await js(`return ${live}.scrollTop;`);
if (process.argv.includes("กลาง"))
  await js(`${live}.scrollTop = ${live}.scrollHeight / 2; await new Promise((r) => setTimeout(r, 1200)); return 0;`);

const act = (find) => () =>
  js(`const w = ${live}, l = [...w.querySelectorAll('.book[data-mid]')], box = () => { const r = w.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const on = l.filter((e) => { const r = e.getBoundingClientRect(), b = w.getBoundingClientRect(); return r.top >= b.top && r.bottom <= b.bottom; }), t = ${find};
    const at = () => new Map(on.map((e) => { const r = e.getBoundingClientRect(); return [e, Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width)]; }));
    const first = at(), pick = (t.closest('.book') ?? on[1]).getBoundingClientRect(), wide = w.clientWidth;
    let worst = 0, n = 0, stop = false;
    const look = () => { const now = at(); worst = Math.max(worst, on.filter((e) => now.get(e) !== first.get(e)).length); n++; if (!stop) requestAnimationFrame(look); };
    t.click(); requestAnimationFrame(look);
    await new Promise((r) => setTimeout(r, 800)); stop = true;
    const d = document.querySelector('[data-pageslot="adult"] [data-detail]')?.getBoundingClientRect();
    return { การ์ดบนจอ: on.length, ขยับมากสุด: worst, กว้างก่อน: wide, กว้างหลัง: w.clientWidth, box: box(), pick: [pick.left, pick.top, pick.right, pick.bottom], แผง: d ? [Math.round(d.left), Math.round(d.top), Math.round(d.right), Math.round(d.bottom)] : null, จอ: [innerWidth, innerHeight] };`);
let panel = null;
for (const [name, find] of [
  ["เปิดแผง", "on[1]"],
  ["ปิดแผง", shut],
]) {
  const f = await film(act(find)),
    k = f.w / f.r.จอ[0],
    px = (v) => Math.round(v * k);
  panel = f.r.แผง ?? panel;
  const box = {
      x0: px(f.r.box[0]) + 2,
      x1: px(Math.min(f.r.box[2], panel?.[0] ?? 1e9)) - 12,
      y0: px(f.r.box[1]) + 2,
      y1: px(f.r.box[3]) - 2,
    },
    skip = { x0: px(f.r.pick[0]) - 6, x1: px(f.r.pick[2]) + 6, y0: px(f.r.pick[1]) - 6, y1: px(f.r.pick[3]) + 6 },
    end = f.frames.at(-1),
    vs = f.frames.map((x) => [differ(f, x, f.frames[0], box, skip), differ(f, x, end, box, skip)]);
  // กระพริบ = เฟรมที่ไม่เหมือนทั้งภาพก่อนกดและภาพหลังจบ
  const flash = Math.max(...vs.map(([a, b]) => Math.min(a, b)));
  check(`${name} การ์ดที่เห็นไม่ขยับสักใบ คลังกว้างเท่าเดิม`, f.r.ขยับมากสุด === 0 && f.r.กว้างก่อน === f.r.กว้างหลัง, {
    การ์ดบนจอ: f.r.การ์ดบนจอ,
    ขยับ: f.r.ขยับมากสุด,
    กว้าง: [f.r.กว้างก่อน, f.r.กว้างหลัง],
    แผง: f.r.แผง,
  });
  check(`${name} ส่วนของคลังไม่กระพริบ`, flash < 0.5 && vs.at(-1)[0] < 0.5, {
    เฟรม: f.frames.length,
    ต่างจากก่อนกดและหลังจบ: flash + "%",
    ก่อนกับหลังต่างกัน: vs.at(-1)[0] + "%",
    ทีละเฟรม: vs
      .slice(0, 24)
      .map((v) => Math.min(...v))
      .join(" "),
  });
}
// หมุนล้อเมาส์จริงบนคลังตอนแผงเปิด แถบเลื่อนของคลังต้องชิดขอบแผง ไม่ลอยบนแผง
await js(
  `${live}.querySelectorAll('.book[data-mid]')[1].click(); await new Promise((r) => setTimeout(r, 500)); return 0;`,
);
const at = await js(`const w = ${live}.getBoundingClientRect(); return [w.left + 200, w.top + w.height / 2];`);
await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: at[0], y: at[1], deltaX: 0, deltaY: 200 });
await sleep(200);
const bar =
  await js(`const t = [...document.querySelectorAll('.ovthumb')].find((e) => e._el === ${live}), d = document.querySelector('[data-pageslot="adult"] [data-detail]').getBoundingClientRect(); let under = 0;
  for (let y = d.top + 6; y < d.bottom - 6; y += 40) for (let x = d.left + 6; x < d.right - 6; x += 40) if (!document.elementFromPoint(x, y)?.closest('[data-detail]')) under++;
  return { ขอบขวาแถบ: t && Math.round(t.getBoundingClientRect().right), ขอบซ้ายแผง: Math.round(d.left), จุดที่โดนทับ: under };`);
check(
  "แถบเลื่อนของคลังอยู่ชิดขอบแผง ไม่มีอะไรทับแผง",
  bar.ขอบขวาแถบ > bar.ขอบซ้ายแผง - 12 && bar.ขอบขวาแถบ <= bar.ขอบซ้ายแผง && !bar.จุดที่โดนทับ,
  bar,
);
await js(`${shut}.click(); return 0;`);
await js(`${live}.scrollTop = ${was}; return 0;`);
console.log(bad ? `\nตก ${bad} ข้อ` : "\nผ่านครบ");
process.exit(bad ? 1 : 0);
