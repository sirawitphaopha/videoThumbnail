/* ชิ้นส่วนที่กล่องทั้งสี่แบบใช้ร่วมกัน ข้อเท็จจริง ความหมายของชื่อ เส้นทาง ครอบครัว ใครใช้ใคร (มอค BUGS ข้อ 1214.2) */
import { useState, type ReactNode } from "react";
import { FileIcon } from "../../../src/pages/settings/lines/tree/TreeIcon";
import { themeOf } from "../../../src/pages/settings/lines/tree/treeThemes";
import { KINDS, kindInk, kindOf } from "../../../src/pages/settings/lines/files/fileKinds";
import { darkBg } from "../../../src/pages/settings/lines/lineData";
import { fmt } from "../../../src/pages/settings/lines/lineCalc";
import { dayText } from "../../../src/pages/settings/lines/tree/treeData";
import Swatch from "../../../src/pages/settings/lines/Swatch";
import InfoTip from "../../../src/components/InfoTip";
import { IbNext } from "../../../src/components/icons";
import { tip } from "../../../src/lib/tips";
import { ic, kindIcon } from "./icons";
import { SplitJump, splitTo } from "./SplitJump";
import { Why } from "./tips";
import { KIND, type Card, type Cards, type Only, type Step } from "./cardData";

export type Tab = "home" | "log" | "kin" | "code";
/** ของที่ทุกแบบรับเหมือนกัน */
export type LookProps = {
  c: Card;
  all: Cards;
  go: (i: number) => void;
  onDict: (word?: string) => void;
  full: boolean;
  onFull: () => void;
  only: Only;
  onOnly: (k: Only) => void;
  tab: Tab;
  onTab: (t: Tab) => void;
  /** ที่ว่างบนบาร์บนสำหรับช่องค้นกับธีม จอเล็กไม่มีที่พอจึงเป็น null */ slot: HTMLElement | null;
};

const COLORS = themeOf("app").files!;
export const Icon = ({ c }: { c: Card }) => <FileIcon name={c.name} colors={COLORS} />;

