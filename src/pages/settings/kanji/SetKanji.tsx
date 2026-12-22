/* หน้าตั้งค่า หัวข้อ "พจนานุกรมคันจิ" (BUGS ข้อ 1037) สองแบบ
   ในคลังของเรา ทุกตัวอักษรญี่ปุ่นในชื่อนักแสดงกับชื่อเรื่อง บอกว่ามีกี่ครั้ง (พี่กัน "อักษรนี้ เช่น no มีกี่ตัว")
   ทั้งพจนานุกรม ครบ 13,108 ตัวของ KANJIDIC2 (พี่กัน "ขอละเอียด หมื่นสามเลย") */
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import InfoTip from "../../../components/InfoTip";
import SearchBox from "../../../components/SearchBox";
import { Skel } from "../../../components/ui";
import { KINDS, countChars, totalOf, type CharKind, type CharUse, type Tally } from "../../../lib/charCount";
import { useJavMeta } from "../../../lib/javMeta";
import { charFinder, loadKanji, type Kanji } from "../../../lib/kanjiDict";
import { tip } from "../../../lib/tips";
import type { SetOpen } from "../setCtx";
import KanjiCard from "./KanjiCard";
import KanjiGrid, { type Cell } from "./KanjiGrid";
import "../../../styles/kanji.css";

type View = "mine" | "all";
const SORTS = {
  mine: [
    { id: "total", label: "รวมมากสุด" },
    { id: "names", label: "ในชื่อคนมากสุด" },
    { id: "titles", label: "ในชื่อเรื่องมากสุด" },
  ],
  all: [
    { id: "dict", label: "ตามพจนานุกรม" },
    { id: "freq", label: "คนญี่ปุ่นใช้บ่อย" },
    { id: "strokes", label: "ขีดน้อยก่อน" },
  ],
} as const;
type Sort = (typeof SORTS)[View][number]["id"];
/** แบบที่ดู ชนิด การเรียง ตัวที่เลือก จำถึงปิดโปรแกรม */
type Look = { view: View; kind: CharKind | "every"; sort: Record<View, Sort>; cur: string };
let last: Look = { view: "mine", kind: "every", sort: { mine: "total", all: "dict" }, cur: "の" };

/** ระดับสีของจำนวน 0 ไม่มีในคลัง ถึง 5 มากสุด · ใช้ลอการิทึม の หลักพันไม่กลบตัวอื่นหมด */
const heatOf = (count: number, max: number) => (count ? 1 + Math.round((4 * Math.log(count)) / Math.log(max + 1)) : 0);

function mineCells(t: Tally, dict: Map<string, Kanji>, kind: Look["kind"], sort: Sort, q: string): Cell[] {
  const count = (u: CharUse) => (sort === "names" ? u.names.length : sort === "titles" ? u.titles : totalOf(u));
  const hit = charFinder(q);
  const uses = [...t.chars.values()].filter((u) => count(u) > 0);
  const max = Math.max(1, ...uses.map(count));
  return uses
    .filter((u) => (kind === "every" || u.kind === kind) && hit(u.char, dict.get(u.char)))
    .sort((a, b) => count(b) - count(a) || a.char.localeCompare(b.char, "ja"))
    .map((u) => ({ char: u.char, note: count(u).toLocaleString("en-US"), heat: heatOf(count(u), max) }));
}
function dictCells(t: Tally, dict: Map<string, Kanji>, sort: Sort, q: string): Cell[] {
  const hit = charFinder(q);
  const list = [...dict.values()].filter((k) => hit(k.char, k));
  if (sort === "freq") list.sort((a, b) => (a.freq || 1e5) - (b.freq || 1e5));
  if (sort === "strokes") list.sort((a, b) => a.strokes - b.strokes);
  const max = Math.max(1, ...[...t.chars.values()].map(totalOf));
  return list.map((k) => {
    const c = totalOf(t.chars.get(k.char));
    return { char: k.char, note: c ? c.toLocaleString("en-US") : "", heat: heatOf(c, max) };
  });
}

