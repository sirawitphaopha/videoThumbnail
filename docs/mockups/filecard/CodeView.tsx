/* อ่านโค้ดของไฟล์ในกล่อง เลขบรรทัด สีคำ ค้นหา คัดลอก เปลี่ยนธีม และปุ่มไว้เล่น (มอค BUGS ข้อ 1214.2)
   มอคอ่านจากไฟล์ในเครื่องผ่านเซิร์ฟเวอร์ทดสอบ ของจริงแกะจากก้อน brotli ที่แนบมากับโปรแกรม
   ธีมใช้สีเดียวกับธีมตัวเขียนโค้ดของผังไฟล์ ค่าที่ปรับจำไว้ในเครื่อง */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { copyText } from "../../../src/components/CtxMenu";
import Dropdown from "../../../src/components/Dropdown";
import { IbBack, IbNext, IbTick, IcCopy, IcExpand } from "../../../src/components/icons";
import SearchBox from "../../../src/components/SearchBox";
import { Keep, Skel } from "../../../src/components/ui";
import { fmt } from "../../../src/pages/settings/lines/lineCalc";
import { THEMES, type Theme } from "../../../src/pages/settings/lines/tree/treeThemes";
import { isCode, isImage, type Card, type Only, type Cards } from "./cardData";
import { compact, said, type Row } from "./compact";
import { foldsOf, outer, type Folds } from "./folds";
import { inkLines, type Bit, type Ink } from "./codeInk";
import { ic } from "./icons";
import { Why } from "./tips";

const texts = new Map<string, string>();
/** ขอด้วยเลขลำดับ ไม่ใช่ชื่อไฟล์ ตัวช่วยดาวน์โหลดในโครมเห็นนามสกุล .ts แล้วเข้าใจว่าเป็นวิดีโอ เด้งให้โหลดทุกไฟล์ */
async function read({ p, raw }: Card): Promise<string> {
  const had = texts.get(p);
  if (had != null) return had;
  const res = await fetch(`/__raw/${raw}`);
  if (!res.ok) throw new Error(`รหัส ${res.status}`);
  const t = (await res.text()).replace(/\r\n/g, "\n").replace(/\n$/, "");
  texts.set(p, t);
  return t;
}

type Got = { p: string; text: string; err?: string };
function useCode(c: Card): Got | null {
  const [got, setGot] = useState<Got | null>(null);
  useEffect(() => {
    let live = true;
    if (isImage(c.p) || c.p.endsWith(".md")) return;
    read(c)
      .then((text) => live && setGot({ p: c.p, text }))
      .catch((e) => live && setGot({ p: c.p, text: "", err: String(e) }));
    return () => {
      live = false;
    };
  }, [c]);
  return got?.p === c.p ? got : null;
}
const extOf = (c: Card) => c.name.slice(c.name.lastIndexOf(".") + 1);

function Bits({ bits, q }: { bits: Bit[]; q: string }) {
  return bits.map(([ink, s], i) => {
    const at = q ? s.toLowerCase().indexOf(q) : -1;
    const body =
      at < 0 ? s : [s.slice(0, at), <mark key="m">{s.slice(at, at + q.length)}</mark>, s.slice(at + q.length)];
    return ink || at >= 0 ? (
      <span key={i} className={ink ? `ink-${ink}` : undefined}>
        {body}
      </span>
    ) : (
      s
    );
  });
}

/** ของที่เปิดเป็นโค้ดไม่ได้ บอกเหตุผลแทน */
function notCode(c: Card, got: Got | null): ReactNode {
  if (isImage(c.p)) return <img className="fc-pic" src={`/__raw/${c.raw}`} alt={c.name} />;
  if (c.p.endsWith(".md")) return <p className="fc-none">เอกสารยังเปิดอ่านในกล่องนี้ไม่ได้ ตอนนี้อ่านได้เฉพาะโค้ด</p>;
  if (got?.err) return <p className="fc-none">เปิดไฟล์นี้ไม่ได้ {got.err}</p>;
  return null;
}
const Wait = ({ n }: { n: number }) => (
  <div className="fc-load" aria-label="กำลังเปิดไฟล์">
    {Array.from({ length: n }, (_, i) => (
      <Skel key={i} w={`${28 + ((i * 23) % 52)}%`} h={12} />
    ))}
  </div>
);

