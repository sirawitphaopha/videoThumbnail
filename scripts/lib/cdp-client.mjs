// ตัวกลางต่อพอร์ตดีบัก (debug port) ของหน้าต่างชั้นหนัง · ใช้ร่วมกันโดย scripts/cdp.mjs และตัวเทสหน้าจอทุกตัว
// พอร์ตดีบัก = ทางที่โปรแกรมเปิดไว้ในเครื่องตัวเอง ให้สคริปต์ต่อเข้าไปสั่งถ่ายภาพ กด พิมพ์ (สกิล testing-proof ข้อ 11.6)
// โปรแกรมต้องเปิดผ่าน scripts/dev-app.ps1 (ตั้ง WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222)
import { keys } from "./cdp-client/keys.mjs";
import { mouse } from "./cdp-client/mouse.mjs";
import { pages } from "./cdp-client/pages.mjs";
import { shots } from "./cdp-client/shot.mjs";
import { openSocket, PORT, sleep } from "./cdp-client/socket.mjs";
import { stampReal } from "./real-stamp.mjs";
import { guardSettings } from "./settings-guard.mjs";

export { PORT, sleep };

/** guard จำโฟลเดอร์หนังกับมุมมองชั้นวางไว้ คืนให้เองเมื่อตัวตรวจจบ (settings-guard.mjs) · คำสั่งที่ตั้งใจเปลี่ยนค่าจริงส่ง guard: false */
export async function connect({ guard = true } = {}) {
  const { send, on, evaluate, close } = await openSocket();
  if (guard) await guardSettings(evaluate, PORT);
  stampReal("any");
  const m = mouse({ send, evaluate });

  // หน้าเพิ่งโหลดใหม่ เมนูซ้ายยังไม่ขึ้น ตัวตรวจกดเมนูไม่ติดแล้วตกทั้งไฟล์ รอให้หน้าจอพร้อมก่อน ไม่เกิน 15 วินาที
  for (const t = Date.now(); Date.now() - t < 15000; await sleep(120))
    if (await evaluate("document.querySelectorAll('[data-navbar] button').length > 0").catch(() => false)) break;
  return {
    send,
    on,
    evaluate,
    ...m,
    ...pages({ evaluate, click: m.click }),
    ...keys({ send }),
    ...shots({ send, evaluate, box: m.box }),
    close,
  };
}
