/* แท็บเฟรมของเรื่อง เฟรมที่กดหัวใจกับเฟรมที่บันทึกแล้ว (BUGS ข้อ 170 ขั้น 6 · ROADMAP 28.20 28.20.1 28.24.7 28.24.8 28.24.9 28.28.4)
   ใช้ทั้งในหน้าเฟรมและแผงขวาของชั้นวาง · หัวใจจดแค่เลขเฟรม ไม่เก็บภาพ เปิดแท็บแล้วถอดภาพจากไฟล์หนังใหม่
   หัวใจไม่เกิน 50 ภาพ ถอดภาพเต็มทั้งรูปย่อและรูปขยาย · เกินนั้นรูปย่อเป็นภาพเล็ก ภาพขยายค่อยถอดภาพเต็ม
   ป้ายบอกว่าเป็นหัวใจหรือบันทึกแล้ว ไฟล์ที่จดไว้แต่หายบอกว่าไฟล์หาย · ปุ่มบันทึกเฟรมหัวใจที่ยังไม่บันทึกทั้งหมด */
import { useEffect, useMemo, useRef, useState } from "react";
import { grabApi, nextGrabJob, thumbUrl, type Movie, type SavedOut, type VidTable } from "../../lib/api";
import { IcLike, IbSave, IbTick } from "../../components/icons";
import { clock } from "./grabCalc";

export const FULL_LIKES = 50;

export type LikeItem = { n: number; ms: number; liked: boolean; saved: SavedOut | null };

/** รวมหัวใจกับที่บันทึก เรียงตามเลขเฟรม */
export function likeItems(rec: Movie | null, saved: SavedOut[]): LikeItem[] {
  const m = new Map<number, LikeItem>();
  for (const l of rec?.likes ?? []) m.set(l.n, { n: l.n, ms: l.ms, liked: true, saved: null });
  for (const s of saved) { const it = m.get(s.n); if (it) { if (!it.saved || (!it.saved.exists && s.exists)) it.saved = s; } else m.set(s.n, { n: s.n, ms: -1, liked: false, saved: s }); }
  return [...m.values()].sort((a, b) => a.n - b.n);
}

/** เวลาที่สั่ง ffmpeg ไปหาเฟรม · มีตารางใช้ตาราง ไม่มีคิดจากเวลาที่จดไว้ (หนังส่วนใหญ่เฟรมแรกอยู่ที่ 0) */
const ssOf = (t: VidTable | null, it: LikeItem) => t ? Math.max(0, (t.times[it.n] + t.base) / 1000 - t.start - 0.0005) : Math.max(0, it.ms / 1000 - 0.0005);
let likeRun = 0;

