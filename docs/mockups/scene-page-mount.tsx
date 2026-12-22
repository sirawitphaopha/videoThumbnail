/* มอคอัปหน้าฉาก เมนูย่อยใต้หน้าดูหนัง (BUGS ข้อ 1047.2 · รายงานคุยระบบเข้ารหัสวิดีโอ ข้อ 14.13)
   วางลงในหน้าจอจริงของโปรแกรม (theme-live-app.html) ปุ่ม ไอคอน ช่องกรอก กล่อง ⓘ และสีเป็นของจริงทั้งหมด
   โหลดจาก scene-page.html ในกรอบ ค่า data-v ของกรอบบอกสถานะที่เปิดมา look zoom join mixed */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { Clock3, FileVideo, GripVertical, Merge, Plus, Scissors, ScissorsLineDashed, X } from "lucide-react";
import InfoTip from "../../src/components/InfoTip";
import ThaiInput from "../../src/components/ThaiInput";
import { Seg } from "../../src/components/ui";
import { IbFrameNext, IbFramePrev, IbLoop, IbPause, IbPlay, IbZoomIn, IbZoomOut, IcFile, IcFrames, IcGallery, IcWatch } from "../../src/components/icons";
import { CUTS, clock, DUR, FOREIGN, FPS, frameOf, frameUrl, loud, MOVIE, type Scene, SCENES, timeOf } from "./scene-page-data";

type View = { from: number; to: number };
type Drag = "a" | "b" | "head" | null;
const V = (window.frameElement as HTMLElement | null)?.dataset.v ?? new URLSearchParams(location.search).get("v") ?? "look";
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const around = (s: Scene, pad = 0.18): View => ({ from: s.a - (s.b - s.a) * pad, to: s.b + (s.b - s.a) * pad });
const label = (s: Scene) => s.name || `ฉากที่ ${clock(s.a, 0)}`;
const long = (s: Scene) => s.b - s.a;
/** ช่องกรอกในแผงขวาเตี้ยเท่าปุ่มเล็ก */
const SLIM = { height: 32, minHeight: 32, paddingBlock: 0 };

/** ระยะขีดเวลาที่อ่านง่าย ให้ป้ายห่างกันอย่างน้อย 90 จุด */
const niceStep = (span: number, w: number) => [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => (s / span) * w >= 90) ?? 1200;

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** เส้นทั้งเรื่อง · บล็อกคือฉากที่จำไว้ กรอบคือช่วงที่เส้นล่างแสดง */
function Overview(p: { scenes: Scene[]; sel: number; view: View; head: number; onPick: (s: Scene) => void; onMove: (t: number) => void }) {
  const pc = (t: number) => `${(clamp(t, 0, DUR) / DUR) * 100}%`;
  return (
    <div
      className="sp-over"
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        const r = e.currentTarget.getBoundingClientRect();
        p.onMove(((e.clientX - r.left) / r.width) * DUR);
      }}
      data-over
    >
      {p.scenes.map((s) => (
        <button key={s.id} type="button" className={`sp-block${s.id === p.sel ? " on" : ""}`} style={{ left: pc(s.a), width: `max(5px, ${((s.b - s.a) / DUR) * 100}%)` }} title={`${label(s)} ${clock(s.a)} ถึง ${clock(s.b)}`} aria-label={label(s)} onClick={() => p.onPick(s)} />
      ))}
      <span className="sp-win" style={{ left: pc(p.view.from), width: `max(8px, ${((p.view.to - p.view.from) / DUR) * 100}%)` }} />
      <span className="sp-ohead" style={{ left: pc(p.head) }} />
    </div>
  );
}

