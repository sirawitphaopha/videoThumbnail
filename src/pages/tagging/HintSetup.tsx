/* เลือกว่าให้ AI ดูละเอียดแค่ไหน เวลาที่คาด และโมเดลที่ยังต้องโหลด (BUGS ข้อ 1231 · แผนใหญ่ข้อ 1.70 1.75)
   ใช้ทั้งในแผงของเรื่องที่เปิดอยู่และแท็บคิว */
import { useEffect, useState, type ReactNode } from "react";
import { IbEye, IbProps, IcClock, IcClose, IcDownload, IcUnknown } from "../../components/icons";
import { IcGauge } from "../../components/icons/encode";
import { IcFast } from "../../components/icons/scene";
import { IcEar, IcFine } from "../../components/icons/tagging";
import InfoTip from "../../components/InfoTip";
import { Seg, Switch } from "../../components/ui";
import { filmHintApi, type HintModel, type HintModels, type HintSet } from "../../lib/api";
import { leftText } from "../../lib/encode/startAt";
import { fmtSize } from "../../lib/format";
import type { HintChoice, HintPick } from "../../lib/tagging/hintPrefs";
import { needOf, useHintModels } from "../../lib/tagging/hintStore";
import { MODEL_NAME, setText } from "../../lib/tagging/hintText";
import { tip } from "../../lib/tips";
import { useHintSay } from "./useHintSay";

const withIcon = (icon: ReactNode, text: string) => (
  <>
    {icon} {text}
  </>
);
const PICKS: { value: HintPick; label: ReactNode }[] = [
  { value: "fast", label: withIcon(<IcFast size={13} />, "เร็ว") },
  { value: "normal", label: withIcon(<IcGauge size={14} />, "ปกติ") },
  { value: "fine", label: withIcon(<IcFine size={14} />, "ละเอียด") },
  { value: "own", label: withIcon(<IbProps size={14} />, "ปรับเอง") },
];
const LOOKS = [
  { value: "0", label: withIcon(<IcClose size={12} />, "ไม่ดู") },
  { value: "10", label: withIcon(<IbEye size={14} />, "10 วินาที") },
  { value: "5", label: withIcon(<IbEye size={14} />, "5 วินาที") },
];
const HEARS = [
  { value: "none", label: withIcon(<IcClose size={12} />, "ไม่ฟัง") },
  { value: "one", label: withIcon(<IcEar size={14} />, "หนึ่งโมเดล") },
  { value: "two", label: withIcon(<IcEar size={14} />, "สองโมเดล") },
];

