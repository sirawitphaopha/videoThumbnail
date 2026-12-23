/* คู่มือ MediaInfo เมนูย่อยใต้ MediaInfo ในแถบซ้าย (BUGS ข้อ 1038.2 1038.3)
   พี่กันสั่ง "สร้างเมนูย่อยเเยกเลยไหม เสมือนเป็นหน้า wiki ย่อย" · หมวดอยู่ซ้าย คำอธิบายอยู่ขวา ค้นได้ทุกหมวดพร้อมกัน
   โครงหน้า เส้นแบ่ง และปุ่มหมวดใช้ชิ้นเดียวกับหน้าตั้งค่า setnav setcard (ข้อ 1038.4)
   มาจากหน้าข้อมูลไฟล์ เลื่อนไปหัวข้อที่กด และมีป้ายค่าของไฟล์นั้น */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import SearchBox from "../../components/SearchBox";
import {
  IcCalendar,
  IcClose,
  IcFile,
  IcFrames,
  IcGallery,
  IcGraph,
  IcLayers,
  IcPalette,
  IcSubtitle,
} from "../../components/icons";
import { IcCodec, IcPeople, IcTag } from "../../components/icons/guide";
import { Phr, Skel } from "../../components/ui";
import { scrollQuiet } from "../../components/ovbar/ovCalc";
import { holdRow, useNearRows } from "../../lib/nearRows";
import { dropWikiFile, useWiki, useWikiAsk, type WikiGroup, type WikiItem } from "../../lib/miWiki";

/** ไอคอนหน้าชื่อหมวด เรื่องเดียวกับเมนูซ้ายใช้ตัวเดียวกัน เสียงเป็นกราฟเสียง ซับเป็นซับไตเติล (BUGS ข้อ 1038.5) */
const ICONS: Record<string, typeof IcFile> = {
  common: IcLayers,
  file: IcFile,
  video: IcFrames,
  color: IcPalette,
  audio: IcGraph,
  text: IcSubtitle,
  other: IcGallery,
  x264: IcCodec,
  x265: IcCodec,
  title: IcTag,
  people: IcPeople,
  dates: IcCalendar,
};
const hit = (i: WikiItem, q: string) =>
  [i.k, i.w, i.t ?? "", ...(i.v?.flat() ?? [])].some((x) => x.toLowerCase().includes(q));

/** รายการไม่เกินเท่านี้วาดครบ เกินแล้ววาดเฉพาะแถวใกล้จอ (หมวด x265 กับตอนค้นคำสั้น) */
const DRAW_ALL = 100;

