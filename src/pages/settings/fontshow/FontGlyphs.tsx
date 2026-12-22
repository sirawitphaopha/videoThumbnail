/* หน้าโชว์ฟอนต์ ตารางอักษรทุกตัวที่ฟอนต์มี กรองตามกลุ่ม ค้นด้วยตัวอักษรหรือรหัส (BUGS ข้อ 1036)
   Yu Gothic มีหมื่นหกพันตัว วาดเฉพาะแถวใกล้จอด้วย useNearRows */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import SearchBox from "../../../components/SearchBox";
import {
  alone,
  hex,
  splitGroups,
  unpackCodes,
  unseen,
  type FontFacts,
  type GroupId,
} from "../../../lib/fontShow/facts";
import { useNearRows } from "../../../lib/nearRows";
import GlyphCard from "./GlyphCard";

const CELL = 58;
/** คำค้นเป็นรหัส (U+306E 306E) หรือเป็นตัวอักษรที่พิมพ์มา */
function finder(q: string): (c: number) => boolean {
  const code = q.trim().match(/^(?:u\+|0x)?([0-9a-f]{4,5})$/i)?.[1];
  if (code) {
    const n = parseInt(code, 16);
    return (c) => c === n;
  }
  const want = new Set([...q.replace(/\s/g, "")].map((x) => x.codePointAt(0)));
  return (c) => want.has(c);
}

/** อักษรทั้งหมดของฟอนต์แบ่งกลุ่มแล้ว · ring ฟอนต์มีวงกลมประให้สระเกาะไหม */
function glyphsOf(codes: string) {
  const all = unpackCodes(codes);
  return { ring: all.includes(0x25cc), groups: splitGroups(all) };
}
/** อักษรที่ขึ้นในตารางตามกลุ่มกับคำค้น */
function listOf(groups: ReturnType<typeof splitGroups>, group: GroupId | "all", q: string): number[] {
  const base = group === "all" ? groups.flatMap((g) => g.codes) : (groups.find((g) => g.id === group)?.codes ?? []);
  return q.trim() ? base.filter(finder(q)) : base;
}

export default function FontGlyphs({ f }: { f: FontFacts }) {
  const { ring, groups } = useMemo(() => glyphsOf(f.codes), [f.codes]);
  const [group, setGroup] = useState<GroupId | "all">("all"),
    [q, setQ] = useState(""),
    [cols, setCols] = useState(12),
    [cur, setCur] = useState(() => groups[0]?.codes[0] ?? 0x20);
  const list = useMemo(() => listOf(groups, group, q), [groups, group, q]);
  const root = useRef<HTMLDivElement>(null),
    rows = Math.ceil(list.length / cols);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => el.clientWidth && setCols(Math.max(4, Math.floor(el.clientWidth / CELL)));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [from, to] = useNearRows(root, rows, 12, (el) => el.children, cols);
  const step = (e: React.KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
    if (!d) return;
    e.preventDefault();
    const i = list.indexOf(cur),
      next = list[Math.min(list.length - 1, Math.max(0, i + d))];
    if (next === undefined) return;
    setCur(next);
    root.current?.children[Math.floor(list.indexOf(next) / cols)]?.scrollIntoView({ block: "nearest" });
  };
  return (
    <section className="fs-part" data-fs-part="glyphs">
      <h4 className="imghead">อักษรทุกตัว</h4>
      <div className="fs-gbar">
        <SearchBox value={q} onChange={setQ} width={220} placeholder="ตัวอักษร หรือ U+306E" label="ค้นอักษรในฟอนต์" />
        <button
          type="button"
          className={"fs-chip" + (group === "all" ? " on" : "")}
          aria-pressed={group === "all"}
          data-fs-group="all"
          onClick={() => setGroup("all")}
        >
          ทั้งหมด <small>{f.count.toLocaleString("en-US")}</small>
        </button>
        {groups.map((g) => (
          <button
            key={g.id}
            type="button"
            className={"fs-chip" + (group === g.id ? " on" : "")}
            aria-pressed={group === g.id}
            data-fs-group={g.id}
            onClick={() => setGroup(g.id)}
          >
            {g.label} <small>{g.codes.length.toLocaleString("en-US")}</small>
          </button>
        ))}
      </div>
      <div className="fs-gwrap">
        <div>
          {!list.length && <div className="small fs-none">ฟอนต์นี้ไม่มีอักษรที่ค้น</div>}
          <div
            ref={root}
            className="fs-grid fs-face"
            role="listbox"
            aria-label="อักษรในฟอนต์"
            tabIndex={0}
            onKeyDown={step}
            data-fs-grid={list.length}
            style={{ "--cols": cols } as React.CSSProperties}
          >
            {Array.from({ length: rows }, (_, r) => (
              <div key={r} className="fs-grow">
                {r >= from &&
                  r < to &&
                  list.slice(r * cols, (r + 1) * cols).map((c) => (
                    <button
                      key={c}
                      type="button"
                      role="option"
                      tabIndex={-1}
                      aria-selected={c === cur}
                      aria-label={`U+${hex(c)}`}
                      className={c === cur ? "on" : ""}
                      onClick={() => setCur(c)}
                    >
                      {unseen(c) ? <small>{hex(c)}</small> : alone(c, ring)}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        </div>
        <GlyphCard f={f} code={cur} ring={ring} />
      </div>
    </section>
  );
}
