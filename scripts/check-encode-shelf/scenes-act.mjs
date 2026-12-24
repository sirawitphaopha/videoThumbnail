// ฉากของปุ่มในแผงกับเมนูคลิกขวา เปิดดู ขึ้นชั้น เอาลง ใช้ค่าชุดนี้ แปลงใหม่ บิตเรต MediaInfo เอาออก ถังขยะ (BUGS ข้อ 1105 · ข้อตกลง 1.5 หัวข้อ 3)
import { row } from "../check-encode/kit.mjs";
import { fmtSize } from "./expect.mjs";
import { ACTS, ES, NEEDS_FILE } from "./names.mjs";

const onPage = (id) => window.__see.seen(document.querySelector(`[data-nav="${id}"].on`) ?? document.head);
const hasPath = ([from, path]) =>
  window.__enc.calls.slice(from).some((c) => Object.values(c.args ?? {}).some((v) => v === path || v?.path === path));
/** รันเหมือนกันทั้งจากแผงและจากเมนูคลิกขวา คนละเรื่อง หน้าที่เปิดไฟล์เดิมอยู่แล้วไม่อ่านซ้ำ */
const both = [
  { from: "แผง", id: "enc-n-tall", ready: (t, id) => t.open(id), css: (name) => `${ES.detail} ${ES.act(name)}` },
  { from: "คลิกขวา", id: "enc-n-wide", ready: (t, id) => t.menu(id), css: ES.item },
];

/** ปุ่มครบ กับปุ่มที่ใช้ไม่ได้เมื่อไฟล์ไม่อยู่ */
async function buttons(t) {
  for (const { from, ready, css } of both) {
    const states = async (id) => {
      await ready(t, id);
      const out = {};
      for (const name of ACTS) out[name] = await t.able(css(name));
      return out;
    };
    await t.part(`ปุ่มครบ ${from}`, async () => {
      const all = await states("enc-n-tall");
      t.same(
        `${from} มีครบทุกปุ่ม`,
        ACTS.filter((a) => !all[a].has),
        [],
      );
      t.same(
        `${from} ไฟล์อยู่ครบ กดได้ทุกปุ่ม`,
        ACTS.filter((a) => all[a].has && !all[a].on),
        [],
      );
      await t.shot(`ปุ่ม-${from}`);
      await t.layout(`ปุ่มใน${from}`, from === "แผง" ? ES.detail : ES.menu);
      if (from === "คลิกขวา") await t.poke("เมนูคลิกขวา", ES.menu);
    });
    for (const [key, say, never] of [
      ["lost", /หาไฟล์ไม่เจอ|ไม่เจอไฟล์|หาไฟล์/, null],
      ["away", /ไดรฟ์/, /ไฟล์หาย|หาไฟล์ไม่เจอ/],
      ["slow", /ไดรฟ์/, /ไฟล์หาย|หาไฟล์ไม่เจอ/],
    ])
      await t.part(`ไฟล์ไม่อยู่ ${key} ${from}`, async () => {
        const all = await states(`enc-n-${key}`);
        t.same(
          `${from} ${key} ปุ่มที่ต้องใช้ไฟล์กดไม่ได้`,
          NEEDS_FILE.filter((a) => all[a].has && all[a].on),
          [],
        );
        const silent = NEEDS_FILE.filter((a) => all[a].has && (!say.test(all[a].why) || never?.test(all[a].why)));
        t.same(
          `${from} ${key} บอกเหตุผลตรงกับที่เป็น`,
          silent.map((a) => `${a} ${all[a].why}`),
          [],
        );
        t.same(
          `${from} ${key} ปุ่มที่ไม่ใช้ไฟล์ยังกดได้`,
          ["use", "forget"].filter((a) => !all[a].on),
          [],
        );
      });
    await t.part(`ต้นฉบับไม่อยู่ ${from}`, async () => {
      const { again, play } = await states("enc-n-gone");
      t.check(
        `${from} ต้นฉบับถูกลบ แปลงใหม่ไม่ได้ บอกว่าเพราะต้นฉบับ`,
        again.has && !again.on && /ต้นฉบับ/.test(again.why),
        again,
      );
      t.check(`${from} แต่เปิดดูไฟล์ใหม่ได้`, play.on, play);
    });
  }
  await t.clear();
}

