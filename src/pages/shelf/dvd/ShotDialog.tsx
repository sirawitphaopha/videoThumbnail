/* หน้าต่างบันทึกชั้นสันกล่องเป็นรูป เลือกทรง ขนาด และชนิดไฟล์ เห็นตัวอย่างก่อนบันทึก (BUGS ข้อ 1399)
   ได้ทุกเรื่องที่อยู่บนชั้นตอนนี้ ตามที่กรองและเรียงไว้ หน้าตาชั้นกับสีกล่องเหมือนบนจอ */
import { Monitor, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Dialog from "../../../components/Dialog";
import Dropdown from "../../../components/Dropdown";
import ImagesViewer, { type ImagesView } from "../../../components/ImagesViewer";
import { useToast } from "../../../components/Toasts";
import { Phr, Range, Seg } from "../../../components/ui";
import { IbSave, IcClose, IcTall, IcWide } from "../../../components/icons";
import { GRAPH_IMG_DEFAULT, pickSave, type GraphImg, type Movie } from "../../../lib/api";
import { fmtSize } from "../../../lib/format";
import { canvasFamily } from "../../../lib/jaFont";
import { saveGraphImage } from "../../graph/saveImg";
import { twoNames } from "../studioSort";
import type { FilmInfo } from "./dvdFilm";
import { CASE } from "./dvdModel";
import type { ShelfBox, ShelfLook, ShelfTone } from "./dvdShelf";
import { sharpFor, SpineSheet } from "./dvdSheet";
import { shootShelf } from "./shelfShot";
import { frame, pixels, SHAPES, SIDE_MAX, SIZES, tooBig, type Shape } from "./shotSize";
import { putSpines, type SpineJob } from "./useSpines";

type Format = Extract<GraphImg["format"], "png" | "jpg" | "webp">;
/** own พิมพ์ขนาดเอง */
type Pick = { shape: Shape; side: number; own: boolean; format: Format; /** 1 ถึง 100 ใช้กับ JPG */ quality: number };
const FORMATS: { value: Format; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "jpg", label: "JPG" },
  { value: "webp", label: "WebP" },
];
/** กรอบตัวอย่าง รูปทุกทรงอยู่ในกรอบเดียว สลับทรงแล้วหน้าต่างไม่ขยับ · สูงเท่ากับ .shot-see ใน dvd-shelf.css */
const SEEN = { w: 600, h: 338 };
/** จอใหญ่ตัวอย่างใหญ่ตาม ที่เหลือไว้ให้แถวเลือกกับปุ่ม · ความสูงตรงกับ .shot-see ใน dvd-shelf.css (BUGS ข้อ 1407.1) */
function roomNow() {
  const h = Math.min(760, Math.max(SEEN.h, window.innerHeight - 480)),
    w = Math.max(SEEN.w, Math.min(window.innerWidth * 0.55, (h * SEEN.w) / SEEN.h));
  return { w: Math.round(w), h: Math.round(h) };
}
/** ตัวอย่างเต็มจอ ด้านยาวเท่านี้จุด ซูมอ่านสันได้และเปิดเร็ว */
const LOOK = 3200;
const SHAPE_ICON: Record<Shape, ReactNode> = {
  wide: <IcWide size={14} />,
  tall: <IcTall size={14} />,
  square: <Square size={13} aria-hidden />,
  screen: <Monitor size={14} aria-hidden />,
};
const KEEP = "shelfShot";
/** ที่อยู่ไฟล์ให้ตัวตรวจบันทึกโดยไม่เปิดกล่องของ Windows */
const dry = () => (window as unknown as { __shelfShotTo?: string }).__shelfShotTo;

function lastPick(): Pick {
  const d: Pick = { shape: "wide", side: 3840, own: false, format: "png", quality: GRAPH_IMG_DEFAULT.quality };
  try {
    return { ...d, ...(JSON.parse(localStorage.getItem(KEEP) ?? "{}") as Partial<Pick>) };
  } catch {
    return d;
  }
}
const num = (n: number) => n.toLocaleString("en-US");