/** คาดว่าใช้กี่วินาที ยังไม่รู้เป็น null */
function useGuess(paths: readonly string[], set: HintSet) {
  const [guess, setGuess] = useState<{ key: string; sec: number } | null>(null),
    key = JSON.stringify([paths, set]);
  useEffect(() => {
    const [films, how] = JSON.parse(key) as [string[], HintSet];
    if (!films.length) return;
    let live = true;
    // คาดเวลาไม่ได้ ก็แค่ไม่ขึ้นเวลา ยังสั่งให้ดูได้
    void filmHintApi.guess(films, how).then(
      (sec) => live && setGuess({ key, sec }),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [key]);
  return guess?.key === key ? guess.sec : null;
}

/** ยังกดให้ดูไม่ได้เพราะอะไร */
export function setWhy(set: HintSet, models: HintModels | null): string | null {
  if (!set.look && !set.hear && !set.sounds) return "ยังไม่ได้เลือกว่าให้ AI ทำอะไร";
  if (!models) return "กำลังดูว่ามีโมเดลอะไรในเครื่องแล้ว รอสักครู่";
  return lacking(set, models).length ? "ต้องโหลดโมเดลก่อน" : null;
}
const lacking = (set: HintSet, { models, nvidia }: HintModels) => {
  const need = new Set(needOf(set, nvidia));
  return models.filter((m) => need.has(m.id) && (m.state === "none" || m.state === "getting"));
};

type SetupProps = { choice: HintChoice; paths: readonly string[] };
export default function HintSetup({ choice, paths }: SetupProps) {
  const { pick, set, choose, change } = choice,
    models = useHintModels().now,
    sec = useGuess(paths, set),
    lack = models ? lacking(set, models) : [];
  return (
    <div className="tg-aiset" data-tg-aiset={pick}>
      <div className="tg-airow">
        <Seg small label="ให้ AI ดูละเอียดแค่ไหน" value={pick} onChange={choose} options={PICKS} />
        <InfoTip title="ให้ AI ดูแบบไหน" tip={tip("tagging.AI_SET")} />
      </div>
      {pick === "own" ? (
        <div className="tg-aiown">
          <span>ดูภาพทุก</span>
          <Seg
            small
            label="ดูภาพทุกกี่วินาที"
            value={String(set.look ?? 0)}
            onChange={(v) => change({ look: v === "5" ? 5 : v === "10" ? 10 : null })}
            options={LOOKS}
          />
          <span>ฟังคำพูด</span>
          <Seg
            small
            label="ฟังคำพูดด้วยกี่โมเดล"
            value={set.hear ?? "none"}
            onChange={(v) => change({ hear: v === "none" ? null : (v as "one" | "two") })}
            options={HEARS}
          />
          <span>แยกชนิดเสียง</span>
          <Switch on={set.sounds} onChange={(sounds) => change({ sounds })} label="แยกชนิดเสียง" />
        </div>
      ) : (
        <p>{setText(set)}</p>
      )}
      {sec !== null && !lack.length && (
        <p className="tg-aitime" data-tg-guess={Math.round(sec)}>
          <IcClock size={14} />
          ใช้เวลาราว {leftText(sec * 1000)}
        </p>
      )}
      {!!set.hear && models && !models.nvidia && (
        <p className="tg-aiwarn" data-tg-nogpu>
          <IcUnknown size={15} />
          เครื่องนี้ไม่มีการ์ดจอ NVIDIA การฟังจะช้ากว่าความยาวหนังมาก เลือกแบบเร็วถ้าอยากได้แค่ท่า
        </p>
      )}
      {!!lack.length && <NeedModels lack={lack} />}
    </div>
  );
}

/** โมเดลที่ยังไม่มีในเครื่อง บอกขนาดก่อนกดโหลดทุกครั้ง */
function NeedModels({ lack }: { lack: HintModel[] }) {
  const say = useHintSay(),
    getting = lack.some((m) => m.state === "getting"),
    size = lack.reduce((n, m) => n + m.size * (1 - m.share), 0);
  return (
    <div className="tg-aineed" data-tg-need={lack.map((m) => m.id).join(" ")}>
      <b>แบบนี้ต้องใช้โมเดลที่ยังไม่มีในเครื่อง</b>
      <ul>
        {lack.map((m) => (
          <li key={m.id}>
            <span>{MODEL_NAME[m.id].name}</span>
            <small>{MODEL_NAME[m.id].does}</small>
            <em>{m.state === "getting" ? `${Math.floor(m.share * 100)}%` : fmtSize(m.size)}</em>
          </li>
        ))}
      </ul>
      {getting ? (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          title="หยุดแล้วโหลดต่อจากเดิมได้"
          onClick={() => void say(filmHintApi.getStop(), "หยุดโหลดไม่ได้")}
          data-tg-getstop
        >
          <span className="spinner" />
          หยุดโหลด
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-main btn-sm"
          title="โหลดครั้งเดียว ใช้ได้ทุกเรื่อง ลบคืนที่ว่างได้ในแท็บคิว AI"
          onClick={() => void say(filmHintApi.get(lack.map((m) => m.id)), "เริ่มโหลดโมเดลไม่ได้")}
          data-tg-get
        >
          <IcDownload size={14} />
          โหลด {fmtSize(size)}
        </button>
      )}
    </div>
  );
}
