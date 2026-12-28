/* ช่องภาพ เล่นไฟล์ที่ทำได้จริงวนไป มีเส้นเวลาวิ่งใต้ภาพ (BUGS ข้อ 1113 1357) · ภาพเดิมอยู่จนภาพใหม่มา ป้ายมุมซ้ายบอกว่ากำลังทำใหม่
   ช่วงยาวลองแค่ช่วงต้น ท้ายเส้นเวลาบอกว่าที่เห็นคือกี่วินาทีของทั้งหมด */
import { useLayoutEffect, useRef, useState } from "react";
import { IbLoop, IbResample, IcExpand, IcRefresh } from "../../../components/icons";
import { IcReal, IcWarn } from "../../../components/icons/encode";
import { Phr, Seg } from "../../../components/ui";
import { framesOf, heightOf, KIND_NAME, rangeCap, secondsOf } from "../../../lib/scene/animSpec";
import AnimSample from "./AnimSample";
import { RunBar, useAnimPlay } from "./AnimPlayer";
import type { Shown } from "./useAnimTry";
import type { AnimPg } from "./useAnim";

type Fit = "real" | "full";

/** ภาพนี้คือทั้งช่วงไหม · จำนวนเฟรมที่ Rust นับกับที่คิดเองต่างกันได้หนึ่งจากการปัด */
export const isWhole = ({ got, spec }: Shown, film: number | undefined) =>
  !film || got.frames >= framesOf(spec, film) - 1;

export default function AnimView({ pg }: { pg: AnimPg }) {
  const { trial, movie, long, spec } = pg,
    { shown, busy, error } = trial,
    [picked, setPicked] = useState<Fit | null>(null),
    [replay, setReplay] = useState(0),
    { ref, room } = useRoom(),
    real = shown && { w: shown.w / devicePixelRatio, h: shown.h / devicePixelRatio },
    // ยังไม่ได้เลือก ภาพที่ใหญ่กว่ากรอบย่อให้เห็นทั้งภาพก่อน
    fit = picked ?? (real && (real.w > room.w || real.h > room.h) ? "full" : "real"),
    scale = real && fit === "full" ? Math.min(room.w / real.w, room.h / real.h) : 1;
  const { canvas, run, plain } = useAnimPlay(long ? null : shown, replay),
    fps = movie.film?.fps,
    part = !!shown && !isWhole(shown, fps),
    wait = (busy || movie.waiting) && !long,
    high = movie.film ? heightOf(spec, movie.film) : (spec.width * 9) / 16;
  return (
    <div className="an-view" data-an-view data-fit={fit}>
      <div className={"an-room" + (wait ? " wait" : "")} ref={ref}>
        {long ? (
          <TooLong pg={pg} text={long} />
        ) : shown && !plain ? (
          <canvas ref={canvas} width={shown.w} height={shown.h} role="img" aria-label="ภาพเคลื่อนไหวที่ได้" data-an-play />
        ) : shown ? (
          // เล่นจบรอบแล้วเริ่มใหม่ได้ด้วยที่อยู่ใหม่เท่านั้น เบราว์เซอร์ไม่เริ่มภาพเดิมซ้ำ
          <img
            key={`${shown.src} ${replay}`}
            src={replay ? again(shown.src, replay) : shown.src}
            width={fit === "real" ? real?.w : undefined}
            alt="ภาพเคลื่อนไหวที่ได้"
            draggable={false}
          />
        ) : (pg.still ?? pg.req.poster) ? (
          <img
            src={(pg.still ?? pg.req.poster)!}
            alt="เฟรมแรกของช่วง"
            width={spec.width / devicePixelRatio}
            draggable={false}
            data-an-still={pg.still ? "sharp" : "rough"}
          />
        ) : pg.req.tile ? (
          <i
            className="an-tile"
            style={{ ...pg.req.tile, width: spec.width / devicePixelRatio, height: high / devicePixelRatio }}
            data-an-still="tile"
          />
        ) : (
          !error && <Ghost w={spec.width} h={high} />
        )}
      </div>
      {wait && <Making pg={pg} />}
      <RunBar
        run={run}
        seconds={shown && !long && !plain ? shown.got.seconds : null}
        whole={part && fps ? secondsOf(shown.spec, fps) : null}
      />
      <div className="an-bar">
        <span className="an-chip">{shown && !long ? `แสดงที่ ${Math.round(scale * 100)}%` : ""}</span>
        <AnimSample pg={pg} />
        <span className="an-gap" />
        {!!shown?.spec.loop && !long && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReplay((n) => n + 1)} data-an-replay>
            <IbLoop size={14} />
            เล่นอีกครั้ง
          </button>
        )}
        <Seg
          small
          label="ขนาดที่แสดง"
          value={fit}
          onChange={setPicked}
          options={[
            { value: "real", label: <Face icon={<IcReal size={14} />} text="ขนาดจริง" /> },
            { value: "full", label: <Face icon={<IcExpand size={14} />} text="เต็มกรอบ" /> },
          ]}
        />
      </div>
      {error && !long && (
        <div className="pic-error an-error" role="alert" data-an-error>
          <IcWarn size={18} />
          <span>
            <b>ทำภาพตัวอย่างไม่สำเร็จ</b>
            <small>
              <Phr>{error}</Phr>
            </small>
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={trial.again} data-an-again>
            <IcRefresh size={14} />
            ลองใหม่
          </button>
        </div>
      )}
    </div>
  );
}