/** เส้นเวลาซูมได้ แถบภาพ คลื่นเสียง ขีดเปลี่ยนฉาก ปลายฉากลากได้ */
function Strip(p: { view: View; a: number; b: number; head: number; drag: Drag; snapped: number | null; onDrag: (d: Drag) => void; onTime: (d: Drag, t: number, free: boolean) => void }) {
  const [ref, w] = useWidth();
  const span = p.view.to - p.view.from;
  const x = (t: number) => ((t - p.view.from) / span) * w;
  const perFrame = w / (span * FPS);
  const single = perFrame >= 34;
  const cells = useMemo(() => {
    if (!w) return [];
    if (single) {
      const first = Math.floor(p.view.from * FPS);
      return Array.from({ length: Math.ceil(span * FPS) + 2 }, (_, i) => ({ t: timeOf(first + i), left: ((timeOf(first + i) - p.view.from) / span) * w, width: perFrame }));
    }
    const cw = 96;
    return Array.from({ length: Math.ceil(w / cw) }, (_, i) => ({ t: p.view.from + ((i + 0.5) * cw * span) / w, left: i * cw, width: cw }));
  }, [w, p.view.from, span, single, perFrame]);
  const wave = useMemo(() => {
    let d = "";
    for (let i = 0; i < w; i += 3) {
      const h = Math.max(1, loud(p.view.from + (i / Math.max(1, w)) * span) * 17);
      d += `M${i + 1} ${(18 - h).toFixed(1)}V${(18 + h).toFixed(1)}`;
    }
    return d;
  }, [w, p.view.from, span]);
  const cuts = CUTS.filter((c) => c > p.view.from && c < p.view.to);
  const step = single ? timeOf(2) : niceStep(span, w || 1);
  const marks: number[] = [];
  for (let t = Math.ceil(p.view.from / step) * step; t < p.view.to; t += step) marks.push(t);
  const at = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? p.view.from + ((e.clientX - r.left) / r.width) * span : 0;
  };
  const down = (d: Drag) => (e: React.PointerEvent) => {
    e.stopPropagation();
    ref.current?.setPointerCapture(e.pointerId);
    p.onDrag(d);
    p.onTime(d, at(e), e.altKey);
  };
  const xa = x(p.a);
  const xb = x(p.b);
  return (
    <div className="sp-strip" ref={ref} onPointerDown={down("head")} onPointerMove={(e) => p.drag && p.onTime(p.drag, at(e), e.altKey)} onPointerUp={() => p.onDrag(null)} data-strip>
      <div className="sp-film">
        {cells.map((c) => (
          <img key={c.left} src={frameUrl(clamp(c.t, 0, DUR))} alt="" draggable={false} style={{ left: c.left, width: c.width }} />
        ))}
      </div>
      <svg className="sp-wave" width={w} height={36} aria-hidden="true">
        <path d={wave} stroke="currentColor" strokeWidth="2" />
      </svg>
      {(!single || cuts.length > 0) && cuts.length < w / 5 && cuts.map((c) => <span key={c} className={`sp-cut${p.snapped === c ? " hit" : ""}`} style={{ left: x(c) }} />)}
      <span className="sp-dim" style={{ left: 0, width: Math.max(0, xa) }} />
      <span className="sp-dim" style={{ left: xb, right: 0 }} />
      <span className="sp-sel" style={{ left: xa, width: Math.max(2, xb - xa) }} />
      <button type="button" className={`sp-hand a${p.drag === "a" ? " on" : ""}`} style={{ left: xa }} onPointerDown={down("a")} aria-label="จุดเริ่มฉาก" title="ลากเพื่อเลื่อนจุดเริ่มฉาก" data-hand="a" />
      <button type="button" className={`sp-hand b${p.drag === "b" ? " on" : ""}`} style={{ left: xb }} onPointerDown={down("b")} aria-label="จุดจบฉาก" title="ลากเพื่อเลื่อนจุดจบฉาก" data-hand="b" />
      <span className="sp-head" style={{ left: x(p.head) }}>
        <i />
      </span>
      <div className="sp-scale">
        {marks.map((t) => {
          const l = x(t);
          return l > 30 && l < w - 30 ? (
            <span key={t} style={{ left: l }}>
              {single ? frameOf(t).toLocaleString("en-US") : clock(t, step < 1 ? 1 : 0)}
            </span>
          ) : null;
        })}
      </div>
      {p.drag && p.drag !== "head" && (
        <span className="sp-tag" style={{ left: clamp(x(p.drag === "a" ? p.a : p.b), 110, w - 110) }}>
          {p.drag === "a" ? "เฟรมแรก" : "เฟรมสุดท้าย"} {(p.drag === "a" ? frameOf(p.a) : frameOf(p.b) - 1).toLocaleString("en-US")} {p.snapped !== null ? "ตรงจุดเปลี่ยนฉาก" : ""}
        </span>
      )}
    </div>
  );
}

function Row(p: { s: Scene; on: boolean; no: number; onPick: () => void; onCheck: () => void }) {
  const { s } = p;
  return (
    <div className={`sp-row${p.on ? " on" : ""}`} data-row={s.id}>
      <button type="button" className={`sp-check${p.no ? " on" : ""}`} aria-pressed={!!p.no} aria-label={`เลือก ${label(s)} ไว้รวม`} title="เลือกไว้รวมเป็นไฟล์เดียว" onClick={p.onCheck}>
        {p.no || ""}
      </button>
      <button type="button" className="sp-pick" onClick={p.onPick}>
        <img src={frameUrl(s.a + long(s) * 0.4)} alt="" />
        <span className="sp-txt">
          <b className={s.name ? "" : "none"}>{s.name || "ยังไม่ได้ตั้งชื่อ"}</b>
          <small>
            {clock(s.a)} ถึง {clock(s.b)}
          </small>
        </span>
        <span className="sp-kind" title={s.file ? `ตัดเป็นไฟล์แล้ว ${s.file}` : "แท็กเวลาไว้ในหนัง ยังไม่มีไฟล์แยก"}>
          {s.file ? <FileVideo size={15} /> : <Clock3 size={15} />}
          <small>{clock(long(s), 0)}</small>
        </span>
      </button>
    </div>
  );
}

