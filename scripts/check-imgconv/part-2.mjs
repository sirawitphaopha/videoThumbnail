// part-2 · ส่วนหนึ่งของ check-imgconv.mjs เนื้อในบล็อก try บรรทัด 598 ถึง 898 ของไฟล์เดิม (แบ่งไฟล์ BUGS ข้อ 936)
// ไฟล์หลักเรียกตามลำดับเดิม ทำงานเหมือนตอนอยู่ไฟล์เดียว
import {
  BADIDX,
  DUMP,
  HDDVD,
  MKV,
  SHOT,
  SUP,
  TIPS,
  TMP,
  c,
  caps,
  check,
  click,
  closeDlg,
  dd,
  esc,
  existsSync,
  num,
  openDlg,
  openSub,
  pathNow,
  prevDone,
  probe,
  q,
  readFileSync,
  rowsOk,
  seg,
  sleep,
  sw,
  tipLines,
  waitFor,
} from "./head.mjs";

check(
  "ปิดแล้วเปิดใหม่กับไฟล์เดิม ภาพต้นฉบับโหลดใหม่ ไม่ค้างเป็นโครงจาง",
  await waitFor("return !!document.querySelector('[data-icv-frame=src] img')", 20000),
);
await click("[data-icv-reset]");
await sleep(200);
const reset = await q(
  "return [document.querySelector('[data-icv] button.switch[aria-label=\"เปลี่ยนขนาดจอ\"]').getAttribute('aria-checked'), document.querySelector('[data-icv] [data-style-num=icv-delay]').value]",
);
check("ปุ่มค่าตั้งต้นปิดขนาดจอและเลื่อนเวลาเป็น 0", reset[0] === "false" && reset[1] === "0", reset.join(" "));
await esc();
await sleep(300);
const escd = await q("return [!!document.querySelector('[data-icv]'), !!document.querySelector('[data-subviewer]')]");
check("Esc ปิดเฉพาะหน้าต่างแปลง ตัวดูซับยังอยู่", !escd[0] && escd[1], escd.join(" "));

/* ---------------------------------------------------------------- Subtitle Edit */
await openDlg();
await prevDone();
// ตั้งเลื่อนเวลาติดลบกับ BDSup2Sub++ แล้วสลับเป็น Subtitle Edit · ช่องบอกว่าใช้ไม่ได้ ปุ่มแปลงกดไม่ได้พร้อมเหตุผล (AUDIT-2026-12-12 ข้อ 23 · BUGS ข้อ 443.3)
await click('[data-icv-engine="bdsup"]');
await sleep(200);
await num("icv-delay", -500);
await sleep(100);
await click('[data-icv-engine="seconv"]');
await sleep(300);
const dneg = await q(
  "const b = document.querySelector('[data-icv-go]'); return { bad: !!document.querySelector('[data-icv-delay-bad]'), dis: b?.getAttribute('aria-disabled') === 'true', why: b?.title ?? '' };",
);
check("ข้อ 23 เลื่อนเวลาติดลบแล้วสลับเป็น Subtitle Edit ช่องบอกว่าใช้ไม่ได้", dneg.bad, JSON.stringify(dneg));
check(
  "ข้อ 23 ปุ่มแปลงกดไม่ได้ เหตุผลบอกว่า Subtitle Edit เลื่อนให้เร็วขึ้นไม่ได้",
  dneg.dis && dneg.why.includes("เลื่อนเวลาให้เร็วขึ้นไม่ได้"),
  JSON.stringify(dneg),
);
await num("icv-delay", 0);
await sleep(100);
const se = await q(
  "return { note: !!document.querySelector('[data-icv-se-note]'), res: !!document.querySelector('[data-icv-row=res]'), fps: !!document.querySelector('[data-icv-row=fps]'), move: !!document.querySelector('[data-icv-row=move-y]'), forced: [...document.querySelector('[data-icv] .seg[aria-label=\"ภาพที่แปลง\"]').querySelectorAll('button')].map((b) => b.innerText.trim()).join(',') };",
);
check(
  "Subtitle Edit ซ่อนขนาดจอ อัตราเฟรม ตำแหน่ง และบอกเหตุผล",
  se.note && !se.res && !se.fps && !se.move,
  JSON.stringify(se),
);
check("Subtitle Edit เลือกซับบังคับได้สองแบบ", se.forced === "ทุกภาพ,เฉพาะซับบังคับ", se.forced);
await num("icv-delay", 300);
await sleep(100);
await num("icv-delay", -500);
await sleep(100);
await q("document.querySelector('[data-icv] [data-style-num=icv-delay]').blur(); return 1;");
await sleep(100);
const neg = await q("return document.querySelector('[data-icv] [data-style-num=icv-delay]').value");
check("Subtitle Edit เลื่อนเวลาถอยหลังไม่ได้ ค่าลบเป็น 0", neg === "0", neg);
check(
  "ภาพตัวอย่างของ Subtitle Edit ขึ้น",
  (await prevDone()) && (await q("return !!document.querySelector('[data-icv-frame=out] img')")),
);
await rowsOk("Subtitle Edit");
await c.shot(`${SHOT}/06-SubtitleEdit.png`, ".dlg", 6);
await click('[data-icv-engine="bdsup"]');
await sleep(200);
await closeDlg();

