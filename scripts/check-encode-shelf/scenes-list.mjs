// ฉากของรายการในชั้นไฟล์ที่แปลง สองหน้าไม่ปนกัน ใต้ปก หัวหน้า ค้น เรียง กรอง ตาราง (BUGS ข้อ 1105 · ข้อตกลง 1.5 หัวข้อ 3)
import { FILTERS, ORDERS, fmtSize, hereMark, savedBytes, underCover, wrongPair } from "./expect.mjs";
import { ES } from "./names.mjs";

const ids = (list) => list.map((x) => x.id);
const flat = (s) => s.replace(/\s+/g, " ");
/** หกสิบเรื่องทั้งสองหน้า ไว้ลองเลื่อน */
const LONG_LISTS = [false, true].flatMap((adult) =>
  Array.from({ length: 60 }, (_, i) => ({
    key: `${adult ? "a" : "n"}-r${i}`,
    title: `ตอนที่ ${i + 1}`,
    adult,
    cover: "tall",
  })),
);

/** หัวคอลัมน์ กดครั้งแรกกับกดซ้ำเรียงแบบไหน */
const HEADS = [
  ["name", "ชื่อ ก–ฮ", "ชื่อ ฮ–ก"],
  ["size", "ไฟล์ใหม่ใหญ่สุด", "ไฟล์ใหม่เล็กสุด"],
  ["saved", "เล็กลงมากสุด", "เล็กลงน้อยสุด"],
  ["date", "แปลงล่าสุด", "แปลงก่อนสุด"],
];

/** สองหน้าของคนละคลัง ค้น เรียง กรอง ตำแหน่งเลื่อน จำแยกกัน */
async function apart(t) {
  const normal = await t.list(false),
    adult = await t.list(true);
  await t.part("สองหน้าไม่ปนกัน", async () => {
    await t.shows("หน้าทั่วไปขึ้นเฉพาะของทั่วไป", ids(normal));
    t.same("ใหม่ไปเก่าตั้งแต่เปิด", await t.shown(), ids(normal));
    await t.go(true);
    await t.shows("หน้าผู้ใหญ่ขึ้นเฉพาะของผู้ใหญ่", ids(adult));
    for (const [side, other, name] of [
      [true, normal, "ไม่มีชื่อเรื่องทั่วไปหลุดมาในหน้าผู้ใหญ่"],
      [false, adult, "ไม่มีชื่อเรื่องผู้ใหญ่หลุดมาในหน้าทั่วไป"],
    ]) {
      await t.go(side);
      const text = await t.text(ES.page(side));
      t.same(
        name,
        other.map((x) => x.title).filter((title) => text.includes(title)),
        [],
      );
    }
  });
  await t.part("จำแยกกัน", async () => {
    await t.type("ดาวเหนือ");
    await t.shows("ค้นในหน้าทั่วไป", ["enc-n-tall", "enc-n-again"]);
    await t.go(true);
    t.same("หน้าผู้ใหญ่ช่องค้นยังว่าง", await t.typed(), "");
    await t.shows("หน้าผู้ใหญ่ยังครบทุกเรื่อง", ids(adult));
    await t.pick(ES.sort, "ชื่อ ก–ฮ");
    await t.pick(ES.filter, "อยู่บนชั้น");
    await t.shows("กรองในหน้าผู้ใหญ่", ["enc-a-shelved"]);
    await t.go(false);
    t.same("กลับมาหน้าทั่วไป คำค้นยังอยู่", await t.typed(), "ดาวเหนือ");
    await t.shows("และผลค้นเดิม", ["enc-n-tall", "enc-n-again"]);
    await t.type("");
    await t.shows("ล้างคำค้นแล้วครบ ไม่ติดตัวกรองของอีกหน้า", ids(normal));
    t.same("ลำดับไม่ติดของอีกหน้า", await t.shown(), ids(normal));
  });
  await t.part("ตำแหน่งเลื่อนแยกกัน", async () => {
    await t.go(true);
    await t.pick(ES.filter, "ทั้งหมด");
    await t.pick(ES.sort, "แปลงล่าสุด");
    await t.go(false);
    await t.load(LONG_LISTS);
    await t.until(() => window.__shelf.ids()[0] === "enc-n-r0");
    /** การ์ดใบบนสุดที่เห็นเต็มใบ */
    const first = () => t.enc(() => window.__shelf.cards().find(window.__see.inView)?.dataset.esCard);
    await t.enc(() => (window.__shelf.scroller().scrollTop = 900));
    await t.drawn();
    const was = await first();
    t.check("เลื่อนหน้าทั่วไปได้", was !== "enc-n-r0", was);
    await t.go(true);
    await t.until(() => window.__shelf.ids()[0] === "enc-a-r0");
    t.same("หน้าผู้ใหญ่ยังอยู่บนสุด", await first(), "enc-a-r0");
    await t.go(false);
    await t.drawn();
    t.same("กลับมาแล้วเห็นการ์ดใบเดิมอยู่บนสุด", await first(), was);
  });
}