function Detail(p: { s: Scene; onChange: (s: Scene) => void }) {
  const { s } = p;
  const [add, setAdd] = useState("");
  const put = () => {
    if (add.trim() && !s.tags.includes(add.trim())) p.onChange({ ...s, tags: [...s.tags, add.trim()] });
    setAdd("");
  };
  return (
    <div className="sp-detail">
      <ThaiInput value={s.name} onChange={(v: string) => p.onChange({ ...s, name: v })} placeholder="ตั้งชื่อฉาก" label="ชื่อฉาก" style={SLIM} fontSize={13.5} />
      <div className="sp-tags">
        {s.tags.map((t) => (
          <span key={t} className="sp-chip">
            {t}
            <button type="button" aria-label={`เอาแท็ก ${t} ออก`} title="เอาแท็กนี้ออก" onClick={() => p.onChange({ ...s, tags: s.tags.filter((x) => x !== t) })}>
              <X size={12} />
            </button>
          </span>
        ))}
        <span className="sp-add" onKeyDown={(e) => e.key === "Enter" && put()}>
          <ThaiInput value={add} onChange={setAdd} placeholder="เพิ่มแท็ก" label="เพิ่มแท็ก" style={SLIM} fontSize={13} />
          <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={put} aria-label="เพิ่มแท็ก" title="เพิ่มแท็ก">
            <Plus size={15} />
          </button>
        </span>
      </div>
      <div className="sp-acts">
        <button type="button" className="btn btn-ghost btn-sm">
          <IcGallery size={15} />
          ทำ GIF
        </button>
        <button type="button" className="btn btn-ghost btn-sm">
          <Scissors size={15} />
          ตัดเป็นไฟล์
        </button>
        <button type="button" className="btn btn-ghost btn-sm">
          <IcFrames size={15} />
          แตกเฟรม
        </button>
      </div>
    </div>
  );
}

/** คีย์เฟรมจริงไม่ได้อยู่ทุกจุดเปลี่ยนฉาก ในมอคอัปให้สองฉากแรกตรงพอดี ฉากท้ายเริ่มเร็วขึ้น */
const early = (i: number, n: number) => (i === n - 1 ? 1.4 : 0);