/** ก้อนที่พับได้ shut ก้อนที่พับอยู่ onFold กดพับหรือกางก้อนนั้น */
type Folding = { folds: Folds; shut: Set<number>; onFold: (no: number) => void };
type LinesProps = { lines: [number, Bit[]][]; q?: string; hit?: number; fold?: Folding | null };
function Lines({ lines, q = "", hit = -1, fold }: LinesProps) {
  return (
    <pre className="fc-lines">
      {lines.map(([no, bits]) => (
        <div key={no} className={"fc-line" + (no === hit ? " hit" : "")} data-line={no}>
          <i>{no + 1}</i>
          {fold && (
            <span className="fc-foldslot">
              {fold.folds.has(no) && (
                <button
                  type="button"
                  aria-label={fold.shut.has(no) ? "กางก้อนนี้" : "พับก้อนนี้"}
                  aria-expanded={!fold.shut.has(no)}
                  onClick={() => fold.onFold(no)}
                >
                  {fold.shut.has(no) ? <ic.shut size={13} /> : <ic.opened size={13} />}
                </button>
              )}
            </span>
          )}
          <code>
            <Bits bits={bits} q={q} />
            {fold?.shut.has(no) && (
              <button type="button" className="fc-folded" title="กางก้อนนี้" onClick={() => fold.onFold(no)}>
                อีก {fmt(fold.folds.get(no)! - no)} บรรทัด
              </button>
            )}
          </code>
        </div>
      ))}
    </pre>
  );
}

/** ช่องเล็กโชว์ต้นไฟล์ไม่กี่บรรทัด */
export function CodePeek({ c, take }: { c: Card; take: number }) {
  const got = useCode(c);
  const lines = useMemo(
    () =>
      got
        ? inkLines(got.text, extOf(c))
            .slice(0, take)
            .map((b, i): [number, Bit[]] => [i, b])
        : [],
    [got, c, take],
  );
  return notCode(c, got) ?? (got ? <Lines lines={lines} /> : <Wait n={take} />);
}

type Look = {
  theme: string;
  size: number;
  wrap: boolean;
  /** รวมบรรทัดที่ตัวจัดบรรทัดถ่างออก */ pack: boolean;
  map: boolean;
  /** ความกว้างของแผนที่ย่อ */ mapW: number;
};
const KEY = "file-card-code",
  LOOK: Look = { theme: "app", size: 13, wrap: false, pack: false, map: true, mapW: 84 };
const load = (): Look => {
  try {
    return { ...LOOK, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Look>) };
  } catch {
    return LOOK;
  }
};
const CODE_THEMES = THEMES.filter((t) => t.id === "app" || t.group === "ตัวเขียนโค้ด");
/** สีของธีม ส่งเป็นตัวแปรให้ไฟล์สไตล์ · แบบตามโปรแกรมใช้ค่าในไฟล์สไตล์ */
function paint(t: Theme): CSSProperties {
  if (t.id === "app" || !t.files) return {};
  const f = t.files;
  return {
    "--cd-bg": t.c.bg,
    "--cd-ink": t.c.ink,
    "--cd-no": t.c.dim,
    "--cd-c": t.c.dim,
    "--cd-s": f.ts,
    "--cd-n": t.c.num,
    "--cd-k": f.css,
    "--cd-t": f.tsx,
    "--cd-f": f.script,
    "--cd-hit": t.c.cur,
  } as CSSProperties;
}

