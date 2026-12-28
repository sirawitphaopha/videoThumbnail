// ตัวตรวจหน้าต่างทำภาพเคลื่อนไหวในโปรแกรมจริง กับหนังที่เปิดอยู่ในหน้าติดแท็ก (BUGS ข้อ 1358 ถึง 1362)
// ภาพขึ้นทันที เปลี่ยนชนิดแล้วบอกว่ากำลังทำ ช่องตัวเลขกว้างเท่ากัน เลือกความยาวตัวอย่าง เลือกโฟลเดอร์แล้วไฟล์ไปที่นั่น
// ใช้: เปิดโปรแกรมทดสอบ (scripts/dev-app.ps1 -Front) แล้ว node scripts/check-anim-real.mjs [--shot] · ราวหนึ่งนาที · เสร็จแล้วคืนช่วงที่เลือกค้างไว้ (ข้อ 1374)
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { connect, sleep } from "./lib/cdp-client.mjs";
import { keepTagging } from "./lib/tagging-keep.mjs";

const OUT = resolve("test-media/ผลเทส/แท็กฉาก/ที่เก็บ GIF"),
  c = await connect(),
  js = (s) => c.evaluate(s);
let bad = 0;
const check = (name, ok, got) => {
  if (!ok) bad++;
  console.log(`${ok ? "✅" : "❌"} ${name}  ${JSON.stringify(got)}`);
};
const until = async (s, ms = 15_000) => {
  const from = Date.now();
  for (; Date.now() - from < ms; await sleep(40)) if (await js(`!!(${s})`)) return Date.now() - from;
  return null;
};
const press = (sel) => js(`document.querySelector(${JSON.stringify(sel)}).click()`);
const mouse = (type, x, y, more = {}) => c.send("Input.dispatchMouseEvent", { type, x, y, ...more });
const drag = async (a, b) => {
  const r = await js(
    `(()=>{const r=document.querySelector("[data-tg-dock] [data-sp-strip]").getBoundingClientRect();return {x:r.x,w:r.width,y:r.y+r.height/2}})()`,
  );
  const X = (f) => r.x + r.w * f;
  await mouse("mouseMoved", X(a), r.y);
  await mouse("mousePressed", X(a), r.y, { button: "left", buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 6; i++) await mouse("mouseMoved", X(a + ((b - a) * i) / 6), r.y, { button: "left", buttons: 1 });
  await mouse("mouseReleased", X(b), r.y, { button: "left", clickCount: 1 });
  await sleep(600);
};
const idle =
  "document.querySelector('[data-anim]') && !document.querySelector('[data-an-busy]') && document.querySelector('[data-an-play]')";
const length = () => js(`document.querySelector("[data-an-run]").querySelectorAll("span")[1].textContent`);
const keep = await keepTagging(js);
const kindWas = await js("localStorage.getItem('ms.anim')");
try {
  await keep.go(keep.spot);
  await js(
    `[...document.querySelectorAll("[data-tg-dock] [data-sp-fit]")].find((b)=>b.textContent.includes("หนึ่งนาที")).click()`,
  );
  await sleep(1500);
  // ยาวราว 12 ถึง 15 วินาที ไม่ซ้ำรอบก่อน
  const at = 0.2 + (Date.now() % 3000) / 10_000;
  // แถบกว้างกี่วินาทีขึ้นกับหน้าต่าง คิดให้ได้ 14 วินาทีเสมอ
  const sec = await js(
    `(()=>{const e=document.querySelector("[data-tg-dock] [data-sp-strip]");return (e.dataset.to-e.dataset.from)/window.__watch().table.fps})()`,
  );
  await drag(at, at + 14 / sec);

  const first = await js(`(async()=>{const t0=performance.now();document.querySelector('[data-tg-do="gif"]').click();
    const ok=()=>{const e=document.querySelector("[data-an-still]");return e&&(e.naturalWidth||e.offsetWidth)};
    while(!ok()&&performance.now()-t0<5000)await new Promise(requestAnimationFrame);
    return [Math.round(performance.now()-t0),document.querySelector("[data-an-still]")?.dataset.anStill]})()`);
  check("กดแล้วหน้าต่างขึ้นพร้อมภาพใน 0.5 วินาที แม้เป็นครั้งแรกหลังเปิดโปรแกรม", first[0] < 500, first);
  check(
    "ระหว่างรอ มีวงหมุนกลางจอ",
    (await until("document.querySelector('[data-an-busy] .spinner')", 1500)) !== null,
    true,
  );
  check("ตัวอย่างแรกเล่นได้", (await until(idle, 30_000)) !== null, await length());

  // ช่องตัวเลขกว้างเท่ากัน ขอบตรงกัน (ข้อ 1362)
  const boxes = await js(
    `[...document.querySelectorAll(".an-side .an-num .vbox")].map((e)=>{const r=e.getBoundingClientRect();return [Math.round(r.width*10)/10,Math.round(r.right*10)/10]})`,
  );
  check("ช่องตัวเลขกว้างเท่ากันทุกช่อง ขอบขวาตรงแนว", boxes.length >= 8 && new Set(boxes.map(String)).size === 1, {
    ช่อง: boxes.length,
    แบบ: [...new Set(boxes.map(String))],
  });

  // ช่องเลือกเริ่มตรงช่องตัวเลข จบตรงสวิตช์ เส้นบาร์ยาวเท่ากัน หน่วยอยู่นอกช่อง (ข้อ 1363)
  const line =
    await js(`(()=>{const at=(s)=>[...new Set([...document.querySelectorAll(".an-side "+s)].map((e)=>{const r=e.getBoundingClientRect();return Math.round(r.left)+"-"+Math.round(r.right)}))];
    return {เลข:at(".an-num .vbox"),เลือก:at(".an-f .dd"),บาร์:at(".picf-range"),สวิตช์:at(".switch"),ในช่อง:document.querySelectorAll(".an-num .vbox .u").length,ล้น:[...document.querySelectorAll(".an-side .an-f,.an-num input,.an-bar")].filter((e)=>e.scrollWidth>e.clientWidth+1).length}})()`);
  const [left, right] = line.เลือก[0].split("-");
  check(
    "ทั้งแผงแนวเดียว ช่องเลือก ช่องเลข สวิตช์ เส้นบาร์",
    [line.เลข, line.เลือก, line.บาร์].every((x) => x.length === 1) &&
      line.เลข[0].startsWith(left) &&
      line.สวิตช์.every((x) => x.endsWith(right)) &&
      !line.ในช่อง &&
      !line.ล้น,
    line,
  );

  // กดช่องเลขแล้วเลือกทั้งหมด พิมพ์ทับได้เลย (ข้อ 1364) · ไม่พิมพ์จริง ค่าที่ผู้ใช้จำไว้ไม่เปลี่ยน
  const num = await js(
    `(()=>{const r=document.querySelector("[data-an-f=width] .vbox input").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`,
  );
  for (const t of ["mousePressed", "mouseReleased"])
    await mouse(t, num.x, num.y, { button: "left", buttons: 1, clickCount: 1 });
  await sleep(200);
  const picked = await js(
    `(()=>{const e=document.activeElement;return [e.value,(e.value??"").slice(e.selectionStart,e.selectionEnd)]})()`,
  );
  check("กดช่องเลขแล้วเลือกทั้งหมด", !!picked[0] && picked[0] === picked[1], picked);
  await js("document.activeElement.blur()");

  // หน้าต่างปรับภาพทับอยู่ แถบเลื่อนของแผงข้างล่างไม่ทะลุ ช่องเลือกยาวเท่าหน้าต่างนี้ (ข้อ 1363 1365)
  const bars = () =>
    js(`[...document.querySelectorAll(".ovthumb")].filter((e)=>+getComputedStyle(e).opacity>0.05).length`);
  await until("!document.querySelector('[data-an-door=size]').ariaDisabled", 15_000);
  await js("document.querySelector('[data-an-door=size]').click()");
  await until("document.querySelector('.an-pic .picf-ctl .dd')");
  await js(
    "(()=>{const e=document.querySelector('.an-body > .an-side .pic-scroll');e.scrollTop=e.scrollTop?0:120;e.dispatchEvent(new Event('scroll',{bubbles:true}))})()",
  );
  await sleep(300);
  const wide = await js(
    `[...new Set([...document.querySelectorAll(".an-pic .picf-ctl .dd")].map((e)=>Math.round(e.getBoundingClientRect().width)))]`,
  );
  check("เปิดหน้าต่างทับ แถบเลื่อนข้างล่างไม่ทะลุ ช่องเลือกยาว 204", (await bars()) === 0 && wide.join() === "204", {
    แถบ: await bars(),
    กว้าง: wide,
  });
  await js("[...document.querySelectorAll('.an-pic button')].find((b)=>b.textContent.trim()==='ยกเลิก').click()");
  await until("!document.querySelector('.an-pic')");

  // เปลี่ยนชนิด (ข้อ 1361)
  const now = await js(`document.querySelector("[data-anim]").dataset.kind`),
    other = now === "webp" ? "avif" : "webp";
  const swap =
    await js(`(async()=>{const t0=performance.now();document.querySelector('[data-an-kind="${other}"]').click();
    while(!document.querySelector("[data-an-busy]")&&performance.now()-t0<3000)await new Promise(requestAnimationFrame);
    const out=[Math.round(performance.now()-t0),document.querySelector("[data-an-busy]")?.textContent,!!document.querySelector('[data-an-kind="${other}"] .spinner')];
    await new Promise((r)=>setTimeout(r,200));out.push(getComputedStyle(document.querySelector("[data-an-play]")).opacity);return out})()`);
  check("เปลี่ยนชนิดแล้วบอกทันทีว่ากำลังทำ ภาพเดิมจาง ปุ่มหมุน", swap[0] < 150 && swap[2] && +swap[3] < 0.5, swap);
  if (process.argv.includes("--shot")) {
    const r = await js(
        `(()=>{const r=document.querySelector(".an-side").getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`,
      ),
      { data } = await c.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } });
    writeFileSync("test-media/ผลเทส/แท็กฉาก/แผงค่า-GIF.png", Buffer.from(data, "base64"));
  }
  await until(idle, 30_000);
  await press(`[data-an-kind="${now}"]`);
  const back = await until(`${idle} && document.querySelector("[data-anim]").dataset.kind==="${now}"`);
  check("กลับไปชนิดที่เพิ่งดู ได้ภาพทันที", back !== null && back < 600, back);

  // ความยาวตัวอย่าง (ข้อ 1359)
  const pick = async (label) => {
    await js(
      `[...document.querySelectorAll(".an-sample .seg button")].find((b)=>b.textContent.trim()===${JSON.stringify(label)}).click()`,
    );
    await sleep(350);
    await until(idle, 60_000);
    return length();
  };
  check("เลือก 10 วินาที ได้ 10 วินาที", (await pick("10 วินาที")) === "0:10.0", await length());
  const all = await pick("เต็มช่วง");
  // ไฟล์ทำเสร็จแล้วจึงรู้ความยาวจริง ก่อนหน้านั้นเป็นเลขที่คิดจากค่าที่ตั้ง
  const whole = await js(`document.querySelector("[data-an-seconds] b").textContent`);
  check(
    "เลือกเต็มช่วง เล่นยาวเท่าไฟล์จริง ไม่มีคำว่าตัวอย่าง",
    `${(+all.split(":")[1]).toFixed(1)} วินาที` === whole && !(await js("!!document.querySelector('[data-an-part]')")),
    [all, whole],
  );
  if (process.argv.includes("--shot")) {
    const r = await js(
        `(()=>{const a=document.querySelector("[data-an-run]").getBoundingClientRect(),b=document.querySelector("[data-an-state]").getBoundingClientRect();return {x:a.x-6,y:a.y-4,width:a.width+12,height:b.bottom-a.y+10}})()`,
      ),
      { data } = await c.send("Page.captureScreenshot", { format: "png", clip: { ...r, scale: 1 } });
    writeFileSync("test-media/ผลเทส/แท็กฉาก/แถบล่าง-GIF.png", Buffer.from(data, "base64"));
  }
  await js(
    `(()=>{const e=document.querySelector("[data-an-sample-in]");e.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,"1.5");e.dispatchEvent(new Event("input",{bubbles:true}));e.blur()})()`,
  );
  await sleep(350);
  await until(idle, 30_000);
  check("พิมพ์ 1.5 วินาที ได้ 1.5 วินาที", (await length()) === "0:01.5", await length());

  // โฟลเดอร์ (ข้อ 1360) ตอบแทนหน้าต่างเลือกโฟลเดอร์ของ Windows ที่เหลือเป็นของจริงทั้งหมด
  if (await js("!!document.querySelector('[data-an-dir-reset]')")) console.log("⏭️ ตั้งโฟลเดอร์เองไว้อยู่แล้ว ไม่แตะ");
  else {
    rmSync(OUT, { recursive: true, force: true });
    mkdirSync(OUT, { recursive: true });
    const home = await js(`document.querySelector("[data-an-dest]").textContent`);
    await js(`(()=>{const old=window.fetch;window.fetch=function(u,o){if(/dialog%7Copen|dialog\\|open/.test(String(u?.url??u))){window.fetch=old;window.__picked=true;
      return Promise.resolve(new Response(${JSON.stringify(JSON.stringify(OUT))},{status:200,headers:{"Content-Type":"application/json","Tauri-Response":"ok"}}))}return old.call(this,u,o)}})()`);
    await press("[data-an-dir]");
    const shown = await until(
      `document.querySelector("[data-an-dest]").textContent.includes(${JSON.stringify(OUT)})`,
      5000,
    );
    check(
      "เลือกโฟลเดอร์แล้วบรรทัดที่เก็บเปลี่ยนตาม",
      shown !== null,
      await js(`document.querySelector("[data-an-dest]").textContent`),
    );
    if (shown !== null) {
      await press("[data-an-save]");
      await until("document.querySelector('[data-an-state=made],[data-an-state=failed]')", 90_000);
      const files = readdirSync(OUT, { recursive: true }).filter((f) => /\.(gif|webp|avif)$/.test(f));
      check(
        "กดบันทึก ไฟล์ไปอยู่ในโฟลเดอร์ที่เลือก",
        files.length === 1,
        files.length === 1 || (await js(`document.querySelector("[data-an-state]")?.innerText`)),
      );
      // แก้ค่าหนึ่งอย่าง บรรทัดล่างกลับมาเป็นที่เก็บ
      await pick("3 วินาที");
      await press(`[data-an-kind="${other}"]`);
      await until("document.querySelector('[data-an-dir-reset]')", 5000);
      await press("[data-an-dir-reset]");
      await until("!document.querySelector('[data-an-dir-reset]')", 5000);
      const again = await until(`document.querySelector("[data-an-dest]").textContent===${JSON.stringify(home)}`, 5000),
        saved = await js('window.__TAURI_INTERNALS__.invoke("get_settings").then((s)=>s.settings.anim.dir)');
      check("กดที่เดิม กลับไปเก็บที่เดิม", again !== null && saved === "", { รอ: again, ค่าที่จำ: saved });
    }
    rmSync(OUT, { recursive: true, force: true });
  }
  await press("[data-an-cancel]");
  await sleep(500);
  await press("[data-tg-freshx]");
} finally {
  // หลุดกลางทาง โฟลเดอร์ทดสอบไม่ค้างในค่าตั้งของผู้ใช้
  if (await js(`document.querySelector("[data-an-dest]")?.textContent.includes(${JSON.stringify(OUT)})`))
    await js(`document.querySelector("[data-an-dir-reset]")?.click()`);
  if (kindWas) await js(`localStorage.setItem('ms.anim', ${JSON.stringify(kindWas)})`);
  await press("[data-an-cancel]").catch(() => {});
  const back = await keep.restore();
  check("คืนแท็กกับช่วงที่เลือกค้างไว้ครบ", back.แท็กเหมือนเดิม && back.ช่วงใหม่[0] === back.ช่วงใหม่[1], back);
}
c.close();
console.log(bad ? `\nไม่ผ่าน ${bad} ข้อ` : "\nผ่านครบในโปรแกรมจริง");
process.exit(bad ? 1 : 0);
