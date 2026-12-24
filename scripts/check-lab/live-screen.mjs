// ห้องลองค่าบนจอของโปรแกรมจริง ลากไฟล์เข้าคิว เปิดห้อง ลองสองค่า กดใช้ แล้วดูงานในคิว (แผน encode ชั้น 4.2)
// ข้อเล็กข้อน้อยของหน้าจออยู่ check-lab.mjs ที่นี่ดูว่าหน้าจอกับ Rust จริงต่อกันติด
import { row } from "../check-encode-live/kit.mjs";
import { KIND, LAB, ROOM } from "./names.mjs";
import { rowWrong } from "./right.mjs";

const plain = (text) =>
  text
    .replace(/[\u200b\u2060\u00ad]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export async function screen({ c, t, check, film, TEMP, SHOTS, patient, listen }) {
  console.log("\n── บนจอ");
  // ทำเครื่องหมายหน้าเก่าไว้ ไม่งั้นเห็นเมนูของหน้าเก่าแล้วกดก่อนหน้าใหม่ขึ้น
  await c.evaluate("((window.__old = true), location.reload())").catch(() => {});
  const fresh = `!window.__old && !!document.querySelector("[data-navlist] .nav")`;
  await t.until(() => c.evaluate(fresh).catch(() => false), 15_000);
  // หน้าใหม่ไม่ได้ฟังเหตุการณ์ของหน้าเก่าต่อ ไม่ฟังใหม่แล้วไม่รู้ว่างานยังเดิน
  await listen();
  // เมนูขึ้นก่อนหน้าพร้อมรับการกด เครื่องหนักแล้วกดครั้งแรกหายได้
  if (!(await t.until(() => t.page("encode").catch(() => false), 40_000))) throw new Error("เข้าหน้า encode ไม่ได้");
  const had = new Set((await t.ours(TEMP)).map((i) => i.id));
  // หน้าเพิ่งโหลดใหม่ยังไม่ฟังการลากไฟล์ วางซ้ำจนเข้าคิว
  await t.bring([film], film);
  const mine = async () => (await t.ours(TEMP)).find((i) => !had.has(i.id));
  await t.until(async () => !!(await mine())?.source, 20_000);
  const { id } = await mine();
  await t.only([id]);
  if (!check("หัวข้อคุณภาพมีปุ่มลองค่า", await t.until(() => t.has(LAB.open("rate.crf", LAB.quality)), 5000))) return;
  await c.click(LAB.open("rate.crf", LAB.quality));
  check(
    "ห้องเปิดและได้ฉากจริงสามฉาก",
    await t.until(() => c.evaluate(`document.querySelectorAll('${LAB.scene()}').length === 3`), 60_000),
  );
  // ช่องกรอกเป็นของ React ตั้งค่าผ่านตัวตั้งเดิมของช่องแล้วบอกว่าเปลี่ยน
  await c.evaluate(`(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    [...document.querySelectorAll('${LAB.values} input')].forEach((e, i) => {
      set.call(e, ["19", "31"][i] ?? "");
      e.dispatchEvent(new Event("input", { bubbles: true }));
      e.dispatchEvent(new Event("focusout", { bubbles: true }));
    });
  })()`);
  await c.evaluate(`(async () => {
    window.__labScreen = {};
    const T = window.__TAURI_INTERNALS__;
    await T.invoke("plugin:event|listen", { event: "lab-cell", target: { kind: "Any" }, handler: T.transformCallback((e) => (window.__labScreen[e.payload.cell.value] = e.payload.cell)) });
  })()`);
  await c.click(LAB.go);
  const ended = async () => {
    while (!(await t.has(`${LAB.state("done")}, ${LAB.failed}`))) await new Promise((r) => setTimeout(r, 250));
  };
  await patient("ลองบนจอ", ended());
  await c.shot(`${SHOTS}/ห้องลอง.png`);
  const cells = await c.evaluate("window.__labScreen");
  for (const value of ["19", "31"]) {
    const read = (name) => t.text(LAB.in(value, name)).then(plain),
      told = await c.evaluate(
        `[...document.querySelectorAll('${LAB.in(value, "size")}, ${LAB.in(value, "size")} *')].map((e) => e.title || e.dataset.htitle || "").join(" ")`,
      ),
      size = await read("size"),
      scores = Object.fromEntries(
        await Promise.all(Object.keys(KIND).map(async (k) => [k, plain(await t.text(LAB.score(value, k)))])),
      ),
      seen = {
        size,
        sizeTold: `${size} ${told}`,
        time: await read("time"),
        scores: Object.fromEntries(Object.entries(scores).filter(([, text]) => text)),
        use: await t.has(LAB.in(value, "use")),
      },
      bad = cells[value]?.whole ? rowWrong(seen, cells[value], null) : ["ไม่ได้ยินผลของค่านี้"];
    check(`แถว ${value} บนจอตรงกับที่ Rust ส่ง`, !bad.length, bad);
  }
  const loaded = `[...document.querySelectorAll('${ROOM} [data-lab-shot] img, ${ROOM} img[data-lab-shot]')].map((e) => e.complete && e.naturalWidth > 0)`,
    pictures = await c.evaluate(loaded);
  check("ภาพขึ้นจอจริงทุกช่อง", pictures.length === 6 && pictures.every(Boolean), pictures);
  await c.click(LAB.in("19", "use"));
  const crf = async () => (await mine()).job.spec.video.rate.crf;
  check("กดใช้ค่านี้แล้วงานในคิวจริงเปลี่ยน", await t.until(async () => (await crf()) === 19, 5000), await crf());
  check("ห้องปิดแล้วแถวของเรื่องยังอยู่", !(await t.has(ROOM)) && (await t.has(row(id))));
  await c.shot(`${SHOTS}/ใช้ค่านี้แล้ว.png`);
}