/* ---------------------------------------------------------------- ไฟล์ที่ BDSup2Sub++ อ่านไม่ได้ (BUGS 128) */
// BDSup2Sub++ หยุดทำงานกับไฟล์นี้ การ์ดจางกดไม่ได้พร้อมเหตุผล แล้วใช้ Subtitle Edit แทนเอง เฉพาะไฟล์นี้ ค่าที่จำไว้ยังเป็น BDSup2Sub++
check("เปิด VobSub รุ่นเก่าที่ BDSup2Sub++ อ่านไม่ได้", await openSub(BADIDX));
const engSaved = () =>
  q("try { return JSON.parse(localStorage.getItem('imgconv-opts') || '{}').engine ?? 'bdsup'; } catch { return '?'; }");
check("ก่อนเปิดหน้าต่าง ตัวแปลงที่จำไว้เป็น BDSup2Sub++", (await engSaved()) === "bdsup", await engSaved());
await openDlg();
const engState = () =>
  q(
    "const b = document.querySelector('[data-icv-engine=bdsup]'), s = document.querySelector('[data-icv-engine=seconv]'); return { bad: b.hasAttribute('data-icv-bdbad'), off: b.classList.contains('off'), dis: b.getAttribute('aria-disabled'), note: b.querySelector('.small').innerText.trim(), title: b.title, se: s.getAttribute('aria-checked'), bd: b.getAttribute('aria-checked'), seNote: !!document.querySelector('[data-icv-se-note]') };",
  );
