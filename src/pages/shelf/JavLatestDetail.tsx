/* แผงขวาของหน้าดึงล่าสุด รูปปก ชื่อเรื่อง ค่าย นักแสดงที่กดหัวใจได้ · แยกจาก JavLatest.tsx */
import { studioName } from "../../lib/studioNames";
import JavCode from "../../components/JavCode";
import { useState } from "react";
import { useSlideIn } from "../../lib/slideIn";
import { IcLike, LIKE_PINK } from "../../components/icons";
import FullView from "../../components/FullView";
import { useToast } from "../../components/Toasts";
import type { JavMeta } from "../../lib/api";
import { actressLabel, isFavActress, toggleFavActress } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";
import OnlineOffHint from "./OnlineOffHint";

function FavButton({ a }: { a: JavMeta["actresses"][number] }) {
  const { settings, update } = useSettings();
  const toast = useToast();
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];
  const name = a.name;
  const fav = isFavActress(favs, name);
  return (
    <button
      type="button"
      className={"btn btn-sm " + (fav ? "btn-main" : "btn-ghost")}
      title={fav ? "เอาออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"}
      data-jl-fav={name}
      onClick={() =>
        void update({ javFavActresses: toggleFavActress(favs, name) }).then(() =>
          toast({
            kind: "ok",
            title: fav ? `เอา ${actressLabel(a, mode)} ออกจากนักแสดงที่ชอบ` : `เพิ่ม ${actressLabel(a, mode)} เป็นนักแสดงที่ชอบ`,
          }),
        )
      }
    >
      <IcLike size={13} stroke={fav ? "#fff" : LIKE_PINK} fill={fav} />
      {actressLabel(a, mode)}
    </button>
  );
}

export default function JavLatestDetail(p: {
  code: string;
  d: JavMeta | string | undefined;
  /** รูปปกใหญ่ที่โหลดลงเครื่องแล้ว */
  cover: string | undefined;
  onSettings?: () => void;
}) {
  const { d } = p;
  const box = useSlideIn<HTMLElement>();
  const [view, setView] = useState<string | null>(null);
  return (
    <>
      <aside ref={box} className="jl-side" data-jl-detail>
        <div className="jl-code">
          <JavCode>{p.code}</JavCode>
        </div>
        {!d ? (
          <div className="small">กำลังดึงรายละเอียด…</div>
        ) : typeof d === "string" ? (
          <div>
            <OnlineOffHint err={d} onSettings={p.onSettings} />
          </div>
        ) : (
          <>
            {p.cover ? (
              <img
                className="jl-cover"
                src={p.cover}
                alt=""
                draggable={false}
                onClick={() => setView(p.cover ?? null)}
                title="กดดูรูปเต็ม"
                data-jl-cover
              />
            ) : d.coverUrl ? (
              <div className="jl-cover small jl-faint">กำลังโหลดรูปปก…</div>
            ) : null}
            <div style={{ fontWeight: 600 }}>{d.titleEn || d.titleOrig}</div>
            {d.titleEn && d.titleOrig && <div className="small jl-dim">{d.titleOrig}</div>}
            <div className="small">
              {studioName(d.studioEn || d.studio)}
              {d.label ? ` ป้าย ${d.label}` : ""}
              {d.releaseDate ? ` วางขาย ${d.releaseDate}` : ""}
            </div>
            <div className="jl-acts">
              {d.actresses.length === 0 && <span className="small jl-faint">ไม่ระบุนักแสดง</span>}
              {d.actresses.map((a) => (
                <FavButton key={a.name} a={a} />
              ))}
            </div>
            {d.tags.length > 0 && (
              <div className="small jl-dim">
                {d.tags
                  .slice(0, 12)
                  .map((t) => `#${t}`)
                  .join(" ")}
              </div>
            )}
          </>
        )}
      </aside>
      {view && <FullView src={view} onClose={() => setView(null)} />}
    </>
  );
}
