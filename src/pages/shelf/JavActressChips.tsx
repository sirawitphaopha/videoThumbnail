/* ชิปนักแสดงในการ์ดข้อมูลหนัง กดกรอง กดหัวใจ คลิกขวาไปหน้านักแสดง (แยกจาก JavParts.tsx BUGS ข้อ 856) */
import { useState } from "react";
import ChipKanji from "./ChipKanji";
import CtxMenu from "../../components/CtxMenu";
import { IcLike, IcSearch, LIKE_PINK } from "../../components/icons";
import { aliasesOf } from "../../lib/actressAlias";
import { useActressProfiles } from "../../lib/actressProfiles";
import type { JavMeta } from "../../lib/api";
import { L } from "../../lib/ctxLabels";
import { japaneseName } from "../../lib/japaneseName";
import { actressLabel, isFavActress, toggleFavActress } from "../../lib/javMeta";
import { useSettings } from "../../lib/settings";

export default function JavActressChips(p: {
  meta: JavMeta;
  /** ชื่อที่กรองอยู่ */ active?: string;
  onFilter?: (name: string) => void;
  onOpen?: (name: string) => void;
}) {
  const { meta } = p;
  const { settings, update } = useSettings();
  const profiles = useActressProfiles();
  const mode = settings?.javNameMode ?? "romaji";
  const favs = settings?.javFavActresses ?? [];
  const [actCtx, setActCtx] = useState<{ name: string; fav: boolean; x: number; y: number } | null>(null);
  if (meta.actresses.length === 0) return null;
  return (
    <>
      <div className="javacts">
        <div className="javacts-head">นักแสดง {meta.actresses.length} คน</div>
        {meta.actresses.map((a, i) => {
          const lbl = actressLabel(a, mode);
          const fav = isFavActress(favs, lbl);
          // ชื่ออื่นจากตัวรวมชื่อ ทั้งที่เว็บบอกและที่ตั้งเอง ต่อท้ายในวงเล็บสีจาง ชี้แล้วเห็นทุกชื่อ (BUGS ข้อ 584.46 พี่กัน "เอาใส่ที่รายละเอียดหนังด้วย")
          // เทียบตัวสะกดตรง ๆ ห้ามใช้ aliasKey เพราะคืนกุญแจของทั้งกลุ่ม ชื่อเก่าได้กุญแจเดียวกับชื่อหลักแล้วโดนตัดหมด
          const alts = aliasesOf(lbl)
            .map((x) => x.name)
            .filter((x) => x.trim().toLowerCase() !== lbl.trim().toLowerCase());
          // ชื่อญี่ปุ่นต่อท้ายในวงเล็บ สีจาง (BUGS ข้อ 906) · ชื่อบนปุ่มเป็นญี่ปุ่นอยู่แล้วไม่ใส่ซ้ำ
          const kanji = japaneseName(a, profiles);
          const showKanji = !!kanji && !lbl.includes(kanji);
          return (
            <span
              key={lbl + i}
              className={"javchip act javchip-wrap" + (fav ? " fav" : "") + (p.active === lbl ? " on" : "")}
              onContextMenu={(e) => {
                e.preventDefault();
                setActCtx({ name: lbl, fav, x: e.clientX, y: e.clientY });
              }}
            >
              <button
                type="button"
                className="javchip-btn"
                aria-pressed={p.active === lbl}
                title={
                  lbl +
                  (showKanji ? ` (${kanji})` : "") +
                  "\n" +
                  (alts.length ? `ชื่ออื่น ${alts.join(", ")}\n` : "") +
                  (p.active === lbl ? "กดอีกครั้งเพื่อเลิกกรอง" : "กดเพื่อกรองเฉพาะเรื่องของนักแสดงคนนี้")
                }
                onClick={() => p.onFilter?.(lbl)}
                data-jav-chip-act
              >
                {lbl}
                {showKanji && <ChipKanji key={lbl + kanji} name={kanji} />}
                {alts.length > 0 && (
                  <span className="javchip-alias" data-jav-chip-alias>
                    ({alts[0]}
                    {alts.length > 1 ? ` +${alts.length - 1}` : ""})
                  </span>
                )}
              </button>
              <button
                type="button"
                className="javchip-heart"
                aria-label={fav ? "เลิกกดหัวใจ" : "กดหัวใจนักแสดง"}
                aria-pressed={fav}
                title={fav ? "เลิกกดหัวใจ" : "กดหัวใจนักแสดงที่ชอบ"}
                onClick={() => void update({ javFavActresses: toggleFavActress(favs, lbl) })}
              >
                <IcLike size={18} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />
              </button>
            </span>
          );
        })}
      </div>

      {actCtx && (
        <CtxMenu
          menu="jav-actress-chip"
          title={actCtx.name}
          x={actCtx.x}
          y={actCtx.y}
          onClose={() => setActCtx(null)}
          groups={[
            [
              {
                id: "open",
                label: L("actressPage"),
                icon: <IcSearch size={15} />,
                run: () => {
                  const name = actCtx.name;
                  setActCtx(null);
                  p.onOpen?.(name);
                },
              },
              {
                id: "heart",
                label: actCtx.fav ? L("actressUnfav") : L("actressFav"),
                icon: <IcLike size={15} fill={actCtx.fav} stroke={actCtx.fav ? LIKE_PINK : "currentColor"} />,
                run: () => {
                  const name = actCtx.name;
                  setActCtx(null);
                  void update({ javFavActresses: toggleFavActress(favs, name) });
                },
              },
            ],
          ]}
        />
      )}
    </>
  );
}