check(
  "BDSup2Sub++ อ่านไม่ได้ สลับไปใช้ Subtitle Edit เอง ภาพตัวอย่างขึ้นโดยไม่ต้องกดอะไร",
  (await waitFor(
    "return !!document.querySelector('[data-icv-frame=out] img') && !document.querySelector('[data-icv-wait]')",
    120000,
  )) && !(await q("return !!document.querySelector('[data-icv-prev-err]')")),
  await q("return document.querySelector('[data-icv-prev-err]')?.innerText ?? ''"),
);
const eb = await engState();
check(
  "การ์ด BDSup2Sub++ จางกดไม่ได้ บอกเหตุผลบนการ์ดและตอนชี้ การ์ด Subtitle Edit ถูกเลือก ตัวเลือกที่ Subtitle Edit ทำไม่ได้ซ่อน",
  eb.bad &&
    eb.off &&
    eb.dis === "true" &&
    eb.note === "อ่านไฟล์นี้ไม่ได้ จึงใช้ Subtitle Edit แทน" &&
    eb.title === eb.note &&
    eb.se === "true" &&
    eb.bd === "false" &&
    eb.seNote,
  JSON.stringify(eb),
);
check("การ์ดที่จางไม่มีป้ายแนะนำ", !(await q("return !!document.querySelector('[data-icv-engine=bdsup] .icv-badge')")));
check(
  "ไม่มีปุ่มใช้ Subtitle Edit แทนให้กดเองแล้ว",
  !(await q("return !!document.querySelector('[data-icv-use-se], [data-icv-use-se2]')")),
);
check("สลับเฉพาะไฟล์นี้ ตัวแปลงที่จำไว้ยังเป็น BDSup2Sub++", (await engSaved()) === "bdsup", await engSaved());
await click('[data-icv-engine="bdsup"]');
await sleep(300);
check("กดการ์ด BDSup2Sub++ ที่จางอยู่ ไม่เปลี่ยนกลับ", (await engState()).se === "true");
const cardH = await q(
  "return [...document.querySelectorAll('[data-icv-engine]')].map((b) => Math.round(b.getBoundingClientRect().height))",
);
check(
  "การ์ดสองใบสูงเท่ากันตอนขึ้นเหตุผล ข้อความบนการ์ดไม่ตกบรรทัด",
  cardH[0] === cardH[1] &&
    (await q(
      "const n = document.querySelector('[data-icv-engine=bdsup] .small'); return n.scrollWidth <= n.clientWidth + 1 && n.getClientRects().length === 1;",
    )),
  JSON.stringify(cardH),
);
await waitFor("return !!document.querySelector('[data-icv-frame=src] img')", 60000);
const capVob = (await caps())[0];
check("ป้ายภาพต้นฉบับบอกเป็น VobSub จอ 720 × 480", capVob === "ต้นฉบับเป็น VobSub จอ 720 × 480", capVob);
await c.shot(`${SHOT}/07-อ่านไม่ได้-สลับเป็นSubtitleEdit.png`, ".dlg", 6);
await c.shot(`${SHOT}/07b-การ์ดตัวแปลง-จาง.png`, ".icv-engs", 10);
const outSe = `${TMP}/ผลจาก Subtitle Edit.sup`;
await q(`window.__imgTarget = ${JSON.stringify(outSe)}; return 1;`);
await seg("ชนิดไฟล์", "PGS .sup");
await sleep(100);
await click("[data-icv-browse]");
await sleep(200);
await click("[data-icv-go]");
check(
  "แปลงด้วย Subtitle Edit เสร็จ",
  (await waitFor(
    "return !!document.querySelector('[data-icv-done]') || !!document.querySelector('[data-icv-err]')",
    120000,
  )) && (await q("return !!document.querySelector('[data-icv-done]')")),
  await q("return document.querySelector('[data-icv-status]')?.innerText ?? ''"),
);
const pse = existsSync(outSe) ? probe(outSe) : {};
check("ไฟล์ .sup ที่ได้ ffprobe อ่านเป็น hdmv_pgs_subtitle", pse.codec_name === "hdmv_pgs_subtitle", JSON.stringify(pse));
await c.shot(`${SHOT}/08-SubtitleEdit-แปลงเสร็จ.png`, ".dlg", 6);
await closeDlg();
// กดแปลงทันทีก่อนภาพตัวอย่างรู้ว่าอ่านไม่ได้ (ภาพตัวอย่างรอหยุดปรับ 600 มิลลิวินาที) ตอนแปลงล้มต้องแปลงซ้ำด้วย Subtitle Edit เอง ไม่ขึ้นกล่องแดง
await openDlg();
const outFast = `${TMP}/แปลงเร็วก่อนภาพตัวอย่าง.sup`;
await q(`window.__imgTarget = ${JSON.stringify(outFast)}; return 1;`);
check(
  "เปิดหน้าต่างใหม่กับไฟล์เดิม เริ่มที่ BDSup2Sub++ ตามที่จำไว้",
  (await engState()).bd === "true",
  JSON.stringify(await engState()),
);
await click("[data-icv-browse]");
await sleep(120);
await click("[data-icv-go]");
check(
  "กดแปลงก่อนภาพตัวอย่างเสร็จ BDSup2Sub++ ล้มแล้วแปลงซ้ำด้วย Subtitle Edit จนเสร็จ ไม่ขึ้นกล่องแปลงไม่สำเร็จ",
  (await waitFor(
    "return !!document.querySelector('[data-icv-done]') || !!document.querySelector('[data-icv-err]')",
    120000,
  )) &&
    (await q("return !!document.querySelector('[data-icv-done]') && !document.querySelector('[data-icv-err]')")) &&
    existsSync(outFast) &&
    probe(outFast).codec_name === "hdmv_pgs_subtitle",
  await q("return document.querySelector('[data-icv-status]')?.innerText ?? ''"),
);
check(
  "หลังแปลงซ้ำ การ์ด BDSup2Sub++ จางและการ์ด Subtitle Edit ถูกเลือก",
  (await engState()).bad && (await engState()).se === "true",
  JSON.stringify(await engState()),
);
await closeDlg();

