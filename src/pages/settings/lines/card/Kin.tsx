/* ไฟล์ที่เกี่ยวข้อง แยกมาจากใคร แยกไปเป็นอะไร เทสคู่กัน และใครใช้ใคร มีเส้นโยงบอกทิศ (BUGS ข้อ 1225.7) */
import { fmt } from "../lineCalc";
import { FileIcon } from "../tree/TreeIcon";
import { themeOf } from "../tree/treeThemes";
import type { Card, Cards } from "./cardData";
import { ic } from "./cardIcons";
import { Why } from "./Sec";

const COLORS = themeOf("app").files!;
export const Icon = ({ c }: { c: Card }) => <FileIcon name={c.name} colors={COLORS} />;

export function FileLink({ c, go }: { c: Card; go: (i: number) => void }) {
  return (
    <button type="button" className="fc-file" onClick={() => go(c.i)} title={c.p} data-fc-link={c.p}>
      <Icon c={c} />
      <b>{c.name}</b>
      <span>{c.f.short}</span>
    </button>
  );
}

/** หัวลูกศรปลายเส้น */
const Tip = ({ way }: { way: "right" | "up" }) => (
  <svg className={"fc-tip " + way} width="8" height="8" viewBox="0 0 8 8" aria-hidden="true">
    <path d={way === "right" ? "M2 0.8 6 4 2 7.2" : "M0.8 6 4 2 7.2 6"} />
  </svg>
);

/** เส้นวิ่งไปทางไหน out จากไฟล์ที่ดูอยู่ไปหาไฟล์นั้น · in จากไฟล์นั้นกลับเข้ามา */
const WAY = { from: "in", tests: "in", usedBy: "in", kids: "out", uses: "out" } as const;

type Part = { c: Card; all: Cards; go: (i: number) => void; /** ขึ้นกี่ไฟล์ ไม่ส่งคือทั้งหมด */ take?: number };
type GroupProps = Omit<Part, "c"> & { icon: keyof typeof WAY; title: string; list: number[]; none: string };

function Group({ icon, title, list, all, go, none, take = list.length }: GroupProps) {
  const I = ic[icon],
    dir = WAY[icon],
    files = list.slice(0, take).flatMap((i) => all.cards[i] ?? []);
  return (
    <section className="fc-group">
      <h5>
        <I />
        {title} {list.length > 0 && <small>{fmt(list.length)} ไฟล์</small>}
        <Why of={icon} />
      </h5>
      {files.length > 0 && (
        <div className={"fc-wires " + dir}>
          {files.map((f, k) => (
            <div key={f.p} className="fc-wire">
              {dir === "out" && <Tip way="right" />}
              {dir === "in" && !k && <Tip way="up" />}
              <FileLink c={f} go={go} />
            </div>
          ))}
        </div>
      )}
      {!list.length && <p className="fc-none">{none}</p>}
      {list.length > take && <p className="small">และอีก {fmt(list.length - take)} ไฟล์</p>}
    </section>
  );
}

export function Kin({ c, ...p }: Part) {
  return (
    <>
      <Group
        {...p}
        icon="from"
        title="แยกมาจาก"
        list={c.parent >= 0 ? [c.parent] : []}
        none="เกิดเอง ไม่ได้แยกจากไฟล์ไหน"
      />
      <Group {...p} icon="kids" title="แยกออกไปเป็น" list={c.kids} none="ยังไม่มีไฟล์ที่แยกออกไป" />
      <Group {...p} icon="tests" title="ไฟล์เทสคู่กัน" list={c.tests} none="ไม่มีไฟล์เทสคู่กัน" />
    </>
  );
}

export function Uses({ c, ...p }: Part) {
  return (
    <>
      <Group {...p} icon="usedBy" title="ใครใช้ไฟล์นี้" list={c.usedBy} none="ไม่มีไฟล์ไหนเรียกใช้โดยตรง" />
      <Group {...p} icon="uses" title="ไฟล์นี้ใช้ใคร" list={c.uses} none="ไม่ได้เรียกใช้ไฟล์อื่น" />
    </>
  );
}