/** สีของสันที่อ่านรูปไม่ได้ */
const BLANK = "#ddd";
/** จองช่องให้ทุกเรื่องในแผ่นนี้ แล้วได้รายการสันที่ต้องวาด */
function jobsOf(
  sheet: SpineSheet,
  list: Movie[],
  infoOf: (m: Movie) => FilmInfo,
  fileOf: (m: Movie) => string,
): SpineJob[] {
  sheet.claim(list.map((m) => m.id));
  return list.map((m) => ({ cell: sheet.cellOf(m.id), info: infoOf(m), file: fileOf(m) }));
}

export default function ShotDialog(p: {
  list: Movie[];
  labels: string[];
  sort: string;
  boxes: ShelfBox[];
  infoOf: (m: Movie) => FilmInfo;
  fileOf: (m: Movie) => string;
  look: ShelfLook;
  tone: ShelfTone;
  color: string;
  /** ความกว้างของชั้นบนจอเป็นเซนติเมตร */
  screenWide: number;
  back: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [pick, setPick] = useState(lastPick);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState(roomNow);
  useEffect(() => {
    const fit = () => setRoom(roomNow());
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const { shape, side, own, format, quality } = pick;
  const change = (next: Partial<Pick>) => {
    const v = { ...pick, ...next };
    setPick(v);
    localStorage.setItem(KEEP, JSON.stringify(v));
  };
  const { labels, look, sort, screenWide } = p;
  const f = useMemo(() => {
    const x = frame(labels, look, shape, screenWide);
    return { ...x, lay: twoNames(x.lay, sort) };
  }, [labels, look, sort, screenWide, shape]);
  const size = pixels(f, shape, side),
    why = tooBig(size);

  /* ---------- ภาพตัวอย่าง ---------- */
  // สันชุดของหน้าต่างนี้เอง วาดด้วยตัววาดใหม่ทุกครั้งที่เปลี่ยนแบบ ชุดบนจออยู่บนการ์ดจอของชั้นอย่างเดียว (BUGS ข้อ 1424.2)
  // ชุดแรกมาถึงขึ้นตัวอย่างก่อน ครบแล้ววาดอีกครั้ง ไม่ต้องรอหน้าเปล่า
  const [spines, setSpines] = useState<{ sheet: SpineSheet; full: boolean } | null>(null);
  const { list, infoOf, fileOf } = p;
  useEffect(() => {
    let live = true;
    const into = new SpineSheet(list.length, BLANK);
    void putSpines(
      into,
      jobsOf(into, list, infoOf, fileOf),
      canvasFamily(),
      () => live,
      () => setSpines((s) => (s?.sheet === into ? s : { sheet: into, full: false })),
    ).then(() => live && setSpines({ sheet: into, full: true }));
    return () => {
      live = false;
      into.dispose();
    };
  }, [list, infoOf, fileOf]);
  const seen = useRef<HTMLCanvasElement>(null);
  const [fail, setFail] = useState("");
  const { tone, color, back, boxes } = p;
  useEffect(() => {
    if (!spines) return;
    let live = true;
    const k = Math.min(room.w / f.wide, room.h / f.tall) * Math.min(2, window.devicePixelRatio || 1),
      w = Math.max(1, Math.round(f.wide * k)),
      h = Math.max(1, Math.round(f.tall * k));
    shootShelf({ frame: f, w, h, boxes, sheet: spines.sheet, look, tone, color, back }).then(
      (cv) => {
        const to = seen.current;
        if (!live || !to) return;
        [to.width, to.height] = [w, h];
        to.getContext("2d")?.drawImage(cv, 0, 0);
        setFail("");
      },
      (e: unknown) => live && setFail(String(e)),
    );
    return () => {
      live = false;
    };
  }, [f, room, boxes, spines, look, tone, color, back]);

  /* ---------- ดูตัวอย่างเต็มจอ ---------- */
  const [view, setView] = useState<ImagesView>(null),
    [looking, setLooking] = useState(false);
  const enlarge = async () => {
    if (looking || busy || !spines?.full) return;
    setLooking(true);
    try {
      const k = LOOK / Math.max(f.wide, f.tall),
        w = Math.round(f.wide * k),
        h = Math.round(f.tall * k),
        cv = await shootShelf({ frame: f, w, h, boxes, sheet: spines.sheet, look, tone, color, back }),
        file = await new Promise<Blob | null>((ok) => cv.toBlob(ok, "image/jpeg", 0.92));
      if (!file) throw new Error("ทำรูปตัวอย่างไม่ได้");
      setView({ i: 0, imgs: [{ src: URL.createObjectURL(file), label: "ตัวอย่าง", info: { name: "ตัวอย่างชั้นที่จะบันทึก" } }] });
    } catch (e) {
      toast({ kind: "bad", title: "เปิดตัวอย่างไม่ได้", detail: String(e) });
    } finally {
      setLooking(false);
    }
  };
  const shut = (v: ImagesView) => {
    if (!v && view) URL.revokeObjectURL(view.imgs[0]!.src);
    setView(v);
  };

  const save = async () => {
    if (busy || why) return;
    const day = new Date().toLocaleDateString("sv-SE"),
      name = `ชั้นหนัง ${day} ${size.w}x${size.h}.${format}`,
      to = dry() ?? (await pickSave(name, format, `รูป ${format.toUpperCase()}`));
    if (!to) return;
    setBusy(true);
    let sharpSheet: SpineSheet | null = null;
    try {
      const sharp = sharpFor((size.w / f.wide) * CASE.h, list.length),
        font = canvasFamily();
      // อ่านสันใหม่ทุกเรื่องแล้วรอจนครบ รูปที่ได้จึงไม่มีสันที่ยังโหลดไม่เสร็จ
      const into = (sharpSheet = new SpineSheet(list.length, BLANK, sharp));
      const jobs = jobsOf(into, list, infoOf, fileOf),
        again = await putSpines(into, jobs, font),
        lost = again.length ? (await putSpines(into, again, font)).length : 0;
      const cv = await shootShelf({
        frame: f,
        ...size,
        boxes,
        sheet: into,
        look,
        tone,
        color,
        back,
      });
      const got = await saveGraphImage(to, cv, null, { ...GRAPH_IMG_DEFAULT, format, quality, ask: true });
      cv.width = cv.height = 0; // รูป 8K กินแรมเกินร้อยเมกะไบต์ คืนทันที
      toast({
        kind: lost ? "warn" : "ok",
        title: `บันทึกรูปชั้นแล้ว ${num(got.width)} × ${num(got.height)} ขนาด ${fmtSize(got.size)}`,
        detail: lost ? `อ่านรูปสันไม่ได้ ${lost} เรื่อง ในรูปเป็นสันสีพื้นแทน ลองบันทึกอีกครั้ง\n${got.path}` : got.path,
      });
      p.onClose();
    } catch (e) {
      toast({ kind: "bad", title: "บันทึกรูปชั้นไม่ได้", detail: e instanceof Error ? e.message : String(e) });
      setBusy(false);
    } finally {
      sharpSheet?.dispose();
    }
  };

  return (
    <Dialog
      open
      onClose={() => !busy && p.onClose()}
      kind="work"
      width={room.w + 60}
      title="บันทึกชั้นเป็นรูป"
      actions={
        <>
          <button
            type="button"
            className={"btn " + (busy ? "btn-wait" : "btn-ghost")}
            aria-disabled={busy || undefined}
            title={busy ? "กำลังบันทึก รอให้เสร็จก่อน" : undefined}
            onClick={() => !busy && p.onClose()}
          >
            <IcClose size={13} />
            ปิด
          </button>
          <button
            type="button"
            className={"btn " + (busy || why ? "btn-wait" : "btn-main")}
            aria-disabled={busy || !!why || undefined}
            title={why || undefined}
            onClick={() => void save()}
            data-shot-save
          >
            {busy ? <span className="spinner" aria-hidden="true" /> : <IbSave size={15} />}
            {busy ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </>
      }
    >
      <div className="shot" data-shot={shape}>
        <div className="shot-see">
          <button
            type="button"
            title="กดเพื่อดูตัวอย่างเต็มจอ"
            aria-busy={looking || !spines?.full || undefined}
            onClick={() => void enlarge()}
            data-shot-look
          >
            <canvas ref={seen} role="img" aria-label="ตัวอย่างรูปที่จะได้" data-shot-see />
          </button>
        </div>
        {fail && <div className="hint e">วาดตัวอย่างไม่ได้ {fail}</div>}
        <div className="setrow">
          <div className="lbl">ทรงรูป</div>
          <Seg<Shape>
            small
            label="ทรงรูป"
            value={shape}
            onChange={(v) => change({ shape: v })}
            options={SHAPES.map((s) => ({
              value: s.id,
              label: (
                <>
                  {SHAPE_ICON[s.id]}
                  {s.label}
                </>
              ),
            }))}
          />
        </div>
        <div className="setrow">
          <div className="lbl">ขนาด</div>
          <div className="shot-size">
            <Dropdown
              label="ขนาดรูป"
              stretch
              value={own ? "own" : String(side)}
              onChange={(v) => change(v === "own" ? { own: true } : { own: false, side: Number(v) })}
              options={[
                ...SIZES.map((s) => {
                  const x = pixels(f, shape, s.px);
                  return { value: String(s.px), label: `${s.label} ${num(x.w)} × ${num(x.h)}` };
                }),
                { value: "own", label: "กำหนดเอง" },
              ]}
            />
            {own && (
              <OwnSide
                key={shape}
                side={side}
                label={shape === "screen" ? "กว้าง" : "ด้านยาว"}
                onSide={(v) => change({ side: v })}
              />
            )}
          </div>
        </div>
        <div className="setrow">
          <div className="lbl">ชนิดไฟล์</div>
          <Seg<Format> small label="ชนิดไฟล์" value={format} onChange={(v) => change({ format: v })} options={FORMATS} />
        </div>
        {format === "jpg" && (
          // PNG กับ WebP ของโปรแกรมไม่ลดคุณภาพ มีแค่ JPG ที่ปรับได้ (BUGS ข้อ 1407.2)
          <div className="setrow">
            <div className="lbl">คุณภาพ</div>
            <div className="shot-quality" data-shot-quality>
              <Range
                value={quality}
                min={1}
                max={100}
                label="คุณภาพ JPG"
                format={(v) => `${v} จาก 100`}
                onChange={(v) => change({ quality: v })}
              />
              <b>{quality}</b>
            </div>
          </div>
        )}
        <div className={"hint" + (why ? " e" : "")} data-shot-note>
          <Phr>
            {why ||
              `รูปได้ ${num(size.w)} × ${num(size.h)} จุด มีครบ ${num(p.list.length)} เรื่องที่อยู่บนชั้นตอนนี้ ตามที่กรองและเรียงไว้`}
          </Phr>
        </div>
      </div>
      <ImagesViewer view={view} onChange={shut} />
    </Dialog>
  );
}

/** ช่องพิมพ์ขนาดเอง · ใช้ค่าเมื่อออกจากช่องหรือกด Enter ระหว่างพิมพ์ตัวอย่างไม่กระพริบ */
function OwnSide(p: { side: number; label: string; onSide: (v: number) => void }) {
  const [text, setText] = useState(String(p.side));
  const done = () => {
    const v = Math.min(SIDE_MAX, Math.max(1, Math.round(Number(text)) || p.side));
    setText(String(v));
    p.onSide(v);
  };
  return (
    <label className="shot-own">
      {p.label}
      <input
        className="avnum"
        inputMode="numeric"
        data-digits
        value={text}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
        onBlur={done}
        onKeyDown={(e) => e.key === "Enter" && done()}
        data-shot-side
      />
      จุด
    </label>
  );
}
