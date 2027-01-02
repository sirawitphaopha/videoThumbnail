/* หน้าใส่โปสเตอร์ ส่วนประกอบ · ตัดกลางรูป ปุ่ม ชื่อแทร็ก การ์ดเสร็จ ช่องติ๊ก ปุ่มเลือก รูปในโฟลเดอร์ของหนัง
   แยกจาก PosterPage.tsx ตอนแบ่งไฟล์ทั้งโปรเจกต์ (BUGS ข้อ 153 · แผนแบ่งไฟล์ขั้น 7.3) ย้ายมาทั้งก้อน เนื้อโค้ดไม่เปลี่ยน */
import { Swap } from "../../components/icons";
import { Check as LuCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Dialog from "../../components/Dialog";
import { CardIcon, Keep } from "../../components/ui";
import {
  pickFile,
  posterApi,
  thumbUrl,
  type ApplyResult,
  type FolderImage,
  type PosterInfo,
  type StreamInfo,
} from "../../lib/api/index";
import { kb } from "../../lib/popup";
import { IcPoster, IcShelf } from "../../components/icons";
import ThaiInput from "../../components/ThaiInput";

export const extOf = (p: string) => (p.match(/\.([^.\\/]+)$/)?.[1] ?? "").toLowerCase();
export const baseName = (p: string) => p.split(/[\\/]/).pop() ?? p;
export const BUSY = "รอให้งานที่ทำอยู่เสร็จก่อน";

/** กรอบ 2 : 3 ใหญ่สุดกลางรูป หลังหมุน (เหมือน default_crop ใน poster_image.rs) · หมุน 90 270 ด้านกว้างยาวสลับกัน */
export function centerCrop(p: PosterInfo, rotate: number): [number, number, number, number] {
  if (rotate % 180 === 0) return p.crop;
  const ratio = p.height / p.width,
    target = 2 / 3;
  if (ratio > target) {
    const cw = target / ratio;
    return [(1 - cw) / 2, 0, cw, 1];
  }
  const ch = ratio / target;
  return [0, (1 - ch) / 2, 1, ch];
}
/** ปุ่มเล็กแบบโปร่ง · off = เหตุผลที่กดไม่ได้ ปุ่มเป็นแบบกดไม่ได้ ชี้แล้วบอกเหตุผล (สกิล button-feedback) */
export function Btn(p: {
  off?: string | false;
  /** กดไม่ได้เพราะไม่เกี่ยวกับงานนี้ ไม่ใช่กำลังรอ ปุ่มจางแทนสีเหลือง */
  faint?: boolean;
  /** คำอธิบายตอนชี้ ใช้เมื่อกดได้ */
  tip?: string;
  onClick: () => void;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <button
      type="button"
      className={"btn btn-sm " + (!p.off ? "btn-ghost" : p.faint ? "btn-ghost pxc-idle" : "btn-wait")}
      style={p.style}
      aria-disabled={p.off ? true : undefined}
      title={p.off || p.tip}
      onClick={() => {
        if (!p.off) p.onClick();
      }}
    >
      {p.children}
    </button>
  );
}

export function kindWord(k: string) {
  return k === "audio" ? "เสียง" : k === "video" ? "ภาพ" : "ซับ";
}
export function trackTitle(s: StreamInfo) {
  if (s.kind === "video") return "ภาพ 1 อันใส่ใน MP4 ไม่ได้";
  const lang = s.lang ? `ภาษา${s.lang}` : "";
  return s.mp4 === "style" ? `ซับ${lang} 1 อันจะเสียสีกับฟอนต์ใน MP4` : `${kindWord(s.kind)}${lang} 1 อันใส่ใน MP4 ไม่ได้`;
}
export function fmtEta(s: number) {
  return s < 60 ? `${Math.max(1, Math.round(s))} วินาที` : `${Math.round(s / 60)} นาที`;
}

export function DoneCard({
  r,
  onShelf,
  onClose,
  onMore,
}: {
  r: ApplyResult;
  onShelf: () => void;
  onClose: () => void;
  onMore: (m: { title: string; lines: string[] }) => void;
}) {
  const c = r.counts;
  const title =
    r.mode === "cover"
      ? r.verified
        ? "เปลี่ยนโปสเตอร์เสร็จ ไฟล์ตรวจผ่าน"
        : "เปลี่ยนโปสเตอร์เสร็จ"
      : r.mode === "mp4"
        ? r.verified
          ? "ส่งออก MP4 เสร็จ ไฟล์ใหม่ตรวจผ่าน"
          : "ส่งออก MP4 เสร็จ"
        : r.verified
          ? "ห่อเป็น MKV เสร็จ ไฟล์ใหม่ตรวจผ่าน"
          : "ห่อเป็น MKV เสร็จ";
  const line2 =
    r.mode === "cover"
      ? r.verified
        ? "ปกในไฟล์ตรงกับรูปที่ทำทุกไบต์ ภาพ เสียง ซับ เท่าเดิม"
        : "ปกในไฟล์ตรงกับรูปที่ทำทุกไบต์ จำนวนแทร็กเท่าเดิม ไม่ได้อ่านตรวจทั้งไฟล์"
      : r.verified
        ? "ครบเท่าต้นทาง"
        : "ไม่ได้ตรวจเทียบต้นทาง";
  const where = r.original === "kept" && r.originalTo ? r.originalTo.replace(/[\\/][^\\/]+$/, "") : null;
  const counts = `ภาพ ${c.video} เสียง ${c.audio} ซับ ${c.subs}`;
  // ชื่อไฟล์ที่ได้อยู่ในรายละเอียด รู้ว่าไฟล์ไหนถูกแก้ (AUDIT ข้อ 6)
  const outName = r.output ? r.output.split(/[\\/]/).pop() : "";
  const lines = [
    outName ? "ไฟล์ที่ได้คือ " + outName : "",
    counts,
    line2,
    where ? "ไฟล์เดิมย้ายไปที่ " + where : "",
    r.original === "trash" ? "ไฟล์เดิมอยู่ในถังขยะของ Windows กู้คืนได้จนกว่าจะล้างถังขยะ" : "",
    ...r.notes,
  ].filter(Boolean);
  return (
    <>
      <CardIcon kind="done" />
      <div className="runtxt" title={lines.join(" ")}>
        <b>{title}</b>
        <div className="runl2">
          {counts} {line2}
        </div>
      </div>
      {lines.length > 2 && (
        <button type="button" className="btn btn-ghost btn-sm" data-run-more onClick={() => onMore({ title, lines })}>
          รายละเอียด
        </button>
      )}
      <button type="button" className="btn btn-ok btn-sm" onClick={onShelf}>
        <IcShelf size={15} />
        ไปดูบนชั้นวาง
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} data-run-close>
        ปิด
      </button>
    </>
  );
}