/** ป้ายกลางจอระหว่างทำภาพใหม่ ภาพเดิมจางลง จึงไม่เข้าใจว่าเปลี่ยนแล้วเหมือนเดิม (BUGS ข้อ 1361) */
function Making({ pg: { kind, movie, spec, sample } }: { pg: AnimPg }) {
  const fps = movie.film?.fps,
    sec = fps ? Math.min(sample, secondsOf(spec, fps)) : null;
  return (
    <span className="an-making" role="status" data-an-busy>
      <span className="spinner" aria-hidden="true" />
      <b>{movie.waiting ? "กำลังอ่านไฟล์หนัง" : `กำลังทำ ${KIND_NAME[kind]}`}</b>
      {!movie.waiting && sec !== null && <small>{`ตัวอย่าง ${sec.toFixed(1)} วินาที`}</small>}
    </span>
  );
}

const Face = ({ icon, text }: { icon: React.ReactNode; text: string }) => (
  <>
    {icon}
    {text}
  </>
);
const again = (src: string, n: number) => (src.startsWith("data:") ? `${src}-${n}` : `${src}?again=${n}`);

/** ที่ของภาพที่กำลังจะมา ขนาดเท่ากัน ภาพมาแล้วจึงไม่กระโดด */
const Ghost = ({ w, h }: { w: number; h: number }) => (
  <svg className="an-ghost" width={w / devicePixelRatio} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
    <rect width={w} height={h} />
  </svg>
);

/** ขนาดกรอบภาพตามหน้าต่าง */
function useRoom() {
  const ref = useRef<HTMLDivElement>(null),
    [room, setRoom] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setRoom({ w: el.offsetWidth, h: el.offsetHeight });
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return { ref, room };
}

function TooLong({ pg, text }: { pg: AnimPg; text: string }) {
  const most = rangeCap(pg.spec);
  return (
    <div className="an-long" data-an-long>
      <IcWarn size={30} />
      <span>
        <Phr>{text}</Phr>
      </span>
      <button type="button" className="btn btn-main" onClick={() => pg.setLength(most)} data-an-first>
        <IbResample size={15} />
        {`ใช้ ${+most.toFixed(1)} วินาทีแรกของช่วงนี้`}
      </button>
      <small>
        โปรแกรมดูภาพกางทุกเฟรมไว้ในแรม ไฟล์ที่ยาวกว่านี้จึงเปิดไม่ลื่น
        <br />
        เพิ่มความเร็วแล้วช่วงเดิมสั้นลงได้เช่นกัน
      </small>
    </div>
  );
}
