/* คัพในวงกลม แยกสีตามตัวอักษร ไล่จากเทาฟ้าไปม่วง H ขึ้นไปใช้สีเดียวกัน ไม่มีข้อมูลเป็นขีดในวงเส้นประ
   ใช้บนการ์ดนักแสดงและในกล่องหมายเหตุ (BUGS ข้อ 920) สีอยู่ jav-actress.css */
export default function CupBadge({ cup }: { cup?: string }) {
  const c = cup?.trim().toUpperCase() ?? "";
  const tone = /^[A-Z]/.test(c) ? (c[0] > "H" ? "H" : c[0]) : "none";
  return (
    <span className={"cupdot cup-" + tone} data-cup={c || "-"}>
      {c || "-"}
    </span>
  );
}
