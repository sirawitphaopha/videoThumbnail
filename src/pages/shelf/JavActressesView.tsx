/* แท็บ "นักแสดงที่ชอบ" ในคลังหนังผู้ใหญ่ — รวมนักแสดงที่กดหัวใจไว้ พร้อมใส่/เปลี่ยนรูปนักแสดงและกดกรองดูหนังได้ทันที */
import { useState } from "react";
import CtxMenu from "../../components/CtxMenu";
import { IbTrash, IcLike, IcPoster, LIKE_PINK } from "../../components/icons";
import { pickFile, thumbUrl, type JavMeta, type Movie } from "../../lib/api";
import { actressLabel, getActressPhoto, toggleFavActress, withActressPhoto } from "../../lib/javMeta";
import JavActressCrop from "./JavActressCrop";
import { useSettings } from "../../lib/settings";

export default function JavActressesView(p: {
  movies: Movie[];
  javMap: Record<string, JavMeta>;
  query: string;
  size: "s" | "m" | "l";
  onlyImages: boolean;
  selActress: string | null;
  onSelActress: (name: string) => void;
  onSelectActress: (name: string) => void;
}) {
  const { settings, update } = useSettings();
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];
  const photos = settings?.javActressPhotos ?? {};
  const [ctx, setCtx] = useState<{ name: string; count: number; hasPhoto: boolean; x: number; y: number } | null>(null);
  const [cropReq, setCropReq] = useState<{ name: string; path: string } | null>(null);
  const q = p.query.trim().toLowerCase();

  const items = favs
    .filter((name) => !q || name.toLowerCase().includes(q))
    .map((name) => {
      const k = name.trim().toLowerCase();
      const matched = p.movies.filter((m) =>
        (p.javMap[m.id]?.actresses ?? []).some((a) => {
          const lbl = actressLabel(a, mode).trim().toLowerCase();
          return lbl === k || a.name.trim().toLowerCase() === k || a.romaji.trim().toLowerCase() === k || a.kanji.trim().toLowerCase() === k;
        }),
      );
      const studios = [...new Set(matched.map((m) => p.javMap[m.id]?.studio ?? "").filter(Boolean))];
      const photoPath = getActressPhoto(photos, name) ?? null;
      return { name, count: matched.length, studios, photoUrl: thumbUrl(photoPath), hasPhoto: !!photoPath };
    });

  const pickPhoto = async (name: string) => {
    const picked = await pickFile("image");
    if (!picked) return;
    setCropReq({ name, path: picked });
  };

  const clearPhoto = async (name: string) => {
    await update({ javActressPhotos: withActressPhoto(photos, name, null) });
  };

  if (favs.length === 0) {
    return (
      <div className="empty-search" data-jav-actresses-empty>
        <div style={{ fontSize: 14 }}>ยังไม่มีนักแสดงที่กดหัวใจไว้</div>
        <div className="small">กดปุ่มหัวใจข้างชื่อนักแสดงในแผงรายละเอียดขวา หรือในแท็บ “ดึงล่าสุด” เพื่อเพิ่มเข้าหน้านี้</div>
        {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="empty-search" data-jav-actresses-empty>
        <div style={{ fontSize: 14 }}>ไม่พบนักแสดงที่ตรงกับ “{p.query}”</div>
        {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
    );
  }

  return (
    <div className={"javact-grid size-" + p.size + (p.onlyImages ? " only" : "")} data-jav-actresses>
      {items.map((it) => {
        const isSel = !!p.selActress && p.selActress.trim().toLowerCase() === it.name.trim().toLowerCase();
        return (
        <div key={it.name} className={"javact-card" + (isSel ? " sel" : "")} onClick={() => p.onSelActress(it.name)} onContextMenu={(e) => { e.preventDefault(); setCtx({ name: it.name, count: it.count, hasPhoto: it.hasPhoto, x: e.clientX, y: e.clientY }); }}>
          <div className="javact-photo" title={p.onlyImages ? it.name : "กดเพื่อดูรูปและรายการหนังฝั่งขวา"}>
            {it.photoUrl ? (
              <img src={it.photoUrl} alt={it.name} loading="lazy" draggable={false} />
            ) : (
              <div className="javact-none">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6" />
                </svg>
                <span>ยังไม่มีรูป</span>
                {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
            )}
            <button
              type="button"
              className="javact-heart"
              title="นำออกจากนักแสดงที่ชอบ"
              aria-label="นำออกจากนักแสดงที่ชอบ"
              onClick={(e) => { e.stopPropagation(); void update({ javFavActresses: toggleFavActress(favs, it.name) }); }}
            >
              <IcLike size={14} fill stroke={LIKE_PINK} />
            </button>
            {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
          {!p.onlyImages && (
            <div className="javact-info" onClick={(e) => e.stopPropagation()}>
              <div className="javact-name" title={it.name}>{it.name}</div>
              <div className="small" style={{ color: "var(--txt2)" }}>
                {it.count} เรื่อง{it.studios.length > 0 ? ` · ${it.studios.slice(0, 2).join(", ")}` : ""}
                {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
              <div className="javact-acts">
                <button type="button" className="btn btn-main btn-sm" style={{ flex: 1 }} onClick={() => p.onSelActress(it.name)}>
                  ดูหนัง ({it.count})
                </button>
                <button type="button" className="btn btn-ghost btn-sm" title={it.hasPhoto ? "เปลี่ยนรูปนักแสดง" : "ใส่รูปนักแสดง"} onClick={() => void pickPhoto(it.name)}>
                  <IcPoster size={13} />{it.hasPhoto ? "เปลี่ยนรูป" : "ใส่รูป"}
                </button>
                {it.hasPhoto && (
                  <button type="button" className="btn btn-ghost btn-sm" title="ลบรูป" aria-label="ลบรูป" onClick={() => void clearPhoto(it.name)}>
                    <IbTrash size={13} />
                  </button>
                )}
                {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
              {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
          )}
          {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
      );})}
      {ctx && (
        <CtxMenu menu="jav-actress" title={ctx.name} x={ctx.x} y={ctx.y} onClose={() => setCtx(null)} groups={[[
          { id: "open", label: `ดูหนังของนักแสดงนี้ (${ctx.count})`, icon: <IcLike size={15} fill stroke={LIKE_PINK} />, run: () => p.onSelActress(ctx.name) },
          { id: "photo", label: ctx.hasPhoto ? "เปลี่ยนรูปนักแสดง…" : "ใส่รูปนักแสดง…", icon: <IcPoster size={15} />, run: () => void pickPhoto(ctx.name) },
          ...(ctx.hasPhoto ? [{ id: "clear", label: "ลบรูปนักแสดง", icon: <IbTrash size={15} />, run: () => void clearPhoto(ctx.name) }] : []),
          { id: "unfav", label: "นำออกจากนักแสดงที่ชอบ", icon: <IbTrash size={15} />, run: () => void update({ javFavActresses: toggleFavActress(favs, ctx.name) }) },
        ]]} />
      )}
      {cropReq && <JavActressCrop actressName={cropReq.name} imagePath={cropReq.path} onClose={() => setCropReq(null)} />}
    </div>
  );
}
