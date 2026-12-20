/* การ์ดสามช่อง ไฟล์หนัง รูปโปสเตอร์ และผลลัพธ์ · แถวหัว รูป ข้อความใต้รูป ใช้ร่วมกันทั้งสามใบ (poster-crop.css) */
import CardMovie from "./CardMovie";
import CardPoster from "./CardPoster";
import CardResult from "./CardResult";
import type { PoCtx } from "./posterCtx";

export default function PosterCards({ pg }: { pg: PoCtx }) {
  return (
    <div className="three">
      <CardMovie pg={pg} />
      <CardPoster pg={pg} />
      <CardResult pg={pg} />
    </div>
  );
}
