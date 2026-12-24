// ทำหน้าจอพังโดยไม่แตะไฟล์จริง ใช้กับ --red ของ check-lab.mjs (แผน encode ชั้น 4.2) · พังตรงรอยต่อระหว่างหน้าจอกับ Rust จำลอง หรือด้วย css
// จึงใช้ได้ทั้งหน้าจริงและหน้าตัวแทน แม้หน้าจอเปลี่ยนโครง · คำตอบที่ถูกยังอยู่ในตัวจำลอง
// run({ S, around, inner, hear }) รันในหน้าเว็บหลังตัวจำลองพร้อมและก่อนโค้ดของหน้าเริ่ม ห้ามอ้างของข้างนอก
//   around[คำสั่ง](args, ส่งต่อ) ครอบคำสั่งที่หน้าจอส่ง · hear[เหตุการณ์](payload) เปลี่ยนของที่หน้าจอได้ยิน คืน null คือไม่ส่ง
function breakPage(css, run) {
  document.addEventListener("readystatechange", () => {
    if (document.readyState !== "interactive") return;
    if (css) document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
    const bridge = window.__TAURI_INTERNALS__,
      inner = bridge.invoke,
      emit = window.__emit,
      around = {},
      hear = {};
    bridge.invoke = (cmd, args = {}) =>
      around[cmd] ? around[cmd](args, (changed = args) => inner(cmd, changed)) : inner(cmd, args);
    window.__emit = (name, payload) => {
      const told = hear[name] ? hear[name](structuredClone(payload)) : payload;
      return hear[name] && told === null ? undefined : emit(name, told);
    };
    run?.({ S: window.__enc ?? window.__cmp, around, inner, hear });
  });
}
/** ลงก่อนสคริปต์อื่นทุกตัว */
export const hurtPage = (page, { css = "", run }) =>
  page.addInitScript({ content: `(${breakPage})(${JSON.stringify(css)}, ${run ?? null});` });
