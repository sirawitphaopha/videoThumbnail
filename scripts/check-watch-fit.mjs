// ตัวตรวจในโปรแกรมจริง ภาพหนังของ mpv ต้องขนาดเท่ากล่องบนหน้าจอ ทั้งหน้าต่างปกติ เต็มจอ และตอนกลับมา (BUGS ข้อ 1257)
// ยุบขยายเมนูซ้ายแล้วภาพตามทันไม่หน่วง ของเล็กที่ขึ้นทับภาพต้องเห็น (BUGS ข้อ 1259)
// ระบบจำลองเห็นแค่กล่องบนหน้าเว็บ ไม่เห็นหน้าต่างภาพของ mpv จึงต้องตรวจในตัวจริง
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1 -Front) แล้ว node scripts/check-watch-fit.mjs · มีหนังเปิดอยู่ใช้เรื่องนั้น จอสลับเต็มจอราว 5 วินาทีแล้วกลับที่เดิม
import { connect, sleep } from "./lib/cdp-client.mjs";
import { openClip } from "./lib/watch-clip.mjs";

const c = await connect(),
  closeClip = (await c.evaluate("!!window.__watch().movie")) ? null : await openClip(c);
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
/** ขนาดกรอบ กล่องภาพ และหน้าต่างของ mpv เป็นจุดจริงของจอ */
const look = async () =>
  JSON.parse(
    await c.evaluate(`(async () => {
      const at = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((n) => Math.round(n * devicePixelRatio)); };
      const [mpv] = await window.__TAURI_INTERNALS__.invoke("mpv_dev_props", { names: ["@rect"] });
      return JSON.stringify({ frame: at("[data-vframe]"), box: at("[data-wbox]"), mpv: mpv.split(",").map(Number) });
    })()`),
  );
const fits = ({ frame, box, mpv }) =>
  mpv.every((n, i) => Math.abs(n - box[i]) <= 2) &&
  // ภาพชนขอบกรอบด้านใดด้านหนึ่งเสมอ เล็กกว่านั้นคือค้างขนาดเดิม
  (Math.abs(box[2] - frame[2]) <= 3 || Math.abs(box[3] - frame[3]) <= 3);
const flip = async () => {
  const f = await c.box("[data-vframe]");
  for (const clickCount of [1, 2])
    for (const type of ["mousePressed", "mouseReleased"])
      await c.send("Input.dispatchMouseEvent", { type, x: f.x, y: f.y, button: "left", clickCount });
  await sleep(1500);
};
const before = await look();
check("หน้าต่างปกติ ภาพหนังเต็มกรอบ", fits(before), before);
await flip();
const full = await look();
check("ดับเบิลคลิกแล้วภาพหนังขยายเต็มจอ", fits(full) && full.frame[3] > before.frame[3], full);
await flip();
const after = await look();
check("ดับเบิลคลิกอีกครั้งกลับขนาดเดิม", fits(after) && after.box.join() === before.box.join(), after);
// ยุบแล้วขยายเมนูซ้าย วัดว่าภาพหนังตามกล่องทันในกี่มิลลิวินาที และหน้าจอค้างนานสุดเท่าไหร่
const menu = JSON.parse(
  await c.evaluate(`(async () => {
    const out = [];
    for (let i = 0; i < 2; i++) {
      let long = 0, busy = true, last = performance.now();
      const tick = () => { const n = performance.now(); long = Math.max(long, n - last); last = n; if (busy) requestAnimationFrame(tick); };
      const t0 = performance.now();
      document.querySelector(".navtoggle").click();
      requestAnimationFrame(tick);
      let follow = 0;
      while (performance.now() - t0 < 700) {
        const [mpv] = await window.__TAURI_INTERNALS__.invoke("mpv_dev_props", { names: ["@rect"] });
        const r = document.querySelector("[data-wbox]").getBoundingClientRect(), d = devicePixelRatio;
        if (Math.abs(Number(mpv.split(",")[0]) - r.left * d) > 2) follow = performance.now() - t0;
      }
      busy = false;
      out.push({ follow: Math.round(follow), long: Math.round(long) });
      await new Promise((r) => setTimeout(r, 200));
    }
    return JSON.stringify(out);
  })()`),
);
check(
  "ยุบขยายเมนูซ้าย ภาพหนังตามทันใน 200 มิลลิวินาที",
  menu.every((m) => m.follow < 200),
  menu,
);

// ของเล็กขึ้นทับภาพนอกหน้าดูหนัง ภาพของ mpv ต้องหลบให้เห็น เอาออกแล้วกลับมา
const seen = () =>
  c.evaluate("window.__TAURI_INTERNALS__.invoke('mpv_dev_props', { names: ['@visible'] }).then((x) => x[0])");
await c.evaluate(
  `(() => { const f = document.querySelector("[data-vframe]").getBoundingClientRect(), e = document.createElement("div"); e.id = "fit-cover"; e.style.cssText = "position:fixed;z-index:9999;width:130px;height:90px;background:pink;left:" + (f.left + f.width * 0.7) + "px;top:" + (f.top + f.height * 0.3) + "px"; document.body.append(e); })()`,
);
await sleep(1200);
const hid = await seen();
await c.evaluate("document.getElementById('fit-cover').remove()");
await sleep(600);
const back = await seen();
check("ของเล็กที่ขึ้นทับภาพหนังมองเห็น เอาออกแล้วภาพกลับมา", hid === "false" && back === "true", { hid, back });
await closeClip?.();
c.close();
process.exit(bad ? 1 : 0);