/** เปิดดู เปิดโฟลเดอร์ บิตเรต MediaInfo ใช้ค่าชุดนี้ แปลงใหม่ */
async function going(t) {
  for (const { from, id, ready, css } of both) {
    const { path } = await t.item(id);
    const press = async (id, name) => {
      await ready(t, id);
      const at = await t.mark();
      await t.tap(css(name));
      return at;
    };
    await t.part(`เปิดดู ${from}`, async () => {
      const at = await press(id, "play");
      t.check(`${from} เปิดดู ส่งที่อยู่ของไฟล์ที่แปลง`, await t.until(hasPath, [at, path]));
      const from2 = await press(id, "folder");
      t.same(`${from} เปิดโฟลเดอร์ของไฟล์ที่แปลง`, (await t.sent("reveal_movie", from2)).args, { path });
    });
    for (const [name, page, title] of [
      ["bitrate", "bitrate", "บิตเรต"],
      ["info", "mediainfo", "MediaInfo"],
    ])
      await t.part(`${title} ${from}`, async () => {
        const at = await press(id, name);
        t.check(`${from} พาไปหน้า${title}`, await t.until(onPage, page));
        t.check(`${from} หน้า${title}เปิดไฟล์ที่แปลง ไม่ใช่ต้นฉบับ`, await t.until(hasPath, [at, path]));
        await t.go(false);
      });
    await t.part(`เทียบเฟรม ${from}`, async () => {
      const at = await press(id, "compare"),
        { src } = await t.item(id);
      t.same(`${from} เทียบเฟรมเปิดต้นฉบับคู่กับไฟล์ที่แปลง`, (await t.sent("cmp_open", at)).args.paths, [src, path]);
      await t.go(false);
    });
    await t.part(`ใช้ค่าชุดนี้ ${from}`, async () => {
      const { spec } = await t.enc((id) => window.__enc.commands.venc_shelf_more({ id }), id);
      await press(id, "use");
      t.check(`${from} พาไปหน้า encode`, await t.until(onPage, "encode"));
      const at = await t.mark();
      await t.enc(
        (path) => window.__emit("tauri://drag-drop", { paths: [path], position: { x: 500, y: 400 } }),
        `D:\\หนังเทส\\ใหม่-${from}.mkv`,
      );
      const { args } = await t.sent("venc_queue_add", at);
      t.same(`${from} เรื่องที่ใส่หลังจากนั้นได้ค่าชุดนี้ทุกช่อง`, args.spec, spec);
      t.check(`${from} ชื่อชุดบอกที่มา`, /H\.265 HQ/.test(args.presetName), args.presetName);
      await t.go(false);
    });
    await t.part(`แปลงเรื่องนี้ใหม่ ${from}`, async () => {
      const id = from === "แผง" ? "enc-n-bigger" : "enc-n-wide",
        { spec, crop, tracks } = await t.enc((id) => window.__enc.commands.venc_shelf_more({ id }), id),
        it = await t.item(id),
        at = await press(id, "again"),
        { args } = await t.sent("venc_queue_add", at);
      t.same(
        `${from} ใส่ต้นฉบับ ไม่ใช่ไฟล์ที่แปลง`,
        args.files.map((f) => f.path),
        [it.src],
      );
      t.same(`${from} จำว่าเป็นเรื่องไหนของคลังไหน`, [args.files[0].movie, !!args.files[0].adult], [it.movie, it.adult]);
      t.same(`${from} ค่าเดิมทุกช่อง`, args.spec, spec);
      const own = (await t.sent("venc_queue_set", at)).args;
      t.same(`${from} กรอบภาพกับแทร็กของเรื่องนั้นตามไปด้วย`, [own.crop, own.tracks], [crop, tracks]);
      t.check(`${from} เห็นเรื่องนั้นในคิว`, await t.until(onPage, "encode"));
      t.check(
        `${from} แถวขึ้นในคิวจริง`,
        await t.until((src) => window.__enc.queue.items.some((i) => i.job.src === src), it.src),
      );
      t.check(
        `${from} แถวขึ้นบนจอ`,
        await t.until((css) => !!document.querySelector(css), row((await t.items()).at(-1).id)),
      );
      await t.go(false);
    });
  }
}

