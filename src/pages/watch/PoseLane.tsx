/* แถวท่าเหนือเส้นเวลาของหน้าดูหนัง (BUGS ข้อ 1232 · แผนใหญ่ข้อ 1.6) เฉพาะเรื่องที่ติดท่าหรือฉากเสร็จไว้แล้ว
   ช่องละช่วง สีของท่า มีรูปหรือไอคอนของท่าตามที่ตั้งไว้ กดแล้วไปต้นช่วง · หมุดฉากเสร็จเป็นธงเล็กบนแถว กดแล้วไปก่อนหมุดหนึ่งนาที */
import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IcFinish } from "../../components/icons/tagging";
import { TAG_SET_DEFAULT, type FilmTags, type TagPin, type TagSpan } from "../../lib/api";
import { useFilmTags } from "../../lib/filmTags";
import { barsOf } from "../../lib/scene/bars";
import { usePoseBook } from "../../lib/poses/poseBook";
import { mainPose } from "../../lib/scene/adultTags";
import { useSettings } from "../../lib/settings";
import { pinName, pinRange } from "../../lib/tagging/pins";
import { poseColor } from "../../lib/tagging/poseColors";
import PoseFace from "../poses/PoseFace";
import { lengthText, spanText } from "./sceneMarkCalc";

/** ช่องแคบกว่านี้เหลือแค่สี */
const FACE_MIN = 20,
  /** หมุดกว้างเท่านี้ */
  PIN_W = 16;
type Place = {
  /** เวลาบนเส้นของวินาทีที่ศูนย์ในไฟล์ */
  startMs: number;
  durMs: number;
  onGo: (ms: number) => void;
};
export default function FilmPoses({ path, movie, ...place }: Place & { path: string; movie: string | null }) {
  const { tags } = useFilmTags(path, movie),
    book = usePoseBook(),
    { settings } = useSettings();
  if (!tags || !(tags.pins.length || tags.spans.some((s) => s.kind === "pose"))) return null;
  return <PoseLane {...tags} {...place} book={book} art={settings?.filmTag?.art ?? TAG_SET_DEFAULT.art} />;
}

type LaneProps = Place &
  Pick<FilmTags, "spans" | "pins" | "file"> & {
    book: ReturnType<typeof usePoseBook>;
    art: "video" | "drawing";
  };
type Over = { x: number; title: string; from: number; to: number; span: TagSpan | null };

function barsIn(spans: TagSpan[], startMs: number, durMs: number, width: number) {
  const poses = spans.filter((s) => s.kind === "pose"),
    shift = startMs / 1000,
    at = new Map(poses.map((s) => [s.id, s])),
    place = poses.map((s) => ({ id: s.id, from: s.from + shift, to: s.to + shift }));
  return barsOf(place, durMs / 1000, width, 3).map((b) => ({ ...b, span: at.get(b.id)! }));
}

/** กล่องบอกชื่อกลางช่อง สไตล์กันไม่ให้เลยปลายเส้น */
const tipAt = (x: number) => ({ "--x": `${x}px` }) as React.CSSProperties;
/** ตำแหน่งบนแถวเป็นจุด กับสีของท่า */
const boxOf = (left: number, width: number, pose?: string) =>
  ({ left, width, ...(pose && { "--pose": poseColor(pose) }) }) as React.CSSProperties;

/** วาดใหม่เฉพาะตอนแท็กหรือความกว้างเปลี่ยน ไม่วาดตามเวลาที่หนังเล่น */
const PoseLane = memo(function PoseLane({ spans, pins, file, book, art, startMs, durMs, onGo }: LaneProps) {
  const lane = useRef<HTMLDivElement | null>(null),
    [width, setWidth] = useState(0),
    [over, setOver] = useState<Over | null>(null);
  useLayoutEffect(() => {
    const el = lane.current;
    if (!el) return;
    const fit = () => setWidth(el.getBoundingClientRect().width);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const ms = (sec: number) => Math.round(sec * 1000 + startMs),
    bars = useMemo(() => barsIn(spans, startMs, durMs, width), [spans, startMs, durMs, width]),
    face = (s: TagSpan) => ({ path: file.path, at: (s.from + s.to) / 2 }),
    showSpan = (s: TagSpan, x: number) =>
      setOver({ x, title: book.label(s.name), from: ms(s.from), to: ms(s.to), span: s }),
    showPin = (p: TagPin, x: number) => {
      const r = pinRange(p, file.duration);
      setOver({ x, title: pinName(p), from: ms(r.from), to: ms(r.to), span: null });
    };
  return (
    <div ref={lane} className="wps-lane" onMouseLeave={() => setOver(null)} data-ws-poses data-wtlown>
      {bars.map(({ id, span, left, width: w }) => (
        <button
          key={id}
          type="button"
          tabIndex={-1}
          className={"wps-bar" + (span.liked ? " liked" : "")}
          style={boxOf(left, w, span.name)}
          aria-label={`ไปช่วง ${book.label(span.name)}`}
          onMouseEnter={() => showSpan(span, left + w / 2)}
          onClick={() => onGo(ms(span.from))}
          data-ws-pose-bar={span.name}
        >
          {w >= FACE_MIN && (
            <PoseFace
              pose={mainPose(span.name)}
              art={book.art[mainPose(span.name)]}
              mode={art}
              face={face(span)}
              icon={16}
            />
          )}
        </button>
      ))}
      {width > 0 &&
        pins.map((p) => {
          const x = Math.min(width - PIN_W, Math.max(0, (ms(p.at) / durMs) * width - PIN_W / 2));
          return (
            <button
              key={p.id}
              type="button"
              tabIndex={-1}
              className="wps-pin"
              style={boxOf(x, PIN_W)}
              aria-label={`ไปก่อน${pinName(p)}หนึ่งนาที`}
              onMouseEnter={() => showPin(p, x + PIN_W / 2)}
              onClick={() => onGo(ms(pinRange(p, file.duration).from))}
              data-ws-pin={p.id}
            >
              <IcFinish size={12} />
            </button>
          );
        })}
      {over && (
        <div className="wsc-tip wps-tip" style={tipAt(over.x)} data-ws-tip data-overmpv>
          {over.span && (
            <PoseFace
              pose={mainPose(over.span.name)}
              art={book.art[mainPose(over.span.name)]}
              mode={art}
              face={face(over.span)}
              icon={52}
            />
          )}
          <b>{over.title}</b>
          <span>
            {spanText(over.from, over.to)} ยาว {lengthText(over.to - over.from)}
          </span>
        </div>
      )}
    </div>
  );
});
