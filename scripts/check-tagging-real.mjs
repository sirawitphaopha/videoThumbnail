// ตัวตรวจหน้าติดแท็กในโปรแกรมจริง ตัวเล่นจริง ไฟล์จริง (BUGS ข้อ 1353 · พี่กันสั่ง "เปิดโปรแกรมจริงเทสสิ")
// กดและลากด้วยเมาส์เหมือนคนใช้ · เทสกับหนังที่เปิดอยู่ (พี่กันสั่ง "เอาของจริงสิ" ข้อ 1374) เสร็จแล้วคืนแท็กกับช่วงที่เลือกค้างไว้ให้เหมือนเดิม (lib/tagging-keep.mjs)
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1 -Front) เปิดหนังในหน้าติดแท็ก แล้ว node scripts/check-tagging-real.mjs · ราวหนึ่งนาที หนังเรื่องใหม่ครั้งแรกถอดภาพเฉลยทั้งเรื่องก่อนหลายนาที
import { readFileSync, writeFileSync } from "node:fs";
import { connect, sleep } from "./lib/cdp-client.mjs";
import { truth } from "./lib/real-film.mjs";
import { keepTagging } from "./lib/tagging-keep.mjs";

const c = await connect(),
  js = (s) => c.evaluate(s);
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const until = async (s, ms = 15_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) if (await js(`!!(${s})`)) return true;
  return false;
};
const box = (sel, n = 0) =>
  js(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].at(${n});if(!e)return null;
    const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
const mouse = (type, x, y, more = {}) => c.send("Input.dispatchMouseEvent", { type, x, y, ...more });
const click = async (x, y) => {
  await mouse("mouseMoved", x, y);
  await mouse("mousePressed", x, y, { button: "left", buttons: 1, clickCount: 1 });
  await mouse("mouseReleased", x, y, { button: "left", clickCount: 1 });
};
const press = async (sel, n = 0) => {
  const r = await box(sel, n);
  await click(r.x + r.w / 2, r.y + r.h / 2);
  await sleep(350);
};
const drag = async (x0, x1, y, button = "left") => {
  const buttons = button === "left" ? 1 : 2;
  await mouse("mouseMoved", x0, y);
  await mouse("mousePressed", x0, y, { button, buttons, clickCount: 1 });
  for (let i = 1; i <= 6; i++) await mouse("mouseMoved", x0 + ((x1 - x0) * i) / 6, y, { button, buttons });
  await mouse("mouseReleased", x1, y, { button, clickCount: 1 });
  await sleep(500);
};
const picture = async (src) =>
  Buffer.from(
    await js(`fetch(${JSON.stringify(src)}).then((r)=>r.arrayBuffer())
      .then((b)=>{let s="";for(const x of new Uint8Array(b))s+=String.fromCharCode(x);return btoa(s)})`),
    "base64",
  );
/** ทุกช่องที่โหลดแล้ว ภาพต้องเป็นเฟรมของช่องนั้น · หยิบเลขช่องกับที่อยู่ภาพพร้อมกัน ภาพโหลดเพิ่มระหว่างนั้นแล้วลำดับเลื่อน */
const pictures = async (name, sel, frameOf, slack) => {
  const spots = await js(`[...document.querySelectorAll(${JSON.stringify(sel)})].map((x)=>[(${frameOf})(x),x.src])`),
    step = Math.max(1, Math.floor(spots.length / 8)),
    got = [];
  for (let i = 0; i < spots.length && got.length < 8; i += step)
    got.push(real.match(await picture(spots[i][1]), spots[i][0], slack));
  const wrong = got.filter((x) => !x.ok);
  check(name, got.length > 3 && !wrong.length, {
    ตรวจ: got.length,
    ผิด: wrong,
    เหมือนที่อื่นในเรื่อง: Math.max(...got.map((x) => x.alike)),
  });
};
/** เวลาแบบที่ขึ้นบนป้าย เกินหนึ่งชั่วโมงมีหลักชั่วโมง */
const clock = (ms) => {
  const min = Math.floor(ms / 60_000),
    two = (n) => String(n).padStart(2, "0"),
    head = min < 60 ? `${min}` : `${Math.floor(min / 60)}:${two(min % 60)}`;
  return `${head}:${two(Math.floor((ms % 60_000) / 1000))}.${Math.floor((ms % 1000) / 100)}`;
};
const fresh = () => js(`[...document.querySelectorAll("[data-tg-fresh]")].map((x)=>x.dataset.tgFresh).join(" ")`),
  tagged = () => js(`document.querySelectorAll("[data-tg-lanes] [data-tg-span]").length`),
  range = () =>
    js(
      `(()=>{const e=document.querySelector("[data-tg-dock] [data-sp-strip]");return [+e.dataset.from,+e.dataset.to]})()`,
    ),
  STRIP = "[data-tg-dock] [data-sp-strip]";

