/* การ์ดเรื่องออกใหม่หนึ่งเรื่องในหน้าดึงล่าสุด · แยกจาก JavLatest.tsx */
import { studioName } from "../../lib/studioNames";
import JavCode, { CodeText } from "../../components/JavCode";
import { useEffect, useRef, useState } from "react";
import { useLatestRef } from "../../lib/useLatestRef";
import { javApi, thumbUrl, type JavMeta, type LatestItem } from "../../lib/api";
import { actressLabel } from "../../lib/javMeta";

type NameMode = Parameters<typeof actressLabel>[1];

/** วันนี้ตามนาฬิกาเครื่อง แบบ YYYY-MM-DD */
const today = () => new Date().toLocaleDateString("sv-SE");

function Thumb(p: { it: LatestItem }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (p.it.thumbUrl)
      void javApi.latestThumb(p.it.thumbUrl, p.it.code).then(
        (f) => {
          if (live) setSrc(thumbUrl(f));
        },
        () => {},
      );
    return () => {
      live = false;
    };
  }, [p.it.thumbUrl, p.it.code]);
  return (
    <div className="jl-thumb">
      {src ? (
        <img src={src} alt="" loading="lazy" draggable={false} />
      ) : (
        <span className="small">
          <JavCode>{p.it.code}</JavCode>
        </span>
      )}
    </div>
  );
}

/** นักแสดงกับค่ายใต้รูป ยังดึงไม่เสร็จบอกว่ากำลังดึง ดึงไม่ได้ไม่ขึ้นอะไร */
function CardMeta({ d, mode }: { d: JavMeta | string | undefined; mode: NameMode }) {
  if (!d) return <div className="small jl-meta jl-faint">กำลังดึงรายละเอียด…</div>;
  if (typeof d === "string") return null;
  return (
    <>
      <div className="small jl-act" data-jl-act>
        {d.actresses.length ? d.actresses.map((a) => actressLabel(a, mode)).join(", ") : "ไม่ระบุนักแสดง"}
      </div>
      {d.studio && (
        <div className="small jl-meta" data-jl-studio>
          {studioName(d.studioEn || d.studio)}
        </div>
      )}
    </>
  );
}

export default function JavLatestCard(p: {
  it: LatestItem;
  on: boolean;
  owned: boolean;
  detail: JavMeta | string | undefined;
  mode: NameMode;
  onOpen: () => void;
  /** การ์ดเลื่อนเข้าจอหรือพ้นจอ */
  onSeen: (on: boolean) => void;
}) {
  const { it } = p;
  const box = useRef<HTMLButtonElement>(null),
    seenRef = useLatestRef(p.onSeen);
  useEffect(() => {
    if (!box.current) return;
    const io = new IntersectionObserver((l) => seenRef.current(l.at(-1)?.isIntersecting ?? false));
    io.observe(box.current);
    return () => io.disconnect();
  }, [seenRef]);
  return (
    <button
      ref={box}
      type="button"
      className={"jl-card" + (p.on ? " on" : "")}
      onClick={() => p.onOpen()}
      data-jl-item={it.code}
      title={it.title}
    >
      <Thumb it={it} />
      <div className="jl-code">
        <JavCode>{it.code}</JavCode>
        {p.owned && <span className="javpill ok">มีในคลัง</span>}
        {it.date > today() && <span className="javpill warn">ยังไม่ออก</span>}
      </div>
      <CardMeta d={p.detail} mode={p.mode} />
      <div className="small jl-date">{it.date}</div>
      <div className="small jl-title">
        <CodeText text={it.title} />
      </div>
    </button>
  );
}
