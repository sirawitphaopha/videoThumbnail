// ข้อตรวจป้ายชื่อนักแสดงหกสีกับตัวกรอง มีเว็บเดียว ของ check-jav-sites.mjs (BUGS ข้อ 1035.2)
const WANT = {
  spell: "TEST-031",
  alias: "TEST-032",
  unknown: "TEST-035",
  typo: "TEST-033",
  misread: "TEST-030",
  other: "TEST-034",
};
const LABEL = {
  spell: "สะกดคนละแบบ",
  alias: "อีกชื่อ",
  unknown: "เทียบไม่ได้",
  typo: "สะกดเพี้ยน",
  misread: "อ่านคันจิผิด",
  other: "คนละชื่อ",
};

export async function nameTags({ p, check, E, codes, keep, shot }) {
  await p.click('[data-site-view="all"]');
  check("ภาพรวมไม่มีแถบป้ายชื่อ", (await p.$("[data-name-tags]")) === null);
  await p.click('[data-site-view="actresses"]');
  await p.waitForSelector("[data-name-tags]");
  await p.waitForTimeout(300);
  const chips = await E(() => [...document.querySelectorAll("[data-tag-keep]")].map((x) => x.textContent));
  check(
    "แถบป้ายครบหกป้าย บอกจำนวนเรื่อง",
    chips.join() ===
      Object.values(LABEL)
        .map((x) => `${x} (1)`)
        .join(),
    chips,
  );

  const fills = new Set();
  for (const [tag, code] of Object.entries(WANT)) {
    await p.click(`[data-tag-keep="${tag}"]`);
    await p.waitForTimeout(150);
    const got = await E(
      ([tag, code]) => {
        const td = document.querySelector(`[data-site-row="${code}"] td:nth-child(6)`),
          badge = td?.querySelector("[data-name-tag]");
        if (!badge) return null;
        const name = document.createRange();
        name.selectNodeContents(td.firstElementChild.firstChild);
        return {
          tag: badge.dataset.nameTag,
          text: badge.textContent,
          below: badge.getBoundingClientRect().top >= name.getBoundingClientRect().bottom - 1,
          fill: getComputedStyle(badge).backgroundImage,
          ok: badge.dataset.nameTag === tag,
        };
      },
      [tag, code],
    );
    check(
      `กดป้าย ${LABEL[tag]} เหลือเรื่องนั้น ป้ายอยู่ใต้ชื่อ`,
      (await codes()).join() === code && got?.ok && got.text === LABEL[tag] && got.below,
      [await codes(), got],
    );
    if (got) fills.add(got.fill);
    await p.click(`[data-tag-keep="${tag}"]`);
  }
  const flat = await E(() =>
    [...document.querySelectorAll("[data-tag-keep], [data-name-tag]")]
      .filter((x) => {
        const c = getComputedStyle(x).backgroundImage.match(/(rgba?|oklab|color)\([^)]+\)/g) ?? [];
        return c.length < 2 || c[0] === c[1];
      })
      .map((x) => x.textContent),
  );
  check("ป้ายทุกใบไล่โทนสี", flat.length === 0, flat);
  check("หกป้ายหกสีไม่ซ้ำกัน", fills.size === 6, [...fills]);
  await p.waitForTimeout(150);
  check("กดป้ายซ้ำเลิกกรอง", (await codes()).length > 5);
  await shot("ป้ายชื่อ");

  const size = p.viewportSize();
  await p.setViewportSize({ width: 1280, height: 800 });
  await p.waitForTimeout(250);
  check(
    "จอเล็กสุดแถบป้ายไม่ล้น",
    await E(() => {
      const bar = document.querySelector("[data-name-tags]"),
        r = bar.getBoundingClientRect();
      return (
        [...bar.children].every((x) => x.getBoundingClientRect().right <= r.right + 1) &&
        bar.scrollWidth <= bar.clientWidth
      );
    }),
  );
  await p.setViewportSize(size);

  await E(() => (window.__pickNext = "D:\\ป้าย.csv"));
  await p.click("[data-site-csv]");
  await p.waitForTimeout(300);
  const [head, ...lines] = await E(() => window.__csv.split("\r\n").map((x) => x.split(",")));
  const col = head.indexOf("ป้ายชื่อนักแสดง JavLibrary");
  check("csv มีป้ายชื่อของแต่ละเว็บ", col > 0 && lines.find((x) => x[0] === WANT.misread)?.[col] === LABEL.misread, col);

  await p.click('[data-site-keep="single"]');
  await p.waitForTimeout(200);
  check(
    "ตัวกรองมีเว็บเดียว เหลือเรื่องที่ช่องนั้นมีเว็บเดียวให้ค่า",
    (await codes()).join() === "TEST-035" && (await keep("single")) === 1,
    await codes(),
  );
  await p.click('[data-site-keep="all"]');

  await p.click(`[data-tag-keep="misread"]`);
  await p.click(`[data-site-row="${WANT.misread}"]`);
  await p.waitForSelector("[data-site-table]");
  check(
    "หน้าต่างเทียบมีป้ายใต้ชื่อเหมือนกัน",
    await E(() => !!document.querySelector('[data-site-cell="actresses|JavLibrary"] [data-name-tag="misread"]')),
  );
  // ข้อตรวจถัดไปนับปกที่โหลดจากศูนย์
  await E(() => (window.__covers.length = 0));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  await p.click(`[data-tag-keep="misread"]`);
  await p.click('[data-site-view="all"]');
  await p.waitForTimeout(200);
}