function Kind({ k, n }: { k: Step["kind"]; n?: number }) {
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
function When({ s }: { s: Step }) {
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

type LogProps = { c: Card; log?: Step[]; take?: number; jump?: (s: Step) => ReactNode };
export function LogList({ c, log = c.log, take, jump }: LogProps) {
  if (!c.log.length) return <p className="fc-none">ไฟล์นี้ยังไม่ได้ commit จึงยังไม่มีเส้นทาง</p>;
  const list = [...log].reverse();
  return (
    <div className="fc-log">
      {list.slice(0, take ?? list.length).map((s) => (
        <StepRow key={s.hash} s={s} jump={jump?.(s)} />
      ))}
    </div>
  );
}

/** เส้นทางเต็มหน้า ป้ายนับแต่ละแบบตรึงไว้ข้างบน กดเพื่อดูเฉพาะแบบนั้น กดได้หลายแบบ ไม่กดเลยคือดูทั้งหมด */
export function LogView({ c, all, go }: Pick<LookProps, "c" | "all" | "go">) {
  const [picks, setPicks] = useState<ReadonlySet<Step["kind"]>>(new Set());
  const n = new Map<Step["kind"], number>();
  for (const s of c.log) n.set(s.kind, (n.get(s.kind) ?? 0) + 1);
  const toggle = (k: Step["kind"]) => {
    const next = new Set(picks);
    if (!next.delete(k)) next.add(k);
    setPicks(next);
  };
  const some = picks.size > 0;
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
      <LogList
        c={c}
        log={some ? c.log.filter((s) => picks.has(s.kind)) : c.log}
        jump={(s) => {
          const to = splitTo(c, all, s);
          return to.length > 0 && <SplitJump to={to} at={s.at} go={go} />;
        }}
      />
    </>
  );
}

export function FileLink({ c, go }: { c: Card; go: (i: number) => void }) {
  return (
    <button type="button" className="fc-file" onClick={() => go(c.i)} title={c.p} data-fc-link={c.p}>
      <Icon c={c} />
      <b>{c.name}</b>
      <span>{c.f.short}</span>
    </button>
  );
}

/** เส้นวิ่งไปทางไหน · out จากไฟล์ที่ดูอยู่ไปหาไฟล์นั้น · in จากไฟล์นั้นกลับเข้ามา */
const WAY: Partial<Record<keyof typeof ic, "in" | "out">> = {
  from: "in",
  tests: "in",
  usedBy: "in",
  kids: "out",
  uses: "out",
};
/** หัวลูกศรปลายเส้น */
const Tip = ({ way }: { way: "right" | "up" }) => (
  <svg className={"fc-tip " + way} width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
    <path d={way === "right" ? "M2 0.8 6 4 2 7.2" : "M0.8 6 4 2 7.2 6"} />
  </svg>
);

export function FileGroup(p: {
  icon: keyof typeof ic;
  title: string;
  list: number[];
  all: Cards;
  go: (i: number) => void;
  none: string;
  take?: number;
}) {
  const rest = p.list.length - (p.take ?? p.list.length),
    I = ic[p.icon],
    dir = WAY[p.icon] ?? "out";
  return (
    <section className="fc-group">
      <h5>
        <I />
        {p.title} {p.list.length > 0 && <small>{fmt(p.list.length)} ไฟล์</small>}
        <Why of={p.icon} />
      </h5>
      {p.list.length > 0 && (
        <div className={"fc-wires " + dir}>
          {p.list.slice(0, p.take ?? p.list.length).map((i, k) => (
            <div key={i} className="fc-wire">
              {dir === "out" && <Tip way="right" />}
              {dir === "in" && !k && <Tip way="up" />}
              <FileLink c={p.all.cards[i]} go={p.go} />
            </div>
          ))}
        </div>
      )}
      {!p.list.length && <p className="fc-none">{p.none}</p>}
      {rest > 0 && <p className="small">และอีก {fmt(rest)} ไฟล์</p>}
    </section>
  );
}

export function Kin({ c, all, go, take }: Pick<LookProps, "c" | "all" | "go"> & { take?: number }) {
  return (
    <>
      <FileGroup
        icon="from"
        title="แยกมาจาก"
        list={c.parent >= 0 ? [c.parent] : []}
        all={all}
        go={go}
        none="เกิดเอง ไม่ได้แยกจากไฟล์ไหน"
      />
      <FileGroup icon="kids" title="แยกออกไปเป็น" list={c.kids} all={all} go={go} take={take} none="ยังไม่มีไฟล์ที่แยกออกไป" />
      <FileGroup icon="tests" title="ไฟล์เทสคู่กัน" list={c.tests} all={all} go={go} take={take} none="ไม่มีไฟล์เทสคู่กัน" />
    </>
  );
}

export function Uses({ c, all, go, take }: Pick<LookProps, "c" | "all" | "go"> & { take?: number }) {
  return (
    <>
      <FileGroup
        icon="usedBy"
        title="ใครใช้ไฟล์นี้"
        list={c.usedBy}
        all={all}
        go={go}
        take={take}
        none="ไม่มีไฟล์ไหนเรียกใช้โดยตรง"
      />
      <FileGroup icon="uses" title="ไฟล์นี้ใช้ใคร" list={c.uses} all={all} go={go} take={take} none="ไม่ได้เรียกใช้ไฟล์อื่น" />
    </>
  );
}

export function About({ c }: { c: Card }) {
  if (c.about.length)
    return (
      <div className="fc-about" data-fc-about="new">
        {c.about.map((x) => (
          <p key={x}>{x} </p>
        ))}
      </div>
    );
  return (
    <div className="fc-about">
      <p>{c.f.short || "ไฟล์นี้ยังไม่มีคำอธิบาย"}</p>
      <p className="small">ยังไม่ได้เขียนแบบอ่านง่าย ข้อความนี้มาจากหัวไฟล์</p>
    </div>
  );
}

export function Names({ c, onDict }: Pick<LookProps, "c" | "onDict">) {
  if (!c.words.length) return <p className="fc-none">พจนานุกรมมีเฉพาะชื่อไฟล์โค้ด</p>;
  return (
    <div className="fc-names">
      {c.words.map((w, i) => (
        <button key={i} type="button" onClick={() => onDict(w.word)} title="ดูว่าไฟล์ไหนใช้คำนี้" data-fc-word={w.word}>
          <b>{w.word}</b>
          {w.full && <em>{w.full}</em>}
          <span>{w.thai}</span>
        </button>
      ))}
    </div>
  );
}

const PARTS = [
  ["code", "โค้ด"],
  ["note", "ความเห็น"],
  ["blank", "บรรทัดว่าง"],
] as const;
/** onPick กดส่วนโค้ดหรือความเห็นแล้วเปิดโค้ดที่กรองเฉพาะส่วนนั้น บรรทัดว่างไม่มีอะไรให้ดู */
export function Inside({ c, onPick }: { c: Card; onPick: (k: Only) => void }) {
  const [on, setOn] = useState(-1);
  const sum = c.inside?.reduce((a, b) => a + b, 0) ?? 0;
  if (!c.inside || !sum) return <p className="fc-none">ไฟล์ชนิดนี้ไม่ได้แยกนับ</p>;
  const has = c.inside;
  /** ชี้ กด หรือเลื่อนแป้นมาที่ส่วนไหน ส่วนนั้นเด่น */
  const act = (i: number) => ({
    onPointerEnter: () => setOn(i),
    onFocus: () => setOn(i),
    className: on === i ? "on" : undefined,
  });
  /** ไฟล์เอกสารเปิดในช่องโค้ดไม่ได้ จึงกดไม่ได้ */
  const pick = (i: number): Only => (c.p.endsWith(".md") || !has[i] || PARTS[i][0] === "blank" ? "" : PARTS[i][0]);
  return (
    <div className={"fc-inside" + (on >= 0 ? " pick" : "")} onPointerLeave={() => setOn(-1)} onBlur={() => setOn(-1)}>
      <div className="fc-insidebar" key={c.p}>
        {PARTS.map(
          ([k, name], i) =>
            has[i] > 0 && (
              <button
                key={k}
                type="button"
                aria-label={`${name} ${fmt(has[i])} บรรทัด`}
                aria-disabled={!pick(i)}
                onClick={() => pick(i) && onPick(pick(i))}
                {...act(i)}
                style={{ flexGrow: has[i] }}
              >
                <i className={`p-${k}`} />
              </button>
            ),
        )}
        {on >= 0 && (
          <span className="fc-bubble fc-onbar" data-fc-bubble>
            {PARTS[on][1]} <b>{fmt(has[on])} บรรทัด</b> {((has[on] / sum) * 100).toFixed(has[on] / sum < 0.1 ? 1 : 0)}%
          </span>
        )}
      </div>
      <div className="fc-insidekey">
        {PARTS.map(([k, name], i) => (
          <button
            key={k}
            type="button"
            aria-disabled={!pick(i)}
            title={pick(i) ? `ดูเฉพาะ${name}` : undefined}
            onClick={() => pick(i) && onPick(pick(i))}
            {...act(i)}
            data-fc-only={k}
          >
            <i className={`p-${k}`} />
            {name} {fmt(has[i])}
          </button>
        ))}
      </div>
    </div>
  );
}

/** วันนี้แบบ 2026-12-25 ตามเวลาเครื่อง */
function todayText(): string {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, "0")).join("-");
}

