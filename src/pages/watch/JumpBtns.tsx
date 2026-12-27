/* ปุ่มข้ามเป็นวินาทีสองข้างของปุ่มเดินเฟรม คู่กับลูกศรแบบ MPC-HC · ไป keyframe มีแค่คีย์ Shift + ลูกศร พี่กันสั่งเอาปุ่มออก (BUGS ข้อ 1258)
   ปุ่มเร่งกับลดความเร็วทีละเท่าตัว (BUGS ข้อ 1263) */
import { IbToEnd } from "../../components/icons";
import { IcFaster, IcSkip, IcSlower } from "../../components/icons/watch";
import { keyLabel } from "../../lib/keymap";
import { useWatchPrefs } from "../../lib/watchPrefs";
import { nameOf } from "./nextFile";
import { setSpeed, speedLabel, stepSpeed, useSpeed } from "./speed";
import type { WatchCtx } from "./useWatch";

type Dir = 1 | -1;
const withKey = (name: string, id: string) => (keyLabel(id) ? `${name} (${keyLabel(id)})` : name);

export function SkipBtn({ pg, dir }: { pg: WatchCtx; dir: Dir }) {
  const { seekSec } = useWatchPrefs(),
    far = seekSec === 60 ? "1 นาที" : `${seekSec} วินาที`,
    name = `${dir > 0 ? "ข้ามไปข้างหน้า" : "ย้อนกลับ"} ${far}`;
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon"
      onClick={() => pg.skip(dir)}
      aria-label={name}
      title={withKey(name, dir > 0 ? "watch.fwd" : "watch.back")}
      data-wskip={dir}
    >
      <IcSkip dir={dir} sec={seekSec} />
    </button>
  );
}

export function SpeedBtn({ dir }: { dir: Dir }) {
  const speed = useSpeed(),
    next = stepSpeed(speed, dir),
    end = next === speed,
    name = dir > 0 ? "เล่นเร็วขึ้น" : "เล่นช้าลง";
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon"
      aria-disabled={end || undefined}
      onClick={() => setSpeed(next)}
      aria-label={name}
      title={
        end
          ? `${dir > 0 ? "เร็ว" : "ช้า"}สุดแล้ว ${speedLabel(speed)}`
          : `${withKey(name, dir > 0 ? "watch.faster" : "watch.slower")} เป็น${next === 1 ? "ความเร็ว" : " "}${speedLabel(next)}`
      }
      data-wspeed={dir}
    >
      {dir > 0 ? <IcFaster /> : <IcSlower />}
    </button>
  );
}

/** ป้ายความเร็วตอนไม่ใช่ปกติ กดแล้วกลับไปปกติ อยู่ท้ายกลุ่ม ขึ้นหรือหายแล้วปุ่มอื่นไม่ขยับ */
export function SpeedNow() {
  const speed = useSpeed();
  if (speed === 1) return null;
  return (
    <button
      type="button"
      className="btn btn-ghost btn-sm wspeednow"
      onClick={() => setSpeed(1)}
      title={withKey("กลับไปความเร็วปกติ", "watch.speed-reset")}
      data-wspeednow={speed}
    >
      {speedLabel(speed)}
    </button>
  );
}

/** ดูหนังเรื่องถัดไปในโฟลเดอร์เดียวกัน (BUGS ข้อ 1264) · next ยังอ่านโฟลเดอร์ไม่เสร็จเป็น undefined ไม่มีเป็น null */
export function NextBtn({ next, onNext }: { next: string | null | undefined; onNext: () => void }) {
  const why = next === undefined ? "กำลังดูรายชื่อหนังในโฟลเดอร์" : next === null ? "เรื่องนี้เป็นเรื่องสุดท้ายในโฟลเดอร์" : undefined;
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon wneed"
      aria-disabled={!!why || undefined}
      onClick={onNext}
      aria-label="ดูหนังเรื่องถัดไป"
      title={why ?? `${withKey("ดูหนังเรื่องถัดไป", "watch.next-file")} ${nameOf(next ?? "")}`}
      data-wnextfile={next ? "1" : "0"}
    >
      <IbToEnd size={15} />
    </button>
  );
}
