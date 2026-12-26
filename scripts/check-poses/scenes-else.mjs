// ฉากตรวจของที่ท่าไปโผล่ในหน้าอื่น คลังภาพ แดชบอร์ด ตัวกรองชั้น (BUGS ข้อ 1232 · แผนขั้น 8 กับ 9)
import { HAND, openPoses } from "./sim.mjs";

const page = (name, to, run, more = {}) => ({ name, open: openPoses, run, ...more, sim: { to, ...more.sim } });
const gallery = (t) =>
  t.eva(() => [...document.querySelectorAll('[data-gal-item][data-kind="scene"]')].map((e) => e.dataset.galItem ?? ""));

export const elseScenes = [
  page("คลังภาพ ช่วงท่าขึ้นเมื่อเลือก", "galleryadult", async (t) => {
    await t.one('[data-gal-item=""]').click();
    t.check(
      "ปกติเห็นเฉพาะหัวใจกับฉากเสร็จ",
      await t.until(
        (n) => document.querySelectorAll('[data-gal-item][data-kind="scene"]').length === n,
        HAND.plain,
        6000,
      ),
      await gallery(t),
    );
    await t.shot("คลังภาพ-ปกติ");
    await t.one('[data-nav="poses"]').click();
    await t.one('[data-ps-card="Cowgirl"]').click();
    await t.one("[data-ps-scenes]").click();
    t.check(
      "เลือกท่าแล้วขึ้นทุกช่วงของท่านั้น",
      await t.until(
        (n) => document.querySelectorAll('[data-gal-item][data-kind="scene"]').length === n,
        HAND.scenes.Cowgirl,
        6000,
      ),
      await gallery(t),
    );
    t.check(
      "ทุกช่องมีหน้าปก",
      await t.until(
        () => [...document.querySelectorAll('[data-gal-item][data-kind="scene"]')].every((e) => e.querySelector("img")),
        null,
      ),
    );
    await t.shot("คลังภาพ-เลือกท่า");
    const last = t.page.locator('[data-gal-item][data-kind="scene"]').last();
    await last.click({ button: "right" });
    await t.page.locator('[data-mm="tagging"]').click();
    t.check(
      "แก้แท็กแล้วเปิดจอเล่นที่ต้นช่วงของฉากนั้น",
      await t.until(
        (starts) =>
          !!document.querySelector("[data-tg-dock]") &&
          starts.some((x) => Math.abs((window.__tag.player?.t ?? -9) - x) < 0.2),
        [100, 200, 500, 900],
        8000,
      ),
    );
  }),
  ...[
    ["1280", {}],
    ["2K มืด", { size: [2560, 1440], tone: "night" }],
  ].map(([size, more]) =>
    page(
      `แดชบอร์ดแท็บท่า ${size}`,
      "dashboard",
      async (t) => {
        await t.one('[data-adash-tab="poses"]').click();
        await t.page.waitForSelector("[data-pd-table]");
        const got = await t.eva(() => ({
          kpi: Object.fromEntries(
            [...document.querySelectorAll("[data-pd]")].map((e) => [e.dataset.pd, e.firstChild.textContent.trim()]),
          ),
          rows: [...document.querySelectorAll("[data-pd-row]")].map((r) => [
            r.dataset.pdRow,
            ...[...r.querySelectorAll(".pd-bar b, td.num")].map((e) => e.innerText.trim()),
          ]),
          wide: document.querySelector(".adash").scrollWidth - document.querySelector(".adash").clientWidth,
        }));
        const { kpi } = HAND;
        t.same("การ์ดตัวเลขตรงกับที่นับมือ", got.kpi, {
          tagged: String(kpi.tagged),
          done: String(kpi.done),
          times: String(kpi.times),
          per: kpi.per,
        });
        const minutes = (s) => `${Math.round(s / 60)} นาที`;
        t.same(
          "ตารางตรงกับที่นับมือทุกช่อง",
          got.rows,
          HAND.rows.map(([n, times, films, secs, opens, closes]) => [
            n,
            String(times),
            minutes(secs),
            String(films),
            String(opens),
            String(closes),
          ]),
        );
        t.check("ไม่ล้นแนวนอน", got.wide <= 0, got.wide);
        await t.one('[data-pd-row="Missionary"] .pd-name').click();
        const after = await t.text('[data-pd-list="after"]');
        t.check("ท่าที่ตามมาสองท่า ท่าละครั้ง", /Cowgirl/.test(after) && /Doggy Style/.test(after), after);
        await t.shot(`แดชบอร์ด-${size}`);
        await t.one('[data-pd-go="Doggy Style"]').click();
        t.check(
          "กดเลขแล้วไปคลังภาพของท่านั้น",
          await t.until(
            (n) => document.querySelectorAll('[data-gal-item][data-kind="scene"]').length === n,
            HAND.scenes["Doggy Style"],
            6000,
          ),
          await gallery(t),
        );
      },
      more,
    ),
  ),
  page("ชั้นผู้ใหญ่กรองท่า", "adult", async (t) => {
    const shown = () =>
      t.eva(() => {
        const s = document.body.innerText;
        return ["DEMO-001", "DEMO-002", "DEMO-003", "DEMO-004", "DEMO-005"].filter(
          (c) => s.includes(c) || document.querySelector(`[data-id="${c.replace("DEMO-00", "a")}"]`),
        );
      });
    await t.one("[data-jav-poses]").click();
    await t.page.waitForSelector("[data-jav-word]");
    t.same("จำนวนนับเป็นเรื่อง", (await t.text('[data-jav-word="Cowgirl"]')).replace(/\s+/g, " ").trim(), "Cowgirl 2");
    await t.shot("กรองท่า");
    const pick = (w) => t.one(`[data-jav-word="${w}"]`).click();
    await pick("Cowgirl");
    await pick("Kiss");
    await t.drawn();
    const all = await shown();
    await t.page.locator(".pf-mode button", { hasText: "มีสักอย่าง" }).click();
    await t.drawn();
    const any = await shown();
    t.same(
      "ต้องมีครบ เหลือเรื่องเดียว มีสักอย่างได้สามเรื่อง",
      { all, any },
      {
        all: ["DEMO-001"],
        any: ["DEMO-001", "DEMO-002", "DEMO-003"],
      },
    );
    await t.page.keyboard.press("Escape");
    t.check("ปุ่มบอกว่ากรองกี่อย่าง", (await t.text("[data-jav-poses]")).includes("2 อย่าง"));
    await t.one("[data-jav-clear-filter]").click();
    t.check("ล้างตัวกรองแล้วกลับมาครบ", (await shown()).length === 5, await shown());
  }),
];