function JoinPanel(p: { list: Scene[]; onOrder: (from: number, to: number) => void; onClose: () => void }) {
  const same = p.list.every((s) => s.size === p.list[0]?.size);
  const [how, setHow] = useState<"direct" | "encode">(same ? "direct" : "encode");
  const [name, setName] = useState(same ? "ดาวเหนือ รวมฉากทะเล" : "รวมฉากทะเลสองเรื่อง");
  const [from, setFrom] = useState<number | null>(null);
  const total = p.list.reduce((t, s) => t + long(s), 0);
  const odd = p.list.findIndex((s) => s.size !== p.list[0]?.size);
  const late = p.list.map((_, i) => early(i, p.list.length));
  const moved = late.findIndex((x) => x > 0);
  return (
    <div className="sp-join" data-join>
      <div className="sp-phead">
        <b>รวม {p.list.length} ฉากเป็นไฟล์เดียว</b>
        <button type="button" className="btn btn-ghost btn-sm btn-icon" onClick={p.onClose} aria-label="กลับไปรายชื่อฉาก" title="กลับไปรายชื่อฉาก">
          <X size={15} />
        </button>
      </div>
      <div className="sp-list">
        {p.list.map((s, i) => (
          <div
            key={s.id}
            className={`sp-row join${from === i ? " on" : ""}`}
            draggable
            onDragStart={() => setFrom(i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (from !== null) p.onOrder(from, i);
              setFrom(null);
            }}
            title="ลากขึ้นลงเพื่อเรียงลำดับ"
          >
            <GripVertical size={15} className="sp-grip" />
            <span className={`sp-no${i === odd ? " odd" : ""}`}>{i + 1}</span>
            <img src={frameUrl(s.a + long(s) * 0.4)} alt="" />
            <span className="sp-txt">
              <b>{label(s)}</b>
              <small>{s.other ?? MOVIE}</small>
            </span>
            <small className="sp-len">{clock(long(s), 0)}</small>
          </div>
        ))}
      </div>
      <div className="sp-form">
        <div className="sp-line">
          <span>วิธีรวม</span>
          <Seg
            small
            label="วิธีรวม"
            value={how}
            onChange={setHow}
            options={[
              { value: "direct", label: "ต่อตรง ๆ", off: same ? undefined : `ฉากที่ ${odd + 1} เป็น ${p.list[odd]?.size} ไม่เท่าฉากอื่น` },
              { value: "encode", label: "เข้ารหัสใหม่" },
            ]}
          />
          <InfoTip
            title="วิธีรวมฉาก"
            tip={{
              w: "ฉากที่เลือกจะเรียงต่อกันตามลำดับในรายการ แล้วได้ไฟล์ใหม่หนึ่งไฟล์ หนังต้นฉบับไม่ถูกแก้",
              o: [
                ["ต่อตรง ๆ", "คัดลอกภาพและเสียงเดิมมาต่อกัน จึงเร็วและคุณภาพเท่าเดิม", "ใช้เวลาไม่กี่วินาที", "จุดเริ่มฉากเลื่อนไปที่คีย์เฟรมก่อนหน้า และทุกฉากต้องเป็นภาพชนิดเดียวกัน"],
                ["เข้ารหัสใหม่", "ถอดภาพแล้วบีบใหม่ทั้งไฟล์ จึงตรงทุกเฟรมและรวมจากหนังคนละแบบได้", "เริ่มและจบตรงเฟรมที่เลือก", "ใช้เวลานานกว่า และคุณภาพลดลงตามค่าที่ตั้ง"],
              ],
            }}
          />
        </div>
        <p className={`sp-note${same ? "" : " warn"}`} data-note>
          {!same
            ? `ต่อตรง ๆ ไม่ได้ เพราะฉากที่ ${odd + 1} เป็น ${p.list[odd]?.size}`
            : how === "direct"
              ? moved >= 0
                ? `ฉากที่ ${moved + 1} จะเริ่มเร็วขึ้น ${late[moved]} วินาที`
                : "ทุกฉากเริ่มตรงเฟรมที่เลือก"
              : "ทุกฉากเริ่มและจบตรงเฟรมที่เลือก"}
        </p>
        <div className="sp-line">
          <span>ชุดค่า</span>
          <b className={how === "direct" ? "dim" : ""}>{how === "direct" ? "—" : same ? "H.265 HQ" : "H.265 HQ ย่อเป็น 1920 × 1080"}</b>
        </div>
        <div className="sp-line">
          <span>ชื่อไฟล์</span>
          <ThaiInput value={name} onChange={setName} label="ชื่อไฟล์" style={SLIM} fontSize={13.5} />
        </div>
        <button type="button" className="btn btn-main" data-go>
          <Merge size={16} />
          รวมเป็นไฟล์เดียว ยาว {clock(total, 0)}
        </button>
      </div>
    </div>
  );
}

