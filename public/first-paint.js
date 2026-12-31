/* สีพื้นของโทนที่เลือกไว้ ทาก่อนโปรแกรมโหลดเสร็จ (BUGS ข้อ 1508 · รายงานตรวจรวมข้อ 149)
   เป็นไฟล์แยกเพราะกติกาความปลอดภัยของตัวจริงไม่ให้เขียนสคริปต์ในหน้า · src/lib/tones.ts จดสีไว้ให้ */
(function () {
  try {
    var bg = localStorage.getItem("ms.tone.bg");
    if (!/^#[0-9a-f]{6}$/i.test(bg || "")) return;
    // เป็นกฎในหน้า ไม่ใช่สไตล์ติดแท็ก เปลี่ยนโทนทีหลังแล้วกฎของโปรแกรมชนะได้
    var s = document.createElement("style");
    s.textContent = "html,body{background:" + bg + "}";
    document.head.appendChild(s);
  } catch (e) {
    /* อ่านที่เก็บไม่ได้ ใช้สีตั้งต้นของหน้า */
  }
})();