/** รูปตัวอย่างของธีมในช่องเลือก โค้ดห้าบรรทัดย่อ ๆ ด้วยสีจริงของธีมนั้น */
const SAMPLE: [Ink, number, number][][] = [
  [["c", 4, 26]],
  [
    ["k", 4, 9],
    ["f", 15, 13],
    ["", 30, 8],
  ],
  [
    ["k", 9, 7],
    ["t", 18, 11],
    ["n", 31, 7],
  ],
  [
    ["f", 9, 12],
    ["s", 23, 20],
  ],
  [["", 4, 5]],
];
const CodeThumb = ({ t }: { t: Theme }) => (
  <svg className="theme-thumb fc-thumb" width="54" height="34" viewBox="0 0 54 34" style={paint(t)} data-thumb={t.id}>
    <rect width="54" height="34" rx="4" style={{ fill: "var(--cd-bg)" }} />
    {SAMPLE.flatMap((row, i) =>
      row.map(([k, x, w]) => (
        <rect
          key={`${i}-${x}`}
          x={x}
          y={4 + i * 6}
          width={w}
          height="3"
          rx="1"
          style={{ fill: k ? `var(--cd-${k})` : "var(--cd-ink)" }}
        />
      )),
    )}
  </svg>
);

const MAP_MIN = 44,
  MAP_MAX = 420;
const mapFit = (v: number) => Math.round(Math.min(MAP_MAX, Math.max(MAP_MIN, v)));

/** ขอบซ้ายของแผนที่ย่อ ลากปรับความกว้าง กดสองครั้งคืนค่าเดิม ใช้ลูกศรซ้ายขวาก็ได้ */
function MapEdge({ width, onWidth }: { width: number; onWidth: (w: number) => void }) {
  const from = useRef<{ x: number; w: number } | null>(null);
  return (
    <div
      className="fc-mapedge"
      role="separator"
      aria-orientation="vertical"
      aria-label="ความกว้างของแผนที่ย่อ"
      aria-valuenow={width}
      aria-valuemin={MAP_MIN}
      aria-valuemax={MAP_MAX}
      tabIndex={0}
      title="ลากเพื่อปรับความกว้าง"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.button) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, w: width };
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        if (from.current) onWidth(mapFit(from.current.w + from.current.x - e.clientX));
      }}
      onPointerUp={() => {
        from.current = null;
      }}
      onPointerCancel={() => {
        from.current = null;
      }}
      onDoubleClick={() => onWidth(LOOK.mapW)}
      onKeyDown={(e) => {
        const d = { ArrowLeft: 12, ArrowRight: -12 }[e.key];
        if (d) onWidth(mapFit(width + d));
      }}
      data-fc-mapedge
    />
  );
}

