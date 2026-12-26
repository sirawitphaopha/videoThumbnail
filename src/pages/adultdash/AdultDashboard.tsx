/* หน้าแดชบอร์ดนักแสดงคลังหนังผู้ใหญ่ (BUGS ข้อ 944 944.1)
   การ์ดตัวเลข ตัวกรอง หุ่นสามมิติค่าเฉลี่ย กราฟ Chart.js แผนที่ญี่ปุ่นตามบ้านเกิด · กดกลุ่มในกราฟแล้วขึ้นรายชื่อ กดชื่อเปิดหน้าต่างนักแสดงเต็มจอ
   ข้อมูลเข้ามาเป็นรายการ DashActress ไม่เรียกฝั่ง Rust เอง ตอนย้ายเข้าโปรแกรมแค่ส่งประวัติจริงกับจำนวนเรื่องในคลังมา */

import { useMemo, useState } from "react";
import CupBadge from "../../components/CupBadge";
import { IcClose, IcDash } from "../../components/icons";
import "../../styles/app/adult-dash.css";
import "../../styles/app/adult-dash-pop.css";
import { averageBody, nameOf, summary, type DashActress } from "../../lib/actressStats";
import ActressPopup from "./ActressPopup";
import ChartBox from "./ChartBox";
import PeekCard, { type Peek } from "./PeekCard";
import DashKpis from "./DashKpis";
import { buildCharts } from "./dashCharts";
import JapanMap from "./JapanMap";
import Mannequin3D from "./Mannequin3D";
import type { CoverMenu } from "./useDashMenu";

type Scope = "all" | "fav";
type Era = "all" | "old" | "mid" | "new";
const ERAS: [Era, string][] = [
  ["all", "ทุกช่วง"],
  ["old", "ก่อน 2015"],
  ["mid", "2015–2019"],
  ["new", "2020 ขึ้นไป"],
];
const eraOf = (a: DashActress): Era => {
  const y = Number((a.debutDate ?? "").slice(0, 4));
  if (!y) return "all";
  return y < 2015 ? "old" : y < 2020 ? "mid" : "new";
};

type Props = {
  list: DashActress[];
  /** ข้อมูลตัวอย่างในโหมดพัฒนา บรรทัดบนกำกับว่าเป็นตัวอย่าง */
  demo?: boolean;
  favs?: string[];
  now?: Date;
  /** หน้ามอคอัปปิดรูปจริงไว้ ใช้กรอบเทาแทน (ที่เก็บเป็นสาธารณะ) */
  photos?: boolean;
  /** เปิดสถานะเริ่มต้นไว้ให้มอคอัปเห็นทุกแบบ */
  start?: { pick?: string; open?: string };
  /** เมนูคลิกขวาที่ปกหนัง หน้ามอคอัปไม่มี (BUGS ข้อ 951.4) */
  coverMenu?: CoverMenu;
  /** ปุ่มสลับแท็บนักแสดงกับท่า หน้ามอคอัปไม่มี (BUGS ข้อ 1232) */
  tabs?: React.ReactNode;
};

