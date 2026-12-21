/* แถบเตือนตัวใหญ่ เครื่องไม่ได้ออกเน็ตจากญี่ปุ่น (BUGS ข้อ 942)
   พี่กันสั่ง "เอาแบบเตือนตัวใกญ่ๆ ด้วย ง่ายๆเลย กรุณาต่อ vpn ไปญี่ปุ่น จบ" · "ที่เราบอกให้เตือนคือแบบนี้ บอกตรงๆ"
   ถามประเทศตอนเปิดหน้าต่างกับตอนเปิดสวิตช์ดึงจากเว็บ · ถามไม่ได้ไม่เตือน กันเตือนผิดตอนเน็ตหลุด */
import { useEffect, useState } from "react";
import { javApi } from "../../lib/api/jav";

export default function JavVpnBanner({ online }: { online: boolean }) {
  const [country, setCountry] = useState("");
  useEffect(() => {
    if (!online) return;
    let live = true;
    javApi
      .netCountry()
      .then((c) => live && setCountry(c))
      .catch(() => live && setCountry(""));
    return () => {
      live = false;
    };
  }, [online]);
  if (!online || !country || country === "JP") return null;
  return (
    <div className="jvpn" role="alert" data-jav-vpn={country}>
      กรุณาต่อ VPN ไปญี่ปุ่น
    </div>
  );
}
