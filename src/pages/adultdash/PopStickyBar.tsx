/* แถบตรึงบนสุดของหน้าต่างนักแสดง ขึ้นเมื่อเลื่อนลงจนชื่อกับรูปด้านบนพ้นจอ (BUGS ข้อ 946 พี่กัน "ตอนเลื่อนลงมา เเล้วมันตรึงข้อมุลไว้เเถวนึงที เขียนชื่อโรมัน ญี่ปุ่น เเละลายระเอียดร่างกาย")
   ชื่อโรมันจิ ชื่อญี่ปุ่น ส่วนสูง อก เอว สะโพก คัพในวงสีแบบการ์ดนักแสดง · เลื่อนกลับขึ้นแล้วหายเอง */
import { useEffect, useState, type RefObject } from "react";
import CupBadge from "../../components/CupBadge";
import { IcClose } from "../../components/icons";
import { nameOf, type DashActress } from "../../lib/actressStats";

type Props = {
  a: DashActress;
  root: RefObject<HTMLElement | null>;
  watch: RefObject<HTMLElement | null>;
  onClose: () => void;
};

export default function PopStickyBar({ a, root, watch, onClose }: Props) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const r = root.current;
    const w = watch.current;
    if (!r || !w) return;
    // ชื่อใต้รูปพ้นขอบบนของหน้าต่างเมื่อไหร่ แถบขึ้น
    const io = new IntersectionObserver(([e]) => setOn(!!e && !e.isIntersecting && e.boundingClientRect.top < 0), {
      root: r,
    });
    io.observe(w);
    return () => io.disconnect();
  }, [root, watch]);
  const cm = (v?: number) => (v ? `${v} cm` : "—");
  return (
    <div className="adash-pop-stick">
      <div className={"adash-pop-pin" + (on ? " on" : "")} aria-hidden={!on} data-adash-pop-pin>
        <b>{nameOf(a)}</b>
        <span>{[a.kanji, a.kana].filter(Boolean).join(" · ")}</span>
        <dl>
          <dt>สูง</dt>
          <dd>{cm(a.height)}</dd>
          <dt>อก</dt>
          <dd>{cm(a.bust)}</dd>
          <dt>เอว</dt>
          <dd>{cm(a.waist)}</dd>
          <dt>สะโพก</dt>
          <dd>{cm(a.hip)}</dd>
          <dt>คัพ</dt>
          <dd>
            <CupBadge cup={a.cup} />
          </dd>
        </dl>
        {/* ปุ่มปิดติดแถบ เลื่อนลงไปแล้วยังปิดได้ (พี่กัน "ย้ายปุ่มปิดไปไว้ในแถบตรึงด้วย") */}
        <button type="button" className="btn btn-ghost" onClick={onClose} tabIndex={on ? 0 : -1} data-adash-pin-close>
          <IcClose size={15} />
          ปิด
        </button>
      </div>
    </div>
  );
}