export default function AdultDashboard({
  list,
  favs = [],
  now: at,
  photos = true,
  start,
  demo = false,
  coverMenu,
  tabs,
}: Props) {
  // วันอ้างอิงคิดอายุ จับครั้งเดียวตอนเปิดหน้า หน้าวาดซ้ำแล้วตัวเลขไม่ขยับ
  const [now] = useState(() => at ?? new Date());
  const [scope, setScope] = useState<Scope>("all");
  const [era, setEra] = useState<Era>("all");
  const [picked, setPicked] = useState<{ title: string; people: DashActress[] } | null>(null);
  const [open, setOpen] = useState<DashActress | null>(() => list.find((a) => a.kanji === start?.open) ?? null);
  const [listOut, setListOut] = useState(false);
  const [peek, setPeek] = useState<Peek | null>(null);
  // ปิดแผงรายชื่อแบบเลื่อนออกก่อน (ข้อ 944.3)
  const closeList = () => {
    setListOut(true);
    window.setTimeout(() => {
      setPicked(null);
      setListOut(false);
    }, 220);
  };
  // กดกลุ่มเดิมซ้ำแผงหุบ กดกลุ่มอื่นเปลี่ยนรายชื่อ แบบแผงรายละเอียด (BUGS ข้อ 946 พี่กัน "ปุ่มข่าง กด 1 ครั้งออก กดอีกครั้งต้องยุบ เหมือนหนเ้้ารายละเอียด")
  const pick = (title: string, people: DashActress[]) => {
    if (picked?.title === title && !listOut) closeList();
    else setPicked({ title, people });
  };
  const shown = useMemo(
    () => list.filter((a) => (scope === "all" || favs.includes(a.kanji)) && (era === "all" || eraOf(a) === era)),
    [list, favs, scope, era],
  );
  const sum = useMemo(() => summary(shown, now), [shown, now]);
  const avg = useMemo(() => averageBody(shown), [shown]);
  const charts = useMemo(() => buildCharts(shown, now), [shown, now]);
  const startPick = useMemo(() => {
    const c = charts.find((x) => x.key === start?.pick);
    const i = c ? c.groups.reduce((b, g, k) => (g.length > (c.groups[b]?.length ?? 0) ? k : b), 0) : -1;
    return c && i >= 0 ? { title: `${c.title} ${c.labels[i] ?? ""}`, people: c.groups[i] ?? [] } : null;
  }, [charts, start?.pick]);
  const list2 = picked ?? startPick;
  return (
    <div className="adash" data-adash>
      {/* หัวหน้าแบบหน้าอื่นของโปรแกรม ชื่อหน้าตัวหนาขนาดเดียวกับหน้านักแสดง ตามด้วยบรรทัดสรุปกับตัวกรอง (ข้อ 944.9 พี่กัน "ให้หัวข้อมันเหมือนหน้าอื่น นี่ไม่ใช่เว็บ" · "เอาไปไว้ข้างบนทำไม" · "เอาคำว่าเเดชบอดออกืทำไม") */}
      <div className="adash-bar">
        <span className="adash-ttl">
          <IcDash size={19} />
          {tabs ? "แดชบอร์ด" : "แดชบอร์ดนักแสดง"}
        </span>
        {tabs}
        <span className="small">
          {demo && "ข้อมูลตัวอย่าง · "}
          {sum.people} คนจาก {sum.movies} เรื่องในคลัง กดแท่งหรือจุดในกราฟเพื่อดูรายชื่อ
        </span>
        <div className="adash-filters">
          <div className="adash-seg" role="group" aria-label="ขอบเขต">
            {(
              [
                ["all", "ทั้งคลัง"],
                ["fav", "นักแสดงที่ชอบ"],
              ] as [Scope, string][]
            ).map(([k, t]) => (
              <button type="button" key={k} className={scope === k ? "on" : ""} onClick={() => setScope(k)}>
                {t}
              </button>
            ))}
          </div>
          <div className="adash-seg" role="group" aria-label="ปีที่เดบิวต์">
            {ERAS.map(([k, t]) => (
              <button type="button" key={k} className={era === k ? "on" : ""} onClick={() => setEra(k)}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>
      <DashKpis sum={sum} list={shown} />
      <div className="adash-grid">
        <section className="adash-box adash-body">
          <div className="adash-body-head">
            <h2>หุ่นสัดส่วนเฉลี่ย</h2>
            <p>ปั้นจากค่าเฉลี่ยของ {sum.people} คน ลากเพื่อหมุนดูรอบตัว</p>
          </div>
          <Mannequin3D avg={avg} height={0} />
          <dl className="adash-body-stats">
            <div>
              <dt>สูง</dt>
              <dd>{avg.height} cm</dd>
            </div>
            <div>
              <dt>อก</dt>
              <dd>{avg.bust} cm</dd>
            </div>
            <div>
              <dt>เอว</dt>
              <dd>{avg.waist} cm</dd>
            </div>
            <div>
              <dt>สะโพก</dt>
              <dd>{avg.hip} cm</dd>
            </div>
            <div>
              <dt>คัพ</dt>
              <dd>{avg.cup}</dd>
            </div>
          </dl>
        </section>
        {charts.map((c, k) => (
          <section
            className={"adash-box k-" + c.key}
            key={c.key}
            data-adash-chart={c.key}
            ref={(el) => el?.style.setProperty("--i", String(k))}
          >
            <div className="adash-box-head">
              <div>
                <h2>{c.title}</h2>
                {c.insight && <p>{c.insight}</p>}
              </div>
              {c.legend && (
                <ul className={"adash-legend" + (c.key === "cup" ? " cups" : "")}>
                  {c.legend.map(([k, t]) => (
                    <li key={k + t}>
                      {k.startsWith("cup:") ? <CupBadge cup={k.slice(4)} /> : <i className={k} />}
                      {t}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <ChartBox
              make={c.make}
              height={c.height ?? 230}
              label={c.title}
              zoom={c.zoom}
              onPeek={
                c.groups.every((g) => g.length === 1)
                  ? (i, x, y) => {
                      const a = i === null ? undefined : c.groups[i]?.[0];
                      setPeek(a ? { a, top: y, x } : null);
                    }
                  : undefined
              }
              onPick={(i) => pick(`${c.title} ${c.labels[i] ?? ""}`, c.groups[i] ?? [])}
            />
            <p className="adash-note">
              คิดจาก {c.used} คน{c.missing ? ` และไม่มีข้อมูล ${c.missing} คน` : ""}
            </p>
          </section>
        ))}
        <section className="adash-box k-map">
          <div className="adash-box-head">
            <div>
              <h2>บ้านเกิด</h2>
              <p>สีเข้มคือจังหวัดที่มีนักแสดงเกิดมาก</p>
            </div>
          </div>
          <JapanMap list={shown} onPick={pick} />
          <p className="adash-note">หมุนล้อเมาส์เพื่อซูม ลากเพื่อเลื่อน กดจังหวัดเพื่อดูรายชื่อ</p>
        </section>
      </div>
      {list2 && (
        <aside className={"adash-list" + (listOut ? " out" : "")} data-adash-list>
          <div className="adash-list-head">
            <h2>{list2.title}</h2>
            <button type="button" className="btn btn-ghost" onClick={closeList}>
              <IcClose size={15} />
              ปิด
            </button>
          </div>
          <p className="adash-note">{list2.people.length} คน กดชื่อเพื่อเปิดหน้านักแสดง</p>
          <ul onPointerLeave={() => setPeek(null)}>
            {list2.people.map((a) => (
              <li key={a.kanji}>
                <button
                  type="button"
                  onClick={() => setOpen(a)}
                  onPointerEnter={(e) => setPeek({ a, top: e.currentTarget.getBoundingClientRect().top })}
                >
                  <b>{nameOf(a)}</b>
                  <span>{a.kanji}</span>
                  <i>{a.movies} เรื่อง</i>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}
      {peek && (list2 || peek.x !== undefined) && <PeekCard peek={peek} photos={photos} />}
      {open && (
        <ActressPopup a={open} avg={avg} now={now} photo={photos} menu={coverMenu} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
