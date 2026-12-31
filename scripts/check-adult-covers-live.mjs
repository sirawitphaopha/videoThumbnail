// ไล่ทุกที่ที่ขึ้นปกหนังผู้ใหญ่ในโปรแกรมจริง วัดว่าบนจอเห็นปกเต็มใบไหม ทั้งปกตั้งและปกนอน (BUGS ข้อ 694.7)
// เปิดโปรแกรมก่อน แล้วรัน node scripts/check-adult-covers-live.mjs · ไม่พิมพ์ชื่อเรื่อง ไม่ถ่ายภาพ ไม่แก้ไฟล์ จบแล้วคืนค่าตั้งดูปกกับแบบชั้นเดิม
// ตัดขอบไม่เกิน 2% นับว่าเต็มใบ (รูปจากเว็บสูงต่างกัน 1 ถึง 2 จุด) · บีบคือรูปถูกยืดจนสัดส่วนเปลี่ยน
import { connect, sleep } from "./lib/cdp-client.mjs";
const c = await connect(),
  js = (s) => c.evaluate(s),
  inv = (cmd, a = {}) => js(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(a)})`);
let pass = 0,
  fail = 0;
const check = (name, ok, got = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✅" : "❌"} ${name}${got === "" ? "" : `  ${JSON.stringify(got)}`}`);
};
const nav = async (t) => {
  await js(
    `[...document.querySelectorAll('[data-navbar] button')].find((x)=>x.querySelector('.navtxt')?.textContent.trim()===${JSON.stringify(t)})?.click()`,
  );
  await sleep(1500);
};
const seg = async (label, i) => {
  const n = await js(
    `(()=>{const s=[...document.querySelectorAll('.seg[aria-label=${JSON.stringify(label)}]')].find((e)=>e.offsetParent),b=s?.querySelectorAll('button')[${i}];b?.click();return !!b})()`,
  );
  await sleep(1300);
  return n;
};
/** วัดรูปที่เห็นในกล่อง sel · cut สัดส่วนที่โดนตัดมากสุด squash สัดส่วนที่ถูกยืดมากสุด */
const measure = (sel) =>
  js(
    `(()=>{const r=[...document.querySelectorAll(${JSON.stringify(sel)})].filter((i)=>i.offsetParent&&i.naturalWidth>20).map((i)=>{const b=i.getBoundingClientRect(),a=i.offsetWidth/i.offsetHeight,n=i.naturalWidth/i.naturalHeight,d=1-Math.min(a/n,n/a),f=getComputedStyle(i).objectFit,box=i.closest('.cover,.javact-mthumb')?.getBoundingClientRect();return {cut:f==='cover'?d:0,squash:f==='fill'?d:0,over:box?Math.max(0,b.width-box.width,b.height-box.height):0,n}});return {n:r.length,ตัด:+(Math.max(0,...r.map((x)=>x.cut))*100).toFixed(1),บีบ:+(Math.max(0,...r.map((x)=>x.squash))*100).toFixed(1),ล้น:Math.round(Math.max(0,...r.map((x)=>x.over))),นอน:r.filter((x)=>x.n>1.2).length}})()`,
  );
const cols = () =>
  js(
    `(()=>{const R=[...document.querySelectorAll('[data-shelf]')].filter((e)=>e.offsetParent).flatMap((s)=>[...s.children].filter((e)=>!e.matches('.shelf-day')).reduce((l,e)=>(e.hasAttribute('data-rowend')?l.push([]):l.at(-1).push(e),l),[[]])).filter((l)=>l.length).map((l)=>l.map((e)=>e.querySelector('.cover').getBoundingClientRect()));let off=0;for(const r of R)r.forEach((b,i)=>{if(R[0][i]&&Math.abs(R[0][i].x-b.x)>0.6)off++});const w=R.flat().map((b)=>b.width);return {แถว:R.map((r)=>r.length),ไม่ตรง:off,ช่อง:w.length?+(R[0][0].width/R[0][0].height).toFixed(3):0,ต่าง:+(Math.max(...w)-Math.min(...w)).toFixed(1)}})()`,
  );
const good = (m, wide) => m.n > 0 && m.ตัด <= 2 && m.บีบ <= 2 && m.ล้น === 0 && (!wide || m.นอน > 0);
const s0 = (await inv("get_settings")).settings,
  keep = {
    coverOrient: s0.coverOrient ?? "tall",
    viewMode: s0.viewMode ?? "grid",
    coverSize: s0.coverSize ?? "m",
    sort: s0.sort,
  };