export default function SetKanji({ pg }: { pg: SetOpen }) {
  const on = pg.sec === "kanji";
  const { map } = useJavMeta();
  const [dict, setDict] = useState<Map<string, Kanji> | null>(null),
    [err, setErr] = useState(""),
    [look, setLook] = useState(last),
    [q, setQ] = useState("");
  useEffect(() => {
    if (on && !dict) loadKanji().then(setDict, (e: unknown) => setErr(String(e)));
  }, [on, dict]);
  const put = (x: Partial<Look>) => setLook((o) => (last = { ...o, ...x }));
  const tally = useMemo(() => (on ? countChars(Object.values(map)) : null), [on, map]);
  const query = useDeferredValue(q);
  const { view, kind } = look;
  const sort = look.sort[view];
  const cells = useMemo(() => {
    if (!dict || !tally) return null;
    return view === "mine" ? mineCells(tally, dict, kind, sort, query) : dictCells(tally, dict, sort, query);
  }, [dict, tally, view, kind, sort, query]);
  const used = tally ? [...tally.chars.values()].filter((u) => dict?.has(u.char)).length : 0;
  const chip = (id: string, label: string, sel: boolean, click: () => void, mark: Record<string, string>) => (
    <button
      key={id}
      type="button"
      className={"tabchip" + (sel ? " on" : "")}
      aria-pressed={sel}
      onClick={click}
      {...mark}
    >
      {label}
    </button>
  );
  const views: [View, string][] = [
    ["mine", `ในคลังของเรา (${(tally?.chars.size ?? 0).toLocaleString("en-US")})`],
    ["all", `ทั้งพจนานุกรม (${(dict?.size ?? 13108).toLocaleString("en-US")})`],
  ];
  return (
    <div className="setcard kj" data-setcard="kanji">
      <h3>
        <span>พจนานุกรมคันจิ</span>
        <InfoTip title="นับตัวอักษรยังไง" tip={tip("SetKanji.how")} />
      </h3>
      <div className="kj-tools">
        <div className="tabs" role="group" aria-label="แบบที่ดู">
          {views.map(([id, label]) =>
            chip(id, label, look.view === id, () => put({ view: id }), { "data-kj-view": id }),
          )}
        </div>
        {look.view === "mine" && (
          <div className="tabs" role="group" aria-label="ชนิดอักษร">
            {[{ id: "every" as const, label: "ทุกชนิด" }, ...KINDS].map((x) =>
              chip(x.id, x.label, look.kind === x.id, () => put({ kind: x.id }), { "data-kj-kind": x.id }),
            )}
          </div>
        )}
        <div className="tabs" role="group" aria-label="เรียงตาม">
          {SORTS[look.view].map((x) =>
            chip(
              x.id,
              x.label,
              look.sort[look.view] === x.id,
              () => put({ sort: { ...look.sort, [look.view]: x.id } }),
              {
                "data-kj-sort": x.id,
              },
            ),
          )}
        </div>
        <SearchBox
          value={q}
          onChange={setQ}
          width={260}
          placeholder="花 kari かり ดอกไม้ flower"
          label="ค้นตัวอักษร เสียงอ่าน หรือความหมาย"
        />
      </div>
      {tally && (
        <div className="small kj-note" data-kj-note>
          นับจากนักแสดง {tally.people.toLocaleString("en-US")} ชื่อ กับชื่อเรื่องญี่ปุ่น {tally.movies.toLocaleString("en-US")} เรื่อง
          คลังใช้คันจิ {used.toLocaleString("en-US")} ตัว
        </div>
      )}
      {err ? (
        <div className="kj-none">เปิดพจนานุกรมไม่ได้ {err}</div>
      ) : !cells ? (
        <div className="kj-none" aria-busy="true">
          <Skel w="100%" h={320} />
        </div>
      ) : (
        <div className="kj-body">
          {cells.length ? (
            <KanjiGrid cells={cells} cur={look.cur} pick={(cur) => put({ cur })} />
          ) : (
            <div className="kj-wrap kj-none">ไม่มีตัวอักษรที่ตรงกับที่ค้น</div>
          )}
          <KanjiCard
            char={look.cur}
            k={dict!.get(look.cur)}
            use={tally!.chars.get(look.cur)}
            titleOf={tally!.titleOf}
          />
        </div>
      )}
    </div>
  );
}