function ScenePage() {
  const first = SCENES[1] as Scene;
  const [scenes, setScenes] = useState(V === "mixed" ? [...SCENES, FOREIGN] : SCENES);
  const [sel, setSel] = useState(first.id);
  const [head, setHead] = useState(V === "zoom" ? first.b - 1 / FPS : first.a + 49);
  const [view, setView] = useState<View>(V === "zoom" ? { from: first.b - 13.4 / FPS, to: first.b + 6.6 / FPS } : around(first));
  const [drag, setDrag] = useState<Drag>(V === "zoom" ? "b" : null);
  const [snapped, setSnapped] = useState<number | null>(V === "zoom" ? first.b : null);
  const [picked, setPicked] = useState<number[]>(V === "join" ? [1, 2, 5] : V === "mixed" ? [1, 2, 6] : []);
  const [joining, setJoining] = useState(V === "join" || V === "mixed");
  const [loop, setLoop] = useState(true);
  const [play, setPlay] = useState(false);
  const cur = scenes.find((s) => s.id === sel) ?? first;
  const here = scenes.filter((s) => !s.other);
  const patch = (s: Scene) => setScenes((l) => l.map((x) => (x.id === s.id ? s : x)));
  const span = view.to - view.from;

  useEffect(() => {
    if (!play) return;
    const id = setInterval(() => setHead((h) => (h + 1 / 12 >= cur.b ? (loop ? cur.a : cur.b) : h + 1 / 12)), 1000 / 12);
    return () => clearInterval(id);
  }, [play, loop, cur.a, cur.b]);

  const zoomTo = (s: number, mid = head) => {
    const v = clamp(s, 18 / FPS, DUR);
    const from = clamp(mid - v / 2, 0, DUR - v);
    setView({ from, to: from + v });
  };
  const open = (s: Scene) => {
    setSel(s.id);
    setView(around(s));
    setHead(s.a);
    setPlay(false);
  };
  const onTime = (d: Drag, raw: number, free: boolean) => {
    let t = timeOf(frameOf(clamp(raw, 0, DUR)));
    if (d === "head") return setHead(t);
    // ใกล้จุดเปลี่ยนฉากไม่เกิน 8 จุดบนจอ ดูดเข้าให้ กด Alt ค้างไว้ไม่ดูด
    const near = CUTS.find((c) => Math.abs(c - t) < (span / 1000) * 8);
    setSnapped(!free && near !== undefined ? near : null);
    if (!free && near !== undefined) t = near;
    const one = 1 / FPS;
    if (d === "a") patch({ ...cur, a: Math.min(t, cur.b - one) });
    else patch({ ...cur, b: Math.max(t, cur.a + one) });
    setHead(d === "a" ? t : t - one);
  };
  const remember = () => {
    const id = Math.max(...scenes.map((s) => s.id)) + 1;
    const s: Scene = { ...cur, id, name: "", tags: [], note: "", file: undefined };
    setScenes([...scenes, s].sort((a, b) => a.a - b.a));
    setSel(id);
  };
  // เส้นเลื่อนซูมเป็นลอการิทึม ซ้ายสุดเห็นทั้งเรื่อง ขวาสุดเห็นทีละเฟรม
  const min = 18 / FPS;
  const slide = Math.round((1 - Math.log(span / min) / Math.log(DUR / min)) * 100);
  const fromSlide = (v: number) => min * (DUR / min) ** (1 - v / 100);
  const list = picked.map((id) => scenes.find((s) => s.id === id)).filter((s): s is Scene => !!s);
  const total = list.reduce((t, s) => t + long(s), 0);
  const slot = document.querySelector("[data-ttl-slot]");

  return (
    <div className="wp sp" data-watch>
      {slot &&
        createPortal(
          <div className="wtop wtop-bar">
            <div className="fchip">
              <div className="fnote">
                <IcWatch size={22} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div className="nm">
                  {MOVIE}
                  <span className="ext">.mkv</span>
                </div>
                <div className="meta">1920 × 1080 23.976 เฟรมต่อวินาที</div>
              </div>
            </div>
            <span className="wspace" />
            <button type="button" className="btn btn-ghost btn-sm">
              <IcWatch size={15} />
              ดูหนังต่อ
            </button>
            <button type="button" className="btn btn-ghost btn-sm">
              <IcFile size={15} />
              เปิดเรื่องอื่น
            </button>
          </div>,
          slot,
        )}
      <div className="sp-top">
        <div className="sp-stage" data-stage>
          <img src={frameUrl(head)} alt="ภาพหนังที่เฟรมนี้" />
        </div>
        <aside className="sp-panel" data-panel>
          {joining ? (
            <JoinPanel
              list={list}
              onOrder={(f, t) =>
                setPicked((l) => {
                  const c = [...l];
                  c.splice(t, 0, ...c.splice(f, 1));
                  return c;
                })
              }
              onClose={() => setJoining(false)}
            />
          ) : (
            <>
              <div className="sp-phead">
                <b>ฉากในเรื่องนี้ {here.length} ฉาก</b>
                <InfoTip
                  title="ฉากในเรื่องนี้"
                  tip={{
                    w: "ฉากที่จำไว้เก็บเป็นช่วงเวลา หนังต้นฉบับไม่ถูกแก้และไม่กินที่ในไดรฟ์",
                    o: [
                      ["รูปนาฬิกา", "จำเป็นช่วงเวลาไว้ในหนังเรื่องนี้ ยังไม่มีไฟล์แยก", "", ""],
                      ["รูปไฟล์วิดีโอ", "ตัดออกมาเป็นไฟล์ของตัวเองแล้ว", "", ""],
                      ["ช่องหน้าภาพ", "กดเลือกหลายฉากแล้วรวมเป็นไฟล์เดียว ตัวเลขคือลำดับที่จะต่อกัน", "", ""],
                    ],
                  }}
                />
              </div>
              <div className="sp-list">
                {here.map((s) => (
                  <Row key={s.id} s={s} on={s.id === sel} no={picked.indexOf(s.id) + 1} onPick={() => open(s)} onCheck={() => setPicked((l) => (l.includes(s.id) ? l.filter((x) => x !== s.id) : [...l, s.id]))} />
                ))}
              </div>
              <Detail s={cur} onChange={patch} />
              <button type="button" className="btn btn-ghost sp-merge" aria-disabled={list.length < 2} onClick={() => list.length > 1 && setJoining(true)} title={list.length < 2 ? "เลือกอย่างน้อย 2 ฉากก่อน" : "เรียงลำดับและเลือกวิธีรวม"}>
                <Merge size={16} />
                {list.length > 1 ? `รวม ${list.length} ฉาก ยาว ${clock(total, 0)}` : "เลือก 2 ฉากขึ้นไปเพื่อรวมไฟล์"}
              </button>
            </>
          )}
        </aside>
      </div>
      <div className="wbar sp-bar">
        <div className="wrow">
          <div className="wgrp">
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => setHead((h) => h - 1 / FPS)} aria-label="ถอยหลังหนึ่งเฟรม" title="ถอยหลังหนึ่งเฟรม">
              <IbFramePrev />
            </button>
            <button type="button" className="btn btn-main btn-icon" onClick={() => setPlay(!play)} aria-label={play ? "หยุดชั่วคราว" : "เล่น"} title={play ? "หยุดชั่วคราว" : "เล่น"} data-play>
              {play ? <IbPause /> : <IbPlay />}
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => setHead((h) => h + 1 / FPS)} aria-label="เดินหน้าหนึ่งเฟรม" title="เดินหน้าหนึ่งเฟรม">
              <IbFrameNext />
            </button>
            <button type="button" className={`btn btn-ghost btn-icon${loop ? " on" : ""}`} aria-pressed={loop} onClick={() => setLoop(!loop)} aria-label="เล่นวนฉากนี้" title="เล่นวนฉากนี้">
              <IbLoop />
            </button>
            <span className="wtime sp-now">{clock(head)}</span>
            <span className="small wfno sp-fno">เฟรม {frameOf(head).toLocaleString("en-US")}</span>
          </div>
          <span className="wfill" />
          <div className="wgrp">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ ...cur, a: Math.min(head, cur.b - 1 / FPS) })} title="ใช้เฟรมที่เห็นเป็นจุดเริ่มฉาก (I)" data-in>
              <b className="sp-br">[</b>เริ่มฉาก
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => patch({ ...cur, b: Math.max(head, cur.a + 1 / FPS) })} title="ใช้เฟรมที่เห็นเป็นจุดจบฉาก (O)" data-out>
              จบฉาก<b className="sp-br">]</b>
            </button>
            <span className="small sp-range" data-range>
              {clock(cur.a)} ถึง {clock(cur.b)} ยาว {clock(long(cur))}
            </span>
            <button type="button" className="btn btn-main btn-sm" onClick={remember} title="จำช่วงที่เลือกเป็นฉากใหม่ ตั้งชื่อทีหลังได้" data-remember>
              <Plus size={15} />
              จำเป็นฉากใหม่
            </button>
          </div>
        </div>
        <Overview scenes={here} sel={sel} view={view} head={head} onPick={open} onMove={(t) => zoomTo(span, t)} />
        <Strip view={view} a={cur.a} b={cur.b} head={head} drag={drag} snapped={drag ? snapped : null} onDrag={setDrag} onTime={onTime} />
        <div className="wrow sp-zoom">
          <span className="small">ซูม</span>
          <button type="button" className="icon-btn" onClick={() => zoomTo(span * 1.6)} aria-label="ซูมออก" title="ซูมออก">
            <IbZoomOut size={16} />
          </button>
          <input type="range" min={0} max={100} value={slide} onChange={(e) => zoomTo(fromSlide(Number(e.target.value)))} aria-label="ซูมเส้นเวลา" data-zoom />
          <button type="button" className="icon-btn" onClick={() => zoomTo(span / 1.6)} aria-label="ซูมเข้า" title="ซูมเข้า">
            <IbZoomIn size={16} />
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setView({ from: 0, to: DUR })}>
            ทั้งเรื่อง
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setView(around(cur))}>
            ฉากนี้
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => zoomTo(20 / FPS)}>
            ทีละเฟรม
          </button>
          <span className="wfill" />
          <span className="small sp-hint">ปลายฉากดูดเข้าจุดเปลี่ยนฉากให้ กด Alt ค้างไว้ถ้าไม่ต้องการ</span>
        </div>
      </div>
    </div>
  );
}

