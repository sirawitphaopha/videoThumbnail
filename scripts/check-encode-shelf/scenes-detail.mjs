// ฉากของแผงรายละเอียด ก่อนกับหลังทีละบรรทัด ค่าที่ต่างจากชุด คำสั่งเต็ม คัดลอก คำตอบที่มาช้า (BUGS ข้อ 1105 · ข้อตกลง 1.5 หัวข้อ 3)
import { fmtSize, savedPercent, spans } from "./expect.mjs";
import { ES } from "./names.mjs";

const flat = (s) => s.replace(/\s+/g, " ").trim();
const more = (t, id) => t.enc((id) => window.__enc.commands.venc_shelf_more({ id }), id);
/** ข้อความของแต่ละบรรทัดที่เทียบก่อนกับหลัง คิดจากคำตอบของ Rust */
const LINES = {
  container: (f) => f.container,
  codec: (f) => ({ h264: "H.264", hevc: "H.265", av1: "AV1" })[f.codec],
  frame: (f) => `${f.width} × ${f.height}`,
  bits: (f) => `${f.bits} บิต`,
  hdr: (f) => (f.hdr ? "HDR10" : "SDR"),
  fps: (f) => `${f.fps}`,
  kbps: (f) => `${f.kbps.toLocaleString("en-US")} kbps`,
  audio: (f) => f.audio,
  size: (f) => fmtSize(f.size),
};
const pair = async (t, field) => {
  const [old, now] = await Promise.all(["old", "new"].map((w) => t.text(`${ES.row(field)} [data-es-${w}]`)));
  return [flat(old), flat(now)];
};

async function facts(t) {
  await t.part("ก่อนกับหลัง", async () => {
    await t.open("enc-n-tall");
    const { before, after, changed, commands, score, item } = await more(t, "enc-n-tall"),
      text = flat(await t.text(ES.detail)),
      percent = Math.round(savedPercent(item));
    for (const [field, say] of Object.entries(LINES)) {
      const got = await pair(t, field),
        want = [say(before), say(after)];
      t.check(
        `บรรทัด ${field} ก่อนกับหลังตรงกับ Rust`,
        want.every((w, i) => got[i].includes(w)),
        { ได้: got, ต้องได้: want },
      );
    }
    t.check("แผงมีชื่อเรื่อง", text.includes(item.title), text.slice(0, 120));
    t.check(`แผงบอกว่าเล็กลง ${percent}%`, text.includes(`${percent}%`), text);
    t.check("บอกเวลาที่ใช้แปลง", spans(item.took).test(text), text);
    t.check("บอกแรมสูงสุดของตัวเข้ารหัส", flat(await t.text('[data-es-out="ram"] dd')).includes("1.23 GB"), text);
    t.check("บอกความเร็วเป็นเฟรมต่อวินาที", text.includes(String(item.fps)), text);
    t.check("บอกคะแนนภาพ", /vmaf/i.test(text) && text.includes(String(score.value)), text);
    t.check("บอกว่าแก้จากชุดไหน", text.includes(item.presetName), text);
    for (const { name, from, to } of changed) {
      const said = flat(await t.text(ES.changed(name))).toLowerCase();
      t.check(`ค่าที่ต่างจากชุด ${name} บอกทั้งเดิมกับใหม่`, said.includes(from) && said.includes(to), said);
      t.check(`ค่าที่ต่างจากชุด ${name} มีความหมายไทย`, /[ก-๙]{3}/.test(said) && !said.includes("rate."), said);
    }
    const cmd = await t.text(ES.cmd);
    t.check(
      "คำสั่งเต็มตรงกับที่รันจริงทุกตัวอักษร",
      commands.every((c) => cmd.includes(c)),
      cmd,
    );
    await t.layout("แผงรายละเอียด", ES.detail);
    await t.shot("แผง-ปกตั้ง");
  });
  await t.part("คัดลอกคำสั่ง", async () => {
    const { commands } = await more(t, "enc-n-tall");
    await t.enc(() => navigator.clipboard.writeText("ของเก่า"));
    const all = t.page.locator(`${ES.copy}:visible`);
    let got = "";
    for (let i = 0; i < (await all.count()); i++) {
      await all.nth(i).click();
      await t.page.waitForFunction(() => navigator.clipboard.readText().then((s) => s !== "ของเก่า"));
      got += `${await t.enc(() => navigator.clipboard.readText())}\n`;
    }
    t.check(
      "กดคัดลอกแล้วได้คำสั่งครบทุกบรรทัด",
      commands.every((c) => got.includes(c)),
      got,
    );
    t.check("ปุ่มบอกว่าคัดลอกแล้ว", (await t.reads(ES.copy, /คัดลอกแล้ว/, 3000)) || (await t.toast(/คัดลอก/)));
  });
  await t.part("คำสั่งยาวเลื่อนในกรอบตัวเอง", async () => {
    await t.open("enc-n-long");
    const box = await t.enc((css) => {
      const e = document.querySelector(css),
        d = document.querySelector("[data-es-detail]");
      return {
        แผงเลื่อนขวา: d.scrollWidth - d.clientWidth,
        ล้นแผง: Math.round(e.getBoundingClientRect().right - d.getBoundingClientRect().right),
      };
    }, ES.cmd);
    t.check("คำสั่งยาวไม่ดันแผงให้กว้าง", box.แผงเลื่อนขวา <= 1 && box.ล้นแผง <= 0, box);
    await t.layout("แผงชื่อยาว", ES.detail);
    await t.shot("แผง-ชื่อยาว");
    await t.page.locator(ES.cmd).focus();
    await t.page.keyboard.press("End");
    t.check(
      "เลื่อนคำสั่งด้วยแป้นพิมพ์ได้",
      await t.until((css) => {
        const e = document.querySelector(css);
        return e.scrollTop > 0 || e.scrollHeight <= e.clientHeight + 1;
      }, ES.cmd),
    );
  });
}