export function Check(p: {
  on: boolean;
  onChange: (v: boolean) => void;
  title: string;
  note: string;
  disabled?: boolean;
}) {
  return (
    <div
      className={"chk" + (p.disabled ? " off" : "")}
      aria-checked={p.on}
      aria-disabled={p.disabled || undefined}
      {...kb(() => {
        if (!p.disabled) p.onChange(!p.on);
      })}
      role="checkbox"
    >
      <span className={"box" + (p.on ? " on" : "")}>
        {p.on && (
          <Swap
            L={LuCheck}
            c={
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
                strokeWidth="4"
                aria-hidden="true"
              >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            }
          />
        )}
      </span>
      <span>
        {p.title}
        <br />
        <span className="small">{p.note}</span>
      </span>
    </div>
  );
}

export function Radio(p: { on: boolean; onChange: () => void; title: string; note: string; disabled?: boolean }) {
  return (
    <div
      className={"chk" + (p.disabled ? " off" : "")}
      aria-checked={p.on}
      aria-disabled={p.disabled || undefined}
      {...kb(() => {
        if (!p.disabled) p.onChange();
      })}
      role="radio"
    >
      <span className={"radio" + (p.on ? " on" : "")} />
      <span>
        {p.title}
        <br />
        <span className="small">{p.note}</span>
      </span>
    </div>
  );
}

