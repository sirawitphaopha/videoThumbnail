// ฉากในเบราว์เซอร์ที่ความหนาแน่นของจอเป็นของจริง แบบเดียวกับตั้ง 125% กับ 150% ใน Windows (แผน encode ชั้น 4.1)
// 🔴 ห้ามจำลองด้วย deviceScaleFactor ของ Playwright ตัวนั้นปัดตำแหน่งภาพลงจุดของ CSS ไม่ใช่จุดของจอ ภาพ 100% จึงเบลอครึ่งจุดทั้งที่ในโปรแกรมจริงคม (ลองแล้ว 24 ธ.ค. 2569)
import "../lib/browsers.mjs";
import { chromium } from "playwright";
import { stage } from "../check-scene/kit.mjs";

export const SHOTS = "test-media/ผลเทส/encode-คืนนี้/ภาพ-4.1";
const browsers = new Map();
function browserAt(ratio, port) {
  if (!browsers.has(ratio))
    browsers.set(
      ratio,
      chromium.launch({ args: [`--explicitly-allowed-ports=${port}`, `--force-device-scale-factor=${ratio}`] }),
    );
  return browsers.get(ratio);
}

/** ฉากเดิมทั้งฉาก เปิดในจอที่หนาแน่น ratio เท่า */
export function dense(ratio, scene) {
  let url;
  return {
    name: `${scene.name} ${ratio}`,
    open: async (_, more) => (url = more.url),
    async run(t) {
      const browser = await browserAt(ratio, new URL(url).port),
        [width, height] = scene.size ?? [1280, 800];
      const windowed = {
        newPage: async () => {
          const context = await browser.newContext({ viewport: null }),
            page = await context.newPage(),
            cdp = await context.newCDPSession(page),
            { windowId } = await cdp.send("Browser.getWindowForTarget");
          await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width, height } });
          return page;
        },
      };
      const own = await stage(windowed, url, scene, {
        log: { push: ({ ok, name, info }) => t.check(name, ok, info) },
        shots: process.argv.some((a) => a.startsWith("--case=")) ? null : SHOTS,
      });
      const real = await own.eva(() => [innerWidth, innerHeight, devicePixelRatio]);
      t.same("จอหนาแน่นตามที่ตั้ง", real, [width, height, ratio]);
      await scene.run(own);
      t.check("หน้าไม่ล้ม", !own.errors.length, own.errors);
      await own.page.context().close();
    },
  };
}
