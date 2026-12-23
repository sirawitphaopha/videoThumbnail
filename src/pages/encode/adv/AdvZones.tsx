/* ช่วงเวลาที่ตั้งคุณภาพแยก เช่นเครดิตท้ายเรื่องใช้บิตน้อยลง (BUGS ข้อ 1075 · รายงานข้อ 8.1.1)
   เป็นของเรื่องนั้นเรื่องเดียว ไม่ไปกับชุด เพราะแต่ละเรื่องเวลาไม่ตรงกัน */
import Dropdown from "../../../components/Dropdown";
import { IbTrash, IcClock, IcPlus } from "../../../components/icons";
import { IcGauge, IcNothing } from "../../../components/icons/encode";
import InfoTip from "../../../components/InfoTip";
import { CardIcon, Phr } from "../../../components/ui";
import { clockText, nextZone, type ZoneDraft } from "../../../lib/encode/zones";
import { tip } from "../../../lib/tips";
import type { Adv } from "./useAdv";

const MODES = [
  { value: "bitrate" as const, label: "คูณบิตเรต", icon: <IcGauge size={14} />, note: "0.5 คือครึ่งหนึ่ง" },
  { value: "qp" as const, label: "ล็อก QP", icon: <IcGauge size={14} />, note: "เลขน้อยชัดกว่า" },
];

/** ใช้ไม่ได้เพราะอะไร */
export function zonesOff({ mine, single, data, codec }: Adv): string | null {
  // ช่องแบบข้อความปิดไว้เพราะตั้งที่นี่แทน จึงดูแค่ว่าตัวเข้ารหัสมีช่องนี้
  if (!data?.fields.some((f) => f.name === "zones")) return `${codec.label} แยกช่วงเวลาไม่ได้ ใช้ได้กับ x264 และ x265`;
  if (mine) return "ช่วงเวลาเป็นของแต่ละเรื่อง จึงเก็บในชุดไม่ได้";
  return single ? null : "ใช้ได้เมื่อเลือกเรื่องเดียว เพราะแต่ละเรื่องเวลาไม่ตรงกัน";
}

export default function AdvZones({ adv }: { adv: Adv }) {
  const { zones, setZones, zoneBad, duration, about } = adv,
    off = zonesOff(adv),
    told = about("zones"),
    next = off ? null : nextZone(zones, duration);
  const edit = (id: number, patch: Partial<ZoneDraft>) =>
    setZones((all) => all.map((z) => (z.id === id ? { ...z, ...patch } : z)));
  return (
    <section className={"adv-zones" + (off ? " off" : "")} data-adv-zones data-off={off ? "" : undefined}>
      <header>
        <IcClock size={14} />
        <b>ช่วงเวลาที่ตั้งคุณภาพแยก</b>
        <InfoTip title="ช่วงเวลา" tip={tip("encode.adv.zones")} />
        {off ? (
          <span className="adv-why off" data-adv-why data-kind="off">
            <IcNothing size={14} />
            {off}
          </span>
        ) : (
          <>
            <small>เรื่องนี้ยาว {clockText(duration)}</small>
            <button
              type="button"
              className={"enc-link" + (next ? "" : " off")}
              aria-disabled={!next || undefined}
              title={next ? undefined : "ทั้งเรื่องถูกแบ่งครบแล้ว ย่อช่วงเดิมก่อนจึงเพิ่มได้"}
              onClick={() => next && setZones([...zones, next])}
              data-adv-zone-add
            >
              <IcPlus size={13} />
              เพิ่มช่วง
            </button>
          </>
        )}
      </header>
      {!off &&
        zones.map((z, i) => {
          const wrong = zoneBad[i];
          const box = (part: "from" | "to" | "value", label: string) => (
            <label className={"vbox adv-num" + (wrong?.part === part ? " err" : "")}>
              <span className="adv-lead">{label}</span>
              <input
                className={part === "value" ? undefined : "time"}
                value={z[part]}
                inputMode="decimal"
                data-digits=""
                spellCheck={false}
                aria-label={`ช่วงที่ ${i + 1} ${label}`}
                aria-invalid={wrong?.part === part || undefined}
                onChange={(e) => edit(z.id, { [part]: e.target.value })}
                data-adv-zone-in={part}
              />
            </label>
          );
          return (
            <div className="adv-zone" key={z.id} data-adv-zone={i}>
              {box("from", "ตั้งแต่")}
              {box("to", "ถึง")}
              <span className="adv-pick" data-adv-zone-mode>
                <Dropdown
                  stretch
                  portal
                  label="คุมช่วงนี้ด้วย"
                  value={z.mode}
                  options={MODES}
                  icon={<IcGauge size={14} />}
                  onChange={(mode) => edit(z.id, { mode, value: mode === "qp" ? "28" : "0.5" })}
                />
              </span>
              {box("value", z.mode === "qp" ? "QP" : "คูณ")}
              <button
                type="button"
                className="icon-btn"
                aria-label={`ลบช่วงที่ ${i + 1}`}
                title="ลบช่วงนี้"
                onClick={() => setZones((all) => all.filter((x) => x.id !== z.id))}
                data-adv-zone-del
              >
                <IbTrash size={14} />
              </button>
              {wrong && (
                <span className="adv-why bad" role="alert" data-adv-why data-kind="bad">
                  <CardIcon kind="bad" />
                  <Phr>{wrong.text}</Phr>
                </span>
              )}
            </div>
          );
        })}
      {!off && !zones.length && <p className="adv-none">ยังไม่ได้แยกช่วง ทั้งเรื่องใช้คุณภาพเดียวกัน</p>}
      {told.map((p) => (
        <p
          key={p.text}
          className={"adv-why " + (p.block ? "bad" : "warn")}
          data-adv-why
          data-kind={p.block ? "bad" : "warn"}
        >
          <CardIcon kind={p.block ? "bad" : "warn"} />
          <Phr>{p.text}</Phr>
        </p>
      ))}
    </section>
  );
}
