/* โหมดพัฒนาเท่านั้น · React จดเวลาของทุกส่วนบนจอไว้ให้แผงวัดของ DevTools ทุกครั้งที่วาด กินเวลาสองในสามของการกดเปลี่ยนเมนู (BUGS ข้อ 693.2)
   ปิดไว้ · อยากใช้แผงวัดของ React พิมพ์ localStorage.setItem("ms.reactPerf", "1") แล้วโหลดหน้าใหม่ · ตัวจริงไม่มีตัวจดนี้อยู่แล้ว */
if (import.meta.env.DEV) {
  let keep = false;
  try {
    keep = localStorage.getItem("ms.reactPerf") === "1";
  } catch {
    /* ไม่มีที่เก็บ ใช้แบบปิด */
  }
  if (!keep) performance.measure = (() => undefined) as unknown as typeof performance.measure;
}