/** ใต้ปก ป้าย และหัวหน้าของทุกแบบ */
async function facts(t) {
  const list = await t.list();
  await t.part("ใต้ปก", async () => {
    await t.shows("ขึ้นครบทุกแบบ", ids(list));
    for (const x of list) {
      const text = flat(await t.text(ES.card(x.id))),
        { want, grew } = underCover(x),
        lost = want.filter((w) => !text.includes(w));
      t.check(`${x.id} ใต้ปกมีชื่อ ขนาดก่อนกับหลัง เปอร์เซ็นต์ และบรรทัดย่อ`, !lost.length, { ขาด: lost, ได้: text });
      t.same(`${x.id} ${grew ? "บอกตรง ๆ ว่าใหญ่ขึ้น" : "ไม่บอกว่าใหญ่ขึ้น"}`, /ใหญ่ขึ้น/.test(text), grew);
    }
    const same = flat(await t.text(ES.card("enc-n-same")));
    t.check("เล็กลงไม่ถึงหนึ่งเปอร์เซ็นต์ ไม่เขียนว่า 0%", !/\b0\s?%/.test(same), same);
    await t.shot("ทุกแบบ-1280");
  });
  await t.part("ป้ายของไฟล์ที่ไม่อยู่", async () => {
    /** ข้อความบนการ์ดรวมที่ขึ้นตอนชี้ */
    const said = (key) =>
      t.card(`enc-n-${key}`).evaluate((card) => {
        const tips = [card, ...card.querySelectorAll("*")].map((e) => e.dataset.htitle ?? e.title);
        return [card.innerText, ...tips].join(" ").replace(/[\u200b\u2060\s]+/g, " ");
      });
    const lost = await said("lost"),
      away = await said("away"),
      slow = await said("slow");
    t.check("ไฟล์หาย บอกว่าหาไฟล์ไม่เจอ", /หาไฟล์ไม่เจอ/.test(lost), lost);
    t.check(
      "ไดรฟ์ไม่ได้ต่อ บอกว่าไดรฟ์ไม่ได้ต่ออยู่ ไม่ใช่ไฟล์หาย",
      /ไดรฟ์.*ไม่ได้ต่ออยู่/.test(away) && !/ไฟล์หาย|หาไฟล์ไม่เจอ/.test(away),
      away,
    );
    t.check("ไดรฟ์ยังไม่ตอบ บอกว่ายังไม่ตอบ ไม่ใช่ไฟล์หาย", /ไดรฟ์.*ยังไม่ตอบ/.test(slow) && !/ไฟล์หาย|หาไฟล์ไม่เจอ/.test(slow), slow);
    const marks = await t.enc(() =>
      window.__shelf.cards().map((c) => `${c.dataset.esCard} ${c.dataset.here} ${c.dataset.onshelf !== undefined}`),
    );
    t.same(
      "data-here กับ data-onshelf ตรงกับข้อมูลทุกใบ",
      marks,
      list.map((x) => `${x.id} ${hereMark(x)} ${x.onShelf}`),
    );
    const spoken = await t.enc(() =>
      window.__shelf
        .cards()
        .filter((c) => c.dataset.here !== "yes")
        .map((c) => c.querySelector("[aria-label]").getAttribute("aria-label")),
    );
    t.same(
      "ชื่อการ์ดสำหรับโปรแกรมอ่านจอ ไม่บอกว่าไฟล์ที่ไม่อยู่สมบูรณ์",
      spoken.filter((s) => s.includes("สมบูรณ์")),
      [],
    );
    const [gone, unplugged, fine] = await t.enc(() =>
      ["lost", "away", "tall"].map((key) => {
        const card = document.querySelector(`[data-es-card="enc-n-${key}"]`);
        return Math.min(...[card, ...card.querySelectorAll("*")].map((e) => Number(getComputedStyle(e).opacity)));
      }),
    );
    t.check("การ์ดที่ไฟล์ไม่อยู่จางกว่าการ์ดปกติ", gone < fine && unplugged < fine, { gone, unplugged, fine });
  });
  await t.part("หัวหน้า", async () => {
    const total = flat(await t.text(ES.total)),
      saved = flat(await t.text(ES.saved)),
      want = fmtSize(savedBytes(list));
    t.check(`บอกจำนวน ${list.length} เรื่อง`, total.includes(String(list.length)), total);
    t.check(`ประหยัดไป ${want} คิดเฉพาะไฟล์ที่ยังอยู่ หักเรื่องที่ใหญ่ขึ้น`, saved.includes(want), saved);
  });
  await t.part("ใหญ่ขึ้นรวมทั้งหน้า", async () => {
    await t.load([{ key: "n-only", title: "ใหญ่ขึ้นเรื่องเดียว", cover: "tall", srcSize: 1e9, size: 3e9 }]);
    await t.shows("เหลือเรื่องเดียว", ["enc-n-only"]);
    const saved = flat(await t.text(ES.page(false)));
    t.check("รวมแล้วใหญ่ขึ้น ไม่เขียนว่าประหยัดติดลบ", !/ประหยัด[^\d]*-/.test(saved) && !/-\d/.test(saved), saved.slice(0, 200));
    await t.shot("รวมแล้วใหญ่ขึ้น");
  });
}

