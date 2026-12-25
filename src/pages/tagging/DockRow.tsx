/* แถวปุ่มใต้จอเล่นของหน้าติดแท็ก เล่น เดินเฟรม ความเร็ว ปิดจอเล่น (BUGS ข้อ 1229 · แผนใหญ่ข้อ 3.10) */
import Dropdown from "../../components/Dropdown";
import { IcClose } from "../../components/icons";
import { IcFast, IcNoSound } from "../../components/icons/scene";
import { IcSpeed } from "../../components/icons/watch";
import InfoTip from "../../components/InfoTip";
import { tip } from "../../lib/tips";
import type { PlayPg } from "../scene/linePg";
import { PlayBtns, TimeNow } from "../scene/PlayBtns";
import { FAST, isFast, setSpeed, speedLabel, SPEEDS, useSpeed } from "../watch/speed";

const OPTIONS = [...SPEEDS, ...FAST].map((v) => ({
  value: String(v),
  label: speedLabel(v),
  ...(isFast(v) && { note: "ไม่มีเสียง" }),
}));

/** onClose null ในมุมมองแถบยาว ซึ่งมีแต่จอเล่น */
export default function DockRow({ pg, onClose }: { pg: PlayPg; onClose: (() => void) | null }) {
  const speed = useSpeed(),
    fast = isFast(speed);
  return (
    <div className="sp-row1 tg-row1">
      <div className="sp-grp">
        <PlayBtns pg={pg} />
        <TimeNow pg={pg} />
      </div>
      <div className="sp-grp" data-tg-speed={speed}>
        {/* กล่องของตัวเอง รายการที่กางกว้างถึงขอบกล่องที่ครอบ */}
        <div>
          <Dropdown
            label="ความเร็ว"
            icon={<IcSpeed />}
            value={String(speed)}
            onChange={(v) => setSpeed(Number(v))}
            options={OPTIONS}
            display={(o) => (o?.value === "1" ? "เร็วปกติ" : `เร็ว ${o?.label ?? speedLabel(speed)}`)}
            sizes={["เร็ว 0.25 เท่า"]}
            portal
          />
        </div>
        {FAST.map((v) => (
          <button
            key={v}
            type="button"
            className={"btn btn-ghost btn-sm" + (speed === v ? " on" : "")}
            aria-pressed={speed === v}
            title={speed === v ? "กลับไปความเร็วปกติ เสียงกลับมาด้วย" : `เล่นเร็ว ${v} เท่าแบบไม่มีเสียง`}
            onClick={() => setSpeed(speed === v ? 1 : v)}
            data-tg-fast={v}
          >
            <IcFast size={14} />
            {v} เท่า
          </button>
        ))}
        <InfoTip title="ไล่ดูเร็ว ๆ" tip={tip("tagging.SPEED")} />
        <span className={"tg-hush" + (fast ? "" : " off")} aria-hidden={!fast} data-tg-hush={fast || undefined}>
          <IcNoSound size={14} />
          ปิดเสียงให้ระหว่างเร่ง
        </span>
      </div>
      <span className="sp-fill" />
      {onClose && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="ปิดจอเล่น แผนที่ภาพได้ที่เต็มหน้า"
          onClick={onClose}
          data-tg-close
        >
          <IcClose size={14} />
          ปิดจอเล่น
        </button>
      )}
    </div>
  );
}