/** ใบตรวจเทียบต้นฉบับ บอกครบทุกแทร็ก ของไม่ครบต้องเห็นว่าอะไร รายการเก่าไม่มีใบต้องบอกว่าไม่มี (BUGS ข้อ 1212) */
async function proof(t) {
  const said = async (key) => flat(await t.text(ES.proof(key))),
    look = (key, prop) =>
      t.enc(([css, p]) => getComputedStyle(document.querySelector(css + " td:last-child"))[p], [ES.proof(key), prop]);
  await t.part("ใบตรวจที่ครบ", async () => {
    await t.open("enc-n-tall");
    const rows = (await more(t, "enc-n-tall")).proof;
    t.same("มีแถวครบทุกรายการของ Rust", await t.count(ES.proof()), rows.length);
    const picture = rows[0].old.toLocaleString("en-US");
    t.check("ภาพบอกจำนวนเฟรมทั้งสองฝั่ง", (await said("picture0")).split(picture).length === 3, await said("picture0"));
    t.check("เสียงบอกเวลา กับตรงทุกไบต์", /1:47:00.*1:47:00.*ตรงทุกไบต์/.test(await said("sound1")), await said("sound1"));
    t.check("ของที่ตั้งว่าไม่เอาไม่ขึ้นว่าไม่ครบ", /ไม่ได้เอามา/.test(await said("fonts0")), await said("fonts0"));
    t.same("ครบแล้วไม่มีคำเตือน", await t.count(ES.detail + " [data-es-short]"), 0);
    await t.layout("แผงใบตรวจ", ES.detail);
    await t.page.locator(ES.proof("sound1")).scrollIntoViewIfNeeded();
    await t.shot("แผง-ใบตรวจ");
  });
  await t.part("ใบตรวจที่ของไม่ครบ", async () => {
    const good = await look("cover0", "color");
    await t.open("enc-n-shelved");
    const lost = (await more(t, "enc-n-shelved")).proof.find((r) => r.verdict === "lost"),
      key = `subs${lost.track}`;
    t.check("แถวที่หายบอกทั้งสองเลข", /1,284.*611.*ไม่ครบ/.test(await said(key)), await said(key));
    t.check("สีต่างจากแถวที่ครบ", (await look(key, "color")) !== good, good);
    const why = flat(await t.text(ES.detail + " [data-es-short]"));
    t.check("บอกว่าอะไรไม่ครบและให้เก็บต้นฉบับ", why.includes(`ซับ ${lost.track}`) && why.includes("เก็บต้นฉบับ"), why);
    await t.layout("แผงใบตรวจไม่ครบ", ES.detail);
    await t.page.locator(ES.proof(key)).scrollIntoViewIfNeeded();
    await t.shot("แผง-ใบตรวจไม่ครบ");
  });
  await t.part("รายการที่แปลงก่อนมีใบตรวจ", async () => {
    await t.open("enc-n-old");
    t.same("ไม่มีตารางเปล่า", await t.count(ES.proof()), 0);
    t.check("บอกว่าไม่มีผลเทียบเพราะอะไร", /ก่อน.*ใบตรวจ/.test(await t.text(ES.detail + " [data-es-noproof]")));
  });
}

