// part-2 · ส่วนหนึ่งของ check-bugs163.mjs บรรทัด 230 ถึง 531 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักนำเข้าส่วนต่าง ๆ ตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import { MOVIE, SONG, T, avDrop, click, gp, graphOpen, linesOf, nav, over, wait } from "./part-1.mjs";

T[4] = async (p, check) => {
  await graphOpen(p, MOVIE);
  await p.click("[data-view=wave]").catch(() => {});
  await wait(p, 500);
  const bar = await p.evaluate(() => {
    const b = document.querySelector("[data-playbar]");
    const r = b?.getBoundingClientRect();
    return b
      ? {
          h: Math.round(r.height),
          txt: b.innerText,
          over: document.querySelector(".agstick").scrollWidth > document.querySelector(".agstick").clientWidth + 1,
        }
      : null;
  });
  check(
    "163.4 แถบเล่นอยู่ใต้แถวปุ่มมุมมอง สูง 30 จุด มีปุ่มเล่นในหน้านี้ เวลา และความดัง ไม่ล้นขวาที่ 1280",
    !!bar && bar.h === 30 && bar.txt.includes("เล่นในหน้านี้") && /จาก/.test(bar.txt) && /%/.test(bar.txt) && !bar.over,
    JSON.stringify(bar),
  );
  // กราฟไม่ดันหน้าจนต้องเลื่อน (หักความสูงแถบเล่นออกจากความสูงกราฟแล้ว)
  const fit = await p.evaluate(() => {
    const w = document.querySelector("[data-graphscroll]");
    return { sh: w.scrollHeight, ch: w.clientHeight };
  });
  check("163.4 หน้ารูปคลื่นที่ 1280 × 800 ไม่ต้องเลื่อนแนวตั้ง", fit.sh <= fit.ch + 1, JSON.stringify(fit));
  // กดเล่น เวลาเดิน ขอเสียงจากฝั่ง Rust ครบทุกช่อง (5.1 = 6 ช่อง) ขีดตำแหน่งเล่นขึ้นบนกราฟ แถบวัดระดับขึ้นทุกช่อง
  const w0 = await p.evaluate(() => document.querySelector("[data-gplay]").getBoundingClientRect().width);
  await p.click("[data-gplay]");
  await wait(p, 1200);
  const a = await gp(p);
  const w1 = await p.evaluate(() => document.querySelector("[data-gplay]").getBoundingClientRect().width);
  check("163.4 ปุ่มเล่นกว้างเท่าเดิมตอนสลับเป็นปุ่มหยุดชั่วคราว", Math.abs(w0 - w1) < 0.5, JSON.stringify({ w0, w1 }));
  await wait(p, 700);
  const b2 = await gp(p);
  const head = await p.evaluate(() => {
    const h = document.querySelector(".lanes [data-playhead]");
    return h ? { show: h.style.display, left: parseFloat(h.style.left) } : null;
  });
  const meters = await p.evaluate(() => document.querySelectorAll(".lanes [data-meter]").length);
  check(
    "163.4 กดเล่นแล้วกำลังเล่น เวลาเดินหน้า ถอดครบหกช่องของแทร็ก 5.1",
    a.playing && b2.now > a.now + 0.4 && a.names.length === 6,
    JSON.stringify({ a, b2 }),
  );
  check(
    "163.4 ขีดตำแหน่งเล่นขึ้นบนกราฟรูปคลื่นและขยับตามเวลา",
    !!head && head.show === "block" && head.left > 96,
    JSON.stringify(head),
  );
  check("163.4 แถบวัดระดับเสียงขึ้นข้างชื่อช่องครบทุกช่องตอนเล่น", meters === 6, String(meters));
  const lv = await p.evaluate(() =>
    [...document.querySelectorAll(".lanes [data-meter] > i")].map((i) => parseFloat(i.style.height)),
  );
  check("163.4 แถบวัดของช่องที่ดังกว่า (ช่องแรก) ขึ้นสูงกว่าช่องสุดท้าย", lv.length === 6 && lv[0] < lv[5], JSON.stringify(lv));
  // ปุ่มลำโพงปิดช่อง FC ระหว่างเล่น เสียงช่องนั้นเงียบทันที แถบช่องนั้นหยุดนิ่ง
  await p.click("[data-lanetog=C]").catch(async () => {
    await p.click("[data-lane] [data-lanetog]:nth-of-type(1)");
  });
  await wait(p, 300);
  const m = await gp(p);
  check(
    "163.4 ปุ่มลำโพงปิดช่องระหว่างเล่น ช่องนั้นเงียบทันที ช่องอื่นยังดัง",
    m.muted.length === 1 &&
      m.gains.filter((g) => g === 0).length === 1 &&
      m.gains.filter((g) => g === 1).length === 5 &&
      m.playing,
    JSON.stringify(m),
  );
  // กดบนกราฟระหว่างเล่น กระโดดไปเล่นตรงนั้น
  // จุดที่กดคิดจากกรอบของกราฟจริง (canvas ของช่องแรก) ซูมทั้งไฟล์ 1:30:00 สามในสี่คือ 4,050 วินาที
  const cv = await p.evaluate(() => {
    const r = document.querySelector(".lanes .lane:not([data-off]) canvas.cv").getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width };
  });
  await p.mouse.click(cv.x + cv.w * 0.75, cv.y + 20);
  await wait(p, 900);
  const j = await gp(p);
  check(
    "163.4 กดบนกราฟระหว่างเล่น กระโดดไปเล่นตรงจุดที่กด (สามในสี่ของไฟล์ราว 4,050 วินาที)",
    j.playing && Math.abs(j.now - 4050) < 20,
    JSON.stringify({ now: j.now }),
  );
  // เว้นวรรคหยุด จุดเริ่มเล่นครั้งถัดไปคือจุดที่หยุด
  await p.mouse.move(5, 5);
  await p.keyboard.press("Space");
  await wait(p, 300);
  const st = await gp(p);
  const shown = await p.evaluate(() => document.querySelector("[data-gptime] span")?.textContent);
  check(
    "163.4 เว้นวรรคหยุดเล่น ตัวเลขเวลาค้างที่จุดที่หยุด",
    !st.playing && (shown ?? "").startsWith("1:"),
    JSON.stringify({ st, shown }),
  );
  await p.keyboard.press("Space");
  await wait(p, 900);
  const again = await gp(p);
  check(
    "163.4 เว้นวรรคอีกครั้งเล่นต่อจากจุดที่หยุด",
    again.playing && again.now >= j.now,
    JSON.stringify({ again: again.now, stop: j.now }),
  );
  // ความดังลำโพง จำไว้ ไม่เกี่ยวกับแถบวัด
  await p.evaluate(() => {
    const r = document.querySelector("[data-gpvol]");
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    set.call(r, "40");
    r.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await wait(p, 200);
  const vol = await p.evaluate(() => ({
    st: window.__graphPlay().vol,
    saved: localStorage.getItem("ms.graphVol"),
    txt: document.querySelector(".gp-volv")?.textContent,
  }));
  check(
    "163.4 แถบความดังลำโพงปรับเป็น 40% และจำไว้",
    Math.abs(vol.st - 0.4) < 1e-6 && vol.saved === "0.4" && vol.txt === "40%",
    JSON.stringify(vol),
  );
  const vb = await p.locator("label.gp-vol").boundingBox();
  await p.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2);
  await p.mouse.wheel(0, -100);
  await p.mouse.wheel(0, -100);
  await wait(p, 200);
  const wheeled = await p.evaluate(() => document.querySelector(".gp-volv")?.textContent);
  check("1249 หมุนล้อขึ้นสองรอบบนแถบเสียง 40% เป็น 50%", wheeled === "50%", wheeled);
  // เปลี่ยนไปหน้าอื่น หยุดเล่น
  await nav(p, "ชั้นวางหนัง");
  await wait(p, 300);
  check("163.4 ออกจากหน้ากราฟแล้วหยุดเล่น", !(await gp(p)).playing, "");
  await p.evaluate(() => localStorage.removeItem("ms.graphVol"));
  // หน้าวิเคราะห์กับหน้าความดังมีขีดตำแหน่งเล่นด้วย
  await nav(p, "กราฟเสียง");
  await wait(p, 400);
  for (const v of ["spek", "loud"]) {
    await p.click(`[data-view=${v}]`);
    await wait(p, 700);
    await p.click("[data-gplay]");
    await wait(p, 900);
    const h = await p.evaluate(
      () => [...document.querySelectorAll("[data-playhead]")].filter((x) => x.style.display === "block").length,
    );
    check(`163.4 มุมมอง ${v} มีขีดตำแหน่งเล่นตอนเล่น`, h >= 1, String(h));
    await p.click("[data-gplay]");
    await wait(p, 200);
  }
  // กล่อง ⓘ ของแถบเล่น แยกหัวข้อละเรื่อง ตัดบรรทัดตรงรอยต่อความหมาย (หน้าต่าง 1280 × 800)
  await click(p, '[data-info="เล่นเสียงจากกราฟ"]');
  await p.waitForSelector('[data-tip="เล่นเสียงจากกราฟ"]');
  await wait(p, 300);
  const lines = await linesOf((code) => p.evaluate(`(async () => { ${code} })()`), '[data-tip="เล่นเสียงจากกราฟ"]');
  if (process.env.DUMP) console.log(JSON.stringify(lines, null, 1));
  const want = [
    "เล่นเสียงของไฟล์ในหน้านี้เลย โดยมีขีดตำแหน่งเล่นวิ่งไปบนกราฟ ⏎ จึงเห็นว่าเสียงที่ได้ยินอยู่ตรงไหนของกราฟ",
    "กดบนกราฟ ระหว่างเล่น กดตรงไหนก็กระโดดไปเล่นตรงนั้น ⏎ ส่วนตอนหยุด จุดที่กดจะเป็นจุดเริ่มเล่นครั้งถัดไป",
    "ปุ่มลำโพง ช่องที่ปิดลำโพงจะเงียบทันทีระหว่างเล่น ⏎ และแถบวัดระดับของช่องนั้นหยุดนิ่ง",
    "ความดัง ปรับเฉพาะเสียงที่ออกลำโพง ไม่แก้ไฟล์ ⏎ ส่วนแถบวัดระดับข้างชื่อช่องบอกระดับของไฟล์จริงเสมอ",
    "แถบวัดระดับ เขียวคือระดับปกติ เหลืองคือดังใกล้เพดาน ⏎ และแดงคือแตะ 0 dB ซึ่งจุดแดงค้างไว้จนกดล้าง",
    "ปุ่มควบคุม ไปต้นไฟล์ เล่นหรือหยุดชั่วคราว และไปท้ายไฟล์ ⏎ ส่วนปุ่มหยุดจะหยุดแล้วกลับไปจุดที่เริ่มเล่น",
    "เล่นวน เล่นจบแล้วกลับไปเล่นจากจุดเริ่มอีกรอบ จนกว่าจะปิดปุ่มนี้",
  ];
  check(
    "163.4 กล่อง ⓘ เล่นเสียงจากกราฟ แยกหัวข้อละเรื่อง ตัดบรรทัดตรงความหมายทุกหัวข้อ",
    JSON.stringify(lines) === JSON.stringify(want),
    JSON.stringify(lines),
  );
  await p.keyboard.press("Escape");
  // คีย์ลัดอยู่ในทะเบียนกลาง ตั้งใหม่ได้ในหน้าตั้งค่า
  const k = await p.evaluate(async () => {
    const m = await import("/src/lib/keymap.ts");
    const a = m.actionOf("graph.play");
    return a ? { keys: a.keys, group: m.KEY_GROUPS.find((g) => g.id === a.group)?.title } : null;
  });
  check(
    "163.4 คีย์ลัดเล่นหรือหยุดอยู่ในทะเบียนกลาง หมวดหน้ากราฟเสียง ตั้งต้นเป็น Space",
    !!k && k.keys[0] === "Space" && k.group === "หน้ากราฟเสียง",
    JSON.stringify(k),
  );
};