/** บรรทัดความเห็นที่ติดกันบนหัวไฟล์ ข้ามบรรทัดคำสั่งเครื่องอย่าง #! กับ "use strict" */
function headLines(lines: Bit[][]): Bit[][] {
  const said = (b: Bit[]) =>
    b
      .map(([, s]) => s)
      .join("")
      .trim();
  let i = 0;
  while (i < lines.length && (!said(lines[i]) || /^(#!|"use strict")/.test(said(lines[i])))) i++;
  const from = i;
  while (i < lines.length && lines[i].length > 0 && lines[i].every(([k, s]) => k === "c" || !s.trim())) i++;
  return lines.slice(from, i);
}

const NOTE_INK = paint(CODE_THEMES.find((v) => v.id === "solarized") ?? CODE_THEMES[0]);
/** บันทึกในหัวไฟล์ หน้าตาแบบโค้ดจริง พื้นเหลืองคงที่ ไม่เปลี่ยนตามธีมช่องโค้ด · ความเห็นไม่ได้อยู่บนสุด ใช้ข้อความที่ตัวนับเก็บมาแทน */
export function CodeNotes({ c }: { c: Card }) {
  const got = useCode(c);
  const lines = useMemo((): Bit[][] => {
    const head = got?.text ? headLines(inkLines(got.text, extOf(c))) : [];
    return head.length ? head : c.notes.map((s): Bit[] => [["c", s]]);
  }, [got, c]);
  return (
    <pre className="fc-headnote" style={NOTE_INK} data-fc-headnote>
      {lines.map((bits, i) => (
        <code key={i}>
          <Bits bits={bits} q="" />
        </code>
      ))}
    </pre>
  );
}

/** แผนที่ย่อของทั้งไฟล์ กดแล้วไปตรงนั้น */
function MiniMap(p: {
  lines: Bit[][];
  box: React.RefObject<HTMLDivElement | null>;
  dress: string;
  width: number;
  onWidth: (w: number) => void;
}) {
  const { lines, box, width, onWidth } = p,
    dress = `${p.dress} ${width}`;
  /** กว้างขึ้นเท่าไหร่ ตัวหนังสือย่อใหญ่ขึ้นเท่านั้น ไฟล์ยาวยังต้องเห็นครบในช่อง */
  const zoom = width / LOOK.mapW,
    tall = 3 * zoom,
    wide = 0.7 * zoom;
  const cv = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ top: 0, h: 1 });
  useEffect(() => {
    const el = cv.current,
      g = el?.getContext("2d");
    if (!el || !g) return;
    const w = el.clientWidth,
      h = el.clientHeight,
      dpr = devicePixelRatio;
    el.width = w * dpr;
    el.height = h * dpr;
    g.scale(dpr, dpr);
    const css = getComputedStyle(el),
      ink = (k: Ink) => css.getPropertyValue(k ? `--cd-${k}` : "--cd-ink");
    const inks = Object.fromEntries((["c", "s", "n", "k", "t", "f", ""] as Ink[]).map((k) => [k, ink(k)]));
    const step = Math.min(tall, h / lines.length);
    g.globalAlpha = 0.75;
    lines.forEach((bits, i) => {
      let x = 4;
      for (const [k, s] of bits) {
        const gap = s.length - s.trimStart().length,
          len = s.trim().length;
        if (len) {
          g.fillStyle = inks[k];
          g.fillRect(x + gap * wide, i * step, Math.min(len * wide, w), Math.max(0.6, step * 0.6));
        }
        x += s.length * wide;
        if (x > w) break;
      }
    });
  }, [lines, dress, tall, wide]);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const see = () => setView({ top: el.scrollTop / el.scrollHeight, h: el.clientHeight / el.scrollHeight });
    see();
    el.addEventListener("scroll", see, { passive: true });
    return () => el.removeEventListener("scroll", see);
  }, [box, lines, dress]);
  /** จุดที่จับอยู่ห่างจากขอบบนของกรอบที่ดูเท่าไหร่ คิดเป็นสัดส่วนของทั้งไฟล์ · null คือไม่ได้จับ */
  const grab = useRef<number | null>(null);
  const spot = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (e.clientY - r.top) / Math.min(r.height, lines.length * tall);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    if (grab.current != null) el?.scrollTo({ top: (spot(e) - grab.current) * el.scrollHeight });
  };
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = spot(e),
      inside = at >= view.top && at <= view.top + view.h;
    // จับในกรอบ ลากต่อจากตรงนั้น · กดนอกกรอบ ไปตรงนั้นก่อนแล้วลากต่อได้
    grab.current = inside ? at - view.top : view.h / 2;
    move(e);
  };
  const up = () => {
    grab.current = null;
  };
  const used = `min(100%, ${lines.length * tall}px)`;
  return (
    <div
      className="fc-map"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      // แผนที่ไม่ได้อยู่ในกล่องที่เลื่อน ล้อเมาส์จึงต้องส่งไปให้โค้ดเอง
      onWheel={(e) => box.current?.scrollBy({ top: e.deltaY })}
      title="กดหรือลากเพื่อเลื่อนโค้ด"
      style={{ width }}
      data-fc-map
    >
      <MapEdge width={width} onWidth={onWidth} />
      <canvas ref={cv} />
      <div className="fc-mapused" style={{ height: used }}>
        <i style={{ top: `${view.top * 100}%`, height: `${view.h * 100}%` }} />
      </div>
      {width !== LOOK.mapW && (
        <button
          type="button"
          className="fc-mapreset"
          title="คืนความกว้างเดิม"
          aria-label="คืนความกว้างเดิมของแผนที่ย่อ"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => onWidth(LOOK.mapW)}
          data-fc-mapreset
        >
          <ic.reset size={12} />
        </button>
      )}
    </div>
  );
}

