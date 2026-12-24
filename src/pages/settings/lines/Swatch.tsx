/* จุดสีหน้าชื่อชนิด ใช้ทุกที่ในหัวข้อบรรทัดโค้ด สีมาจากข้อมูลจึงใส่ตอนวาด (BUGS ข้อ 1181) รูปทรงอยู่ไฟล์สไตล์ของแต่ละที่ */
export default function Swatch({ color }: { color: string | undefined }) {
  return <i style={{ background: color }} />;
}
