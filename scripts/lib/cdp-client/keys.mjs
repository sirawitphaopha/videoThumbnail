// กดแป้นกับพิมพ์ · แยกจาก cdp-client.mjs (BUGS ข้อ 1053) เนื้อโค้ดยกมาทั้งก้อน
// Enter กับ Space ต้องส่งตัวอักษรไปด้วย ไม่งั้นเกิดแค่ keydown ปุ่มที่โฟกัสอยู่ไม่ถูกกด (ผลตรวจขั้น 0 โค้ดข้อ 8)
const KEYS = {
  Enter: { code: "Enter", vk: 13, text: "\r" },
  Space: { key: " ", code: "Space", vk: 32, text: " " },
  Escape: { code: "Escape", vk: 27 },
  Tab: { code: "Tab", vk: 9 },
  Backspace: { code: "Backspace", vk: 8 },
  Delete: { code: "Delete", vk: 46 },
  Home: { code: "Home", vk: 36 },
  End: { code: "End", vk: 35 },
  ArrowDown: { code: "ArrowDown", vk: 40 },
  ArrowUp: { code: "ArrowUp", vk: 38 },
  ArrowLeft: { code: "ArrowLeft", vk: 37 },
  ArrowRight: { code: "ArrowRight", vk: 39 },
  F2: { code: "F2", vk: 113 },
};

export function keys({ send }) {
  const key = async (name) => {
    const k = KEYS[name] ?? { code: name, vk: 0 };
    const kk = k.key ?? name;
    await send("Input.dispatchKeyEvent", {
      type: k.text ? "keyDown" : "rawKeyDown",
      key: kk,
      code: k.code,
      windowsVirtualKeyCode: k.vk,
      ...(k.text ? { text: k.text, unmodifiedText: k.text } : {}),
    });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: kk, code: k.code, windowsVirtualKeyCode: k.vk });
  };
  const type = (text) => send("Input.insertText", { text });

  return { key, type };
}