type ToolProps = {
  /** ชื่อสั้นข้างไอคอน ขึ้นเมื่อช่องกว้างพอ */ name?: ReactNode;
  on?: boolean;
  off?: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
  id: string;
};
const Tool = ({ name, on, off, label, onClick, children, id }: ToolProps) => (
  <button
    type="button"
    className={"icon-btn fc-tool" + (on ? " on" : "")}
    aria-pressed={on}
    aria-label={label}
    title={label}
    disabled={off}
    onClick={onClick}
    data-fc-tool={id}
  >
    {children}
    {name && <span className="fc-toolname">{name}</span>}
  </button>
);

/** ตัดแถวให้เหลือเท่าที่พิมพ์ไปแล้ว at ตัวอักษร สีของคำไม่เปลี่ยนระหว่างพิมพ์ */
function typedTo(rows: [number, Bit[]][], at: number): [number, Bit[]][] {
  const out: [number, Bit[]][] = [];
  let left = at;
  for (const [no, bits] of rows) {
    if (left < 0) break;
    const part: Bit[] = [];
    for (const [k, s] of bits) {
      if (left > 0) part.push([k, s.slice(0, left)]);
      left -= s.length;
    }
    out.push([no, part]);
    left -= 1;
  }
  return out;
}

/** เหลือเฉพาะโค้ดหรือเฉพาะความเห็น นับแบบเดียวกับแถบข้างในมีอะไร
    บรรทัดที่มีโค้ดแล้วมีความเห็นต่อท้ายเป็นโค้ด บรรทัดว่างไม่ขึ้นทั้งสองแบบ */
function pick(lines: Bit[][], only: Only): Row[] {
  return lines.flatMap((bits, i): Row[] => {
    if (!only) return [{ no: i, last: i, bits }];
    const code = bits.filter(([k]) => k !== "c"),
      isCodeLine = code.some(([, s]) => s.trim());
    if (only === "code") return isCodeLine ? [{ no: i, last: i, bits: code }] : [];
    return !isCodeLine && said(bits).trim() ? [{ no: i, last: i, bits }] : [];
  });
}

type Props = {
  c: Card;
  all: Cards;
  go: (i: number) => void;
  full: boolean;
  onFull: () => void;
  only: Only;
  onOnly: (k: Only) => void;
  /** ที่วางช่องค้นกับธีม ไม่ส่งมาคืออยู่ในแถวปุ่ม */ slot?: HTMLElement | null;
};
/** พิมพ์กี่ตัวอักษรต่อจังหวะ ไฟล์ยาวเร็วขึ้นเอง จบในราวครึ่งนาที */
const TICK = 30;
const typeRate = (len: number) => Math.max(4, Math.round(len / (30_000 / TICK)));

