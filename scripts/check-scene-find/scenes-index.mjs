// ฉากของ check-scene-find.mjs ส่วนดัชนีบทพูด ยังอ่านไม่ครบ ไฟล์เปลี่ยน เรื่องที่ค้นไม่ได้ และตั้งประโยคเป็นฉาก (ข้อตกลง 2.6)
import {
  LINES,
  SF,
  SP,
  arrived,
  choose,
  hidden,
  openPanel,
  rowsMatch,
  said,
  says,
  searched,
  span,
  truth,
  type,
  until,
  visible,
} from "./kit.mjs";
import { FILMS, HARBOR_FILM, NORTH_FILM, NO_SUBS, PICTURES, UNREADABLE } from "./sim-films.mjs";
import { show } from "./sim.mjs";

const NORTH = NORTH_FILM.path;
/** ตัวเลขสองตัวนี้อยู่ในข้อความเดียวกัน ไม่ติดกับเลขอื่น */
const counts = (done, total) => new RegExp(`(^|\\D)${done}(\\D.*\\D|\\D)${total}(\\D|$)`);

async function partial(t) {
  const all = FILMS.filter((f) => !f.adult).length;
  await openPanel(t, "lines");
  await choose(t, "all");
  await searched(t, "ผลเท่าที่อ่านแล้ว", "harbor");
  t.check("บอกว่าอ่านแล้วกี่เรื่องจากกี่เรื่อง", await says(t, SF.state("waiting"), counts(all - 2, all)), await said(t, LINES));
  await t.shot("ดัชนี ยังไม่ครบ");
  await type(t, "ดาวเหนือ");
  await visible(t, SF.state());
  t.check("อ่านไม่ครบ คำที่ยังไม่เจอไม่บอกว่าไม่พบ", await visible(t, SF.state("waiting")), await said(t, LINES));
  t.same("อ่านไม่ครบ ไม่มีป้ายไม่พบ", [await t.count(SF.state("empty")), /ไม่พบ/.test(await said(t, LINES))], [0, false]);
  await choose(t, "movie");
  t.check("เรื่องที่เปิดอยู่ยังไม่ได้อ่าน บอกว่ายังไม่ได้อ่าน", await visible(t, SF.state("waiting")), await said(t, LINES));
  await t.eva((path) => window.__find.read(path), NORTH);
  const bad = await rowsMatch(t, await truth(t, "ดาวเหนือ", { scope: NORTH }));
  t.check("อ่านเรื่องนี้เสร็จ ผลขึ้นเองไม่ต้องพิมพ์ใหม่", !bad, bad);
  await choose(t, "all");
  t.check("ตัวเลขเดินตาม", await says(t, SF.state("waiting"), counts(all - 1, all)), await said(t, LINES));
  await t.eva(() => window.__find.read());
  t.check("อ่านครบแล้วเลิกบอก", await hidden(t, SF.state("waiting")), await said(t, LINES));
}

async function changing(t) {
  await openPanel(t, "lines");
  await choose(t, "all");
  const before = await searched(t, "ก่อนแก้ซับ", "ทะเล");
  await t.eva(() => (window.__find.hold = true));
  const [thai, japanese] = NORTH_FILM.tracks;
  await t.eva(
    ([path, tracks]) => window.__find.edit(path, { tracks }),
    [
      NORTH,
      [
        {
          ...thai,
          lines: [
            [33.7, 36, "ทะเลที่เพิ่งแก้เวลา"],
            [70, 72, "ประโยคที่ไม่มีคำนั้นแล้ว"],
          ],
        },
        japanese,
      ],
    ],
  );
  const gone = await rowsMatch(t, await truth(t, "ทะเล"));
  t.check("ไฟล์ซับเปลี่ยน ประโยคเก่าหายทันที", !gone && before.total > 1, gone);
  t.check("ระหว่างอ่านใหม่บอกว่ายังไม่ครบ", await visible(t, SF.state("waiting")), await said(t, LINES));
  await t.eva((path) => window.__find.read(path), NORTH);
  const now = await truth(t, "ทะเล"),
    bad = await rowsMatch(t, now);
  t.check("อ่านใหม่เสร็จ ประโยคใหม่ขึ้นเอง", !bad, bad);
  await t.one(SF.go(0)).click();
  const off = await arrived(t, NORTH, span(now.hits[0])[0]);
  t.check("กดประโยคใหม่แล้วไปเวลาใหม่", !off, off);
}

