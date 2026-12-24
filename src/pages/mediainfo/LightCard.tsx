/* การ์ดความสว่างรายฉาก ขึ้นเฉพาะไฟล์ที่มีข้อมูล Dolby Vision หรือ HDR10+ (แผน encode ชั้น 5.2)
   ต้องอ่านทั้งไฟล์ จึงไม่อ่านเองตอนเปิดหน้า กดแล้วค่อยอ่าน */
import "../../styles/light.css";
import { useState } from "react";
import { IbPlay, IbStop, IcClock, IcRefresh } from "../../components/icons";
import { IcAverage, IcFilmRoll, IcSceneLight, IcSun, IcWarn } from "../../components/icons/encode";
import InfoTip from "../../components/InfoTip";
import { Keep, Phr } from "../../components/ui";
import type { LightCurve } from "../../lib/api/dynamic";
import { longText } from "../../lib/encode/describe";
import { curveName, nitsText } from "../../lib/light";
import { tip } from "../../lib/tips";
import { clock } from "../framegrab/grabCalc";
import LightGraph, { type Shown } from "./LightGraph";
import { useLight } from "./useLight";

const GO = ["อ่านทั้งเรื่อง", "อ่านใหม่", "หยุดอ่าน", "กำลังหยุด…"];
export default function LightCard({ path }: { path: string }) {
  const read = useLight(path),
    { light, busy, other, why } = read;
  return (
    <div className="card lightcard" data-light>
      <h3>
        <IcSceneLight size={16} />
        ความสว่างรายฉาก
        <InfoTip title="ความสว่างรายฉาก" tip={tip("mi.LIGHT")} />
        <span className="light-go">
          {busy ? (
            <button
              type="button"
              className="btn btn-sm btn-bad"
              aria-disabled={busy.stopping || undefined}
              onClick={read.stop}
              data-light-stop
            >
              <Keep all={GO} icon={<IbStop size={12} />}>
                {busy.stopping ? GO[3] : GO[2]}
              </Keep>
            </button>
          ) : (
            <button
              type="button"
              className={"btn btn-sm " + (other ? "btn-wait" : light ? "btn-ghost" : "btn-main")}
              aria-disabled={other || undefined}
              title={other ? "กำลังอ่านไฟล์อื่นอยู่ รอให้เสร็จก่อน" : "อ่านข้อมูลที่จดไว้ทุกเฟรม ไฟล์หนังไม่ถูกแตะ"}
              onClick={() => !other && read.go()}
              data-light-go
            >
              <Keep all={GO} icon={light ? <IcRefresh size={13} /> : <IbPlay size={13} />}>
                {light ? GO[1] : GO[0]}
              </Keep>
            </button>
          )}
        </span>
      </h3>
      {busy ? (
        <Working busy={busy} />
      ) : why ? (
        <p className="light-say bad" role="alert" data-light-why>
          <IcWarn size={15} />
          <span>
            <Phr>{why}</Phr>
          </span>
        </p>
      ) : light ? (
        <Curves key={path} curves={light.curves} seconds={light.seconds} />
      ) : (
        <p className="light-say">
          <Phr>ไฟล์นี้จดความสว่างของแต่ละฉากไว้ กดอ่านแล้วดูเป็นกราฟทั้งเรื่องได้</Phr>
        </p>
      )}
    </div>
  );
}

function Working({ busy: { step } }: { busy: NonNullable<ReturnType<typeof useLight>["busy"]> }) {
  const pct = step?.pct ?? 0;
  return (
    <div className="light-say" role="status" data-light-step>
      <progress max={100} value={pct} aria-label="ความคืบหน้า" />
      <b>{Math.floor(pct)}%</b>
      {step?.eta != null && (
        <span className="light-eta">
          <IcClock size={13} />
          เหลือราว {longText(step.eta)}
        </span>
      )}
    </div>
  );
}

function Curves({ curves, seconds }: { curves: LightCurve[]; seconds: number }) {
  const [kind, setKind] = useState(curves[0]?.kind),
    [shown, setShown] = useState<Shown>({ max: true, avg: true });
  const curve = curves.find((c) => c.kind === kind) ?? curves[0];
  if (!curve)
    return (
      <p className="light-say" data-light-none>
        <Phr>อ่านครบแล้ว ไม่มีเฟรมไหนจดความสว่างไว้</Phr>
      </p>
    );
  const flip = (key: keyof Shown) => setShown((s) => ({ ...s, [key]: !s[key] }));
  const lines = [
    { key: "max", text: "สูงสุด", icon: <IcSun size={13} /> },
    { key: "avg", text: "เฉลี่ย", icon: <IcAverage size={13} /> },
  ] as const;
  return (
    <>
      <div className="light-bar">
        {curves.length > 1 && (
          <div className="seg sm" role="group" aria-label="ข้อมูลที่ดู">
            {curves.map((c) => (
              <button
                key={c.kind}
                type="button"
                className={c === curve ? "on" : ""}
                aria-pressed={c === curve}
                onClick={() => setKind(c.kind)}
                data-light-kind={c.kind}
              >
                <IcSceneLight size={12} />
                {curveName(c)}
              </button>
            ))}
          </div>
        )}
        {lines.map(({ key, text, icon }) => (
          <button
            key={key}
            type="button"
            className={`light-line ${key}` + (shown[key] ? " on" : "")}
            aria-pressed={shown[key]}
            title={shown[key] ? `ซ่อนค่า${text}` : `แสดงค่า${text}`}
            onClick={() => flip(key)}
            data-light-line={key}
          >
            {icon}
            {text}
          </button>
        ))}
        <span className="light-sum" data-light-sum>
          <IcSun size={14} />
          สว่างสุด <b>{nitsText(curve.peak)}</b> ที่ {clock(curve.peakAt * 1000, false)}
        </span>
        <span className="light-sum">
          <IcAverage size={14} />
          เฉลี่ยทั้งเรื่อง <b>{nitsText(curve.average)}</b>
        </span>
        <span className="light-sum">
          <IcFilmRoll size={14} />
          {curve.scenes.toLocaleString("en-US")} ฉาก
        </span>
      </div>
      <LightGraph curve={curve} seconds={seconds} shown={shown} />
    </>
  );
}