export default function LikesTab(p: { movie: string; rec: Movie | null; table: VidTable | null; saved: SavedOut[]; aspect: number; compact?: boolean;
  onOpen: (it: LikeItem, imgs: Record<number, string>, rect: DOMRect) => void; onMenu: (e: React.MouseEvent, it: LikeItem, imgs: Record<number, string>) => void; onSaveAll: (items: LikeItem[]) => void }) {
  const items = useMemo(() => likeItems(p.rec, p.saved), [p.rec?.likes, p.saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const likes = items.filter((x) => x.liked);
  // ที่ว่างของโฟลเดอร์แคชไม่พอถอดภาพเต็มทุกหัวใจ ใช้ภาพเล็กแทน (BUGS ข้อ 170.5 ③)
  const [roomy, setRoomy] = useState(true);
  useEffect(() => {
    const t = p.table;
    if (!t || !likes.length || likes.length > FULL_LIKES) return;
    let live = true;
    grabApi.space("cache", p.movie, likes.length, t.w, t.h, false).then((sp) => { if (live) setRoomy(sp.ok); }, () => {});
    return () => { live = false; };
  }, [p.movie, p.table, likes.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const full = likes.length <= FULL_LIKES && roomy;
  const [img, setImg] = useState<Record<number, string>>({});
  const run = useRef(`likes${++likeRun}`);
  // ภาพเล็กแบบ blob คืนหน่วยความจำตอนปิดแท็บหรือเปลี่ยนเรื่อง (ผู้ช่วยตรวจทาน ข้อ 12)
  const blobs = useRef<string[]>([]);
  useEffect(() => () => { for (const u of blobs.current) URL.revokeObjectURL(u); blobs.current = []; }, [p.movie]);
  // ถอดภาพทีละเฟรม ทีละสองงาน · ไม่เกิน 50 หัวใจได้ภาพเต็ม PNG ในแคช เกินนั้นภาพเล็ก JPEG
  useEffect(() => {
    let live = true;
    const todo = items.filter((x) => x.ms >= 0 || p.table).map((x) => x).filter((x) => !img[x.n]);
    let i = 0;
    const jobs: number[] = [];
    const next = async (): Promise<void> => {
      const it = todo[i++];
      if (!it || !live) return;
      try {
        if (full) {
          const job = nextGrabJob(); jobs.push(job);
          await grabApi.full(p.movie, run.current, job, ssOf(p.table, it), it.n, 1, (m) => {
            if (live && m.dir && m.done) { const sep = m.dir.includes("/") ? "/" : "\\"; setImg((x) => ({ ...x, [it.n]: thumbUrl(`${m.dir}${sep}${it.n}.png`) ?? "" })); }
          });
        } else {
          const w = 320, h = Math.max(2, Math.round(w / p.aspect / 2) * 2);
          const job = nextGrabJob(); jobs.push(job);
          await grabApi.thumbs(p.movie, job, ssOf(p.table, it), 1, w, h, (b) => { if (!live) return; const u = URL.createObjectURL(new Blob([b], { type: "image/jpeg" })); blobs.current.push(u); setImg((x) => ({ ...x, [it.n]: u })); });
        }
      } catch { /* ภาพนี้ถอดไม่ได้ ช่องว่างไว้ */ }
      return next();
    };
    void Promise.all([next(), next()]);
    return () => { live = false; for (const j of jobs) { void grabApi.fullStop(j).catch(() => {}); void grabApi.thumbsStop(j).catch(() => {}); } };
  }, [p.movie, items.map((x) => x.n).join(","), full]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { void grabApi.clean(run.current, null).catch(() => {}); }, []);
  const unsaved = likes.filter((x) => !x.saved?.exists);
  if (!items.length) return <div className="glikes-empty small" data-glikes-empty>ยังไม่มีเฟรมที่กดหัวใจหรือบันทึกไว้ กดหัวใจได้จากภาพขยายในหน้าเฟรม หรือคลิกขวาบนภาพในหน้าดูหนัง</div>;
  return (
    <div className={"glikes" + (p.compact ? " compact" : "")} data-glikes>
      <div className="glikes-head">
        <span className="small" data-glikes-sum title={p.compact ? "กดภาพเพื่อดูเต็มจอ คลิกขวาเพื่อแตกเฟรมรอบภาพนั้น" : undefined}>หัวใจ {likes.length.toLocaleString("en-US")} เฟรม บันทึกแล้ว {items.filter((x) => x.saved?.exists).length.toLocaleString("en-US")} ภาพ{full ? "" : likes.length > FULL_LIKES ? ` ภาพย่อเป็นภาพเล็กเพราะหัวใจเกิน ${FULL_LIKES} ภาพ` : " ภาพย่อเป็นภาพเล็กเพราะที่ว่างของโฟลเดอร์แคชไม่พอ"}</span>
        {!p.compact && <button type="button" className="btn btn-ghost btn-sm" onClick={() => p.onSaveAll(unsaved)} aria-disabled={!unsaved.length} title={unsaved.length ? `บันทึกเฟรมที่กดหัวใจแต่ยังไม่บันทึก ${unsaved.length} ภาพ` : "เฟรมที่กดหัวใจบันทึกครบแล้ว"} data-glikes-saveall><IbSave size={15} />บันทึกทั้งหมด</button>}
      </div>
      <div className="ggrid glikes-grid" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${p.compact ? 120 : 210}px, 1fr))` }}>
        {items.map((it) => (
          <button key={it.n} type="button" className="gcell" onClick={(e) => p.onOpen(it, img, e.currentTarget.querySelector("img")?.getBoundingClientRect() ?? e.currentTarget.getBoundingClientRect())} onContextMenu={(e) => { e.preventDefault(); p.onMenu(e, it, img); }} data-glike={it.n}>
            <span className="gimg" style={{ aspectRatio: String(p.aspect) }}>{img[it.n] ? <img src={img[it.n]} alt="" draggable={false} /> : <span className="gwait" />}</span>
            <span className="gcap"><b>{it.ms >= 0 ? clock(it.ms) : `เฟรม ${it.n.toLocaleString("en-US")}`}</b><span>{it.ms >= 0 ? `เฟรม ${it.n.toLocaleString("en-US")}` : ""}</span></span>
            {it.liked && <span className="gmark like" title="กดหัวใจไว้" data-gliked><IcLike size={13} fill stroke="#fff" /></span>}
            {it.saved && (it.saved.exists ? <span className="gmark saved" title={`บันทึกแล้ว ${it.saved.path}`} data-gsaved><IbTick size={12} stroke="#fff" /></span>
              : <span className="gmark lost" title={`ไฟล์ที่บันทึกไว้หายไปแล้ว ${it.saved.path}`} data-glost>ไฟล์หาย</span>)}
          </button>
        ))}
      </div>
    </div>
  );
}