async function blind(t) {
  await openPanel(t, "lines");
  await choose(t, "movie");
  await type(t, "คำที่ไม่มีใครพูด");
  t.check("อ่านครบแล้วไม่เจอ บอกว่าไม่พบ", await says(t, SF.state("empty"), /ไม่พบ|ไม่เจอ/), await said(t, LINES));
  await t.shot("ค้นไม่ได้ ไม่พบ");
  t.same("ไม่พบไม่ชวนไป OCR", await t.count("[data-sf-ocr]"), 0);
  await choose(t, "all");
  t.check(
    "ทุกเรื่อง ไม่พบ บอกด้วยว่าค้นไม่ได้กี่เรื่องเพราะเป็นซับภาพ",
    await says(t, SF.state("empty"), /1 เรื่อง.*ภาพ|ภาพ.*1 เรื่อง/),
    await said(t, LINES),
  );
  await choose(t, "movie");
  for (const [film, kind, words] of [
    [NO_SUBS, "none", /ไม่มีซับ/],
    [UNREADABLE, "failed", /ไฟล์ซับเสีย/],
    [PICTURES, "image", /ซับภาพ|ซับเป็นภาพ/],
  ]) {
    await show(t.page, film);
    t.check(`${film.title} บอกถูกว่าค้นไม่ได้เพราะอะไร`, await says(t, SF.state(kind), words), await said(t, LINES));
    t.same(`${film.title} ไม่บอกว่าไม่พบ`, [await t.count(SF.state("empty")), await t.count(SF.hit())], [0, 0]);
    await t.shot(`ค้นไม่ได้ ${kind}`);
  }
  await t.one("[data-sf-ocr]").click();
  t.check("พาไปหน้า OCR", await until(t, () => document.querySelector('[data-nav="subtitle"]')?.ariaCurrent === "page"));
}

/** กดตั้งเป็นฉากของแถวหนึ่ง คืนค่าที่ส่ง */
async function keep(t, i) {
  const nth = (await t.calls("scene_add")).length + 1;
  await t.one(SF.keep(i)).click();
  return t.sent("scene_add", nth);
}
async function keeping(t) {
  await openPanel(t, "lines");
  await choose(t, "all");
  const { hits } = await searched(t, "ก่อนตั้งเป็นฉาก", "ทะเล"),
    [a, b] = span(hits[0]),
    was = (await t.list()).length,
    first = await keep(t, 0);
  t.same("ฉากเริ่มกับจบตรงประโยค", [first.path, first.frames], [NORTH, [a, b]]);
  t.check(
    "เวลาของฉากคลุมทั้งประโยค เกินไม่ถึงหนึ่งเฟรม",
    first.from <= hits[0].from &&
      first.to >= hits[0].to &&
      hits[0].from - first.from < 1 / 24 &&
      first.to - hits[0].to < 1 / 24,
    [first.from, first.to],
  );
  const { id } = (await t.list()).at(-1);
  t.check("เห็นฉากใหม่ในหน้าทันที", await visible(t, `${SP.row(id)}, ${SP.block(id)}`));
  t.check("ตั้งแล้วผลค้นยังอยู่", !(await rowsMatch(t, await truth(t, "ทะเล"))));
  await t.shot("ตั้งเป็นฉาก");
  await t.page.keyboard.press("Control+z");
  t.check("Ctrl+Z เอาฉากออก", await until(t, (n) => window.__scene.list().length === n, was), (await t.list()).length);
  const at = hits.findIndex((h) => h.path === HARBOR_FILM.path),
    other = await keep(t, at);
  t.same("ประโยคของเรื่องอื่น เป็นฉากของเรื่องนั้น", [other.path, other.frames], [HARBOR_FILM.path, span(hits[at])]);
  await show(t.page, NORTH_FILM);
  await t.eva(() => (window.__scene.fails = { scene_add: "ไดรฟ์เต็ม จำฉากไม่ได้" }));
  await keep(t, 0);
  t.check("ตั้งไม่สำเร็จแล้วบอกเหตุ", await until(t, () => document.body.innerText.includes("ไดรฟ์เต็ม")));
}

async function snapping(t) {
  await openPanel(t, "lines");
  await choose(t, "movie");
  const { hits } = await searched(t, "ก่อนขยาย", "ทะเล", { scope: NORTH }),
    { keys } = await t.eva(() => window.__watch().table);
  await t.one("[data-sf-snap]").click();
  for (const [i, h] of hits.entries()) {
    const [a, b] = span(h),
      { frames } = await keep(t, i);
    t.same(`แถว ${i + 1} ขยายไปจุดเปลี่ยนฉากใกล้สุด`, frames, [keys.findLast((k) => k <= a), keys.find((k) => k > b) - 1]);
  }
}

export const indexScenes = [
  { name: "ดัชนี ยังไม่ครบ", sim: { unread: [NORTH, NO_SUBS.path] }, run: partial },
  { name: "ดัชนี ไฟล์ซับเปลี่ยน", run: changing },
  { name: "ดัชนี เรื่องที่ค้นไม่ได้", icons: null, run: blind },
  { name: "ฉาก ตั้งจากประโยค", run: keeping },
  { name: "ฉาก ขยายไปจุดเปลี่ยนฉาก", run: snapping },
];