/* ---------------------------------------------------------------- ซับภาพของแผ่น HD DVD (BUGS 129) */
// เดิมหน้าซับไตเติลขึ้นว่าอ่านไฟล์ไม่ได้ เพราะ mkvmerge ไม่รู้จัก · ตอนนี้ BDSup2Sub++ แปลงเป็น PGS ไว้ในโฟลเดอร์ทำงานให้ตัวดูซับรูปถอดภาพ
const hdBefore = readFileSync(HDDVD);
check(
  "เปิดซับ HD DVD ในหน้าซับไตเติลได้ ตัวดูซับรูปภาพมีปุ่มแปลงซับภาพ",
  await openSub(HDDVD),
  await q("return document.querySelector('[data-subpage] .stat.bad, .sub-err, [data-sub-err]')?.innerText ?? ''"),
);
// ไฟล์ซับเดี่ยวไม่มีปุ่มเลือกแทร็ก ชนิดซับบอกที่หัวตัวดูซับรูปภาพ
const hdHead = await q(
  "return document.querySelector('.sv-imghead .small')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''",
);
check(
  "หัวตัวดูซับบอกว่าเป็นซับรูปภาพแบบ HD DVD (ถอดไว้แล้วมีจำนวนภาพต่อท้าย)",
  /^ซับที่เพิ่มเข้ามาเป็นซับรูปภาพแบบ HD DVD( มี [\d,]+ ภาพ)?$/.test(hdHead),
  hdHead,
);
check(
  "ภาพซับขึ้นในตัวดูซับรูปภาพ",
  await waitFor("return document.querySelectorAll('[data-subviewer][data-mode=image] img').length > 0", 60000),
  String(await q("return document.querySelectorAll('[data-subviewer][data-mode=image] img').length")),
);
await c.shot(`${SHOT}/10-HD-DVD-ตัวดูซับ.png`, "[data-subviewer]", 6);
await openDlg();
check(
  "หน้าต่างแปลงซับภาพของซับ HD DVD ภาพตัวอย่างของผลขึ้นด้วย BDSup2Sub++",
  (await prevDone(90000)) &&
    (await q(
      "return !!document.querySelector('[data-icv-frame=out] img') && !document.querySelector('[data-icv-prev-err]') && document.querySelector('[data-icv-engine=bdsup]').getAttribute('aria-checked') === 'true'",
    )),
  await q("return document.querySelector('[data-icv-prev-err]')?.innerText ?? ''"),
);
check("ภาพต้นฉบับขึ้นจากตัวถอดเดิม", await waitFor("return !!document.querySelector('[data-icv-frame=src] img')", 60000));
const hdCaps = await caps();
check("ป้ายภาพบอกต้นฉบับเป็น HD DVD จอ 720 × 576", hdCaps[0] === "ต้นฉบับเป็น HD DVD จอ 720 × 576", hdCaps.join(" | "));
const hdIntro = await q(
  "return document.querySelector('[data-icv] .icv-intro')?.innerText.replace(/\\s+/g, ' ').trim() ?? ''",
);
check("คำอธิบายบนหน้าต่างบอกว่าแปลงซับภาพ HD DVD", hdIntro.startsWith("แปลงซับภาพ HD DVD เป็นไฟล์ชนิดอื่น"), hdIntro);
const outHd = `${TMP}/จาก HD DVD.sup`;
await q(`window.__imgTarget = ${JSON.stringify(outHd)}; return 1;`);
await click("[data-icv-browse]");
await sleep(200);
await click("[data-icv-go]");
check(
  "แปลงซับ HD DVD เป็น PGS เสร็จ ได้ 630 ภาพ",
  (await waitFor(
    "return !!document.querySelector('[data-icv-done]') || !!document.querySelector('[data-icv-err]')",
    120000,
  )) && /630 ภาพ/.test(await q("return document.querySelector('[data-icv-done]')?.innerText ?? ''")),
  await q("return document.querySelector('[data-icv-status]')?.innerText ?? ''"),
);
const phd = existsSync(outHd) ? probe(outHd) : {};
check(
  "ไฟล์ที่ได้ ffprobe อ่านเป็น hdmv_pgs_subtitle จอ 720 × 576",
  phd.codec_name === "hdmv_pgs_subtitle" && phd.width === 720 && phd.height === 576,
  JSON.stringify(phd),
);
check("ไฟล์ซับ HD DVD ต้นฉบับไม่ถูกแตะ", Buffer.compare(readFileSync(HDDVD), hdBefore) === 0);
await c.shot(`${SHOT}/11-HD-DVD-แปลงเสร็จ.png`, ".dlg", 6);
await closeDlg();

