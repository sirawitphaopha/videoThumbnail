// เลือกฉาก ติดท่า ปักจุดเสร็จ จากแถบล่างของหน้าดูหนังในโปรแกรมจริง กดด้วยเมาส์และบันทึกลงไฟล์จริง (BUGS ข้อ 1456 ถึง 1459)
// ใช้: เปิดหนังเรื่องไหนก็ได้ในหน้าดูหนังก่อน แล้ว node scripts/check-quick-tags-live.mjs · ราวครึ่งนาที
// จบแล้วแท็ก จุดที่ตั้งค้าง เวลา และการเล่นกลับเหมือนก่อนเทส · ไม่แตะไฟล์หนัง
import { connect, sleep } from "./lib/cdp-client.mjs";

const c = await connect(),
  js = (s) => c.evaluate(s),
  json = async (s) => JSON.parse((await js(`JSON.stringify(${s})`)) ?? "null");
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `  ${JSON.stringify(got)}`}`);
};
const until = async (s, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) if (await js(`!!(${s})`)) return true;
  return false;
};
const watch = () =>
  json(
    "(({movie,id,range,edge,picked,posMs,playing})=>({movie,id,range,edge,picked,posMs,playing}))(window.__watch())",
  );
const was = await watch();
if (!was.movie || !(await js(`!!document.querySelector("[data-wqk-group]")`))) {
  console.log("เปิดหนังเรื่องไหนก็ได้ในหน้าดูหนังก่อน แล้วรันใหม่");
  process.exit(2);
}
const who = { path: was.movie, movie: was.id },
  bodyOf = ({ spans, pins, cuts, done }) => ({ spans, pins, cuts, done }),
  tags = async () =>
    JSON.parse(
      await js(
        `window.__TAURI_INTERNALS__.invoke("filmtag_open",${JSON.stringify(who)}).then((r)=>JSON.stringify(r.tags))`,
      ),
    ),
  setWatch = (p) => js(`import("/src/lib/watchJob.ts").then((m)=>m.setWatch(${JSON.stringify(p)}))`),
  /** ไปเวลานี้แล้วรอให้ภาพนิ่ง */
  go = async (ms) => {
    await js(`window.__watchOpen(${JSON.stringify(was.movie)},${JSON.stringify(was.id)},${ms},false,false)`);
    await sleep(700);
  },
  said = () => js(`document.querySelector("[data-ws-toast]")?.innerText ?? ""`),
  tap = async (sel) => {
    await c.click(sel);
    await sleep(350);
  },
  menu = () =>
    json(
      `(()=>{const m=document.querySelector("[data-sp-menu]");if(!m)return null;const r=m.getBoundingClientRect();return {inside:r.top>=0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,scroll:m.scrollHeight-m.clientHeight}})()`,
    );

/** รหัสฉากที่จำไว้ของเรื่องนี้ · ติดท่าหรือเสร็จแล้วช่วงนั้นเป็นฉากด้วย จบแล้วลบเฉพาะที่เทสสร้าง (BUGS ข้อ 1472) */
const sceneIds = async () =>
    JSON.parse(
      await js(
        `window.__TAURI_INTERNALS__.invoke("scene_list",${JSON.stringify({ movie: null, path: was.movie })}).then((r)=>JSON.stringify(r.items.map((s)=>s.id)))`,
      ),
    ),
  dim = (what) => js(`document.querySelector('[data-wqk="${what}"]').getAttribute("aria-disabled")==="true"`),
  firstScenes = await sceneIds();
const first = await tags();
if (was.playing) await tap("[data-wplay]");
await setWatch({ range: null, edge: null, picked: null });
try {
  // ที่ว่างที่ไม่มีแท็กเดิมอย่างน้อยสองนาที
  const long = first.file.duration,
    spot = Array.from({ length: Math.floor(long / 60) }, (_, i) => i * 60 + 60).find(
      (t) =>
        t < long - 180 &&
        !first.spans.some((s) => s.from < t + 120 && s.to > t - 30) &&
        !first.pins.some((p) => p.at > t - 30 && p.at < t + 120),
    );
  if (spot === undefined) throw new Error("เรื่องนี้ติดแท็กเต็มแล้ว เปิดเรื่องอื่น");
  const at = spot * 1000;
  await go(at);
  check(
    "ยังไม่ตั้งจุด ปุ่มท่ากดไม่ได้และบอกว่าต้องทำอะไร",
    await js(
      `(b=>b.getAttribute("aria-disabled")==="true"&&b.title.includes("กดเริ่มฉาก"))(document.querySelector('[data-wqk="pose"]'))`,
    ),
  );
  await tap('[data-wqk="pose"]');
  check("กดปุ่มที่ยังใช้ไม่ได้ บอกในแถวว่าต้องกดอะไรก่อน", !(await menu()) && (await said()).includes("กดเริ่มฉาก"), await said());
  const blank = await json(
    `(()=>{const b=document.querySelector("[data-wbar]").getBoundingClientRect(),l=document.querySelector("[data-wtlbar]").getBoundingClientRect(),tall=!!document.querySelector(".wps-lane.tall");return {tall,ว่าง:Math.round(l.top-b.top)}})()`,
  );
  check("เรื่องที่ยังไม่มีท่า ไม่มีที่ว่างเปล่าเหนือเส้นเวลา", blank.tall || blank.ว่าง <= 16, blank);
  // เก็บเป็นฉากจากจุดเริ่มอย่างเดียว เลิกทำแล้วจุดเริ่มกลับมา
  const scenes = async () => (await sceneIds()).length;
  const had = await scenes();
  await tap("[data-ws-in]");
  await go(at + 5_000);
  await tap('[data-wqk="keep"]');
  await sleep(500);
  const kept = await scenes();
  await tap("[data-ws-undo]");
  await sleep(500);
  const back = await watch();
  check(
    "กดเริ่มฉากอย่างเดียวแล้วเก็บเป็นฉากได้ เลิกทำแล้วจุดเริ่มกลับมา",
    kept === had + 1 && (await scenes()) === had && back.edge?.side === "a",
    [had, kept, back.edge],
  );
  await tap("[data-ws-in]");
  await go(at);
  const high = await js(`document.querySelector("[data-wbar]").offsetHeight`);
  await tap("[data-ws-in]");
  await go(at + 20_000);
  await tap('[data-wqk="pose"]');
  const poses = await menu();
  check("เมนูท่าอยู่ในจอทั้งใบ เห็นครบทุกท่าโดยไม่ต้องเลื่อน", poses?.inside && poses.scroll <= 0, poses);
  check(
    "เมนูท่ามีท่ากับการกระทำ ไม่มีเสร็จซ้ำกับปุ่มข้าง ๆ",
    await js(
      `!!document.querySelector("[data-tg-menu] .tg-acts")&&!document.querySelector("[data-tg-menu] [data-tg-pinhow]")`,
    ),
  );
  await tap('[data-tg-menu] [data-tg-pose="Lotus"]');
  await until(`document.querySelector("[data-ws-toast=ok]")`);
  check("เลือกท่าแล้วเมนูยังเปิด เลือกอย่างอื่นต่อได้", !!(await menu()));
  await tap('[data-wqk="pose"]');
  let now = await tags(),
    made = now.spans.filter((s) => !first.spans.some((x) => x.id === s.id));
  check(
    "ตั้งจุดเริ่มอย่างเดียวแล้วเลือกท่า ได้ช่วงจากจุดนั้นถึงภาพที่เห็น ลงไฟล์จริง",
    made.length === 1 && made[0].name === "Lotus" && Math.abs(made[0].to - made[0].from - 20) < 0.2,
    made,
  );
  const w1 = await watch();
  check("ติดท่าแล้วจุดที่ตั้งไว้ล้างให้ ช่วงยังเลือกอยู่", !w1.range && !w1.edge && !!w1.picked, w1);
  check("ช่วงที่ติดท่าเป็นฉากด้วย ปุ่มเก็บฉากจาง", (await scenes()) === had + 1 && (await dim("keep")), await scenes());
  const bar = await json(
    `(()=>{const n=document.querySelector("[data-ws-toast]").getBoundingClientRect(),r=document.querySelector(".wrow").getBoundingClientRect(),v=document.querySelector("[data-vframe]").getBoundingClientRect();return {ในแถว:n.top>=r.top-1&&n.bottom<=r.bottom+1,ทับภาพ:n.top<v.bottom,สูง:document.querySelector("[data-wbar]").offsetHeight}})()`,
  );
  // แถวท่าขึ้นตอนติดท่าแรกของเรื่อง สูงขึ้นได้แค่ความสูงของแถวนั้น
  check("ข้อความบอกผลอยู่ในแถวปุ่ม ไม่ทับภาพหนัง", bar.ในแถว && !bar.ทับภาพ && bar.สูง - high <= 26, {
    ...bar,
    เดิม: high,
  });
  await go(at + 10_000);
  await tap('[data-wqk="pose"]');
  await tap('[data-tg-menu] [data-tg-pose="Doggy Style"]');
  await tap('[data-wqk="pose"]');
  await sleep(300);
  now = await tags();
  check(
    "อยู่ในช่วงที่ติดไว้ เลือกท่าใหม่แล้วเปลี่ยนท่าของช่วงนั้น",
    now.spans.find((s) => s.id === made[0]?.id)?.name === "Doggy Style",
    now.spans,
  );
  await tap("[data-ws-undo]");
  await until(`document.querySelector("[data-ws-toast]")?.innerText.includes("เลิกทำแล้ว")`);
  now = await tags();
  check(
    "เลิกทำจากข้อความแล้วท่าเดิมกลับมา ไม่มีปุ่มเลิกทำซ้อนอีก",
    now.spans.find((s) => s.id === made[0]?.id)?.name === "Lotus" &&
      !(await js(`!!document.querySelector("[data-ws-undo]")`)),
    [now.spans, await said()],
  );

  // ของที่ติดจากแถบล่างขึ้นในหน้าฉาก และเลือกช่วงเดียวกันให้ (BUGS ข้อ 1472)
  const page = (name) =>
    js(
      `[...document.querySelectorAll("[data-navbar] button")].find((x)=>x.querySelector(".navtxt")?.textContent.trim()===${JSON.stringify(name)}).click()`,
    );
  await page("ฉาก");
  await until(`document.querySelector("[data-sp-labels]")`, 8000);
  await sleep(500);
  const labels = await js(`document.querySelector("[data-sp-labels]")?.innerText??""`);
  check("หน้าฉากเลือกช่วงเดียวกันและมีป้ายท่า", labels.includes("Lotus"), labels);
  // เลื่อนขอบฉากในหน้าฉาก ท่าที่ติดไว้เลื่อนตาม เลิกทำแล้วกลับทั้งคู่ (BUGS ข้อ 1472)
  const mineNow = async () => {
      const s = (await tags()).spans.find((x) => x.id === made[0]?.id);
      return s && [s.from, s.to].map((x) => Math.round((x - spot) * 10) / 10);
    },
    waitFor = async (to) => {
      for (let i = 0; i < 40 && Math.abs(((await mineNow())?.[1] ?? 0) - to) > 0.2; i++) await sleep(100);
      return mineNow();
    };
  await go(at + 12_000);
  await tap("[data-sp-out]");
  const cutTo = await waitFor(12);
  await tap("[data-sp-undo]");
  const cutBack = await waitFor(20);
  check(
    "เลื่อนท้ายฉากแล้วท่าเลื่อนตาม เลิกทำแล้วกลับที่เดิม",
    Math.abs(cutTo?.[1] - 12) < 0.2 && Math.abs(cutBack?.[1] - 20) < 0.2,
    [cutTo, cutBack],
  );
  await page("ดูหนัง");
  await until(`document.querySelector("[data-wqk-group]")`);
  await sleep(900);

  // หนังเล่นอยู่ กดเสร็จแล้วภาพหยุดตรงที่กด เลือกแล้วเล่นต่อเอง
  await go(at + 40_000);
  check("ออกจากช่วงที่เลือกค้างไว้ เลิกเลือกให้ ปุ่มท่าจาง", !(await watch()).picked && (await dim("pose")), await watch());
  await tap("[data-wplay]");
  await sleep(1200);
  await tap('[data-wqk="pin"]');
  await sleep(400);
  const held = await watch();
  await sleep(500);
  const still = await watch();
  check("กดเสร็จตอนหนังเล่น หนังหยุดรอให้เลือก", !held.playing && held.posMs === still.posMs, [held.posMs, still.posMs]);
  await tap('[data-tg-pinhow="female"]');
  await sleep(700);
  const on = await watch();
  now = await tags();
  const pin = now.pins.find((p) => !first.pins.some((x) => x.id === p.id));
  check("เลือกแล้วหนังเล่นต่อเอง", on.playing && on.posMs > still.posMs, on);
  check(
    "หมุดเสร็จอยู่ตรงภาพที่หยุด",
    pin?.who === "female" &&
      pin.frame ===
        (await js(
          `(()=>{const t=window.__watch().table.times;let i=t.findIndex((x)=>x>${still.posMs}+0.5);return (i<0?t.length:i)-1})()`,
        )),
    [pin, still.posMs],
  );
  await tap("[data-wplay]");

  await tap('[data-wqk="list"]');
  // ช่วงเดียวกันรวมเป็นแถวเดียว ป้ายในแถวต้องครบทุกอย่างที่ติดไว้ (BUGS ข้อ 1469)
  const rows = await json(
      `[...document.querySelectorAll("[data-wqk-row]")].map((x)=>[...x.querySelectorAll(".wqk-item")].map((e)=>e.innerText.trim()))`,
    ),
    list = await menu();
  check(
    "รายการฉากมีทุกอย่างของเรื่อง เรียงตามเวลา อยู่ในจอ",
    list?.inside && rows.flat().length === now.spans.filter((s) => s.kind === "pose").length + now.pins.length,
    [list, rows],
  );
  const mine = `[...document.querySelectorAll("[data-wqk-row]")].findIndex((x)=>x.innerText.includes("Lotus"))`,
    nth = async (i) => `[data-wqk-row]:nth-child(${(await js(i)) + 1})`;
  await tap(`${await nth(mine)} [role="option"]`);
  await sleep(500);
  check("กดแถวแล้วไปต้นช่วงนั้น เมนูปิด", !(await menu()) && Math.abs((await watch()).posMs - at) < 100, await watch());
  await tap('[data-wqk="list"]');
  const finish = `[...document.querySelectorAll("[data-wqk-row]")].findIndex((x)=>x.dataset.wqkRow==="pin"&&x.innerText.includes(${JSON.stringify(
    `${Math.floor(pin.at / 60)}:${String(Math.floor(pin.at % 60)).padStart(2, "0")}`,
  )}))`;
  await tap(`${await nth(finish)} [role="option"]`);
  await sleep(500);
  check("กดจุดเสร็จในรายการแล้วไปตรงเวลาที่เขียนไว้", Math.abs((await watch()).posMs - still.posMs) < 60, [
    (await watch()).posMs,
    still.posMs,
  ]);
  await tap('[data-wqk="list"]');
  await tap(`${await nth(mine)} [data-wqk-drop]`);
  await sleep(400);
  now = await tags();
  check(
    "กดถังขยะในรายการแล้วทั้งท่าและฉากของช่วงนั้นหาย",
    !now.spans.some((s) => s.id === made[0]?.id) && (await scenes()) === had,
    [now.spans, await scenes()],
  );
  await tap('[data-wqk="list"]');
  check("กดปุ่มเดิมซ้ำเมนูปิด", !(await menu()));

  // เสร็จทั้งช่วง ขึ้นเป็นแถบบนเส้นเวลาตามเวลาจริง หมุดบอกความยาว ไม่ซ้อนกัน (BUGS ข้อ 1464)
  await go(at + 60_000);
  await tap("[data-ws-in]");
  await go(at + 90_000);
  await tap('[data-wqk="pin"]');
  await tap('[data-tg-pinhow="female"]');
  await sleep(500);
  const wide = (await tags()).pins.find((p) => p.end !== null && !first.pins.some((x) => x.id === p.id)),
    drawn = await json(
      `(()=>{const l=document.querySelector("[data-wtlbar]").getBoundingClientRect(),s=document.querySelector('[data-ws-pin-span="${wide?.id}"]')?.getBoundingClientRect(),p=[...document.querySelectorAll("[data-ws-pin]")].map((x)=>x.getBoundingClientRect()).sort((a,b)=>a.left-b.left);return {แถบ:s&&[(s.left-l.left)/l.width,s.width/l.width],ป้าย:document.querySelector('[data-ws-pin="${wide?.id}"]')?.innerText,ซ้อน:p.some((x,i)=>i&&x.left<p[i-1].right-1)}})()`,
    );
  check(
    "ฉากเสร็จทั้งช่วงขึ้นเป็นแถบบนเส้นเวลาตรงเวลาจริง หมุดบอกความยาวและไม่ซ้อนกัน",
    drawn.แถบ &&
      Math.abs(drawn.แถบ[0] - (at + 60_000) / 1000 / long) < 0.001 &&
      Math.abs(drawn.แถบ[1] - Math.max(30 / long, 0)) < 0.001 &&
      drawn.ป้าย.trim() === "0:30" &&
      !drawn.ซ้อน,
    [wide, drawn],
  );

  // หัวเล่นกลางช่วงต้องอยู่บนแถบ ไม่จมหาย (BUGS ข้อ 1465) · เปิดรับเมาส์ชั่วคราวเพื่อถามว่าชิ้นไหนอยู่บนสุด
  await go(at + 75_000);
  const top = await js(
    `(()=>{const h=document.querySelector("[data-wtlbar] .wtl-head"),all=[h,...document.querySelectorAll("[data-ws-pin-span], .wtl-like")],r=h.getBoundingClientRect();all.forEach((e)=>{e.style.pointerEvents="auto"});const got=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);all.forEach((e)=>{e.style.pointerEvents=""});return got===h})()`,
  );
  check("หัวเล่นอยู่ในช่วงที่เก็บไว้ เส้นยังอยู่บนสุด", top);

  // เต็มจอ แถบซ่อนอยู่ กดคีย์แล้วต้องรู้ผล · ข้อความเดิมต้องหายก่อน ไม่งั้นแถบยังขึ้นอยู่
  await until(`!document.querySelector("[data-ws-toast]")`, 7000);
  await tap("[data-wfull]");
  await sleep(700);
  await c.move(600, 300);
  await sleep(300);
  const hid = await js(`!document.querySelector(".wbar-on")`);
  await js(`window.dispatchEvent(new KeyboardEvent("keydown",{code:"KeyP",key:"p",bubbles:true}))`);
  await sleep(300);
  const told = await js(`!!document.querySelector(".wbar-on [data-ws-toast]")`);
  await sleep(3200);
  check("เต็มจอกดคีย์แล้วแถบขึ้นบอกผล แล้วซ่อนกลับเอง", hid && told && (await js(`!document.querySelector(".wbar-on")`)), {
    hid,
    told,
  });
  await c.move(1200, (await js("innerHeight")) - 20);
  await sleep(400);
  await tap('[data-wqk="list"]');
  const b = await c.box("[data-sp-menu]");
  await c.move(b.x, b.top + 5);
  await sleep(400);
  check(
    "เต็มจอเลื่อนเมาส์เข้าเมนู แถบกับเมนูไม่หาย",
    await js(`!!document.querySelector(".wbar-on")&&!!document.querySelector("[data-sp-menu]")`),
  );
  await tap('[data-wqk="list"]');
  await tap("[data-wfull]");
  await sleep(500);

  const spill = () =>
    js(
      `(()=>{const b=document.querySelector("[data-wbar]"),r=b.querySelector(".wrow"),out=[];b.style.boxSizing="border-box";for(let w=2500;w>=824;w-=10){b.style.width=w+"px";const o=r.scrollWidth-r.clientWidth,gone=[...r.querySelectorAll("button.btn")].filter((x)=>!x.offsetWidth).length;if(o>0||gone)out.push(w+" ล้น "+o+" หาย "+gone)}b.style.width=b.style.boxSizing="";return out})()`,
    );
  const plain = await spill();
  await tap("[data-ws-in]");
  await tap("[data-wspeed='1']");
  await go(at + 90_000);
  const full = await spill();
  await tap("[data-wspeednow]");
  await tap("[data-ws-in]");
  check("แถวปุ่มไม่ล้นทุกความกว้าง 824 ถึง 2500 และไม่มีปุ่มไหนหาย", !plain.length && !full.length, [
    plain.slice(0, 4),
    full.slice(0, 4),
  ]);
} finally {
  if (await js(`!!document.querySelector("[data-watch].wfull")`)) await tap("[data-wfull]");
  const now = await tags();
  if (JSON.stringify(bodyOf(now)) !== JSON.stringify(bodyOf(first)))
    await js(
      `window.__TAURI_INTERNALS__.invoke("filmtag_save",${JSON.stringify({ ...who, rev: now.rev, body: bodyOf(first) })})`,
    );
  const extra = (await sceneIds()).filter((id) => !firstScenes.includes(id));
  if (extra.length)
    await js(
      `(async()=>{await window.__TAURI_INTERNALS__.invoke("scene_remove",{ids:${JSON.stringify(extra)}});const m=await import("/src/lib/savedScenes.ts");${JSON.stringify(extra)}.forEach((id)=>m.dropScene(id))})()`,
    );
  check(
    "ฉากที่จำไว้กลับเหมือนก่อนเทส",
    JSON.stringify((await sceneIds()).sort()) === JSON.stringify([...firstScenes].sort()),
  );
  check("แท็กของเรื่องกลับเหมือนก่อนเทส", JSON.stringify(bodyOf(await tags())) === JSON.stringify(bodyOf(first)));
  await go(was.posMs);
  await setWatch({ range: was.range, edge: was.edge, picked: was.picked });
  if (was.playing) await tap("[data-wplay]");
}
console.log(bad ? `ไม่ผ่าน ${bad} ข้อ` : "ผ่านครบ");
c.close();
process.exit(bad ? 1 : 0);