async function kinds(t) {
  const text = async (key) => {
    await t.open(`enc-n-${key}`);
    return flat(await t.text(ES.detail));
  };
  await t.part("แปลงซ้ำ", async () => {
    t.check("บอกว่าแปลงครั้งที่ 2", /ครั้งที่ 2/.test(await text("again")), await t.text(ES.detail));
    t.check("ไม่มีคะแนน ไม่เขียนคะแนนเปล่า", !/vmaf/i.test(await t.text(ES.detail)));
    t.check("ไม่มีค่าที่ต่างจากชุด ไม่ขึ้นรายการเปล่า", !/undefined|null/.test(await t.text(ES.detail)));
    await t.layout("แผงแปลงซ้ำ", ES.detail);
    await t.shot("แผง-แปลงซ้ำ");
  });
  await t.part("ใหญ่ขึ้น", async () => {
    const said = await text("bigger");
    t.check("บอกว่าใหญ่ขึ้น 25%", /ใหญ่ขึ้น/.test(said) && said.includes("25%"), said);
    const way = (await t.page.locator(`${ES.detail}:visible .es-sizes svg`).first().getAttribute("class")) ?? "";
    t.check("ไอคอนหน้าขนาดเป็นเส้นขึ้น ไม่ใช่เส้นลง", way.includes("trending-up"), way);
    await t.layout("แผงใหญ่ขึ้น", ES.detail);
    await t.shot("แผง-ใหญ่ขึ้น");
  });
  await t.part("ภาพเสียช่วงสั้น", async () => {
    const said = await text("hurt");
    t.check("ผลตรวจบอกทุกข้อ", said.includes("จุดเสีย 3 จุด") && said.includes("1,427"), said);
    await t.layout("แผงภาพเสีย", ES.detail);
    await t.shot("แผง-ภาพเสีย");
  });
  await t.part("รายการเก่าที่ไม่รู้ข้อมูลภาพ", async () => {
    const said = await text("old");
    const blank = [];
    for (const field of Object.keys(LINES)) if (field !== "size") blank.push(...(await pair(t, field)));
    t.same("ช่องที่ไม่รู้ขึ้นขีด ไม่เขียนเลขศูนย์", [...new Set(blank)], ["—"]);
    t.check("ยังบอกขนาดก่อนกับหลัง", said.includes(fmtSize(3.3e9)) && said.includes(fmtSize(1.6e9)), said);
    await t.layout("แผงรายการเก่า", ES.detail);
    await t.shot("แผง-รายการเก่า");
  });
  await t.part("ต้นทางถูกลบ", async () => {
    const said = await text("gone");
    t.check("บอกว่าต้นฉบับไม่อยู่แล้ว", /ต้นฉบับ/.test(said) && /ถังขยะ|ไม่อยู่|ไม่เจอ|ลบ/.test(said), said);
    t.check(
      "ปกยังอยู่",
      await t.enc((css) => [...document.querySelectorAll(`${css} img`)].some((i) => i.naturalWidth > 20), ES.detail),
    );
    await t.layout("แผงต้นทางหาย", ES.detail);
    await t.shot("แผง-ต้นทางหาย");
  });
}