export default function CodeView({ c, all, go, full, onFull, only, onOnly, slot }: Props) {
  const got = useCode(c);
  const [look, setLook] = useState(load);
  const save = (x: Partial<Look>) => {
    const next = { ...look, ...x };
    setLook(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  const [typed, setTyped] = useState("");
  const [step, setStep] = useState({ p: "", n: 0 });
  const n = step.p === c.p ? step.n : 0,
    setN = (to: number) => setStep({ p: c.p, n: to });
  const [copied, setCopied] = useState(false);
  /** เล่นพิมพ์โค้ดไปถึงตัวที่เท่าไหร่ −1 คือไม่ได้เล่น */
  const [play, setPlay] = useState({ p: "", at: -1, run: false });
  const box = useRef<HTMLDivElement>(null);
  const text = got?.text ?? "",
    ready = !!text,
    playing = play.p === c.p && play.at >= 0;
  /** พับทุกก้อนนอกสุด จำไว้ตอนไปไฟล์อื่น · flips คือก้อนที่กดสลับเองในไฟล์นี้ */
  const [short, setShort] = useState(false),
    [flips, setFlips] = useState<{ p: string; has: Set<number> }>({ p: "", has: new Set() });
  const all0 = useMemo(() => (text ? inkLines(text, extOf(c)) : []), [text, c]);
  /** กรองก่อนแล้วค่อยบีบ ก้อนที่เคยมีความเห็นหรือบรรทัดว่างคั่นจึงรวมกันได้ */
  const rows0 = useMemo((): Row[] => {
    const rows = pick(all0, only);
    if (!look.pack) return rows;
    return compact(
      rows.map((x) => x.bits),
      extOf(c),
    ).map((x) => ({ ...x, no: rows[x.no].no, last: rows[x.last].last }));
  }, [all0, only, look.pack, c]);
  /** หาก้อนจากแถวที่เห็น แล้วแปลงกลับเป็นเลขบรรทัดของไฟล์จริง */
  const folds = useMemo(
    (): Folds =>
      new Map([...foldsOf(rows0.map((x) => said(x.bits)).join("\n"))].map(([a, b]) => [rows0[a].no, rows0[b].last])),
    [rows0],
  );
  const shut = useMemo(() => {
    const mine = flips.p === c.p ? flips.has : new Set<number>(),
      base = short ? outer(folds) : new Set<number>();
    return new Set([...folds.keys()].filter((i) => base.has(i) !== mine.has(i)));
  }, [folds, flips, short, c.p]);
  const onFold = (no: number) => {
    const has = new Set(flips.p === c.p ? flips.has : []);
    if (!has.delete(no)) has.add(no);
    setFlips({ p: c.p, has });
  };
  // ค้นหา หรือดูเฉพาะความเห็น ต้องเห็นทุกบรรทัด จึงกางไว้ก่อน เลิกแล้วกลับไปพับตามเดิม
  const folding = !typed.trim() && only !== "note";
  /** บรรทัดที่เห็นหลังบีบอัด พับ หรือกรอง */
  const view = useMemo(() => {
    const gone = new Set<number>();
    if (folding) for (const from of shut) for (let i = from + 1; i <= folds.get(from)!; i++) gone.add(i);
    return rows0.flatMap((x): [number, Bit[]][] => (gone.has(x.no) ? [] : [[x.no, x.bits]]));
  }, [rows0, folding, shut, folds]);
  /** จำนวนตัวอักษรที่ต้องพิมพ์ตอนเล่น */
  const size = useMemo(() => view.reduce((n, [, b]) => n + said(b).length + 1, 0), [view]);
  const shown = useMemo(() => (playing ? typedTo(view, play.at) : view), [view, playing, play.at]);
  const lines = useMemo(() => shown.map((x) => x[1]), [shown]);
  const seen = view.length;
  const q = typed.trim().toLowerCase();
  const hits = useMemo(() => {
    if (!q) return [];
    return shown.flatMap(([i, b]) => (said(b).toLowerCase().includes(q) ? [i] : []));
  }, [shown, q]);
  const k = hits.length ? ((n % hits.length) + hits.length) % hits.length : 0,
    hit = hits[k] ?? -1;
  useEffect(() => {
    box.current?.scrollTo({ top: 0, left: 0 });
  }, [c.p, only]);
  useEffect(() => {
    if (hit >= 0) box.current?.querySelector(`[data-line="${hit}"]`)?.scrollIntoView({ block: "center" });
  }, [hit]);
  useEffect(() => {
    if (!playing || !play.run) return;
    const t = setInterval(
      () => setPlay((x) => (x.at >= size ? { p: "", at: -1, run: false } : { ...x, at: x.at + typeRate(size) })),
      TICK,
    );
    return () => clearInterval(t);
  }, [playing, play.run, size]);
  useEffect(() => {
    if (playing && play.run) box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [playing, play.run, play.at]);
  const copy = () =>
    void copyText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  const dice = () => {
    const pool = all.cards.filter((x) => isCode(x.p) && x.i !== c.i);
    go(pool[Math.floor(Math.random() * pool.length)].i);
  };
  const theme = CODE_THEMES.find((t) => t.id === look.theme) ?? CODE_THEMES[0];
  /** ช่องค้นกับธีม แบบที่มีแถวหัวข้ออยู่ข้างบน ยกไปวางข้างปุ่มหัวข้อผ่าน slot */
  const finder = (
    <>
      <span className="fc-find">
        <SearchBox
          value={typed}
          onChange={(v) => {
            setTyped(v);
            setN(0);
          }}
          placeholder="ค้นในไฟล์นี้"
          label="ค้นในไฟล์นี้"
          width={160}
        />
        {/* จำนวนที่เจออยู่ในช่องค้น แถวปุ่มจึงไม่ขยับตอนพิมพ์ */}
        {q && <span className="small fc-where">{hits.length ? `${fmt(k + 1)}/${fmt(hits.length)}` : "ไม่เจอ"}</span>}
      </span>
      <span className="fc-hits">
        <Tool id="prev" label="ที่เจอก่อนหน้า" off={!hits.length} onClick={() => setN(n - 1)}>
          <IbBack size={15} />
        </Tool>
        <Tool id="next" label="ที่เจอถัดไป" off={!hits.length} onClick={() => setN(n + 1)}>
          <IbNext size={15} />
        </Tool>
      </span>
      <span className="fc-cut" />
      {/* ครอบแยก ดรอปดาวน์กลางกางกว้างถึงขอบของกล่องที่ปุ่มอยู่ อยู่ในแถวตรง ๆ จะยาวทั้งแถว */}
      <span className="fc-themebox">
        <Dropdown
          label="ธีมของโค้ด"
          portal
          cap={204}
          value={theme.id}
          onChange={(id) => save({ theme: id })}
          options={CODE_THEMES.map((v) => ({
            value: v.id,
            label: v.name,
            hint: v.about,
            icon: <CodeThumb t={v} />,
          }))}
        />
      </span>
    </>
  );
  return (
    <div className="fc-code">
      {slot ? createPortal(finder, slot) : <div className="fc-findrow">{finder}</div>}
      <div className="fc-codebar">
        <Tool
          id="smaller"
          name="เล็กลง"
          label="ตัวหนังสือเล็กลง"
          off={look.size <= 10}
          onClick={() => save({ size: look.size - 1 })}
        >
          <ic.smaller size={17} />
        </Tool>
        <Tool
          id="bigger"
          name="ใหญ่ขึ้น"
          label="ตัวหนังสือใหญ่ขึ้น"
          off={look.size >= 22}
          onClick={() => save({ size: look.size + 1 })}
        >
          <ic.bigger size={17} />
        </Tool>
        <span className="fc-cut" />
        <Tool
          id="wrap"
          name="ตัดบรรทัด"
          label="ตัดบรรทัดยาวให้พอดีช่อง"
          on={look.wrap}
          onClick={() => save({ wrap: !look.wrap })}
        >
          <ic.wrap />
        </Tool>
        <Tool
          id="pack"
          name="บีบอัด"
          label="บีบอัด รวมบรรทัดที่ถูกถ่างออกให้กลับมาติดกัน ไฟล์จริงไม่เปลี่ยน"
          on={look.pack}
          onClick={() => {
            save({ pack: !look.pack });
            setFlips({ p: "", has: new Set() });
          }}
        >
          <ic.pack />
        </Tool>
        <Tool
          id="fold"
          name={<Keep all={["พับ", "กาง"]}>{short ? "กาง" : "พับ"}</Keep>}
          label={short ? "กางโค้ดทุกก้อน" : "พับโค้ดให้สั้น เหลือบรรทัดแรกของแต่ละก้อน"}
          on={short}
          off={!folds.size}
          onClick={() => {
            setShort(!short);
            setFlips({ p: "", has: new Set() });
          }}
        >
          <ic.fold />
        </Tool>
        <Tool
          id="code"
          name="เฉพาะโค้ด"
          label="ดูเฉพาะโค้ด ซ่อนความเห็นกับบรรทัดว่าง"
          on={only === "code"}
          onClick={() => onOnly(only === "code" ? "" : "code")}
        >
          <ic.code />
        </Tool>
        <Tool
          id="note"
          name="เฉพาะความเห็น"
          label="ดูเฉพาะความเห็น"
          on={only === "note"}
          onClick={() => onOnly(only === "note" ? "" : "note")}
        >
          <ic.note />
        </Tool>
        <Tool id="map" name="แผนที่" label="แผนที่ย่อของไฟล์" on={look.map} onClick={() => save({ map: !look.map })}>
          <ic.map />
        </Tool>
        <span className="fc-cut" />
        <Tool
          id="play"
          name={<Keep all={["เล่น", "พัก"]}>{playing && play.run ? "พัก" : "เล่น"}</Keep>}
          label={playing && play.run ? "พักการพิมพ์" : "เล่นพิมพ์โค้ดตั้งแต่บรรทัดแรก"}
          on={playing}
          off={!ready}
          onClick={() => setPlay(playing ? { ...play, run: !play.run } : { p: c.p, at: 0, run: true })}
        >
          {playing && play.run ? <ic.pause /> : <ic.play />}
        </Tool>
        {/* อยู่ในแถวตลอด กดได้ตอนกำลังเล่นหรือพัก ปุ่มข้าง ๆ จึงไม่ขยับ */}
        <Tool
          id="stop"
          name="หยุด"
          label="หยุดเล่น กลับมาเห็นทุกบรรทัด"
          off={!playing}
          onClick={() => {
            setPlay({ p: "", at: -1, run: false });
            box.current?.scrollTo({ top: 0 });
          }}
        >
          <ic.stop size={13} />
        </Tool>
        <Tool id="dice" name="สุ่มไฟล์" label="สุ่มไฟล์โค้ดมาอ่าน" onClick={dice}>
          <ic.dice />
        </Tool>
        <Why of="tools" />
        <span className="fc-gap" />
        {ready && (
          <span className="fc-packed" data-fc-packed>
            {seen < all0.length && <>{fmt(all0.length)} → </>}
            <b>{fmt(seen)} บรรทัด</b>
            {seen < all0.length ? ` ลด ${Math.round((1 - seen / all0.length) * 100)}%` : look.pack && " ไม่มีอะไรให้บีบ"}
          </span>
        )}
        <button
          type="button"
          className="btn btn-ghost fc-end"
          disabled={!ready}
          onClick={copy}
          title={copied ? "คัดลอกแล้ว" : "คัดลอกโค้ดทั้งไฟล์"}
          aria-label="คัดลอกโค้ดทั้งไฟล์"
          data-fc-copy
        >
          {copied ? <IbTick size={15} /> : <IcCopy size={15} />}
          <span className="fc-btnname">คัดลอก</span>
        </button>
        <button
          type="button"
          className="btn btn-ghost fc-end"
          onClick={onFull}
          title={full ? "ย่อกลับ" : "ขยายเต็มหน้าต่าง"}
          aria-label={full ? "ย่อกลับ" : "ขยายเต็มหน้าต่าง"}
          data-fc-full
        >
          <IcExpand size={14} />
          <span className="fc-btnname">
            <Keep all={["ขยาย", "ย่อกลับ"]}>{full ? "ย่อกลับ" : "ขยาย"}</Keep>
          </span>
        </button>
      </div>
      <div
        className={"fc-codebox" + (look.wrap ? " wrap" : "")}
        style={{ ...paint(theme), "--cd-size": `${look.size}px` } as CSSProperties}
      >
        <div className="fc-codescroll" ref={box} data-fc-code={ready ? c.p : ""} tabIndex={0}>
          {notCode(c, got) ??
            (!got ? (
              <Wait n={18} />
            ) : only && !shown.length && !playing ? (
              <p className="fc-none">ไฟล์นี้ไม่มี{only === "note" ? "ความเห็น" : "โค้ด"}</p>
            ) : (
              <Lines lines={shown} q={q} hit={hit} fold={folding ? { folds, shut, onFold } : null} />
            ))}
        </div>
        {look.map && ready && (
          <MiniMap
            lines={lines}
            box={box}
            dress={`${theme.id}${look.size}${look.wrap}${full}`}
            width={mapFit(look.mapW)}
            onWidth={(mapW) => save({ mapW })}
          />
        )}
      </div>
    </div>
  );
}