/** ขึ้นชั้น เอาลง แล้วไปดูชั้นหนังจริง */
async function shelf(t) {
  const book = (id) => `[data-mid="lib-${id}"]`;
  for (const adult of [false, true]) {
    const id = `enc-${adult ? "a" : "n"}-tall`,
      name = adult ? "ผู้ใหญ่" : "ทั่วไป",
      [mine, other] = adult ? ["adult", "shelf"] : ["shelf", "adult"];
    await t.part(`ขึ้นชั้น ${name}`, async () => {
      await t.go(adult);
      await t.open(id);
      const at = await t.mark();
      await t.act("shelf").click();
      t.same(`${name} สั่งขึ้นชั้น`, (await t.sent("venc_shelf_put", at)).args, { ids: [id], on: true });
      t.check(
        `${name} การ์ดบอกว่าอยู่บนชั้นแล้ว`,
        await t.until((css) => !!document.querySelector(css), `${ES.card(id)}[data-onshelf]`),
      );
      t.check(
        `${name} ปุ่มเปลี่ยนเป็นเอาลง`,
        await t.reads(`${ES.detail} ${ES.act("shelf")}`, /ลง/),
        await t.act("shelf").innerText(),
      );
      await t.shot(`อยู่บนชั้น-${name}`);
      await t.clear();
      await t.tap(`[data-nav="${mine}"]`);
      t.check(
        `${name} ขึ้นชั้นของคลังต้นทาง`,
        await t.until((css) => window.__see.seen(document.querySelector(css) ?? document.head), book(id)),
      );
      const tags = await t.page
        .locator(`${book(id)} :is([data-encode-tag], [data-encode-format]):visible`)
        .allInnerTexts();
      t.same(`${name} ใต้ปกมีป้ายสองชิ้น`, tags, ["Encode", "H.265"]);
      t.check(`${name} ป้ายไม่มีจุดกลาง`, !/·/.test(await t.text(book(id))));
      await t.shot(`ป้ายบนชั้น-${name}`);
      await t.tap(`[data-nav="${other}"]`);
      t.same(`${name} ไม่ไปขึ้นอีกคลัง`, await t.count(book(id)), 0);
    });
    await t.part(`แถวในแผงของชั้นหนัง ${name}`, async () => {
      await t.tap(`[data-nav="${mine}"]`);
      await t.page.locator(`${book(id)}:visible`).click({ position: { x: 30, y: 30 } });
      const line = `[data-encode-line="${id}"]`;
      t.check(`${name} แผงของหนังมีค่าที่ใช้แปลง`, (await t.text(line)).includes("x265 crf 18"), await t.text(line));
      await t.tap(line);
      await t.page.waitForSelector(ES.page(adult), { state: "visible" });
      t.check(`${name} กดแล้วเปิดแผงของรายการนั้น`, await t.reads(ES.cmd, adult ? /ABT-101/ : /ดาวเหนือ/));
      await t.clear();
    });
    await t.part(`เอาลง ${name}`, async () => {
      await t.go(adult);
      await t.menu(id);
      t.check(`${name} เมนูเขียนว่าเอาลง`, /ลง/.test(await t.text(ES.item("shelf"))), await t.text(ES.item("shelf")));
      const at = await t.mark();
      await t.tap(ES.item("shelf"));
      t.same(`${name} สั่งเอาลง`, (await t.sent("venc_shelf_put", at)).args, { ids: [id], on: false });
      t.check(
        `${name} รายการยังอยู่ในหน้านี้`,
        await t.until((css) => !!document.querySelector(css), `${ES.card(id)}:not([data-onshelf])`),
      );
      await t.tap(`[data-nav="${mine}"]`);
      t.check(
        `${name} ชั้นหนังไม่มีเรื่องนั้นแล้ว`,
        await t.until((css) => !window.__see.seen(document.querySelector(css) ?? document.head), book(id)),
      );
    });
  }
}