/** 163.5 (เลข 36) ปุ่มเล่นแบบ Audacity เล่น หยุดชั่วคราว หยุด ไปต้นไฟล์ ไปท้ายไฟล์ เล่นวน */
T[5] = async (p, check) => {
  const step = (x) => {
    if (process.env.STEP) console.log("· " + x);
  };
  await graphOpen(p, SONG);
  step("open");
  await p.click("[data-view=wave]").catch(() => {});
  await wait(p, 400);
  const btns = await p.evaluate(() =>
    ["gphome", "gplay", "gpstop", "gpend", "gploop"].map((k) => {
      const b = document.querySelector(`[data-${k}]`);
      return b ? { k, label: b.getAttribute("aria-label") ?? b.innerText.trim(), title: b.title } : null;
    }),
  );
  check(
    "163.5 แถบเล่นมีห้าปุ่ม ไปต้นไฟล์ เล่น หยุด ไปท้ายไฟล์ เล่นวน เรียงตามแบบ Audacity",
    btns.every(Boolean) && btns.map((b) => b.k).join() === "gphome,gplay,gpstop,gpend,gploop",
    JSON.stringify(btns),
  );
  const stopOff = await p.evaluate(() => {
    const b = document.querySelector("[data-gpstop]");
    return { off: b.classList.contains("off"), title: b.title };
  });
  check(
    "163.5 ยังไม่ได้เล่น ปุ่มหยุดกดไม่ได้และบอกเหตุผลติดปุ่ม",
    stopOff.off && stopOff.title.includes("ยังไม่ได้เล่น"),
    JSON.stringify(stopOff),
  );
  // เล่นจากจุดที่กดบนกราฟ (ราวครึ่งไฟล์ 248 วินาที) แล้วหยุดชั่วคราว ขีดค้างที่จุดที่หยุด
  const cv = await p.evaluate(() => {
    const r = document.querySelector(".lanes .lane canvas.cv").getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width };
  });
  await p.mouse.click(cv.x + cv.w * 0.5, cv.y + 20);
  await wait(p, 200);
  await p.click("[data-gplay]");
  await wait(p, 1300);
  await p.click("[data-gplay]");
  await wait(p, 300);
  const pz = await gp(p);
  const head = await p.evaluate(() => document.querySelector(".lanes [data-playhead]")?.style.display);
  const lbl = await p.evaluate(() => document.querySelector("[data-gplay]").innerText.trim());
  check(
    "163.5 หยุดชั่วคราว ขีดตำแหน่งเล่นค้างที่จุดที่หยุด ปุ่มกลับเป็นเล่น",
    !pz.playing && pz.paused && pz.pos > 124 && head === "block" && lbl === "เล่นในหน้านี้",
    JSON.stringify({ pz, head, lbl }),
  );
  await p.click("[data-gplay]");
  await wait(p, 900);
  const rs = await gp(p);
  check(
    "163.5 กดเล่นอีกครั้งเล่นต่อจากจุดที่หยุดชั่วคราว",
    rs.playing && rs.now >= pz.pos && rs.now < pz.pos + 3,
    JSON.stringify({ now: rs.now, pos: pz.pos }),
  );
  // หยุด กลับไปจุดที่เริ่มเล่น (จุดที่กดบนกราฟ) ขีดหาย
  await p.click("[data-gpstop]");
  await wait(p, 300);
  const sp = await gp(p);
  const shown = await p.evaluate(() => document.querySelector("[data-gptime] span")?.textContent);
  check(
    "163.5 ปุ่มหยุด หยุดเล่นแล้วกลับไปจุดที่เริ่มเล่น ตัวเลขเวลาเป็นจุดเริ่ม",
    !sp.playing && !sp.paused && /^2:0[34]\./.test(shown ?? ""),
    JSON.stringify({ sp, shown }),
  );
  // ไปต้นไฟล์ระหว่างเล่น เล่นต่อจากศูนย์
  await p.click("[data-gplay]");
  await wait(p, 600);
  await p.click("[data-gphome]");
  await wait(p, 900);
  const hm = await gp(p);
  check("163.5 ไปต้นไฟล์ระหว่างเล่น เล่นต่อจากต้นไฟล์", hm.playing && hm.now < 2, JSON.stringify(hm.now));
  // ไปท้ายไฟล์ หยุดเล่น เวลาเป็นความยาวไฟล์
  await p.click("[data-gpend]");
  await wait(p, 300);
  const en = await gp(p);
  const endTxt = await p.evaluate(() => document.querySelector("[data-gptime] span")?.textContent);
  check(
    "163.5 ไปท้ายไฟล์ หยุดเล่น เวลาเป็นท้ายไฟล์ 4:08",
    !en.playing && (endTxt ?? "").startsWith("4:08"),
    JSON.stringify({ en, endTxt }),
  );
  // เล่นวน เปิดแล้วจำไว้ เล่นจากใกล้ท้ายไฟล์ จบแล้ววนกลับไปจุดเริ่ม
  await p.click("[data-gploop]");
  await wait(p, 200);
  const lp = await p.evaluate(() => ({
    on: document.querySelector("[data-gploop]").getAttribute("aria-pressed"),
    saved: localStorage.getItem("ms.graphLoop"),
  }));
  check("163.5 ปุ่มเล่นวนเปิดแล้วเป็นสีที่เลือก และจำไว้", lp.on === "true" && lp.saved === "1", JSON.stringify(lp));
  await p.mouse.click(cv.x + cv.w * (246.5 / 248), cv.y + 20);
  await wait(p, 200);
  await p.click("[data-gplay]");
  await wait(p, 3200);
  const lo = await gp(p);
  check(
    "163.5 เล่นวน เล่นจบไฟล์แล้วกลับไปเล่นจากจุดเริ่มอีกรอบ",
    lo.playing && lo.now > 245 && lo.now < 248,
    JSON.stringify(lo.now),
  );
  await click(p, "[data-gploop]");
  await click(p, "[data-gpstop]");
  await wait(p, 200);
  await p.evaluate(() => localStorage.removeItem("ms.graphLoop"));
  // คีย์ลัดของปุ่มควบคุมอยู่ในทะเบียนกลาง ตั้งได้ในหน้าตั้งค่า
  const k = await p.evaluate(async () => {
    const m = await import("/src/lib/keymap.ts");
    return ["graph.stop", "graph.home", "graph.end", "graph.loop"].map((id) => !!m.actionOf(id));
  });
  check("163.5 คำสั่ง หยุด ไปต้นไฟล์ ไปท้ายไฟล์ เล่นวน อยู่ในทะเบียนคีย์ลัด ตั้งเองได้", k.every(Boolean), JSON.stringify(k));
};

/** 163.6 (เลข 39) หน้าบิตเรตตอนดูแทร็กเสียง มีรูปคลื่นเสียงใต้แถบภาพรวม พับเก็บได้ */
const brAudio = async (p) => {
  // ระบบจำลองมีข้อมูลบิตเรตของวิดีโออย่างเดียว ตัวตรวจสลับคำตอบให้เป็นแทร็กเสียงของไฟล์เพลง
  await over(p, "bitrate_tracks", "return [{ id: 'a0', label: 'เสียง 1 FLAC' }];");
  await over(
    p,
    "bitrate_start",
    "const r = await window.__fxOverBase.bitrate_start(a); return { ...r, kind: 'audio', track: 'a0', tracks: [{ id: 'a0', label: 'เสียง 1 FLAC' }], codec: 'flac', channels: 2, sample_rate: 44100, video: 0, audio: 1, layout: 'stereo' };",
  );
  await nav(p, "บิตเรต");
  await wait(p, 300);
  await avDrop(p, SONG);
  await p.waitForSelector("[data-brnplot]", { timeout: 15000 });
  await wait(p, 1500);
};

export { brAudio };
