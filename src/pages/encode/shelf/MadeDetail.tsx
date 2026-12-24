/* แผงรายละเอียดของไฟล์ที่แปลง ลอยทับบนชั้นแบบคลังหนังผู้ใหญ่ ชั้นข้างหลังไม่ขยับ (BUGS ข้อ 1105)
   ปกกับปุ่มขึ้นทันทีจากรายการ ส่วนที่ต้องอ่านเพิ่มขึ้นตามมา (useEncodedMore) */
import { useLayoutEffect } from "react";
import { IbCross } from "../../../components/icons";
import { IcOut } from "../../../components/icons/encode";
import { CardIcon, Phr } from "../../../components/ui";
import type { EncodedAway, EncodedItem } from "../../../lib/api";
import { awayWhy, fileAway, filmOf } from "../../../lib/encode/shelf";
import { useEncodedMore } from "../../../lib/encode/shelfStore";
import { againText } from "../../../lib/encodeTag";
import { fmtSize } from "../../../lib/format";
import { useSlideIn } from "../../../lib/slideIn";
import { DetailCover } from "../../shelf/DetailCover";
import MadeInside, { MoreFailed } from "./MadeInside";
import { Pills, Shrunk, SizeWay, srcSizeText } from "./madeMarks";
import { actsOf, type ShelfAct } from "./shelfActs";
import type { MadeShelf } from "./useMadeShelf";

/** ปกของไฟล์ที่แปลงมีใบเดียว ไม่มีปุ่มสลับ */
const noFlip = () => {};

export default function MadeDetail({ sh, it }: { sh: MadeShelf; it: EncodedItem }) {
  const box = useSlideIn<HTMLElement>(),
    { more, error, retry } = useEncodedMore(it.id);
  // เรื่องใหม่เริ่มอ่านจากบนสุด
  useLayoutEffect(() => {
    box.current?.scrollTo(0, 0);
  }, [box, it.id]);
  return (
    <aside
      ref={box}
      className="detail es-detail"
      aria-label="รายละเอียดไฟล์ที่แปลง"
      data-es-detail={it.id}
      data-ready={more ? "" : undefined}
    >
      <div className="dhead">
        <span className="enc-iconed">
          <IcOut size={14} />
          รายละเอียดไฟล์ที่แปลง
        </span>
        <button
          type="button"
          className="dclose"
          onClick={sh.close}
          aria-label="ปิดแผงรายละเอียด"
          title="ปิดแผงรายละเอียด"
          data-es-close
        >
          <IbCross size={14} />
        </button>
      </div>
      <DetailCover
        m={filmOf(it, sh.art(it))}
        adult={it.adult}
        showFrames={sh.frames && !fileAway(it)}
        other={null}
        onFlip={noFlip}
      />
      <div className="es-head">
        <h3 className="brk">{it.title}</h3>
        <span className="es-sizes">
          <SizeWay it={it} />
          {srcSizeText(it)} → {fmtSize(it.size)}
          <Shrunk it={it} />
        </span>
        {it.times > 1 && (
          <span className="es-again" data-es-times={it.times}>
            {againText(it.times)}
          </span>
        )}
        <Pills it={it} away={false} />
      </div>
      <Away it={it} />
      <Buttons sh={sh} it={it} />
      {error ? <MoreFailed error={error} retry={retry} /> : <MadeInside it={it} more={more} />}
    </aside>
  );
}

/** ไฟล์ไม่อยู่เพราะอะไร และทำอะไรได้ */
const NEXT: Record<Exclude<EncodedAway, "">, string> = {
  gone: "รายการกับค่าที่ใช้แปลงยังดูและใช้ต่อได้",
  drive: "ต่อไดรฟ์แล้วกลับมาที่โปรแกรม ไฟล์ขึ้นให้เอง",
  slow: "ได้คำตอบเมื่อไหร่ รายการนี้เปลี่ยนเอง",
};
function Away({ it }: { it: EncodedItem }) {
  const away = fileAway(it);
  if (!away) return null;
  return (
    <div className={"stat " + (away === "gone" ? "bad" : "warn")} data-es-away={away}>
      <CardIcon kind={away === "gone" ? "bad" : "warn"} />
      <div>
        <b>{awayWhy(away, it.path)}</b>
        <Phr>{NEXT[away]}</Phr>
      </div>
    </div>
  );
}

function Buttons({ sh, it }: { sh: MadeShelf; it: EncodedItem }) {
  const { busy, act } = sh.run;
  const face = (a: ShelfAct) => {
    if (a.why || busy === a.id) return "btn-wait";
    if (a.bad) return "btn-ghost es-bad";
    return a.id === "shelf" && !it.onShelf ? "btn-main" : "btn-ghost";
  };
  return (
    <div className="actions">
      {actsOf(it)
        .flat()
        .map((a) => (
          <button
            key={a.id}
            type="button"
            className={`btn ${face(a)}${a.wide ? " es-wide" : ""}`}
            aria-disabled={!!a.why || busy === a.id || undefined}
            title={a.why ?? undefined}
            onClick={() => {
              if (!a.why) act(a.id, it);
            }}
            data-es-act={a.id}
          >
            {a.icon}
            {a.label}
          </button>
        ))}
    </div>
  );
}