try {
  // เรียงแบบไม่มีปกก่อนไว้ แถวบนไม่มีรูปให้วัดสักแถว ตรวจตามชื่อแล้วคืนแบบเดิม (BUGS ข้อ 1447)
  await inv("set_settings", { patch: { sort: "name-asc" } });
  await js("location.reload()").catch(() => {});
  await sleep(5000);
  for (const [orient, name] of [
    ["tall", "ปกตั้ง"],
    ["wide", "ปกนอน"],
  ]) {
    const wide = orient === "wide",
      slot = wide ? 800 / 538 : 0.705;
    // ปกที่เก็บไว้ต้องเป็นปกเต็มใบก่อน จอจึงจะเห็นเต็มใบได้ · ปกนอนที่พี่กันครอปเองไม่นับ
    const st = await inv("jav_cover_list");
    check(
      `${name} ในคลัง ไม่มีใบที่ถูกบีบหรือโดนตัดขอบ`,
      st.filter((r) => r.squeezed).length === 0,
      st.filter((r) => r.squeezed).length,
    );
    await nav("คลังหนังผู้ใหญ่");
    check(`${name} มีปุ่มสลับ`, await seg("ดูปก", wide ? 1 : 0));
    for (const size of [
      ["grid", "ชั้น"],
      ["table", "ตาราง"],
    ]) {
      await seg("มุมมอง", size[0] === "grid" ? 0 : 2); // อันกลางคือสันกล่อง (BUGS ข้อ 1385)
      for (const [k, sz] of ["เล็ก", "กลาง", "ใหญ่"].entries()) {
        await seg("ขนาดปก", k);
        const m = await measure(size[0] === "grid" ? "[data-shelf] .cover img" : ".lv .th");
        check(`คลังหนังผู้ใหญ่ ${size[1]} ขนาด${sz} ${name} เห็นเต็มใบ`, good(m, wide), m);
      }
      await js(`window.__TAURI_INTERNALS__.invoke('set_settings',{patch:{}})`);
      if (size[0] === "grid") {
        const k = await cols();
        check(
          `คลังหนังผู้ใหญ่ ${name} ช่อง ${slot.toFixed(3)} เท่ากันทุกใบ คอลัมน์ตรงทุกแถว`,
          Math.abs(k.ช่อง - slot) < 0.01 && k.ไม่ตรง === 0 && k.ต่าง < 0.6,
          k,
        );
      }
    }
    await seg("มุมมอง", 0);
    const n = await js(
      "[...document.querySelectorAll('[data-shelf] .book .cover.has-img')].filter((e)=>e.offsetParent).length",
    );
    let worst = { n: 0, ตัด: 0, บีบ: 0, ล้น: 0, นอน: 0 };
    for (let i = 0; i < n; i++) {
      await js(
        `[...document.querySelectorAll('[data-shelf] .book .cover.has-img')].filter((e)=>e.offsetParent)[${i}]?.closest('.book').click()`,
      );
      await sleep(350);
      const m = await measure(".dposter");
      for (const k of Object.keys(worst))
        worst[k] = k === "n" || k === "นอน" ? worst[k] + m[k] : Math.max(worst[k], m[k]);
    }
    check(`แผงรายละเอียด ${name} ครบทุกเรื่อง เห็นเต็มใบ`, worst.n >= n && good(worst, wide), worst);
    await c.key("Escape");
    await nav("นักแสดง");
    await js("[...document.querySelectorAll('.javact-card')].find((e)=>e.offsetParent)?.click()");
    await sleep(1200);
    const a = await measure(".javact-mthumb img"),
      g = await measure("[data-javgrid] .cover img");
    check(`หน้านักแสดง ${name} รูปเล็กในแผงขวาเห็นเต็มใบ`, a.n === 0 || good(a, false), a);
    check(`หน้านักแสดง ${name} ชั้นหนังเห็นเต็มใบ`, g.n === 0 || good(g, false), g);
  }
} finally {
  await inv("set_settings", { patch: keep }).catch((e) => console.log("คืนค่าตั้งไม่ได้", String(e)));
  await js("location.reload()").catch(() => {});
}
console.log(`\nผ่าน ${pass} ตก ${fail}`);
process.exit(fail ? 1 : 0);
