/* ช่วงของหนัง ตั้งเป็นเลขเฟรมจึงตรงขอบเฟรมเสมอ หรือตั้งเป็นความยาว (BUGS ข้อ 1113) */
import { IbShiftTime } from "../../../components/icons";
import { IcMarkIn, IcMarkOut } from "../../../components/icons/watch";
import { rangeCap } from "../../../lib/scene/animSpec";
import LIMITS from "../../../lib/scene/animLimits.json";
import { clock1 } from "../../../lib/scene/scale";
import { firstMs } from "../../../lib/watchJob";
import { AnNum } from "./AnFld";
import type { AnimPg } from "./useAnim";

export function RangeFields({ pg }: { pg: AnimPg }) {
  const { frames, spec, movie, setRange, setLength } = pg,
    off = !frames && (movie.readingTable ? "กำลังอ่านเวลาเฟรมของหนัง" : "อ่านเวลาเฟรมของหนังไม่ได้ ตั้งเป็นความยาวแทนได้"),
    { first, end, count } = frames ?? { first: 0, end: 1, count: 1 },
    at = (sec: number) => clock1(firstMs(movie.table, sec)),
    most = rangeCap(spec),
    length = spec.to - spec.from;
  return (
    <>
      <AnNum
        f="from"
        icon={<IcMarkIn size={17} />}
        label="เฟรมแรก"
        off={off}
        value={first}
        min={0}
        max={end - 1}
        note={at(spec.from)}
        why="เฟรมแรกอยู่หลังเฟรมสุดท้ายไม่ได้"
        onChange={(n) => setRange(n, end)}
      />
      <AnNum
        f="to"
        icon={<IcMarkOut size={17} />}
        label="เฟรมสุดท้าย"
        off={off}
        value={end - 1}
        min={first}
        max={count - 1}
        note={frames ? at(frames.secondAt(end - 1)) : "–"}
        why="สุดที่เฟรมสุดท้ายของหนัง และอยู่ก่อนเฟรมแรกไม่ได้"
        onChange={(n) => setRange(first, n + 1)}
      />
      <AnNum
        f="seconds"
        icon={<IbShiftTime size={14} />}
        label="ความยาว"
        value={+length.toFixed(2)}
        min={0.01}
        max={+most.toFixed(2)}
        digits={2}
        step={0.5}
        unit="วินาที"
        why={`ไฟล์ที่ได้ยาวได้ไม่เกิน ${LIMITS.seconds.most} วินาที คิดรวมความเร็วกับการเล่นไปแล้วกลับ`}
        onChange={setLength}
      />
    </>
  );
}
