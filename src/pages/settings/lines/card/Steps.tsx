/* เส้นทางของไฟล์ แถวละหนึ่ง commit มีป้ายว่าทำอะไร วันเวลา รุ่น และเพิ่มลบกี่บรรทัด (BUGS ข้อ 1225.7) */
import { useState, type ReactNode } from "react";
import { fmt } from "../lineCalc";
import { dayText } from "../tree/treeData";
import { KIND, type Card, type Cards, type LogKind, type Step } from "./cardData";
import { kindIcon } from "./cardIcons";
import { Why } from "./Sec";
import { SplitJump, splitTo } from "./SplitJump";

function Kind({ k, n }: { k: LogKind; n?: number }) {
  const I = kindIcon[k];
  return (
    <span className={`fc-kind k-${k}`}>
      <I size={13} />
      {KIND[k]}
      {n != null && ` ${fmt(n)}`}
    </span>
  );
}

/** วัน เดือน ปี พ.ศ. เวลา น. รุ่น แต่ละส่วนกว้างคงที่ หลายแถวเรียงกันแล้วตรงกันทุกส่วน */
export function When({ s }: { s: Step }) {
  const [day, ...month] = dayText(s.at.slice(0, 10)).split(" ");
  return (
    <span className="fc-when">
      <span>{day}</span> <span>{month.join(" ")}</span> <span>{Number(s.at.slice(0, 4)) + 543}</span>{" "}
      <span>{s.at.slice(11, 16)}</span> <span>น.</span>
      {s.ver && <span> รุ่น {s.ver}</span>}
    </span>
  );
}

/** jump ของที่วางหน้าข้อความ commit เช่นไอคอนไปไฟล์ที่แบ่งออกมา */
export function StepRow({ s, slim, jump }: { s: Step; slim?: boolean; jump?: ReactNode }) {
  return (
    <div className={"fc-step" + (slim ? " slim" : "")} title={s.subject}>
      <Kind k={s.kind} />
      <When s={s} />
      <span className="fc-delta">
        {s.add > 0 && <b className="add">+{fmt(s.add)}</b>} {s.del > 0 && <b className="del">−{fmt(s.del)}</b>}
      </span>
      {!slim && <span className="fc-len">{s.lines > 0 ? `${fmt(s.lines)} บรรทัด` : ""}</span>}
      <span className="fc-subject">
        {jump}
        {s.subject}
      </span>
      {!slim && <code className="fc-hash">{s.hash}</code>}
    </div>
  );
}

/** ป้ายนับแต่ละแบบตรึงไว้ข้างบน กดเพื่อดูเฉพาะแบบนั้น กดได้หลายแบบ ไม่กดเลยคือดูทั้งหมด */
export default function Steps({ c, all, go }: { c: Card; all: Cards; go: (i: number) => void }) {
  const [picks, setPicks] = useState<ReadonlySet<LogKind>>(new Set());
  if (!c.log.length) return <p className="fc-none">ไฟล์นี้ยังไม่ได้ commit จึงยังไม่มีเส้นทาง</p>;
  const n = new Map<LogKind, number>();
  for (const s of c.log) n.set(s.kind, (n.get(s.kind) ?? 0) + 1);
  const toggle = (k: LogKind) => {
    const next = new Set(picks);
    if (!next.delete(k)) next.add(k);
    setPicks(next);
  };
  const some = picks.size > 0,
    list = c.log.filter((s) => !some || picks.has(s.kind)).reverse();
  return (
    <>
      <div className={"fc-sum" + (some ? " some" : "")}>
        {[...n].map(([k, v]) => (
          <button
            key={k}
            type="button"
            aria-pressed={picks.has(k)}
            title={picks.has(k) ? `เลิกกรอง${KIND[k]}` : `ดูเฉพาะ${KIND[k]}`}
            onClick={() => toggle(k)}
            data-fc-pick={k}
          >
            <Kind k={k} n={v} />
          </button>
        ))}
        <Why of="log" />
      </div>
      <div className="fc-log">
        {list.map((s) => {
          const to = splitTo(c, all, s);
          return <StepRow key={s.hash} s={s} jump={to.length > 0 && <SplitJump to={to} at={s.at} go={go} />} />;
        })}
      </div>
    </>
  );
}