const CSS = `
[data-watch].sp { gap: 0; padding: 12px 18px 6px; }
.side { --navp: 2.2px !important; }
.sp-top { display: flex; flex: 1; min-height: 0; }
.sp-stage { flex: 1; min-width: 0; background: #0b0b0d; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.sp-stage img { width: 100%; height: 100%; object-fit: contain; display: block; }
.sp-panel { width: 316px; flex: none; display: flex; flex-direction: column; min-height: 0; border-left: 1px solid var(--line); background: var(--win); overflow: hidden; }
.sp-phead { display: flex; align-items: center; justify-content: space-between; gap: 6px; height: 38px; padding: 0 10px 0 12px; border-bottom: 1px solid var(--line); flex: none; }
.sp-phead b { font-size: 14px; font-weight: 600; }
.sp-list { flex: 1; min-height: 0; overflow: auto; padding: 5px; }
.sp-row { display: flex; align-items: center; gap: 7px; border-radius: 8px; padding: 0 6px 0 5px; }
.sp-row:hover { background: var(--win2); }
.sp-row.on, .sp-row.on:hover { background: var(--accent-soft); }
.sp-check { width: 20px; height: 20px; flex: none; border: 1.5px solid color-mix(in srgb, var(--accent) 45%, var(--win)); border-radius: 6px; background: var(--win); color: #fff; font: 600 12px/1 var(--font); cursor: pointer; padding: 0; }
.sp-check:hover { border-color: var(--accent); background: var(--accent-soft); }
.sp-check.on { background: var(--accent); border-color: var(--accent); }
.sp-pick { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center; gap: 9px; flex: 1; min-width: 0; padding: 5px 0; }
.sp-pick:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; border-radius: 6px; }
.sp-row img { width: 64px; height: 36px; object-fit: cover; flex: none; display: block; }
.sp-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.sp-txt b { font-size: 13.5px; font-weight: 600; line-height: 20px; white-space: nowrap; }
.sp-txt b.none { font-weight: 400; color: var(--txt3); }
.sp-txt small, .sp-kind small, .sp-len { font-size: 12px; line-height: 17px; color: var(--txt3); font-variant-numeric: tabular-nums; white-space: nowrap; }
.sp-kind { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; color: var(--accent-ink); flex: none; }
.sp-detail { border-top: 1px solid var(--line); padding: 9px 10px 8px; display: flex; flex-direction: column; gap: 8px; flex: none; }
.sp-tags { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.sp-chip { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 5px 0 10px; border-radius: 13px; background: var(--accent-soft); color: var(--accent-ink); font-size: 12.5px; }
.sp-chip button { all: unset; cursor: pointer; display: inline-flex; padding: 3px; border-radius: 50%; }
.sp-chip button:hover { background: var(--accent); color: #fff; }
.sp-add { display: inline-flex; align-items: center; gap: 4px; flex: 1; min-width: 110px; }
.sp-add > :first-child { flex: 1; min-width: 0; }
.sp-acts { display: flex; gap: 6px; }
.sp-acts .btn { flex: 1; padding: 0 4px; white-space: nowrap; }
.sp-merge { margin: 0 10px 10px; flex: none; }
.sp-merge[aria-disabled="true"] { opacity: .6; cursor: not-allowed; }
.sp-join { display: flex; flex-direction: column; min-height: 0; flex: 1; }
.sp-row.join { padding: 6px; cursor: grab; }
.sp-grip { color: var(--txt3); flex: none; }
.sp-no { width: 14px; text-align: center; font-size: 13px; font-weight: 600; color: var(--accent-ink); flex: none; }
.sp-no.odd { color: var(--warn-ink); background: var(--warn-soft); border-radius: 5px; }
.sp-form { border-top: 1px solid var(--line); padding: 10px; display: flex; flex-direction: column; gap: 9px; flex: none; }
.sp-line { display: flex; align-items: center; gap: 8px; min-height: 30px; font-size: 13px; }
.sp-line > span:first-child { width: 50px; flex: none; color: var(--txt2); }
.sp-line > :nth-child(2) { flex: 1; min-width: 0; }
.sp-line .seg button { flex: 1; }
.sp-line b { font-weight: 600; }
.sp-line b.dim { color: var(--txt3); font-weight: 400; }
.sp-note { margin: 0; font-size: 12.5px; line-height: 18px; padding: 6px 10px; border-radius: 8px; background: var(--info-soft); color: var(--info-ink); white-space: nowrap; }
.sp-note.warn { background: var(--warn-soft); color: var(--warn-ink); }
.sp-bar { gap: 8px !important; }
.sp-now { min-width: 72px; }
.sp-fno { min-width: 88px; }
.sp-br { font-weight: 700; margin: 0 5px; color: var(--accent); }
.sp-range { font-variant-numeric: tabular-nums; white-space: nowrap; margin: 0 6px; color: var(--txt2); }
.sp-over { position: relative; height: 18px; background: color-mix(in srgb, var(--txt3) 12%, var(--win)); cursor: pointer; }
.sp-block { position: absolute; top: 4px; height: 10px; padding: 0; border: 0; border-radius: 2px; background: color-mix(in srgb, var(--accent) 45%, var(--win)); cursor: pointer; }
.sp-block:hover, .sp-block.on { background: var(--accent); }
.sp-win { position: absolute; top: 0; bottom: 0; translate: 0 0; border: 1.5px solid var(--txt2); border-radius: 3px; pointer-events: none; }
.sp-ohead { position: absolute; top: 0; bottom: 0; width: 1.5px; background: var(--txt); pointer-events: none; }
.sp-strip { position: relative; height: 122px; cursor: pointer; touch-action: none; user-select: none; overflow: hidden; border-inline: 1px solid var(--line); }
.sp-film { position: absolute; inset: 14px 0 auto; height: 54px; overflow: hidden; background: #0b0b0d; }
.sp-film img { position: absolute; top: 0; height: 54px; object-fit: cover; border-right: 1px solid rgba(0,0,0,.55); box-sizing: border-box; pointer-events: none; }
.sp-wave { position: absolute; left: 0; top: 68px; color: color-mix(in srgb, var(--accent) 55%, var(--win)); background: var(--win2); display: block; }
.sp-cut { position: absolute; top: 62px; height: 12px; width: 1px; background: var(--txt2); pointer-events: none; }
.sp-cut.hit { top: 6px; height: 102px; width: 3px; margin-left: -1.5px; background: var(--ok-ink); box-shadow: 0 0 0 1px #fff; z-index: 3; }
.sp-dim { position: absolute; top: 14px; height: 90px; background: color-mix(in srgb, var(--win) 62%, transparent); pointer-events: none; }
.sp-sel { position: absolute; top: 14px; height: 90px; box-sizing: border-box; border: 2px solid var(--accent); pointer-events: none; }
.sp-hand { position: absolute; top: 14px; width: 12px; height: 90px; padding: 0; border: 0; background: var(--accent); cursor: ew-resize; }
.sp-hand::after { content: ""; position: absolute; left: 4px; right: 4px; top: 36px; height: 18px; border-inline: 1.5px solid #fff; }
.sp-hand.a { translate: -100% 0; border-radius: 6px 0 0 6px; }
.sp-hand.b { border-radius: 0 6px 6px 0; }
.sp-hand:hover, .sp-hand.on { background: var(--accent-d); }
.sp-head { position: absolute; top: 4px; height: 100px; width: 2px; margin-left: -1px; background: var(--txt); box-shadow: 0 0 0 1px rgba(255,255,255,.75); pointer-events: none; }
.sp-head i { position: absolute; left: -5px; top: -4px; width: 12px; height: 10px; border-radius: 3px 3px 6px 6px; background: var(--txt); }
.sp-scale { position: absolute; inset: auto 0 0; height: 16px; pointer-events: none; }
.sp-scale span { position: absolute; translate: -50% 0; font-size: 11px; line-height: 16px; color: var(--txt3); font-variant-numeric: tabular-nums; white-space: nowrap; }
.sp-tag { position: absolute; top: 72px; translate: -50% 0; padding: 2px 10px; border-radius: 6px; background: var(--txt); color: #fff; font-size: 12px; line-height: 20px; white-space: nowrap; pointer-events: none; z-index: 4; }
.sp-zoom { gap: 6px !important; }
.sp-zoom input { width: 150px; accent-color: var(--accent); }
.sp-hint { color: var(--txt3); white-space: nowrap; }
`;

