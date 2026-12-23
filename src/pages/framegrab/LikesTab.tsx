/* แท็บเฟรมของเรื่อง เฟรมที่กดหัวใจกับเฟรมที่บันทึกแล้ว (BUGS ข้อ 170 ขั้น 6 · ROADMAP 28.20 28.20.1 28.24.7 28.24.8 28.24.9 28.28.4)
   ใช้ทั้งในหน้าเฟรมและแผงขวาของชั้นวาง · หัวใจจดแค่เลขเฟรม ไม่เก็บภาพ เปิดแท็บแล้วถอดภาพจากไฟล์หนังใหม่
   หัวใจไม่เกิน 50 ภาพ ถอดภาพเต็มทั้งรูปย่อและรูปขยาย · เกินนั้นรูปย่อเป็นภาพเล็ก ภาพขยายค่อยถอดภาพเต็ม
   ป้ายบอกว่าเป็นหัวใจหรือบันทึกแล้ว ไฟล์ที่จดไว้แต่หายบอกว่าไฟล์หาย · ปุ่มบันทึกเฟรมหัวใจที่ยังไม่บันทึกทั้งหมด */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { grabApi, nextGrabJob, thumbUrl, type Movie, type SavedOut, type VidTable } from "../../lib/api";
import { IcLike, IbSave, IbTick } from "../../components/icons";
import { clock } from "./grabCalc";

export const FULL_LIKES = 50;

export type LikeItem = { n: number; ms: number; liked: boolean; saved: SavedOut | null };

/** รวมหัวใจกับที่บันทึก เรียงตามเลขเฟรม */
export function likeItems(rec: Movie | null, saved: SavedOut[]): LikeItem[] {
  const m = new Map<number, LikeItem>();
  for (const l of rec?.likes ?? []) m.set(l.n, { n: l.n, ms: l.ms, liked: true, saved: null });
  // ภาพเคลื่อนไหวเป็นช่วง ไม่ใช่เฟรมเดียว อยู่ในคลังภาพ (BUGS ข้อ 1113)
  for (const s of saved) {
    if (s.kind) continue;
    const it = m.get(s.n);
    if (it) {
      if (!it.saved || (!it.saved.exists && s.exists)) it.saved = s;
    } else m.set(s.n, { n: s.n, ms: -1, liked: false, saved: s });
  }
  return [...m.values()].sort((a, b) => a.n - b.n);
}

/** เวลาที่สั่ง ffmpeg ไปหาเฟรม · มีตารางใช้ตาราง ไม่มีคิดจากเวลาที่จดไว้ (หนังส่วนใหญ่เฟรมแรกอยู่ที่ 0) */
const ssOf = (t: VidTable | null, it: LikeItem) =>
  t ? Math.max(0, (t.times[it.n] + t.base) / 1000 - t.start - 0.0005) : Math.max(0, it.ms / 1000 - 0.0005);
let likeRun = 0;

/* ภาพของแท็บหัวใจจำไว้นอกแท็บ ต่อหนังกับสัดส่วนภาพ (BUGS ข้อ 359.1 รายงานข้อ 346.3 ข้อ 1)
   เดิมไปแท็บตารางแล้วกลับมา แท็บถูกสร้างใหม่ ถอดภาพทุกเฟรมที่กดหัวใจใหม่ด้วย ffmpeg ภาพละหนึ่งคำสั่ง และตอนออกจากแท็บลบแคชภาพเต็มทิ้ง
   ตอนนี้ภาพที่ถอดแล้วอยู่ที่นี่ กลับมาขึ้นทันที ถอดเฉพาะเฟรมที่ยังไม่มี · ตำแหน่งเลื่อนจำไว้ด้วย
   จำได้ 4 ชุด ชุดที่เกินและไม่มีแท็บไหนเปิดอยู่ ลบแคชภาพเต็มของชุดนั้นกับคืนหน่วยความจำภาพเล็ก · เปิดโปรแกรมใหม่กวาดแคชทิ้งทั้งหมดตามเดิม (app/boot.rs) */
type LikeKeep = { run: string; img: Record<number, string>; blobs: string[]; scroll: number; users: number };
const likeKeep = new Map<string, LikeKeep>();
const LIKE_KEEP_MAX = 4;
function likeKeepOf(key: string): LikeKeep {
  let k = likeKeep.get(key);
  if (k) {
    likeKeep.delete(key);
    likeKeep.set(key, k);
    return k;
  } // ใช้ล่าสุดไว้ท้าย
  k = { run: `likes${++likeRun}`, img: {}, blobs: [], scroll: 0, users: 0 };
  likeKeep.set(key, k);
  return k;
}
function likeKeepTrim() {
  for (const [key, k] of likeKeep) {
    if (likeKeep.size <= LIKE_KEEP_MAX) break;
    if (k.users > 0) continue;
    likeKeep.delete(key);
    for (const u of k.blobs) URL.revokeObjectURL(u);
    void grabApi.clean(k.run, null).catch(() => {});
  }
}
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__likeKeep = likeKeep;