/** เรื่องเด่นของไฟล์ ใหม่คือเกิดไม่เกิน 7 วัน เกณฑ์เดียวกับป้ายในผัง ไฟล์ทั่วไปไม่มีป้าย */
export function Badge({ c }: { c: Card }) {
  const said = c.age <= 7 ? "ใหม่" : c.log.at(-1)?.at.startsWith(todayText()) ? "แก้วันนี้" : "";
  return said ? (
    <span className="fc-today" data-fc-badge>
      {said}
    </span>
  ) : null;
}

/** ภาษาของไฟล์ในวงเล็บ เช่น หน้าจอ (TypeScript) ชื่อชนิดบอกภาษาอยู่แล้วอย่าง Rust ไม่ต้องซ้ำ */
function langOf(c: Card, role: string): string {
  const ext = c.name.slice(c.name.lastIndexOf(".") + 1).toLowerCase(),
    id = kindOf({ role: c.f.role, ext }, "lang"),
    name = id === "other" ? (ext === "toml" ? "TOML" : "") : (KINDS.lang.find((k) => k.id === id)?.name ?? "");
  return name && !role.includes(name) ? ` (${name})` : "";
}

/** onLog กดจำนวน commit แล้วไปหน้าเส้นทาง แบบที่กราฟเป็นเส้นทางอยู่แล้วไม่ต้องส่งมา */
export function Facts({ c, onLog }: { c: Card; onLog?: () => void }) {
  const role = KINDS.role.find((k) => k.id === c.f.role),
    first = c.log[0],
    last = c.log[c.log.length - 1];
  const today = todayText();
  const at = (s?: Step) =>
    s ? (
      <>
        <When s={s} />
        {s.at.startsWith(today) && <span className="fc-today">วันนี้</span>}
      </>
    ) : (
      "ยังไม่ได้ commit"
    );
  const rows: [string, ReactNode][] = [
    [
      "ชนิด",
      <span key="r" className="tree-role">
        <Swatch color={kindInk("role", c.f.role, darkBg())} />
        {role?.name ?? c.f.role}
        {langOf(c, role?.name ?? "")}
        <InfoTip title={role?.name ?? c.f.role} tip={tip(`files.role.${c.f.role}`)} />
      </span>,
    ],
    ["สร้าง", at(first)],
    ["แก้ล่าสุด", at(last)],
    [
      "แก้มาแล้ว",
      !c.log.length ? (
        "—"
      ) : onLog ? (
        <button key="n" type="button" className="fc-golog" title="ดูเส้นทางของทุก commit" onClick={onLog} data-fc-golog>
          {fmt(c.log.length)} commit
          <IbNext size={13} />
        </button>
      ) : (
        `${fmt(c.log.length)} commit`
      ),
    ],
    ["ขนาด", `${c.lines ? `${fmt(c.lines)} บรรทัด ` : ""}${fmt(Math.max(1, Math.round(c.f.size / 1024)))} KB`],
  ];
  return (
    <dl className="fc-facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** เกร็ดของสะสม */
export function Trivia({ c }: { c: Card }) {
  const rows: [keyof typeof ic, string, string][] = [
    ["age", "อายุ", c.age ? `${fmt(c.age)} วัน` : "เกิดวันนี้"],
    ["rank", "ความยาว", c.rank ? `อันดับ ${fmt(c.rank)} จาก ${fmt(c.codeCount)} ไฟล์` : "—"],
    ["twins", "เกิดพร้อมกัน", c.twins.length ? `${fmt(c.twins.length)} ไฟล์ใน commit เดียวกัน` : "เกิดคนเดียว"],
  ];
  return (
    <div className="fc-trivia">
      {rows.map(([icon, k, v]) => {
        const I = ic[icon];
        return (
          <div key={k}>
            <I size={17} />
            <small>
              {k}
              <Why of={icon} />
            </small>
            <b>{v}</b>
          </div>
        );
      })}
    </div>
  );
}

export const Head = ({ icon, title }: { icon: keyof typeof ic; title: string }) => {
  const I = ic[icon];
  return (
    <>
      <I />
      {title}
    </>
  );
};
export const Sec = ({ icon, title, children }: { icon: keyof typeof ic; title: string; children: ReactNode }) => (
  <section className="fc-sec">
    <h5>
      <Head icon={icon} title={title} />
      <Why of={icon} />
    </h5>
    {children}
  </section>
);
