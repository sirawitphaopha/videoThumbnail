/* ขนาดไฟล์ จำนวนเฟรม ความยาว ขนาดภาพ เห็นตลอดใต้ภาพ (BUGS ข้อ 1113)
   ช่องกว้างเท่ากันตายตัว เลขเปลี่ยนแล้วกรอบไม่ขยับ · จำนวนเฟรมกับความยาวคิดจากค่าที่ตั้งทันที ขนาดไฟล์มาจากการลองทำจริง */
import { IbShiftTime, IcFile, IcFrames, IcWide } from "../../../components/icons";
import { fmtSize } from "../../../lib/format";
import { framesOf, heightOf, rateOf, secondsOf } from "../../../lib/scene/animSpec";
import { isWhole } from "./AnimView";
import { num } from "./animMarks";
import type { AnimPg } from "./useAnim";

export default function AnimFacts({ pg }: { pg: AnimPg }) {
  const { spec, movie, trial } = pg,
    { film } = movie,
    { shown, busy } = trial,
    whole = !!shown && isWhole(shown, film?.fps),
    // ภาพที่เห็นเป็นของค่าชุดนี้และครบทั้งช่วง ใช้เลขที่นับจากไฟล์ ไม่งั้นใช้เลขที่คิดจากค่าที่ตั้ง
    real = shown && whole && !busy ? shown : null,
    frames = real?.got.frames ?? (film && framesOf(spec, film.fps)),
    seconds = real?.got.seconds ?? (film && secondsOf(spec, film.fps)),
    rate = film && rateOf(spec, film.fps),
    size = shown && !busy ? shown : null;
  return (
    <dl className="an-facts" aria-live="polite">
      <Fact icon={<IcFile size={15} />} name="ขนาดไฟล์" mark="data-an-size" old={busy && !!shown}>
        {shown ? <Size pg={pg} whole={whole} /> : ["–", ""]}
      </Fact>
      <Fact icon={<IcFrames size={15} />} name="จำนวนเฟรม" mark="data-an-frames">
        {[frames ? `${frames.toLocaleString("en-US")} เฟรม` : "–", rate ? `${num(rate)} fps` : ""]}
      </Fact>
      <Fact icon={<IbShiftTime size={15} />} name="ความยาว" mark="data-an-seconds">
        {[seconds ? `${seconds.toFixed(1)} วินาที` : "–", spec.loop ? `เล่น ${spec.loop} รอบ` : "วนตลอด"]}
      </Fact>
      <Fact icon={<IcWide size={15} />} name="ขนาดภาพ" mark="data-an-shape">
        {[
          size ? `${size.w} × ${size.h}` : film ? `${spec.width} × ${heightOf(spec, film)}` : "–",
          pg.natural ? `ต้นฉบับ ${pg.natural.w} × ${pg.natural.h}` : "",
        ]}
      </Fact>
    </dl>
  );
}

type Two = [string, string];
function Fact({
  icon,
  name,
  mark,
  old,
  children,
}: {
  icon: React.ReactNode;
  name: string;
  mark: `data-${string}`;
  /** เลขนี้เป็นของค่าก่อนแก้ */
  old?: boolean;
  children: Two | React.ReactElement;
}) {
  return (
    <div className={"an-fact" + (old ? " old" : "")}>
      <dt>
        {icon}
        {name}
      </dt>
      <dd {...{ [mark]: "" }}>
        {Array.isArray(children) ? (
          <>
            <b>{children[0]}</b>
            <small>{children[1]}</small>
          </>
        ) : (
          children
        )}
      </dd>
    </div>
  );
}

/** ลองทั้งช่วงแล้วเป็นขนาดจริง ลองบางส่วนเป็นขนาดที่คาดพร้อมช่วงที่น่าจะเป็น */
function Size({ pg: { trial, spec }, whole }: { pg: AnimPg; whole: boolean }) {
  const { got } = trial.shown!,
    bytes = whole ? got.bytes : got.whole.bytes,
    over = spec.maxKb > 0 && bytes > spec.maxKb * 1024;
  return (
    <>
      <b>{whole ? fmtSize(bytes) : `ราว ${fmtSize(bytes)}`}</b>
      {over ? (
        <small className="over">{`จะลดให้ไม่เกิน ${fmtSize(spec.maxKb * 1024)}`}</small>
      ) : (
        <small>{whole ? "ขนาดจริง" : `${fmtSize(got.whole.low)} ถึง ${fmtSize(got.whole.high)}`}</small>
      )}
    </>
  );
}