/** ค้น เรียง กรอง ตาราง */
async function find(t) {
  const list = await t.list(),
    /** รายการบนจอตามลำดับที่เห็น */
    now = async () => (await t.shown()).map((id) => list.find((x) => x.id === id));
  await t.part("ค้นชื่อ", async () => {
    await t.type("harbor");
    await t.shows("ค้นอังกฤษตัวเล็กเจอตัวใหญ่", ["enc-n-wide", "enc-n-bigger"]);
    t.check("บอกว่าเหลือสองเรื่อง", await t.reads(ES.found, /2/), await t.text(ES.found));
    await t.type("หมอก");
    await t.shows("ค้นไทยกลางชื่อ", ["enc-n-gone"]);
    await t.type("ไม่มีเรื่องนี้แน่นอน");
    await t.page.waitForSelector(ES.state("none"));
    await t.shows("ค้นไม่เจอ ไม่มีการ์ดเหลือ", []);
    const said = await t.text(ES.page(false));
    t.check("ค้นไม่เจอแล้วบอก ไม่ใช่หน้าว่าง", /ไม่พบ|ไม่เจอ|ไม่มีเรื่อง|ไม่ตรง/.test(said), said.slice(0, 200));
    await t.layout("ค้นไม่เจอ", ES.page(false));
    await t.shot("ค้นไม่เจอ");
    await t.tap(ES.widen);
    t.same("ปุ่มล้างคำค้นในหน้าว่างล้างช่องค้น", await t.typed(), "");
    await t.shows("แล้วกลับมาครบ", ids(list));
    await t.type("harbor");
    await t.tap(`${ES.search} .clr`);
    await t.shows("ปุ่มกากบาทในช่องค้นล้างแล้วครบ", ids(list));
  });
  for (const [name, right] of Object.entries(ORDERS))
    await t.part(`เรียง ${name}`, async () => {
      await t.pick(ES.sort, name);
      await t.top();
      t.same(`เรียง ${name} ครบทุกเรื่อง`, (await now()).length, list.length);
      t.same(`เรียง ${name} ถูกทุกคู่`, wrongPair(await now(), right), null);
    });
  await t.part("กรอง", async () => {
    await t.pick(ES.sort, "แปลงล่าสุด");
    const said = await t.options(ES.filter);
    for (const [name, keeps] of Object.entries(FILTERS)) {
      const right = ids(list.filter(keeps)),
        option = said.find((s) => s.includes(name));
      t.check(`ตัวกรอง ${name} บอกจำนวน ${right.length}`, option?.includes(String(right.length)), said);
      await t.pick(ES.filter, name);
      await t.shows(`กรอง ${name}`, right);
    }
  });
  await t.part("คำค้นตรงแต่โดนตัวกรองซ่อน", async () => {
    await t.type("harbor");
    await t.pick(ES.filter, "อยู่บนชั้น");
    await t.page.waitForSelector(ES.state("none"));
    const said = await t.text(ES.page(false));
    t.check("บอกว่าเจอสองเรื่องแต่อยู่นอกตัวกรอง", /2 เรื่อง/.test(said) && /ตัวกรอง/.test(said), said.slice(0, 300));
    await t.layout("โดนตัวกรองซ่อน", ES.page(false));
    await t.tap(ES.widen);
    await t.shows("กดดูทั้งหมดแล้วขึ้นตามคำค้น", ["enc-n-wide", "enc-n-bigger"]);
    await t.type("");
  });
  await t.part("ตาราง", async () => {
    await t.view("table");
    await t.shows("ตารางครบทุกเรื่อง", ids(list));
    t.same(
      "ตารางหนึ่งเรื่องหนึ่งแถว",
      (await t.enc(() => window.__shelf.rows())).filter((r) => r.length !== 1),
      [],
    );
    t.same("ตารางเรียงเหมือนชั้นปก", await t.shown(), ids(list));
    const lost = [];
    for (const x of list) {
      const text = flat(await t.text(ES.card(x.id)));
      lost.push(...[fmtSize(x.srcSize), fmtSize(x.size)].filter((w) => !text.includes(w)).map((w) => `${x.id} ${w}`));
    }
    t.same("ตารางมีขนาดก่อนกับหลังทุกแถว", lost, []);
    for (const [head, first, second] of HEADS) {
      await t.tap(ES.head(head));
      t.same(`กดหัว ${head} เรียง ${first}`, wrongPair(await now(), ORDERS[first]), null);
      t.check(`กดหัว ${head} แล้วปุ่มเรียงตามเปลี่ยนตาม`, (await t.text(ES.sort)).includes(first), await t.text(ES.sort));
      await t.tap(ES.head(head));
      t.same(`กดหัว ${head} ซ้ำเรียง ${second}`, wrongPair(await now(), ORDERS[second]), null);
    }
    await t.pick(ES.sort, "แปลงล่าสุด");
    await t.card("enc-n-tall").locator("img").hover();
    await t.page.locator(".bigbtn:visible").first().click();
    t.check(
      "ปุ่มบนรูปย่อเปิดปกเต็มจอ",
      await t.until((css) => document.querySelector(css)?.naturalWidth > 20, `${ES.viewer} img`),
    );
    await t.page.keyboard.press("Escape");
    t.check("กด Esc แล้วกลับมาที่ตาราง", await t.until((css) => !document.querySelector(css), ES.viewer));
    await t.open("enc-n-tall");
    t.check("กดแถวในตารางแล้วแผงเปิด", (await t.count(ES.detail)) === 1);
    await t.clear();
    await t.go(true);
    t.same("อีกหน้ายังเป็นชั้นปก", await t.count(`${ES.view("grid")}[aria-pressed="true"]`), 1);
    await t.go(false);
    t.same("กลับมายังเป็นตาราง", await t.count(`${ES.view("table")}[aria-pressed="true"]`), 1);
    await t.view("grid");
    t.check("กดกลับเป็นชั้นปก", await t.until(() => window.__shelf.rows().some((r) => r.length > 2)));
  });
  await t.part("ขนาดปกกับปกนอน", async () => {
    const wide = () => t.enc(() => window.__shelf.rows()[0][0].w);
    const was = await wide(),
      seen = new Set();
    for (const button of await t.page.locator(`${ES.size}:visible`).all()) {
      await button.click();
      seen.add(await wide());
    }
    t.check("ปุ่มขนาดปกเปลี่ยนความกว้างจริงทุกขนาด", seen.size >= 3, { เดิม: was, ได้: [...seen] });
    await t.tap(ES.orient("wide"));
    t.check(
      "ปกนอน ช่องกว้างกว่าสูง",
      await t.until(() => window.__shelf.covers().every((c) => c.slot > 1.2)),
      await t.enc(() => window.__shelf.covers().slice(0, 3)),
    );
    await t.tap(ES.orient("tall"));
    t.check("กลับเป็นปกตั้ง", await t.until(() => window.__shelf.covers().every((c) => c.slot < 1)));
  });
}

export const listScenes = [
  { name: "สองหน้า", run: apart, sim: {} },
  { name: "ใต้ปกและหัวหน้า", run: facts, sim: {} },
  { name: "ค้น เรียง กรอง", run: find, sim: {} },
];