/** รูปในโฟลเดอร์ของหนัง (กด เปลี่ยนรูป) · ป้ายเขียว .jpg แนบได้เลย · ป้ายเหลือง .webp→.png ชนิดเดียวกับที่หน้าครอปเลือกให้ (BUGS ข้อ 835.2) */
export function FolderImages(p: {
  open: boolean;
  movie: string | null;
  formatOf: (ext: string) => "jpg" | "png";
  onClose: () => void;
  onPick: (path: string) => void;
}) {
  const [items, setItems] = useState<FolderImage[] | null>(null);
  const [total, setTotal] = useState(0);
  const [matched, setMatched] = useState(0);
  const [query, setQuery] = useState("");
  const [more, setMore] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const live = useRef(0);
  // ทีละหน้า 40 รูป รูปที่ชื่อตรงกับเรื่องนี้ขึ้นก่อน มีช่องค้นชื่อ เลื่อนลงโหลดเพิ่ม (BUGS ข้อ 601.5.2 · เดิมตัดที่ 40 รูปแรกตามชื่อโดยไม่บอก)
  useEffect(() => {
    if (!p.open || !p.movie) return;
    const n = ++live.current;
    const t = setTimeout(
      () => {
        setItems(null);
        setErr(null);
        posterApi
          .folderImages(p.movie!, 0, query)
          .then((r) => {
            if (n === live.current) {
              setItems(r.items);
              setTotal(r.total);
              setMatched(r.matched);
            }
          })
          .catch((e) => {
            if (n === live.current) setErr(String(e));
          });
      },
      query ? 250 : 0,
    );
    return () => clearTimeout(t);
  }, [p.open, p.movie, query]);
  // ปิดหน้าต่างแล้วล้างคำค้นในรอบวาดเดียวกัน
  const [openWas, setOpenWas] = useState(p.open);
  if (p.open !== openWas) {
    setOpenWas(p.open);
    if (!p.open) setQuery("");
  }
  const list = useMemo(() => items ?? [], [items]);
  const loadMore = () => {
    if (!p.movie || more || !items || items.length >= total) return;
    const n = live.current;
    setMore(true);
    posterApi
      .folderImages(p.movie, items.length, query)
      .then((r) => {
        if (n === live.current) setItems((old) => [...(old ?? []), ...r.items]);
      })
      .catch((e) => {
        if (n === live.current) setErr(String(e));
      })
      .finally(() => setMore(false));
  };
  return (
    <Dialog
      open={p.open}
      onClose={p.onClose}
      kind="menu"
      width={520}
      title="เลือกรูปโปสเตอร์"
      actions={
        <>
          <button type="button" className="btn btn-ghost btn-sm" onClick={p.onClose}>
            ปิด
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (picking ? "btn-wait" : "btn-main")}
            aria-disabled={picking || undefined}
            onClick={async () => {
              if (picking) return;
              setPicking(true);
              try {
                const f = await pickFile("image");
                if (f) p.onPick(f);
              } finally {
                setPicking(false);
              }
            }}
          >
            {picking ? <span className="spinner" aria-hidden="true" /> : <IcPoster size={15} />}
            <Keep all={["กำลังเปิดหน้าต่างเลือกไฟล์…", "เลือกรูปจากเครื่อง"]}>
              {picking ? "กำลังเปิดหน้าต่างเลือกไฟล์…" : "เลือกรูปจากเครื่อง"}
            </Keep>
          </button>
        </>
      }
    >
      <div className="small">
        {p.movie ? (
          <>กดรูปที่ต้องการใช้เป็นโปสเตอร์ รูปพวกนี้อยู่ในโฟลเดอร์เดียวกับไฟล์หนัง รูปที่ชื่อตรงกับเรื่องนี้ขึ้นก่อน</>
        ) : (
          "ยังไม่ได้ใส่ไฟล์หนัง เลือกรูปจากเครื่องแทน"
        )}
      </div>
      {p.movie ? (
        <ThaiInput
          value={query}
          onChange={setQuery}
          label="ค้นชื่อรูป"
          placeholder="ค้นชื่อรูป"
          inputProps={{ "data-folder-search": "" }}
        />
      ) : null}
      {p.movie && items !== null && !err ? (
        <div className="small" data-folder-count>
          แสดง {list.length.toLocaleString()} จาก {total.toLocaleString()} รูป
          {matched > 0 ? ` ตรงกับเรื่องนี้ ${matched.toLocaleString()} รูป` : ""}
        </div>
      ) : null}
      <div
        data-folder-images
        style={{ maxHeight: 360, overflowY: "auto" }}
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 80) loadMore();
        }}
      >
        {!p.movie ? null : err ? (
          <div className="hint e">{err}</div>
        ) : items === null ? (
          <div className="small" style={{ display: "flex", alignItems: "center", gap: 8 }} data-folder-wait>
            <span className="spinner" aria-hidden="true" />
            กำลังอ่านรูปในโฟลเดอร์…
          </div>
        ) : list.length === 0 ? (
          <div className="small">{query ? "ไม่มีรูปชื่อนี้ ลองคำอื่น" : "ไม่มีรูปในโฟลเดอร์นี้"}</div>
        ) : (
          list.map((f) => (
            <div key={f.path} className="imgrow" {...kb(() => p.onPick(f.path))} aria-label={"ใช้รูป " + f.name}>
              {f.thumb ? (
                <img className="imgth" src={thumbUrl(f.thumb) ?? undefined} alt="" />
              ) : (
                <span className="imgth" />
              )}
              <div style={{ minWidth: 0, wordBreak: "break-all" }}>
                {f.name}
                <div className="small">
                  {f.error ? (
                    f.error
                  ) : (
                    <span className="nw">
                      {f.width} × {f.height} px
                    </span>
                  )}
                </div>
              </div>
              <div style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>
                {f.attachable ? (
                  <>
                    <span className="extag ok">.{f.ext}</span> แนบได้เลย
                  </>
                ) : (
                  <span className="extag extcv">
                    .{f.ext}→.{p.formatOf(f.ext)}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
        {more ? (
          <div className="small" style={{ display: "flex", alignItems: "center", gap: 8 }} data-folder-more>
            <span className="spinner" aria-hidden="true" />
            กำลังโหลดรูปเพิ่ม…
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