/** เปิดปิด สลับเรื่อง คำตอบเก่าที่มาทีหลัง */
async function moving(t) {
  await t.part("เปิดปิด", async () => {
    const title = () => t.text(ES.detail);
    await t.open("enc-n-wide");
    const at = await t.enc(() => window.__shelf.rows()[0]);
    t.check("แผงของเรื่องที่กด", (await title()).includes("Harbor Lights"));
    await t.card("enc-n-wide").click({ position: { x: 24, y: 24 } });
    t.check("กดการ์ดเดิมซ้ำแล้วแผงปิด แบบเดียวกับชั้นวาง", await t.until((css) => !document.querySelector(css), ES.detail));
    t.same("แผงลอยทับ ชั้นปกไม่จัดแถวใหม่", at, await t.enc(() => window.__shelf.rows()[0]));
    await t.card("enc-n-wide").locator(".book").focus();
    await t.page.keyboard.press("Enter");
    t.check("เลือกด้วยแป้นพิมพ์แล้วกด Enter เปิดได้", await t.until((css) => !!document.querySelector(css), ES.detail));
    await t.tap(ES.close);
    t.check("ปุ่มปิดในแผงปิดได้", await t.until((css) => !document.querySelector(css), ES.detail));
  });
  await t.part("คำตอบเก่ามาทีหลัง", async () => {
    await t.enc(() => window.__enc.moreWaits.push(900, 30));
    await t.card("enc-n-tall").click({ position: { x: 24, y: 24 } });
    await t.page.waitForSelector(ES.detail);
    await t.card("enc-n-nocover").click({ position: { x: 24, y: 24 } });
    t.check("แผงเปลี่ยนเป็นเรื่องที่สอง", await t.reads(ES.cmd, /Paper Kites/), await t.text(ES.detail));
    await t.page.waitForTimeout(1100);
    const said = await t.text(ES.cmd);
    t.check("คำตอบของเรื่องแรกที่มาช้า ไม่ทับเรื่องที่สอง", said.includes("Paper Kites") && !said.includes("ดาวเหนือ"), said);
    await t.clear();
  });
  await t.part("ระหว่างรอรายละเอียด", async () => {
    await t.enc(() => window.__enc.moreWaits.push(1200));
    await t.card("enc-n-shelved").click({ position: { x: 24, y: 24 } });
    await t.page.waitForSelector(ES.detail);
    t.check("ชื่อเรื่องขึ้นทันที ไม่รอ", (await t.text(ES.detail)).includes("Night Bus"));
    await t.shot("แผง-กำลังโหลด");
    await t.page.waitForSelector(ES.cmd);
    await t.clear();
  });
  await t.part("อ่านรายละเอียดไม่ได้", async () => {
    await t.enc(
      () => (window.__enc.fails.venc_shelf_more = window.__enc.fail("missing", "ไม่เจอรายการนี้แล้ว", ["ลองใหม่อีกครั้ง"])),
    );
    await t.card("enc-n-same").click({ position: { x: 24, y: 24 } });
    t.check(
      "บอกเหตุผล ไม่ค้างเป็นโครงจาง",
      await t.until(() => /ไม่เจอรายการนี้แล้ว/.test(window.__see.said("[data-es-detail], .toast"))),
    );
    await t.enc(() => delete window.__enc.fails.venc_shelf_more);
    await t.tap(ES.retry);
    t.check("กดลองอ่านใหม่แล้วรายละเอียดขึ้น", await t.until((css) => !!document.querySelector(css), ES.ready));
    await t.clear();
  });
  await t.part("ดูปกเต็มจอ", async () => {
    await t.open("enc-n-wide");
    await t.page.locator(`${ES.detail} img:visible`).first().hover();
    await t.page.locator(`${ES.detail} [aria-label="ขยายดูเต็มจอ"]`).click();
    t.check(
      "ปกในแผงเปิดเต็มจอ",
      await t.until((css) => document.querySelector(css)?.naturalWidth > 20, `${ES.viewer} img`),
    );
    await t.shot("ปกเต็มจอ");
    await t.page.keyboard.press("Escape");
    t.check(
      "กด Esc แล้วกลับมาที่แผง",
      (await t.until((css) => !document.querySelector(css), ES.viewer)) && (await t.count(ES.detail)) === 1,
    );
    await t.clear();
  });
}

export const detailScenes = [
  { name: "แผงรายละเอียด", run: facts, sim: {} },
  { name: "ใบตรวจ", run: proof, sim: {} },
  { name: "แผงทุกแบบ", run: kinds, sim: {} },
  { name: "เปิดปิดแผง", run: moving, sim: {} },
];
