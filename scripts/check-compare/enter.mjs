// เปิดหน้าเทียบเฟรมจากสคริปต์ ใช้ได้ทั้งหน้าจำลองกับโปรแกรมจริง (แผน encode ชั้น 4.1) · รันในหน้าเว็บ ห้ามอ้างของข้างนอก
// หน้านี้ไม่มีปุ่มในเมนู หาตัวเปิดที่ทุกทางเข้าใช้ร่วมกัน (openCompare ใน src/lib/useMakeNav.ts) จากต้นไม้ของ React
export function enterCompare(req) {
  const root = document.getElementById("root"),
    key = Object.keys(root).find((k) => k.startsWith("__reactContainer$")),
    stack = [root[key].stateNode.current];
  while (stack.length) {
    const f = stack.pop(),
      open = f.memoizedProps?.nav?.make?.openCompare;
    if (open) return open(req);
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  throw new Error("หาตัวเปิดหน้าเทียบเฟรมไม่เจอ (openCompare ใน src/lib/useMakeNav.ts)");
}