const keep = await keepTagging(js),
  real = truth(keep.film),
  zoomAt = () => js('document.querySelector("[data-tg-map]").dataset.sec'),
  zoomWas = await zoomAt(),
  lookWas = await js('document.querySelector("[data-tg-look]").dataset.tgLook');
try {
  await keep.go(keep.spot);
  await js(
    `[...document.querySelectorAll("[data-tg-dock] [data-sp-fit]")].find((b)=>b.textContent.includes("หนึ่งนาที")).click()`,
  );
  if (lookWas === "true") await press("[data-tg-look]");
  check("หนังจริงเปิดอยู่ แถบเวลาขึ้น", await until(`document.querySelector('${STRIP}')`, 40_000), true);
  await sleep(1500);
  const s = await box(STRIP),
    y = s.y + s.h / 2,
    X = (f) => s.x + s.w * f;

  // กดแล้วเส้นอยู่ตรงที่กดตลอด ไม่เด้งไปคีย์เฟรม (ข้อ 1349)
  const off = [],
    seen = [],
    rate =
      (await js("window.__watch().table.times.length - 1")) / (await js("window.__watch().table.times.at(-1) / 1000"));
  for (const f of [0.22, 0.61, 0.37, 0.83, 0.48]) {
    await click(X(f), y);
    let far = 0;
    for (let i = 0; i < 9; i++) {
      await sleep(100);
      const n = await box("[data-tg-lanes] .tg-now");
      far = Math.max(far, n ? Math.abs(n.x + n.w / 2 - X(f)) : 9999);
    }
    off.push(+far.toFixed(1));
    // ภาพในจอเล่นต้องเป็นเฟรมที่กด ไม่ใช่แค่ตัวเลขตรง
    const [from, to] = await range(),
      still = await js('window.__TAURI_INTERNALS__.invoke("mpv_still")');
    seen.push(real.match(readFileSync(still), Math.floor(from + (to - from) * f), 2));
  }
  check(
    "กดห้าจุด เส้นอยู่ตรงที่กดทุกครั้ง",
    off.every((n) => n <= 4),
    off,
  );

  check(
    "ภาพในจอเล่นเป็นเฟรมที่กดทุกครั้ง",
    seen.every((x) => x.ok),
    seen,
  );
  await until('document.querySelectorAll("[data-tg-dock] [data-sp-cell]:not(.wait)").length > 8');
  await sleep(1500);
  await pictures(
    "ภาพบนแถบเวลาตรงกับเวลาของช่อง",
    "[data-tg-dock] [data-sp-cell]:not(.wait)",
    "(x)=>+x.dataset.spCell",
    2,
  );

  // เลือกช่วงแล้วปุ่มไม่ขยับ (ข้อ 1351)
  const top = async () => (await box('[data-tg-do="like"]')).y,
    empty = await top();
  await drag(X(0.1), X(0.2), y);
  const held = await top();
  check("เลือกช่วงแล้วปุ่มอยู่ที่เดิม", Math.abs(held - empty) < 0.5, [empty, held]);

  // สร้างหลายช่วงแล้วค้างไว้ (ข้อ 1350)
  await drag(X(0.4), X(0.5), y);
  await drag(X(0.7), X(0.82), y);
  check("ลากสามครั้ง อยู่ครบสามช่วง", (await fresh()) === "off off on", await fresh());
  await press("[data-tg-fresh]");
  check("กดช่วงแรกแล้วเลือกช่วงแรก", (await fresh()) === "on off off", await fresh());
  await press('[data-tg-pose="Lotus"]');
  await sleep(700);
  check("ใส่ท่าแล้วช่วงนั้นติดไว้ อีกสองช่วงยังอยู่", (await tagged()) === 1 && (await fresh()) === "off off", [
    await tagged(),
    await fresh(),
  ]);
  await press('[data-tg-do="next"]');
  check("ปุ่มช่วงถัดไปเดินไปช่วงใหม่", (await fresh()) === "on off", await fresh());
  await press("[data-tg-freshx]");
  check("กากบาทเอาออกเฉพาะช่วงนั้น", (await fresh()) === "off", await fresh());
  await press("[data-tg-freshx]");

  // ดูอย่างเดียว ลากแล้วเส้นตั้งตามมือ ไม่ได้ช่วงใหม่ ไม่มีที่จับขอบ กดอีกครั้งกลับมาเลือกช่วง (ข้อ 1370)
  const spare = await fresh();
  await press('[data-tg-look="false"]');
  await drag(X(0.35), X(0.65), y);
  await sleep(500);
  const head = await box("[data-tg-lanes] .tg-now"),
    grips = await js(
      `document.querySelectorAll('[data-tg-dock] [role="slider"][aria-label*="จุด"],[data-tg-grip]').length`,
    );
  check(
    "ดูอย่างเดียว ลากแล้วเส้นตั้งตามมือ ไม่ได้ช่วงใหม่",
    (await fresh()) === spare && !grips && Math.abs(head.x + head.w / 2 - X(0.65)) <= 4,
    {
      ช่วงใหม่: await fresh(),
      ที่จับขอบ: grips,
      ห่างมือ: +(head.x + head.w / 2 - X(0.65)).toFixed(1),
    },
  );
  // ปล่อยเส้นแล้วกดเล่นทันที เล่นจากตรงนั้น
  await drag(X(0.65), X(0.4), y);
  await press("[data-sp-play]");
  const dropMs = await js(
    `(()=>{const e=document.querySelector("[data-tg-dock] [data-sp-strip]").dataset,t=window.__watch().table,n=Math.floor(+e.from+(e.to-e.from)*0.4);return t.times[n]+t.base-t.start*1000})()`,
  );
  await sleep(1200);
  const rolled = await js("(()=>{const w=window.__watch();return {ms:w.posMs,เล่น:w.playing}})()");
  check(
    "ลากเส้นตั้งแล้วกดเล่น หนังเล่นจากจุดนั้น",
    rolled.เล่น && rolled.ms >= dropMs - 100 && rolled.ms <= dropMs + 2500 && (await fresh()) === spare,
    {
      ปล่อยที่: Math.round(dropMs),
      ผ่านไป: Math.round(rolled.ms - dropMs),
      เล่น: rolled.เล่น,
    },
  );
  await press("[data-sp-play]");
  await press('[data-tg-look="true"]');

  // เลือกช่วงแล้วกดเสร็จ ได้ทั้งช่วง ช่วงใหม่ถูกใช้ไป (ข้อ 1372)
  await drag(X(0.3), X(0.6), y);
  const pickedBefore = (await fresh()).split(" ").filter(Boolean).length;
  await press("[data-tg-finish=add]");
  await press("[data-tg-pinhow=face]");
  await sleep(600);
  const band = await box("[data-tg-lane=pin] i");
  check(
    "เลือกช่วงแล้วกดเสร็จ ได้แถบทั้งช่วง",
    band &&
      Math.abs(band.x - X(0.3)) <= 8 &&
      Math.abs(band.w - (X(0.6) - X(0.3))) <= 12 &&
      (await fresh()).split(" ").filter(Boolean).length === pickedBefore - 1,
    { กว้าง: band && Math.round(band.w), ควรเป็น: Math.round(X(0.6) - X(0.3)) },
  );
  await press("[data-tg-pinat]");
  await js("[...document.querySelectorAll('.tg-pincard button')].find((x)=>x.textContent.includes('ลบหมุด')).click()");
  await sleep(500);

  // เลือกช่วงค้างไว้แล้วไปดูที่อื่น กดเสร็จต้องปักที่เส้นตั้ง ช่วงที่ค้างอยู่ที่เดิม (ข้อ 1376)
  await drag(X(0.3), X(0.5), y);
  await click(X(0.8), y);
  await sleep(500);
  const heldRange = await fresh(),
    awayMs = await js("window.__watch().posMs");
  await press("[data-tg-finish=add]");
  const awayHead = await js('document.querySelector(".sp-mhead")?.textContent ?? ""');
  await press("[data-tg-pinhow=face]");
  await sleep(600);
  check(
    "ช่วงค้างอยู่ที่อื่น กดเสร็จปักที่เส้นตั้ง",
    awayHead.includes(clock(awayMs)) &&
      !awayHead.includes("ถึง") &&
      !(await box("[data-tg-lane=pin] i")) &&
      (await fresh()) === heldRange,
    { ป้าย: awayHead, เส้นตั้ง: clock(awayMs) },
  );
  await press("[data-tg-pinat]");
  await js("[...document.querySelectorAll('.tg-pincard button')].find((x)=>x.textContent.includes('ลบหมุด')).click()");
  await sleep(500);
  await press("[data-tg-freshx]");

  // ช่วงใหม่ทับกัน ช่วงล่าสุดชนะ ช่วงเก่าหด กากบาทเห็นครบกดได้ทุกช่วง (ข้อ 1367)
  await drag(X(0.3), X(0.6), y);
  await drag(X(0.5), X(0.8), y);
  const lap =
    await js(`(()=>{const b=[...document.querySelectorAll("[data-tg-fresh]")].map((e)=>e.getBoundingClientRect()).sort((p,q)=>p.x-q.x),
    x=[...document.querySelectorAll("[data-tg-freshx]")].filter((e)=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return e.contains(t)});
    return {ช่วง:b.length,ซ้อน:Math.round(b[0].right-b[1].left),กากบาทกดได้:x.length}})()`);
  check("ช่วงใหม่ทับกัน ช่วงเก่าหดมาชนขอบ กากบาทครบ", lap.ช่วง === 2 && lap.ซ้อน <= 1 && lap.กากบาทกดได้ === 2, lap);
  await press("[data-tg-freshx]");
  await press("[data-tg-freshx]");

  // ทำ GIF ภาพแรกขึ้นทันที เส้นเวลาวิ่งตรงกับเฟรมที่เห็น (ข้อ 1356 1357)
  // ช่วงไม่ซ้ำรอบก่อน ภาพที่จำไว้จึงยังไม่มี
  const at = 0.25 + (Date.now() % 1000) / 10_000;
  await drag(X(at), X(at + 0.2), y);
  await sleep(1500);
  const first = +(await js(`document.querySelector("[data-tg-ends]").dataset.tgEnds.split("-")[0]`)),
    gif = async () => {
      const from = Date.now();
      await press('[data-tg-do="gif"]');
      await until('document.querySelector("[data-an-still],[data-an-play]")', 10_000);
      const still = Date.now() - from;
      await until('document.querySelector("[data-an-run]").dataset.at > 0', 25_000);
      return [still, Date.now() - from];
    },
    shut = async () => {
      await press("[data-an-cancel]");
      await sleep(400);
    };
  const cold = await gif();
  check("ภาพแรกขึ้นภายใน 0.8 วินาที", cold[0] < 800, { ภาพแรก: cold[0], เริ่มเล่น: cold[1] });
  const ticks = [];
  for (let i = 0; i < 6; i++) {
    await sleep(370);
    ticks.push(
      await js(`(()=>{const c=document.querySelector("[data-an-play]"),r=document.querySelector("[data-an-run]");
        return [+r.dataset.at,r.querySelector("time").textContent,+r.style.getPropertyValue("--at"),c.toDataURL("image/png").split(",")[1]]})()`),
    );
  }
  const same = ticks.map(([at, , , png]) => real.match(Buffer.from(png, "base64"), first + Math.round(at * rate), 1));
  check("เวลาที่วิ่งตรงกับเฟรมที่เห็น", same.every((x) => x.ok) && new Set(ticks.map((x) => x[0])).size === 6, {
    เวลา: ticks.map((x) => x[1]),
    เส้น: ticks.map((x) => +x[2].toFixed(2)),
    ผิด: same.filter((x) => !x.ok),
  });
  if (process.argv.includes("--shot")) {
    const v = await box("[data-an-run]"),
      { data } = await c.send("Page.captureScreenshot", {
        format: "png",
        clip: { x: v.x - 8, y: v.y - 4, width: v.w + 16, height: 190, scale: 1 },
      });
    writeFileSync("test-media/ผลเทส/แท็กฉาก/เส้นเวลา-GIF.png", Buffer.from(data, "base64"));
  }
  const said = await js(`document.querySelector("[data-an-part]")?.textContent ?? ""`);
  check("บอกว่าเป็นตัวอย่าง และไฟล์จริงยาวเท่าไหร่", /เล่น .* วินาทีแรก ไฟล์ที่บันทึกยาว/.test(said), said);
  await shut();
  const warm = await gif();
  check("เปิดช่วงเดิมอีกครั้ง เล่นต่อทันทีไม่ทำใหม่", warm[1] < 1200, { เริ่มเล่น: warm[1] });
  await shut();
  await press("[data-tg-freshx]");

  // กดเสร็จตอนหนังเล่น หนังหยุดที่เฟรมนั้น ปิดเมนูแล้วเล่นต่อ (ข้อ 1366)
  const film = () => js('window.__TAURI_INTERNALS__.invoke("mpv_state").then((s)=>[s.paused,s.t])'),
    frameNow = () => js("window.__watch().posMs");
  await press("[data-sp-play]");
  await sleep(1500);
  const ran = await film();
  await press('[data-tg-finish="add"]');
  await sleep(700);
  const [held1, said1] = [await film(), await js('document.querySelector(".sp-mhead")?.textContent ?? ""')];
  await sleep(700);
  const held2 = await film(),
    mark = await frameNow();
  const want = clock(mark);
  check("กดเสร็จแล้วหนังหยุด ภาพตรงกับเวลาที่ปัก", !ran[0] && held1[0] && held1[1] === held2[1] && said1.includes(want), {
    ก่อนกด: ran,
    หยุดที่: held2,
    ป้าย: said1,
    ภาพ: want,
  });
  await press('[data-tg-finish="add"]');
  await sleep(900);
  const on = await film();
  check("ปิดเมนูแล้วเล่นต่อ", !on[0] && on[1] > held2[1], on);
  await press("[data-sp-play]");
  await sleep(300);
  await press('[data-tg-finish="add"]');
  await press('[data-tg-finish="add"]');
  await sleep(600);
  check("หยุดอยู่ก่อนแล้ว ปิดเมนูแล้วยังหยุด", (await film())[0], await film());

  // คลิกขวาลากแล้วแถบเลื่อนตามมือ (ข้อ 1347)
  const before = await range();
  await drag(X(0.7), X(0.45), y, "right");
  const after = await range(),
    moved = (after[0] - before[0]) / (before[1] - before[0]);
  check("คลิกขวาลากหนึ่งในสี่ของจอ เลื่อนเท่ากัน", Math.abs(moved - 0.25) < 0.01, +moved.toFixed(3));

  await drag(X(0.45), X(0.7), y, "right");

  const sizes = '[role="radiogroup"][aria-label="ขนาดช่อง"] button, [aria-label="ขนาดช่อง"] button',
    sizeWas = await js(
      `[...document.querySelectorAll(${JSON.stringify(sizes)})].findIndex((x)=>x.matches(".on,[aria-pressed=true],[aria-checked=true]"))`,
    );
  await press(sizes, -1);

  // หมุนล้อบนแผนที่ เลื่อนขึ้นลง ไม่ซูม (ข้อ 1332) · ซูมถึงห้าวินาที ช่องขึ้นภาพตรงเวลา
  for (let i = 0; i < 4 && (await js('document.querySelector("[data-tg-map]").dataset.sec')) !== "5"; i++)
    await press('[data-tg-zoom="in"]');
  await until('document.querySelectorAll("[data-tg-exact]:not(.wait)").length > 8', 20_000);
  await pictures(
    "ภาพคมบนแผนที่ตรงกับเวลาของช่อง",
    "[data-tg-exact]:not(.wait)",
    `(x)=>{const w=window.__watch().table,ms=(+x.dataset.tgExact+w.start)*1000-w.base;return w.times.findLastIndex((t)=>t<=ms+1)}`,
    3,
  );
  const map = () => js(`(()=>{const m=document.querySelector("[data-tg-map]");return [m.dataset.sec,m.scrollTop]})()`),
    m = await box("[data-tg-map]"),
    m0 = await map();
  const wheel = (deltaY) => mouse("mouseWheel", m.x + m.w / 2, m.y + m.h / 2, { deltaX: 0, deltaY });
  await wheel(m0[1] > 100 ? -200 : 200);
  await until(`document.querySelector("[data-tg-map]").scrollTop !== ${m0[1]}`, 3000);
  const m1 = await map();
  check("หมุนล้อบนแผนที่แล้วเลื่อน ไม่ซูม", m0[0] === m1[0] && m0[1] !== m1[1], [m0, m1]);

  await press(sizes, sizeWas);

  // เอาช่วงที่ติดตอนเทสออก
  await press("[data-tg-lanes] [data-tg-span]");
  await press('[data-tg-do="drop"]');
  await sleep(500);
  check("ลบช่วงที่ติดไว้", (await tagged()) === 0, await tagged());
} finally {
  for (let i = 0; i < 8 && (await zoomAt()) !== zoomWas; i++) await press('[data-tg-zoom="out"]');
  if ((await js('document.querySelector("[data-tg-look]")?.dataset.tgLook')) !== lookWas) await press("[data-tg-look]");
  const back = await keep.restore();
  check("คืนแท็กกับช่วงที่เลือกค้างไว้ครบ", back.แท็กเหมือนเดิม && back.ช่วงใหม่[0] === back.ช่วงใหม่[1], back);
}
c.close();
console.log(bad ? `\nไม่ผ่าน ${bad} ข้อ` : "\nผ่านครบในโปรแกรมจริง");
process.exit(bad ? 1 : 0);