/** ที่ว่างของโฟลเดอร์แคชพอถอดภาพเต็มทุกหัวใจไหม ไม่พอใช้ภาพเล็กแทน (BUGS ข้อ 170.5 ③) */
function useRoomy(movie: string, table: VidTable | null, likes: number) {
  const [roomy, setRoomy] = useState(true);
  useEffect(() => {
    if (!table || !likes || likes > FULL_LIKES) return;
    let live = true;
    grabApi.space("cache", movie, likes, table.w, table.h, false).then(
      (space) => {
        if (live) setRoomy(space.ok);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [movie, table, likes]);
  return roomy;
}

export default function LikesTab(p: {
  movie: string;
  rec: Movie | null;
  table: VidTable | null;
  saved: SavedOut[];
  aspect: number;
  compact?: boolean;
  onOpen: (it: LikeItem, imgs: Record<number, string>, rect: DOMRect) => void;
  onMenu: (e: React.MouseEvent, it: LikeItem, imgs: Record<number, string>) => void;
  onSaveAll: (items: LikeItem[]) => void;
}) {
  const items = useMemo(() => likeItems(p.rec, p.saved), [p.rec?.likes, p.saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const likes = items.filter((x) => x.liked);
  const roomy = useRoomy(p.movie, p.table, likes.length),
    full = likes.length <= FULL_LIKES && roomy;
  const keyOf = `${p.movie}|${p.aspect.toFixed(4)}`;
  const keep = useMemo(() => likeKeepOf(keyOf), [keyOf]);
  const [img, setImg] = useState<Record<number, string>>(() => keep.img);
  // เปลี่ยนเรื่องในแท็บเดิม (แผงขวาของชั้นวางมี key ตามเรื่องอยู่แล้ว) ใช้ภาพของเรื่องนั้น
  const [shown, setShown] = useState(keyOf);
  if (shown !== keyOf) {
    setShown(keyOf);
    setImg(keep.img);
  }
  const run = useRef(keep.run);
  // oxlint-disable-next-line react/refs -- อ่านในงานถอดภาพเท่านั้น ไม่ได้ใช้ตอนวาด
  run.current = keep.run;
  // นับแท็บที่เปิดชุดนี้อยู่ ชุดที่มีคนใช้ไม่ถูกลบตอนเกิน 4 ชุด · ภาพเล็กแบบ blob คืนหน่วยความจำตอนชุดถูกลบ (ผู้ช่วยตรวจทาน ข้อ 12)
  useEffect(() => {
    // oxlint-disable-next-line react/immutability -- ตัวนับของที่จำไว้นอกแท็บ ไม่ใช่ค่าที่ใช้วาด
    keep.users++;
    return () => {
      keep.users--;
      likeKeepTrim();
    };
  }, [keep]);
  // ตำแหน่งเลื่อนของตาราง จำตอนเลื่อน คืนตอนกลับมา
  const grid = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    el.scrollTop = keep.scroll;
    const on = () => {
      keep.scroll = el.scrollTop;
    };
    el.addEventListener("scroll", on, { passive: true });
    return () => el.removeEventListener("scroll", on);
  }, [keep, items.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // ถอดภาพทีละเฟรม ทีละสองงาน · ไม่เกิน 50 หัวใจได้ภาพเต็ม PNG ในแคช เกินนั้นภาพเล็ก JPEG
  // ภาพที่ถอดเสร็จลงที่จำกลางเสมอ แม้แท็บปิดไปแล้ว · ออกจากแท็บหยุดงานที่ยังไม่เสร็จ กลับมาถอดต่อเฉพาะที่ยังไม่มี
  useEffect(() => {
    let live = true;
    const put = (n: number, u: string) => {
      keep.img = { ...keep.img, [n]: u };
      if (live) setImg(keep.img);
    };
    const todo = items.filter((x) => x.ms >= 0 || p.table).filter((x) => !keep.img[x.n]);
    let i = 0;
    const jobs: number[] = [];
    const next = async (): Promise<void> => {
      const it = todo[i++];
      if (!it || !live) return;
      try {
        if (full) {
          const job = nextGrabJob();
          jobs.push(job);
          await grabApi.full(p.movie, run.current, job, ssOf(p.table, it), it.n, 1, (m) => {
            if (m.dir && m.done) {
              const sep = m.dir.includes("/") ? "/" : "\\";
              put(it.n, thumbUrl(`${m.dir}${sep}${it.n}.png`) ?? "");
            }
          });
        } else {
          const w = 320,
            h = Math.max(2, Math.round(w / p.aspect / 2) * 2);
          const job = nextGrabJob();
          jobs.push(job);
          await grabApi.thumbs(p.movie, job, ssOf(p.table, it), 1, w, h, (b) => {
            // ชุดที่ถูกลบไปแล้วระหว่างรอ ไม่สร้างภาพที่ไม่มีใครคืนหน่วยความจำ
            if (likeKeep.get(keyOf) !== keep) return;
            const u = URL.createObjectURL(new Blob([b], { type: "image/jpeg" }));
            keep.blobs.push(u);
            put(it.n, u);
          });
        }
      } catch {
        /* ภาพนี้ถอดไม่ได้ ช่องว่างไว้ */
      }
      return next();
    };
    void Promise.all([next(), next()]);
    return () => {
      live = false;
      for (const j of jobs) {
        void grabApi.fullStop(j).catch(() => {});
        void grabApi.thumbsStop(j).catch(() => {});
      }
    };
  }, [keep, items.map((x) => x.n).join(","), full]); // eslint-disable-line react-hooks/exhaustive-deps
  const unsaved = likes.filter((x) => !x.saved?.exists);
  if (!items.length)
    return (
      <div className="glikes-empty small" data-glikes-empty>
        ยังไม่มีเฟรมที่กดหัวใจหรือบันทึกไว้ กดหัวใจได้จากภาพขยายในหน้าเฟรม หรือคลิกขวาบนภาพในหน้าดูหนัง
      </div>
    );
  return (
    <div className={"glikes" + (p.compact ? " compact" : "")} data-glikes>
      <div className="glikes-head">
        <span
          className="small"
          data-glikes-sum
          title={p.compact ? "กดภาพเพื่อดูเต็มจอ คลิกขวาเพื่อแตกเฟรมรอบภาพนั้น" : undefined}
        >
          หัวใจ {likes.length.toLocaleString("en-US")} เฟรม บันทึกแล้ว{" "}
          {items.filter((x) => x.saved?.exists).length.toLocaleString("en-US")} ภาพ
          {full
            ? ""
            : likes.length > FULL_LIKES
              ? ` ภาพย่อเป็นภาพเล็กเพราะหัวใจเกิน ${FULL_LIKES} ภาพ`
              : " ภาพย่อเป็นภาพเล็กเพราะที่ว่างของโฟลเดอร์แคชไม่พอ"}
        </span>
        {!p.compact && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => p.onSaveAll(unsaved)}
            aria-disabled={!unsaved.length}
            title={unsaved.length ? `บันทึกเฟรมที่กดหัวใจแต่ยังไม่บันทึก ${unsaved.length} ภาพ` : "เฟรมที่กดหัวใจบันทึกครบแล้ว"}
            data-glikes-saveall
          >
            <IbSave size={15} />
            บันทึกทั้งหมด
          </button>
        )}
      </div>
      <div
        className="ggrid glikes-grid"
        ref={grid}
        style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${p.compact ? 120 : 210}px, 1fr))` }}
      >
        {items.map((it) => (
          <button
            key={it.n}
            type="button"
            className="gcell"
            onClick={(e) =>
              p.onOpen(
                it,
                img,
                e.currentTarget.querySelector("img")?.getBoundingClientRect() ??
                  e.currentTarget.getBoundingClientRect(),
              )
            }
            onContextMenu={(e) => {
              e.preventDefault();
              p.onMenu(e, it, img);
            }}
            data-glike={it.n}
          >
            <span className="gimg" style={{ aspectRatio: String(p.aspect) }}>
              {img[it.n] ? <img src={img[it.n]} alt="" draggable={false} /> : <span className="gwait" />}
            </span>
            <span className="gcap">
              <b>{it.ms >= 0 ? clock(it.ms) : `เฟรม ${it.n.toLocaleString("en-US")}`}</b>
              <span>{it.ms >= 0 ? `เฟรม ${it.n.toLocaleString("en-US")}` : ""}</span>
            </span>
            {it.liked && (
              <span className="gmark like" title="กดหัวใจไว้" data-gliked>
                <IcLike size={13} fill stroke="#fff" />
              </span>
            )}
            {it.saved &&
              (it.saved.exists ? (
                <span className="gmark saved" title={`บันทึกแล้ว ${it.saved.path}`} data-gsaved>
                  <IbTick size={12} stroke="#fff" />
                </span>
              ) : (
                <span className="gmark lost" title={`ไฟล์ที่บันทึกไว้หายไปแล้ว ${it.saved.path}`} data-glost>
                  ไฟล์หาย
                </span>
              ))}
          </button>
        ))}
      </div>
    </div>
  );
}
