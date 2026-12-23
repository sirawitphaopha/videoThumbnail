// เลือกตัวเข้ารหัสกับการ์ดจอ คุณภาพแยกช่วงเวลา และตาราง quant (BUGS ข้อ 1075)
import { TABLE } from "../check-encode/adv-data.mjs";
import { MENU as LIST } from "../check-encode/kit.mjs";
import { options } from "./menu.mjs";
import { DLG, IN, UI, WIN } from "./names.mjs";

const seed = [{ file: "main" }, { file: "hdr10" }];
export const moreScenes = [
  {
    name: "เลือกตัวเข้ารหัสกับการ์ดจอ",
    weight: 25,
    sim: { seed, gpuMs: 600 },
    async run(t) {
      await t.open(0);
      await t.until(() => window.__enc.gpuTries === 1);
      await t.page.waitForSelector(`${UI.gpu}:not([data-busy])`);
      await t.page.click(`${UI.codec} .dd`);
      await t.page.waitForSelector(LIST);
      const list = await options(t),
        find = (id) => list.find((o) => o.text.startsWith(TABLE.codecs.find((c) => c.id === id).label));
      t.check(
        "มีตัวเข้ารหัสครบทุกตัวที่โปรแกรมทำได้",
        TABLE.codecs.filter((c) => c.id !== "copy").every((c) => list.some((o) => o.text.startsWith(c.label))),
        list.map((o) => o.text),
      );
      const groups = await t.text(`${LIST} .ddgroup`);
      t.check("แยกซีพียูกับการ์ดจอ", /ซีพียู/.test(groups) && /การ์ดจอ/.test(groups), groups);
      t.check("การ์ดที่ใช้ได้กดได้", !find("hevc_nvenc").off && !find("hevc_amf").off);
      t.check(
        "การ์ดที่ใช้ไม่ได้ยังเห็น กดไม่ได้ พร้อมเหตุผล",
        ["av1_nvenc", "hevc_qsv"].every((id) => find(id)?.off && /ไม่/.test(find(id).text)),
        ["av1_nvenc", "hevc_qsv"].map(find),
      );
      await t.shot("รายการตัวเข้ารหัส");
      await t.poke("รายการตัวเข้ารหัส", LIST);
      await t.page.keyboard.press("Escape");
      await t.page.waitForSelector(LIST, { state: "detached" });
      t.check("Esc ปิดแค่รายการ หน้าต่างยังอยู่", (await t.count(WIN)) === 1);
      await t.enc(
        () =>
          (window.__enc.gpus = window.__enc.gpus.map((g) => (g.id === "av1_nvenc" ? { ...g, ok: true, why: "" } : g))),
      );
      await t.page.click(UI.gpu);
      t.check(
        "กดลองใหม่แล้วบอกว่ากำลังลอง",
        await t.until((css) => document.querySelector(css).hasAttribute("data-busy"), UI.gpu, 1000),
      );
      await t.page.waitForSelector(`${UI.gpu}:not([data-busy])`);
      t.same("ลองใหม่จริงอีกหนึ่งรอบ", await t.enc(() => window.__enc.gpuTries), 2);
      await t.codec("av1_nvenc");
      t.check("ลองผ่านแล้วเลือกได้", (await t.settled()).includes("av1_nvenc"));
      await t.cancel();
      await t.open(0);
      t.same("เปิดหน้าต่างใหม่ไม่ลองซ้ำ", await t.enc(() => window.__enc.gpuTries), 2);
      await t.cancel();
    },
  },
  {
    name: "คุณภาพแยกช่วงเวลา",
    weight: 25,
    sim: { seed },
    async run(t) {
      await t.open(0);
      await t.full(true);
      await t.tab("rate");
      const show = () => t.enc((css) => document.querySelector(css).scrollIntoView({ block: "center" }), UI.zones);
      const row = (n) => t.page.locator(UI.zone).nth(n);
      const write = (n, part, text) => row(n).locator(`[data-adv-zone-in="${part}"]`).fill(text);
      await show();
      const plain = await t.settled();
      await t.page.click(UI.zoneAdd);
      await write(0, "from", "00:10.000");
      await write(0, "to", "00:20.500");
      await row(0).locator("[data-adv-zone-mode] .dd").click();
      await t.page.waitForSelector(LIST);
      await t.option("ล็อก QP");
      await write(0, "value", "18");
      await t.page.click(UI.zoneAdd);
      await write(1, "from", "00:50.000");
      await write(1, "to", "01:00.000");
      await write(1, "value", "0.4");
      const line = await t.settled();
      t.same("ช่วงเวลาลงงานเป็นวินาที", (await t.lastJob()).zones, [
        { from: 10, to: 20.5, mode: "qp", value: 18 },
        { from: 50, to: 60, mode: "bitrate", value: 0.4 },
      ]);
      t.check("คำสั่งมีช่วงเวลาเป็นเฟรม", /zones=240,491,q=18\/1200,1439,b=0\.4/.test(line), line.slice(-200));
      await t.shot("ช่วงเวลา", DLG);
      await t.part("ช่วงเวลาผิด", async () => {
        for (const [part, text, why] of [
          ["from", "00:15.000", /ทับ|ซ้อน/],
          ["to", "09:00.000", /จบที่ 01:00/],
          ["to", "00:01", /หลังเวลาเริ่ม/],
          ["from", "สิบ", /นาที/],
        ]) {
          const old = await row(1).locator(`[data-adv-zone-in="${part}"]`).inputValue();
          await write(1, part, text);
          t.check(`ช่วงที่สอง ${part} ${text} บอกเหตุผล`, await t.reads(UI.zones, why, 2000), await t.text(UI.zones));
          t.check(`ช่วงที่สอง ${part} ${text} กดใช้ไม่ได้`, (await t.page.getAttribute(UI.ok, "aria-disabled")) === "true");
          await write(1, part, old);
        }
        t.check(
          "แก้ถูกแล้วกดใช้ได้",
          await t.until((css) => document.querySelector(css).getAttribute("aria-disabled") !== "true", UI.ok, 2000),
        );
      });
      await t.apply();
      await t.until(() => window.__enc.queue.items[0].job.zones.length === 2, null, 3000);
      t.same(
        "ลงคิวเฉพาะเรื่องที่เลือก",
        (await t.items()).map((i) => i.job.zones.length),
        [2, 0],
      );
      await t.open(0);
      await t.tab("rate");
      await show();
      t.same("เปิดใหม่ช่วงเวลายังอยู่", await t.count(UI.zone), 2);
      await row(1).locator("[data-adv-zone-del]").click();
      await row(0).locator("[data-adv-zone-del]").click();
      t.same("ลบครบแล้วคำสั่งเหมือนตอนยังไม่ตั้ง", await t.settled(), plain);
      await t.codec("svt-av1");
      await t.tab("rate");
      const off = await t.enc((css) => document.querySelector(css)?.innerText ?? null, UI.zones);
      t.check("ตัวเข้ารหัสที่ทำไม่ได้ บอกเหตุผลหรือไม่มีตาราง", off === null || /ไม่ได้/.test(off), off);
      await t.cancel();
    },
  },
  {
    name: "ตาราง quant",
    weight: 20,
    sim: { seed },
    async run(t) {
      await t.open(0);
      await t.full(true);
      await t.codec("x264");
      await t.tab("rate");
      const grid = async (name) => {
        await t.reach(UI.row(name));
        await t.page.click(`${UI.row(name)} ${IN.grid}`);
        await t.page.waitForSelector(UI.matrix);
      };
      for (const [name, cells, fills] of [
        ["cqm4i", 16, ["flat", "intra"]],
        ["cqm8p", 64, ["flat", "inter"]],
      ])
        await t.part(name, async () => {
          await grid(name);
          t.same(`${name} มีช่องครบ`, await t.count(`${UI.matrix} [data-adv-matrix] input`), cells);
          const bad = await t.enc((css) => window.__measure.layout(css).filter(([, list]) => list.length), UI.matrix);
          t.check(`${name} หน้าต่างตารางไม่แตก`, !bad.length, bad);
          const seen = [];
          for (const kind of fills) {
            await t.page.click(UI.fill(kind));
            seen.push(
              await t.enc(
                (css) => [...document.querySelectorAll(css)].map((i) => i.value).join(),
                `${UI.matrix} [data-adv-matrix] input`,
              ),
            );
          }
          t.check(
            `${name} ปุ่มเติมให้เลขต่างกันและครบทุกช่อง`,
            new Set(seen).size === fills.length && seen.every((s) => s.split(",").every((n) => +n >= 1 && +n <= 255)),
            seen,
          );
          if (cells === 64) await t.shot("ตาราง quant");
          const first = t.page.locator(`${UI.matrix} [data-adv-matrix] input`).first();
          await first.fill("300");
          t.check(
            `${name} เลขเกิน 255 กดใช้ตารางไม่ได้`,
            (await t.page.getAttribute(UI.matrixOk, "aria-disabled")) === "true" && /255/.test(await t.text(UI.matrix)),
          );
          await first.fill("12");
          await t.page.click(UI.matrixOk);
          await t.page.waitForSelector(UI.matrix, { state: "detached" });
          await t.settled();
          const value = (await t.lastJob()).spec.video.params[name];
          t.same(
            `${name} ลงงานครบ ${cells} เลข เลขแรกตามที่พิมพ์`,
            [value?.split(",").length, value?.split(",")[0]],
            [cells, "12"],
          );
        });
      await t.part("Esc ในหน้าต่างตาราง", async () => {
        await grid("cqm4");
        await t.page.keyboard.press("Escape");
        await t.page.waitForSelector(UI.matrix, { state: "detached" });
        t.check("ปิดแค่ตาราง ค่าไม่เปลี่ยน", (await t.count(WIN)) === 1 && !(await t.lastJob()).spec.video.params.cqm4);
        await grid("cqm4");
        await t.page.click(UI.fill("intra"));
        await t.page.locator(`.dlg:has(${UI.matrix}) button`, { hasText: "ยกเลิก" }).click();
        await t.page.waitForSelector(UI.matrix, { state: "detached" });
        await t.settled();
        t.same("กดยกเลิกในตารางแล้วไม่ลงงาน", (await t.lastJob()).spec.video.params.cqm4, undefined);
      });
      await t.cancel();
    },
  },
];