/** เอารายการออกกับส่งลงถังขยะ ถามก่อน ยกเลิกได้ */
async function away(t) {
  const DLG = ".dlg";
  await t.part("ส่งลงถังขยะ", async () => {
    const it = await t.item("enc-n-nocover");
    await t.menu(it.id);
    const at = await t.mark();
    await t.tap(ES.item("trash"));
    const said = (await t.text(DLG)).replace(/\s+/g, " ");
    t.check("ถามก่อน บอกชื่อไฟล์", said.includes("Paper Kites (2012).mkv"), said);
    t.check("บอกขนาด", said.includes(fmtSize(it.size)), said);
    t.check("บอกว่าต้นฉบับไม่โดน", /ต้นฉบับ/.test(said), said);
    await t.layout("หน้าต่างถามก่อนทิ้ง", DLG);
    await t.poke("หน้าต่างถามก่อนทิ้ง", DLG);
    await t.shot("ถามก่อนทิ้ง", DLG);
    await t.page.keyboard.press("Escape");
    t.check("กด Esc แล้วหน้าต่างปิด", await t.until((css) => !document.querySelector(css), DLG));
    t.same("ยกเลิกแล้วไม่มีอะไรถูกส่ง", await t.calls("venc_shelf_trash", at), []);
    await t.open(it.id);
    await t.act("trash").click();
    await t.page.waitForSelector(DLG);
    await t.page.keyboard.press("Escape");
    await t.until((css) => !document.querySelector(css), DLG);
    t.check("แผงยังเปิดอยู่ Esc ปิดทีละชั้น", (await t.count(ES.detail)) === 1);
    await t.act("trash").click();
    await t.page.waitForSelector(DLG);
    await t.tap(ES.go("trash"));
    t.same("ยืนยันแล้วส่งเรื่องเดียว", (await t.sent("venc_shelf_trash", at)).args, { ids: [it.id] });
    t.same("ไฟล์ที่ลงถังขยะคือไฟล์ที่แปลง ไม่ใช่ต้นฉบับ", await t.enc(() => window.__enc.trash), [it.path]);
    t.check(
      "การ์ดหายไป แผงปิด",
      await t.until(
        ([card, detail]) => !document.querySelector(card) && !document.querySelector(detail),
        [ES.card(it.id), ES.detail],
      ),
    );
    t.check("บอกว่าส่งแล้ว", await t.toast(/ถังขยะ/));
  });
  await t.part("เอารายการออก", async () => {
    const it = await t.item("enc-n-shelved");
    await t.menu(it.id);
    const at = await t.mark();
    await t.tap(ES.item("forget"));
    const said = (await t.text(DLG)).replace(/\s+/g, " ");
    t.check("ถามก่อน บอกว่าไฟล์ยังอยู่", /ไฟล์.*(ยังอยู่|ไม่ถูกลบ|ไม่ถูกแตะ|ไม่ลบ)/.test(said), said);
    await t.layout("หน้าต่างเอาออก", DLG);
    await t.poke("หน้าต่างเอาออก", DLG);
    await t.shot("ถามก่อนเอาออก", DLG);
    await t.tap(ES.stay);
    t.check("กดเลิกแล้วหน้าต่างปิด", await t.until((css) => !document.querySelector(css), DLG));
    t.same("ยังไม่มีอะไรถูกเอาออก", await t.calls("venc_shelf_forget", at), []);
    await t.open(it.id);
    await t.act("forget").click();
    await t.tap(ES.go("forget"));
    t.same("ส่งเรื่องเดียว", (await t.sent("venc_shelf_forget", at)).args, { ids: [it.id] });
    t.check("การ์ดหายไป", await t.until((css) => !document.querySelector(css), ES.card(it.id)));
    t.same("ไม่มีไฟล์ไหนลงถังขยะเพิ่ม", (await t.enc(() => window.__enc.trash)).length, 1);
    await t.tap('[data-nav="shelf"]');
    t.check(
      "เรื่องที่อยู่บนชั้น ลงจากชั้นหนังให้ด้วย",
      await t.until((css) => !document.querySelector(css), `[data-mid="lib-${it.id}"]`),
    );
  });
  await t.part("ปิดเปิดโปรแกรม", async () => {
    await t.page.reload();
    await t.page.waitForSelector("[data-navlist] .nav");
    const left = await t.list(false);
    t.same(
      "เรื่องที่เอาออกสองเรื่องไม่กลับมา",
      left.filter((x) => /nocover|shelved/.test(x.id)),
      [],
    );
  });
}

/** Rust ไม่ทำให้ บอกเหตุผล ไม่เงียบ */
async function refused(t) {
  await t.part("บางเรื่องไม่ได้ทำ", async () => {
    await t.enc(() => (window.__enc.shelfRefuse = { "enc-n-same": "ไฟล์ขนาดไม่เท่าตอนแปลงเสร็จ จึงไม่ส่งลงถังขยะ" }));
    await t.open("enc-n-same");
    await t.act("trash").click();
    await t.tap(ES.go("trash"));
    t.check("บอกเหตุผลที่ไม่ได้ทิ้ง", await t.toast(/ขนาดไม่เท่าตอนแปลงเสร็จ/), await t.text(".toasts").catch(() => ""));
    t.check("ไม่ขึ้นว่าส่งลงถังขยะแล้ว", !/ส่ง.*ถังขยะแล้ว/.test(await t.text(".toasts")));
    t.check("การ์ดยังอยู่", (await t.count(ES.card("enc-n-same"))) === 1);
    await t.clear();
  });
  await t.part("ขึ้นชั้นไม่ได้", async () => {
    await t.enc(
      () =>
        (window.__enc.fails.venc_shelf_put = window.__enc.fail("broken", "อ่านรายการไฟล์ที่แปลงไม่ได้ จึงยังไม่ทำ", [
          "ไฟล์สำรองก็เสีย",
        ])),
    );
    await t.open("enc-n-wide");
    await t.act("shelf").click();
    t.check("บอกเหตุผลจาก Rust", await t.toast(/อ่านรายการไฟล์ที่แปลงไม่ได้/), await t.text(".toasts").catch(() => ""));
    t.check("การ์ดไม่ขึ้นว่าอยู่บนชั้น", (await t.count(`${ES.card("enc-n-wide")}[data-onshelf]`)) === 0);
    await t.shot("ขึ้นชั้นไม่ได้");
  });
}

export const actScenes = [
  { name: "ปุ่มและเหตุผล", run: buttons, sim: {} },
  { name: "ปุ่มที่พาไปหน้าอื่น", run: going, sim: {} },
  { name: "ขึ้นชั้นและเอาลง", run: shelf, sim: {} },
  { name: "เอาออกและทิ้ง", run: away, sim: {} },
  { name: "ไม่ได้ทำ", run: refused, sim: {} },
];
