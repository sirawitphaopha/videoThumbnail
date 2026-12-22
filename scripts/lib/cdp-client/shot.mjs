// ถ่ายภาพหน้าโปรแกรม · แยกจาก cdp-client.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
import { writeFileSync } from "node:fs";
/** เขียนภาพ ลองซ้ำเมื่อไฟล์ถูกโปรแกรมอื่นเปิดค้างชั่วครู่ (เจอ UNKNOWN -4094 กับภาพรายงานที่ git ติดตาม 11 พ.ย. 2569) */
const saveShot = (out, buf) => {
  for (let i = 0; ; i++) {
    try {
      writeFileSync(out, buf);
      return;
    } catch (e) {
      if (i >= 8 || !["UNKNOWN", "EBUSY", "EPERM"].includes(e.code)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
    }
  }
};

export function shots({ send, evaluate, box }) {
  /** ถ่ายภาพหน้าโปรแกรม คมเท่าจอจริง · ส่งตัวเลือก CSS = ครอปเฉพาะชิ้นนั้นพร้อมขอบ pad */
  const shot = async (out, selector, pad = 8) => {
    await evaluate("document.fonts.ready.then(() => true)");
    const params = { format: "png", captureBeyondViewport: false };
    if (selector) {
      const b = await box(selector);
      params.clip = {
        x: Math.max(0, b.left - pad),
        y: Math.max(0, b.top - pad),
        width: b.w + pad * 2,
        height: b.h + pad * 2,
        scale: 1,
      };
    }
    const r = await send("Page.captureScreenshot", params);
    saveShot(out, Buffer.from(r.data, "base64"));
    return out;
  };
  /** ถ่ายภาพตามพิกัด */
  const shotRect = async (out, x, y, width, height) => {
    await evaluate("document.fonts.ready.then(() => true)");
    const r = await send("Page.captureScreenshot", { format: "png", clip: { x, y, width, height, scale: 1 } });
    saveShot(out, Buffer.from(r.data, "base64"));
    return out;
  };

  return { shot, shotRect };
}
