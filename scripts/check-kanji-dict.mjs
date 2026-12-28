// หน้าพจนานุกรมคันจิ กับหน้าต่างดูคันจิของชื่อ (BUGS ข้อ 1037 1037.1 1037.2 · pages/settings/kanji · components/kanji · lib/charCount.ts kanjiDict.ts)
// ระบบจำลอง theme-live-app.html ด้วยหนังสมมติของ check-jav-sites · ต้องมี vite พอร์ต 1420 (ตั้ง BASE เปลี่ยนที่อยู่ได้) · ภาพลงโฟลเดอร์ที่ส่งมาทาง SHOT
// ตรวจ จำนวนที่นับ ตัวกรอง การเรียง การค้นห้าแบบ ครบ 13,108 ตัวเลื่อนแล้วไม่ว่าง แผงรายละเอียด ปุ่มลูกศร ไม่ล้นจอเล็กกับ 2K · กดชื่อแล้วบอกเสียงที่ใช้ ไม่ไปเลือกค่าของช่อง
import "./lib/browsers.mjs";
import { chromium } from "playwright";
import { fixture, mock } from "./check-jav-sites/fixture.mjs";
const BASE = process.env.BASE ?? "http://127.0.0.1:1420";
let pass = 0,
  fail = 0;
const check = (name, ok, info = "") => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "✓" : "✗"} ${name}${info === "" ? "" : "  " + JSON.stringify(info)}`);
};

// นักแสดง 花子1 ถึง 80 ยกเว้นห้าคนที่มีชื่อจริง · TEST-001 มีสองไฟล์ ชื่อเรื่องต้องนับครั้งเดียว
const data = fixture();
data.metas[0].titleOrig = "花の中のノート";
data.metas.push({ ...data.metas[0], movieId: "ไฟล์ที่สอง" });
// ชื่อตัวเดียว ไว้เทียบขนาดหน้าต่างกับชื่อยาว
data.books.find((x) => x.code === "TEST-031").sites.libredmm.meta.actresses = [
  { name: "Mori", kanji: "森", kana: "もり", romaji: "Mori", aliases: [] },
];
const JP = /[\p{Script=Han}々\u3041-\u3096\u30a1-\u30faー]/u;
const every = new Set(
  data.metas.flatMap((m) => [...m.titleOrig, ...m.actresses.flatMap((a) => [...a.kanji])]).filter((c) => JP.test(c)),
);

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const crash = [];
p.on("pageerror", (e) => crash.push(String(e).slice(0, 200)));
await p.addInitScript(mock, data);
p.setDefaultTimeout(8000);
await p.goto(BASE + "/docs/mockups/theme-live-app.html");
await p.waitForSelector('button.nav[aria-label="ตั้งค่า"]', { timeout: 40000 });
await p.waitForTimeout(1200);
const E = (f, a) => p.evaluate(f, a);
const shot = (n) => (process.env.SHOT ? p.screenshot({ path: `${process.env.SHOT}/${n}.png` }) : null);
const cells = () =>
  E(() => [...document.querySelectorAll("[data-kj]")].map((x) => [x.dataset.kj, x.querySelector("small").textContent]));
const chars = async () => (await cells()).map(([c]) => c);
const size = () => E(() => Number(document.querySelector("[data-kj-grid]")?.dataset.kjGrid ?? 0));
const find = async (q) => {
  await p.fill('[data-setcard="kanji"] input', q);
  await p.waitForTimeout(350);
};
const press = async (k, v) => {
  await p.click(`[data-kj-${k}="${v}"]`);
  await p.waitForTimeout(200);
};

await p.click('button.nav[aria-label="ตั้งค่า"]');
check(
  "หัวข้อพจนานุกรมคันจิอยู่ถัดจากเทียบข้อมูลจากเว็บ",
  await E(() => {
    const ids = [...document.querySelectorAll("[data-setnav]")].map((x) => x.dataset.setnav);
    return ids.indexOf("kanji") === ids.indexOf("sites") + 1;
  }),
);
await p.click('[data-setnav="kanji"]');
await p.waitForSelector("[data-kj]");
await p.waitForTimeout(300);

// ① นับในคลัง
const first = await cells();
const num = Object.fromEntries(first);
check("ตัวอักษรในคลังครบทุกตัว", (await size()) === every.size, [await size(), every.size]);
check("นับ の ในชื่อเรื่อง สองไฟล์รหัสเดียวกันนับครั้งเดียว", num["の"] === "2", num["の"]);
check("花 รวมชื่อคน 75 กับชื่อเรื่อง 1", num["花"] === "76", num["花"]);
check(
  "เรียงจากมากไปน้อย",
  first.every(([, n], i) => i === 0 || Number(first[i - 1][1]) >= Number(n)),
);
check(
  "บอกว่านับจากกี่ชื่อกี่เรื่อง",
  await E(() => /นักแสดง 80 ชื่อ.*80 เรื่อง/.test(document.querySelector("[data-kj-note]").textContent)),
);
const card = await E(() => {
  const c = document.querySelector('[data-kj-card="の"]');
  return (
    c && [
      c.querySelector("[data-kj-names]").dataset.kjNames,
      c.querySelector("[data-kj-titles]").dataset.kjTitles,
      c.querySelectorAll("mark").length,
      /no/.test(c.textContent),
    ]
  );
});
check("แผงของ の บอกคน ครั้ง เสียงอ่าน และเน้นในชื่อเรื่อง", card?.join() === "0,2,2,true", card);

await press("kind", "hira");
check("กรองฮิรางานะ", (await chars()).length > 0 && (await chars()).every((c) => /[\u3041-\u3096]/.test(c)));
await press("kind", "kata");
check(
  "กรองคาตาคานะ รวมขีดเสียงยาว",
  (await chars()).includes("ー") && (await chars()).every((c) => /[\u30a1-\u30faー]/.test(c)),
);
await press("kind", "kanji");
check("กรองคันจิ", (await chars()).includes("題") && (await chars()).every((c) => /\p{Script=Han}/u.test(c)));
await press("sort", "names");
const byName = await cells();
check(
  "เรียงตามชื่อคน 花 กับ 子 ขึ้นก่อน ไม่มีตัวที่อยู่แต่ในชื่อเรื่อง",
  byName.slice(0, 2).every(([c, n]) => "花子".includes(c) && n === "75") && !byName.some(([c]) => c === "題"),
  byName.slice(0, 3),
);
await press("sort", "total");
await press("kind", "every");
await find("no");
check("ค้น no ได้ทั้ง の กับ ノ เท่านั้น", (await chars()).sort().join("") === "のノ", await chars());
await find("ไม่มีแน่นอน");
check(
  "ค้นไม่เจอบอกว่าไม่มี",
  (await size()) === 0 && (await E(() => /ไม่มีตัวอักษรที่ตรงกับที่ค้น/.test(document.querySelector(".kj-body").textContent))),
);
await find("");
await shot("ในคลัง");

// ② ทั้งพจนานุกรม
await press("view", "all");
check("ทั้งพจนานุกรมครบ 13,108 ตัว", (await size()) === 13108, await size());
const holes = [];
for (const at of [0.5, 1]) {
  await E((at) => {
    const w = document.querySelector(".kj-wrap");
    w.scrollTop = w.scrollHeight * at;
  }, at);
  await p.waitForTimeout(250);
  holes.push(
    ...(await E(() => {
      const w = document.querySelector(".kj-wrap").getBoundingClientRect();
      return [...document.querySelectorAll(".kj-row")]
        .filter((r) => {
          const x = r.getBoundingClientRect();
          return x.bottom > w.top && x.top < w.bottom && !r.children.length;
        })
        .map((r) => r.offsetTop);
    })),
  );
}
check("เลื่อนกลางกับท้ายสุดไม่มีแถวว่าง", holes.length === 0, holes);
check("วาดเฉพาะแถวใกล้จอ", (await chars()).length < 900, (await chars()).length);
for (const [q, want] of [
  ["kari", "狩"],
  ["かり", "狩"],
  ["ดอกไม้", "花"],
  ["flower", "花"],
  ["花狩", "狩"],
]) {
  await find(q);
  check(`ค้น ${q} เจอ ${want}`, (await size()) > 0 && (await size()) < 400 && (await chars()).includes(want), [
    await size(),
  ]);
}
await p.click('[data-kj="花"]');
await p.keyboard.press("ArrowRight");
await p.waitForTimeout(150);
const kari = await E(() => document.querySelector("[data-kj-card]")?.innerText ?? "");
check(
  "ลูกศรขวาไปตัวถัดไป แผงบอกขีด เสียง ความหมายไทยกับอังกฤษ",
  ["狩", "9 ขีด", "シュ", "shu", "ล่า", "hunt"].every((x) => kari.includes(x)),
  kari.slice(0, 160),
);
await find("仯");
await p.click('[data-kj="仯"]');
await p.waitForTimeout(150);
check(
  "คันจิหายากมีความหมาย และบอกว่ามาจากไหน",
  await E(
    () =>
      /เล็ก/.test(document.querySelector("[data-kj-th]").textContent) &&
      document.querySelector("[data-kj-from]")?.dataset.kjFrom === "kun",
  ),
);
// คำแปลเป็นของตัวเอง และบอกตัวที่ยังไม่แน่ใจ (BUGS ข้อ 1037.6)
const factsOf = async (c) => {
  await find(c);
  await p.click(`[data-kj="${c}"]`);
  await p.waitForTimeout(150);
  return E(() => ({
    th: document.querySelector("[data-kj-th]").textContent,
    unsure: !!document.querySelector("[data-kj-unsure]"),
    from: [...document.querySelectorAll("[data-kj-from]")].map((x) => x.dataset.kjFrom),
  }));
};
const light = await factsOf("光");
check(
  "光 แปลว่าแสง ไม่ขึ้นปลากระเบน ไม่มีหมายเหตุ",
  /แสง/.test(light.th) && !/กระเบน/.test(light.th) && !light.unsure && !light.from.length,
  light,
);
const doubt = await factsOf("恷");
check("คำแปลที่ยังไม่แน่ใจมีป้ายบอก", doubt.unsure && doubt.from.includes("en"), doubt);
await shot("ยังไม่แน่ใจ");
await find("");
await E(() => (document.querySelector(".kj-wrap").scrollTop = 5000));
await p.waitForTimeout(200);
await press("sort", "strokes");
check("เปลี่ยนการเรียงแล้วกลับไปแถวแรก", (await E(() => document.querySelector(".kj-wrap").scrollTop)) === 0);
check("เรียงขีดน้อยก่อน", (await chars())[0] === "一", (await chars()).slice(0, 3));
await press("sort", "dict");

for (const [w, h] of [
  [1280, 800],
  [2560, 1400],
]) {
  await p.setViewportSize({ width: w, height: h });
  await p.waitForTimeout(350);
  const out = await E(() => {
    const over = [];
    for (const x of document.querySelectorAll('[data-setcard="kanji"], .kj-tools > *, .kj-wrap, .kj-card')) {
      const r = x.getBoundingClientRect();
      if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1) over.push(x.className);
    }
    for (const x of document.querySelectorAll(".kj-wrap, .kj-card"))
      if (x.scrollWidth > x.clientWidth + 1) over.push("ล้นข้าง " + x.className);
    return over;
  });
  check(`จอ ${w} × ${h} ไม่ล้น`, out.length === 0, out);
  await shot(`ทั้งพจนานุกรม-${w}`);
}
// มุมมองตัวที่คลังใช้ มีชื่อเรื่องให้เลื่อน
await press("view", "mine");
for (const [w, h] of [
  [2560, 1400],
  [1280, 800],
]) {
  await p.setViewportSize({ width: w, height: h });
  await p.waitForTimeout(350);
  const only = await E(async () => {
    const bad = [];
    let tried = 0;
    for (const b of [...document.querySelectorAll(".kj-cell")].slice(0, 60)) {
      b.click();
      await new Promise((r) => setTimeout(r, 20));
      const c = document.querySelector(".kj-card"),
        u = c.querySelector(".kj-titles");
      if (!u) continue;
      tried++;
      if (c.scrollHeight > c.clientHeight + 1 || getComputedStyle(u).overflowY !== "auto" || u.clientHeight < 60)
        bad.push([c.dataset.kjCard, c.scrollHeight - c.clientHeight, u.clientHeight]);
    }
    return { tried, bad };
  });
  check(`จอ ${w} × ${h} การ์ดเลื่อนเฉพาะรายชื่อเรื่อง (BUGS 1326)`, only.tried > 0 && !only.bad.length, only);
}

// ③ กดชื่อในหน้าต่างเทียบ
await p.click('[data-setnav="sites"]');
await p.fill('[data-setcard="sites"] input', "TEST-030");
await p.click('[data-site-row="TEST-030"]');
await p.waitForSelector("[data-site-table]");
const look = () => E(() => document.querySelector('[data-site-cell="actresses|libredmm"]').className);
const before = await look();
await p.click('[data-site-cell="actresses|libredmm"] [data-kj-open]');
await p.waitForSelector("[data-kj-part] .kj-facts");
const parts = await E(() =>
  [...document.querySelectorAll("[data-kj-part]")].map((x) => [
    x.dataset.kjPart,
    x.querySelector(".kj-said").textContent,
    x.querySelectorAll(".hit").length > 0,
  ]),
);
check(
  "กดชื่อ 辻真希 บอกเสียงที่ใช้ทีละตัว",
  JSON.stringify(parts) ===
    JSON.stringify([
      ["辻", "ในชื่อนี้อ่าน tsuji", true],
      ["真", "ในชื่อนี้อ่าน ma", true],
      ["希", "ในชื่อนี้อ่าน ki", true],
    ]),
  parts,
);
await p.waitForTimeout(400);
check(
  "แถบเน้นเสียงเป็นสีอ่อน ไม่เหมือนปุ่ม และความหมายไม่ถูกยืดตัวห่าง",
  await E(() => {
    const ink = getComputedStyle(document.querySelector(".kj-reads .hit")).color.match(/\d+/g).map(Number);
    return ink[0] < 128 && getComputedStyle(document.querySelector(".kj-line")).textAlign === "left";
  }),
);
const rowsOf = () =>
  E(() => {
    const tops = {};
    for (const card of document.querySelectorAll("[data-kj-part]"))
      for (const line of card.querySelectorAll(".kj-line")) {
        const label = line.querySelector(".k").textContent;
        (tops[label] ??= []).push(Math.round(line.getBoundingClientRect().top));
      }
    return tops;
  });
const tops = await rowsOf();
check(
  "แถวเดียวกันของทุกการ์ดอยู่ระดับเดียวกัน ครบห้าแถวทุกตัว",
  Object.keys(tops).length === 5 && Object.values(tops).every((x) => x.length === 3 && new Set(x).size === 1),
  tops,
);
const tall = await E(() =>
  [...document.querySelectorAll(".kj-reads .hit")].map((x) => Math.round(x.getBoundingClientRect().height)),
);
check("แถบเน้นเสียงสูงบรรทัดเดียว ไม่ยืดตามแถว", tall.length > 0 && tall.every((h) => h <= 26), tall);
await shot("คันจิในชื่อ");
await p.keyboard.press("Escape");
await p.waitForTimeout(250);
check(
  "Esc ปิดเฉพาะหน้าต่างคันจิ และไม่ไปเลือกค่าของช่องนั้น",
  (await E(() => !document.querySelector("[data-kj-name]") && !!document.querySelector("[data-site-table]"))) &&
    (await look()) === before,
);
// ชื่อสั้นชื่อยาว หน้าต่างต้องขนาดเดียวกัน (BUGS ข้อ 1040.1)
await p.keyboard.press("Escape");
await p.waitForTimeout(250);
const shut = await E(() => !document.querySelector("[data-site-table]"));
check("กด Esc อีกครั้งปิดหน้าต่างเทียบต่อได้", shut);
if (!shut) await p.click("[data-site-close]");
await p.setViewportSize({ width: 2560, height: 1400 });
const sizes = [];
for (const code of ["TEST-030", "TEST-031", "TEST-034"]) {
  await p.fill('[data-setcard="sites"] input', code);
  await p.click(`[data-site-row="${code}"]`);
  await p.click('[data-site-cell="actresses|libredmm"] [data-kj-open]');
  await p.waitForSelector("[data-kj-part] .kj-facts");
  await p.waitForTimeout(350);
  sizes.push(
    await E(() => {
      const d = document.querySelector("[data-kj-name]").closest("[role=dialog]"),
        w = [...document.querySelectorAll("[data-kj-part]")].map((x) => Math.round(x.getBoundingClientRect().width));
      return [d.offsetWidth, d.offsetHeight, ...new Set(w)].join(" ");
    }),
  );
  await p.click("[data-kj-close]");
  await p.click("[data-site-close]");
  await p.waitForTimeout(200);
}
check("หน้าต่างคันจิขนาดเท่ากันทุกชื่อ การ์ดกว้างเท่ากัน", new Set(sizes).size === 1, sizes);
check("ไม่มีข้อผิดพลาดบนหน้า", crash.length === 0, crash);

await b.close();
console.log(`\nผ่าน ${pass} จาก ${pass + fail} ข้อ`);
process.exit(fail ? 1 : 0);