/* ---------------------------------------------------------------- ซับรูปในไฟล์ MKV */
await q(`window.__subClear(); window.__subOpen(${JSON.stringify(MKV)}); return 1;`);
// แทร็กเลือกจากดรอปดาวน์ในแถบชื่อโปรแกรม (BUGS ข้อ 149)
await waitFor("return (window.__subTracks?.().list.length ?? 0) > 0", 30000);
await q(
  "const k = window.__subTracks().list.findIndex((x) => /PGS|VobSub/.test(x)); if (k >= 0) window.__subPick(k); return 1;",
);
check("ซับรูปในไฟล์ MKV มีปุ่มแปลงซับภาพ", await waitFor("return !!document.querySelector('[data-imgconv-open]')", 30000));
await openDlg();
await sleep(400);
const pm = await pathNow();
check(
  "ที่เก็บของซับในหนังตั้งเป็นชื่อหนังต่อภาษาข้างไฟล์หนัง",
  /ซับรูป \(2024\)\.[a-z]{3}\.sup$/.test(pm.replace(/\\/g, "/")) && pm.replace(/\\/g, "/").startsWith(TMP),
  pm,
);
check(
  "ภาพตัวอย่างของซับในหนังขึ้น",
  (await prevDone(90000)) && (await q("return !!document.querySelector('[data-icv-frame=out] img')")),
);
check(
  "ไฟล์ถัดไปกลับมาใช้ BDSup2Sub++ ตามที่จำไว้ การ์ดไม่จาง (BUGS 128)",
  await q(
    "const b = document.querySelector('[data-icv-engine=bdsup]'); return b.getAttribute('aria-checked') === 'true' && !b.classList.contains('off') && !b.hasAttribute('data-icv-bdbad');",
  ),
);
await closeDlg();

/* ---------------------------------------------------------------- กล่อง ⓘ */
await openSub(SUP);
await openDlg();
await prevDone();
await seg("ชนิดไฟล์", "VobSub .idx");
await sw("ย้ายตำแหน่ง", true);
await sleep(100);
await dd("ย้ายแนวตั้ง", "ย้ายเข้าในภาพ");
await sleep(300);
const titles = await q("return [...document.querySelectorAll('[data-icv] .infob')].map((b) => b.dataset.info)");
check("กล่อง ⓘ ครบทุกตัวเลือก (21 กล่องตอนเปิด VobSub กับย้ายเข้าในภาพ)", titles.length === 21, titles.join(", "));
for (const t of titles) {
  const got = await tipLines(t);
  if (DUMP) {
    console.log(`  ${JSON.stringify(t)}: ${JSON.stringify(got)},`);
    continue;
  }
  check(`กล่อง ⓘ ${t} ตัดบรรทัดตรงที่อ่านไว้`, JSON.stringify(got) === JSON.stringify(TIPS[t]), JSON.stringify(got));
}
await sw("ย้ายตำแหน่ง", false);
await closeDlg();

/* ---------------------------------------------------------------- จอใหญ่ */
await c.send("Emulation.setDeviceMetricsOverride", {
  width: 1920,
  height: 1032,
  deviceScaleFactor: 1,
  mobile: false,
});
await sleep(300);
await openDlg();
await prevDone();
await sleep(300);
const big = await q(
  "const d = document.querySelector('.dlg:has([data-icv])').getBoundingClientRect(); return [Math.round(d.width), Math.round(d.height)];",
);
check("หน้าต่าง 1920 × 1032 กว้าง 1120 สูง 984 (ความสูงจอลบ 48)", big[0] === 1120 && big[1] === 984, big.join(" × "));
await rowsOk("จอ 1920");
await c.shot(`${SHOT}/09-จอ1920.png`, ".dlg", 6);
await closeDlg();

export {
  reset,
  escd,
  dneg,
  se,
  neg,
  engSaved,
  engState,
  eb,
  cardH,
  capVob,
  outSe,
  pse,
  outFast,
  hdBefore,
  hdHead,
  hdCaps,
  hdIntro,
  outHd,
  phd,
  pm,
  titles,
  big,
};