/** เมนูย่อย ฉาก ใต้ ดูหนัง ใช้คลาส sub ตัวเดียวกับคู่มือ MediaInfo */
function addMenu() {
  const nav = [...document.querySelectorAll<HTMLButtonElement>(".navlist > .nav")];
  const watch = nav.find((b) => b.textContent?.includes("ดูหนัง"));
  if (!watch) return false;
  watch.click();
  setTimeout(() => watch.classList.remove("on"), 60);
  const b = document.createElement("button");
  b.type = "button";
  b.className = "nav sub on";
  watch.after(b);
  createRoot(b).render(
    <>
      <ScissorsLineDashed size={16} />
      <span className="navtxt">ฉาก</span>
      <span className="naven">Scenes</span>
    </>,
  );
  return true;
}

// หน้าโปรแกรมวาดเสร็จก่อนแล้วค่อยวางหน้าฉาก
for (let i = 0; i < 300 && !document.querySelector("main.main [data-pageslot]"); i++) await new Promise((r) => setTimeout(r, 50));
const main = document.querySelector<HTMLElement>("main.main");
if (main && addMenu()) {
  await new Promise((r) => setTimeout(r, 200));
  for (const c of [...main.children]) if (!c.querySelector("[data-ttl-slot]") && !c.matches(".titlebar")) (c as HTMLElement).style.display = "none";
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);
  const host = document.createElement("div");
  host.style.cssText = "display:flex;flex-direction:column;flex:1;min-height:0;height:100%";
  main.append(host);
  createRoot(host).render(<ScenePage />);
  document.documentElement.dataset.sceneReady = "1";
}
