// ตัวตรวจในโปรแกรมจริง ลูกศรแบบ MPC-HC ปุ่มข้าม และล้อเมาส์ของหน้าดูหนัง ดูจากเวลาของ mpv จริง (BUGS ข้อ 1249 1258)
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1 -Front) แล้ว node scripts/check-watch-keys.mjs · มีหนังเปิดอยู่ไม่แตะ
import { connect, sleep } from "./lib/cdp-client.mjs";
import { copyFileSync, rmSync } from "node:fs";
import { CLIP, openClip } from "./lib/watch-clip.mjs";

const c = await connect(),
  js = (s) => c.evaluate(s),
  closeClip = await openClip(c);
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const mpv = () => js("window.__TAURI_INTERNALS__.invoke('mpv_state')"),
  at = async () => (await mpv()).t;
const CTRL = 2,
  SHIFT = 8;
const arrow = async (dir, modifiers = 0) => {
  const key = dir > 0 ? "ArrowRight" : "ArrowLeft";
  for (const type of ["rawKeyDown", "keyUp"])
    await c.send("Input.dispatchKeyEvent", {
      type,
      key,
      code: key,
      windowsVirtualKeyCode: dir > 0 ? 39 : 37,
      modifiers,
    });
  await sleep(500);
};
const press = async (sel) => {
  await js(`document.querySelector(${JSON.stringify(sel)}).click()`);
  await sleep(500);
};
const near = (a, b, d) => Math.abs(a - b) <= d;
const sec = await js("Number(JSON.parse(localStorage.getItem('movieShelf.watchPrefs')||'{}').seekSec??5)");
try {
  for (let i = 0; i < 40 && !(await js("!!window.__watch().table")); i++) await sleep(250);
  if (!(await mpv()).paused) await press("[data-watch] .wplay");
  await js("document.activeElement?.blur()");
  const a = await at();
  await arrow(1);
  const b = await at();
  check(`ลูกศรขวาข้าม ${sec} วินาที`, near(b - a, sec, 0.1), { ก่อน: a, หลัง: b });
  await arrow(-1);
  check(`ลูกศรซ้ายย้อน ${sec} วินาที`, near(await at(), a, 0.1), await at());
  await arrow(1, CTRL);
  const f = await at();
  check("Ctrl กับลูกศรขวาเดินหนึ่งเฟรม", near(f - a, 1 / 30, 0.02), f - a);
  await arrow(-1, CTRL);
  check("Ctrl กับลูกศรซ้ายถอยหนึ่งเฟรม", near(await at(), a, 0.02), (await at()) - a);
  const keys = await js("(()=>{const w=window.__watch();return w.table.keys.map(k=>w.table.times[k]/1000)})()"),
    // mpv บอกเวลาของไฟล์ ตารางนับจากเฟรมแรก
    next = keys.find((k) => k > a + 0.02);
  await arrow(1, SHIFT);
  check("Shift กับลูกศรขวาไปคีย์เฟรมถัดไป", next === undefined || near(await at(), next, 0.1), {
    ได้: await at(),
    ควร: next,
  });
  await arrow(-1, SHIFT);
  const prev = keys.filter((k) => k < (next ?? a) - 0.02).at(-1) ?? 0;
  check("Shift กับลูกศรซ้ายกลับไปคีย์เฟรมก่อนหน้า", near(await at(), prev, 0.1), { ได้: await at(), ควร: prev });
  const p0 = await at();
  await press("[data-wskip='1']");
  check("ปุ่มข้ามไปข้างหน้าทำงาน", near((await at()) - p0, sec, 0.1), (await at()) - p0);
  await press("[data-wskip='-1']");
  await press("[data-wplay]");
  const r0 = await at();
  await arrow(1);
  const run = await mpv();
  check("กดลูกศรตอนหนังเล่น ข้ามแล้วเล่นต่อ ไม่หยุด", run.t - r0 > sec - 0.2 && !run.paused, {
    ข้าม: run.t - r0,
    หยุด: run.paused,
  });
  // ความเร็วแบบ MPC-HC ดูจากค่าที่ mpv ใช้จริง
  const speed = async () =>
    Number((await js("window.__TAURI_INTERNALS__.invoke('mpv_dev_props',{names:['speed']})"))[0]);
  const s0 = await speed();
  await press("[data-wspeed='1']");
  const s1 = await speed();
  await press("[data-wspeed='-1']");
  await press("[data-wspeed='-1']");
  const s2 = await speed();
  await press("[data-wspeednow]");
  check("ปุ่มเร่งความเร็วขึ้นทีละเท่าตัว ลงทีละเท่าตัว กดป้ายกลับปกติ", s0 === 1 && s1 === 2 && s2 === 0.5 && (await speed()) === 1, {
    s0,
    s1,
    s2,
    จบ: await speed(),
  });
  // เรื่องถัดไปในโฟลเดอร์ ปุ่มกับคีย์ N · เรื่องสุดท้ายกดไม่ได้
  const two = CLIP.replace("เล่นวน", "เล่นวน 2");
  copyFileSync(CLIP, two);
  try {
    await js(`window.__watchOpen(${JSON.stringify(two)},null,0,true,true)`);
    await sleep(1500);
    const last = await js("document.querySelector('[data-wnextfile]').dataset.wnextfile");
    await js(`window.__watchOpen(${JSON.stringify(CLIP)},null,0,true,true)`);
    await sleep(1500);
    await press("[data-wnextfile]");
    await sleep(800);
    const now = await js("window.__watch().movie");
    check("ปุ่มหนังเรื่องถัดไปเปิดเรื่องต่อไปในโฟลเดอร์ เรื่องสุดท้ายกดไม่ได้", now === two && last === "0", { now, last });
    await js(`window.__watchOpen(${JSON.stringify(CLIP)},null,0,true,true)`);
    await sleep(1500);
  } finally {
    rmSync(two, { force: true });
  }
  // แถวปุ่มไม่ล้นตั้งแต่หน้าต่างแคบสุดถึงจอใหญ่ ทั้งตอนปกติและตอนมีของเยอะสุด ตั้งจุดอยู่กับเร่งความเร็ว
  // เดิมวัดเฉพาะขนาดหน้าต่างตอนนั้น จอใหญ่ผ่าน หน้าต่าง 1280 ปุ่มท้ายแถวหลุดขอบ (BUGS ข้อ 1258)
  const spill = () =>
    js(
      "(()=>{const b=document.querySelector('[data-wbar]'),r=b.querySelector('.wrow'),out=[];b.style.boxSizing='border-box';for(let w=2400;w>=920;w-=10){b.style.width=w+'px';const o=r.scrollWidth-r.clientWidth;if(o>0)out.push(w+' ล้น '+o)}b.style.width=b.style.boxSizing='';return out})()",
    );
  const plain = await spill();
  await press("[data-ws-in]");
  await press("[data-wspeed='1']");
  const full = await spill();
  await press("[data-wspeednow]");
  await press("[data-ws-clear]");
  check("แถวปุ่มล่างไม่ล้นทุกความกว้าง 920 ถึง 2400", !plain.length && !full.length, {
    ปกติ: plain.slice(0, 5),
    ตั้งจุดกับเร่งความเร็ว: full.slice(0, 5),
  });
  // กดเริ่มฉากหรือจบฉากแล้วเอาออกได้ด้วยปุ่มเดิม อีกจุดไม่หาย (BUGS ข้อ 1456)
  const marks = () =>
    js(
      "(()=>{const w=window.__watch(),on=(s)=>document.querySelector(s).classList.contains('on');return JSON.stringify({จุด:w.range?'ครบ':(w.edge?.side??'ไม่มี'),สี:[on('[data-ws-in]'),on('[data-ws-out]')]})})()",
    ).then(JSON.parse);
  const tried = [];
  const kept = () =>
      js(
        "window.__TAURI_INTERNALS__.invoke('scene_list',{movie:null,path:window.__watch().movie}).then((r)=>r.items.length)",
      ),
    had = await kept();
  for (const side of ["in", "in", "out", "out", "in", "out"]) {
    await press(`[data-ws-${side}]`);
    await sleep(150);
    tried.push(await marks());
  }
  check(
    "ปุ่มเริ่มฉากกับจบฉากกดซ้ำแล้วเอาจุดนั้นออก ปุ่มติดสีตรงกับจุดที่ตั้งไว้",
    tried.map((x) => x.จุด).join(" ") === "a ไม่มี b ไม่มี a ไม่มี" &&
      tried.every(({ จุด, สี }) => สี[0] === (จุด === "a") && สี[1] === (จุด === "b")),
    tried,
  );
  // ครบสองจุดเก็บเป็นฉากให้เลย เลิกทำแล้วฉากหาย (BUGS ข้อ 1471)
  const auto = await kept(),
    held = await js("!!window.__watch().picked");
  await press("[data-ws-undo]");
  check(
    "กดเริ่มฉากกับจบฉากครบแล้วเก็บเป็นฉากให้เลย ช่วงยังเลือกอยู่ เลิกทำแล้วหาย",
    auto === had + 1 && held && (await kept()) === had,
    {
      ก่อน: had,
      หลังครบ: auto,
      หลังเลิกทำ: await kept(),
      เลือกอยู่: held,
    },
  );
  await js("import('/src/lib/watchJob.ts').then((m)=>m.setRange(null))");
  const vol0 = await js("window.__watch().volume"),
    box = await c.box("[data-vframe]");
  const wheel = async (deltaY) => {
    await c.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: box.x, y: box.y, deltaX: 0, deltaY });
    await sleep(300);
  };
  const up = vol0 >= 150 ? 100 : -100;
  await wheel(up);
  const vol1 = await js("window.__watch().volume");
  await wheel(-up);
  check(
    "หมุนล้อบนจอหนัง เสียงเปลี่ยนทีละ 5 แล้วกลับที่เดิม",
    Math.abs(vol1 - vol0) === 5 && (await js("window.__watch().volume")) === vol0,
    { vol0, vol1 },
  );
} finally {
  await closeClip();
  c.close();
}
process.exit(bad ? 1 : 0);