export default function MiGuidePage() {
  const groups = useWiki(),
    ask = useWikiAsk();
  const [cur, setCur] = useState("common"),
    [q, setQ] = useState(""),
    [seen, setSeen] = useState(0);
  const root = useRef<HTMLDivElement>(null),
    list = useRef<HTMLDivElement>(null);
  // คำขอใหม่จากหน้าข้อมูลไฟล์ เปลี่ยนหมวดให้ก่อนวาด
  if (ask && ask.n !== seen) {
    setSeen(ask.n);
    setCur(ask.group);
    setQ("");
  }
  const find = q.trim().toLowerCase();
  const shown = useMemo(() => {
    if (!groups) return [];
    if (!find) return groups.filter((g) => g.id === cur);
    return groups.map((g) => ({ ...g, items: g.items.filter((i) => hit(i, find)) })).filter((g) => g.items.length);
  }, [groups, cur, find]);
  const count = shown.reduce((a, g) => a + g.items.length, 0),
    near = useNearRows(list, count, 30, (r) => r.querySelectorAll("[data-wk]"));
  const [from, to] = count > DRAW_ALL ? near : [0, count];
  // เลื่อนไปหัวข้อที่ขอ แล้วสว่างวาบหนึ่งครั้ง
  useLayoutEffect(() => {
    const page = root.current;
    if (!page || !groups) return;
    const el = ask?.k ? [...page.querySelectorAll<HTMLElement>("[data-wk]")].find((x) => x.dataset.wk === ask.k) : null;
    if (!el) {
      scrollQuiet(page, 0);
      return;
    }
    el.removeAttribute("data-flash");
    void el.offsetWidth;
    el.setAttribute("data-flash", "");
    return holdRow(page, el, 44);
  }, [seen, groups]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = (id: string) => {
    setCur(id);
    setQ("");
    if (root.current) scrollQuiet(root.current, 0);
  };
  const total = groups?.reduce((a, g) => a + g.items.length, 0) ?? 0;
  return (
    <div className="pagewrap" ref={root} data-miguide>
      <div className="setpage">
        <nav className="setnav wk-nav" aria-label="หมวดของคู่มือ">
          <div className="setnav-in">
            <SearchBox value={q} onChange={setQ} width="100%" placeholder="ค้นทุกหมวด" label="ค้นในคู่มือ MediaInfo" />
            <div className="wk-list">
              {groups?.map((g) => {
                const Icon = ICONS[g.id] ?? IcFile;
                return (
                  <button
                    key={g.id}
                    type="button"
                    className={"setnav-b" + (!find && g.id === cur ? " on" : "")}
                    aria-current={!find && g.id === cur ? "true" : undefined}
                    data-wg={g.id}
                    onClick={() => open(g.id)}
                  >
                    <Icon size={18} />
                    <span>{g.label}</span>
                    <small>{g.items.length}</small>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
        <div className="setwrap">
          <div className="setcard wk" ref={list}>
            <h3>คู่มือ MediaInfo</h3>
            <div className="small">
              <Phr>{`ความหมายของทุกช่องในหน้า MediaInfo ${total.toLocaleString("en-US")} หัวข้อ รายชื่อช่องอ่านจากซอร์สของ MediaInfo 26.12`}</Phr>
            </div>
            {!!ask?.file && (
              <div className="wk-file" data-wfile>
                <span>
                  ป้ายใต้ชื่อช่องคือค่าของไฟล์ <b>{ask.file}</b>
                </span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="เลิกเทียบกับไฟล์นี้"
                  title="เลิกเทียบกับไฟล์นี้"
                  onClick={dropWikiFile}
                >
                  <IcClose size={13} />
                </button>
              </div>
            )}
            {!groups && <Skel w="100%" h={420} r={12} />}
            {groups && !shown.length && <div className="small wk-none">ไม่พบหัวข้อที่ค้น</div>}
            {shown.map((g, i) => (
              <Group
                key={g.id}
                g={g}
                now={ask?.now ?? {}}
                at={shown.slice(0, i).reduce((a, x) => a + x.items.length, 0)}
                from={from}
                to={to}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** ค่าที่มี : คั่นตัวเลข เช่น 1:0:0 ห้ามขาดกลางตอนตัดบรรทัด */
const Txt = ({ s }: { s: string }) =>
  s.split(/(\d+(?::-?[\d.]+)+)/).map((x, i) =>
    i % 2 ? (
      <span key={i} className="nobr">
        {x}
      </span>
    ) : (
      <Phr key={i}>{x}</Phr>
    ),
  );

/** at ลำดับของหัวข้อแรกในรายการที่แสดงทั้งหมด · นอกช่วง from ถึง to เป็นกล่องเปล่าจองที่ไว้
    แถวไกลจอเป็นชิ้นเดิมที่ยังไม่มีของข้างใน หน้าที่กำลังเลื่อนไปหาแถวนี้จึงตามต่อได้ แสงวาบก็ไม่หาย (BUGS ข้อ 1096) */
function Group({
  g,
  now,
  at,
  from,
  to,
}: {
  g: WikiGroup;
  now: Record<string, string>;
  at: number;
  from: number;
  to: number;
}) {
  return (
    <section className="wk-sec" data-wsec={g.id}>
      <h4>{g.label}</h4>
      <div className="small">
        <Phr>{g.intro}</Phr>
      </div>
      {g.items.map((i, n) => {
        const near = at + n >= from && at + n < to;
        return (
          <article key={i.k} className="wk-i" data-wk={i.k} data-far={near ? undefined : ""}>
            {near && <Item i={i} now={now[i.k]} />}
          </article>
        );
      })}
    </section>
  );
}

function Item({ i, now }: { i: WikiItem; now?: string }) {
  return (
    <>
      <div className="wk-k">
        <b>{i.k}</b>
        {now !== undefined && (
          <span className="wk-now" title={now} data-wnow>
            {now}
          </span>
        )}
      </div>
      <div>
        <Txt s={i.w} />
        {i.v && (
          <dl className="wk-v">
            {i.v.map(([k, w]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{w}</dd>
              </div>
            ))}
          </dl>
        )}
        {i.t && (
          <div className="small">
            <Txt s={i.t} />
          </div>
        )}
        {i.d && (
          <div className="small" data-wdef>
            ค่าตั้งต้นของตัวเข้ารหัส <code>{i.d}</code>
          </div>
        )}
      </div>
    </>
  );
}
