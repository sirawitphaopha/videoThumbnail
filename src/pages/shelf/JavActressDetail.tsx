/* แผงขวาแสดงรายละเอียดนักแสดงที่ชอบ — รูปใหญ่ ปุ่มใส่/เปลี่ยน/ลบรูป และลิสต์หนังทั้งหมดของนักแสดงคนนั้น */
import JavCode from "../../components/JavCode";
import { Swap } from "../../components/icons";
import { User as LuUser, X as LuX } from "lucide-react";
import HoverBig from "../../components/HoverBig";
import { useState } from "react";
import { useSlideIn } from "../../lib/slideIn";
import JavActressAliases from "./JavActressAliases";
import JavActressPhotos from "./JavActressPhotos";
import { withCover } from "./ShelfGrid";
import CoverPeek from "../../components/CoverPeek";
import JavActressProfile from "./JavActressProfile";
import { IbCrop, IbPlay, IcLike, IcPoster, LIKE_PINK } from "../../components/icons";
import JavActressCrop, { resolveMovieCoverPath } from "./JavActressCrop";
import { pickFile, thumbUrl, type JavMeta, type Movie } from "../../lib/api";
import { getActressPhoto, isFavActress, toggleFavActress } from "../../lib/javMeta";
import { actressIs } from "../../lib/actressAlias";
import { useActressProfiles } from "../../lib/actressProfiles";
import { japaneseName } from "../../lib/japaneseName";
import ActressPoseBox from "./ActressPoseBox";
import ChipKanji from "./ChipKanji";
import { useSettings } from "../../lib/settings";
import { webReading } from "../../lib/webReading";

export default function JavActressDetail(p: {
  name: string;
  movies: Movie[];
  javMap: Record<string, JavMeta>;
  onClose: () => void;
  onOpenMovie: (id: string) => void;
  onPlay: (m: Movie) => void;
  /** กดป้ายค่าย กรองหน้านักแสดงด้วยค่ายนี้ (BUGS ข้อ 922) */
  onFilterStudio: (studio: string) => void;
}) {
  const { settings, update } = useSettings();
  const favs = settings?.javFavActresses ?? [];
  const photos = settings?.javActressPhotos ?? {};
  const fav = isFavActress(favs, p.name);
  const photoPath = getActressPhoto(photos, p.name) ?? null;
  const photoUrl = thumbUrl(photoPath);
  const [cropPath, setCropPath] = useState<string | null>(null);

  // เทียบทั้งกลุ่มชื่อ คนเดียวหลายชื่อได้หนังทุกชื่อ (BUGS ข้อ 395)
  const list = p.movies.filter((m) => (p.javMap[m.id]?.actresses ?? []).some((a) => actressIs(a, p.name)));
  // ชื่อญี่ปุ่นต่อท้ายชื่อ แบบเดียวกับปุ่มชื่อในแผงหนัง (BUGS ข้อ 910) · ชื่อหลักเป็นญี่ปุ่นอยู่แล้วไม่ใส่ซ้ำ
  const profiles = useActressProfiles();
  const acts = list.flatMap((m) => p.javMap[m.id]?.actresses ?? []).filter((a) => actressIs(a, p.name));
  const jp = [...acts, { name: p.name, romaji: p.name, kanji: "", aliases: [] }]
    .map((a) => japaneseName(a, profiles))
    .find(Boolean);
  const reading = webReading(p.name, profiles[p.name.trim()]);
  const kanji = jp && !p.name.includes(jp) ? jp : "";
  const studios = [...new Set(list.map((m) => p.javMap[m.id]?.studio ?? "").filter(Boolean))];

  const pickPhoto = async () => {
    const picked = await pickFile("image");
    if (picked) {
      setCropPath(picked);
      return;
    }
  };

  const cropFromFirstCover = async () => {
    for (const m of list) {
      const path = await resolveMovieCoverPath(m, p.javMap[m.id]);
      if (path) {
        setCropPath(path);
        return;
      }
    }
  };

  const box = useSlideIn<HTMLElement>();
  // ปกเต็มตอนชี้ปกเล็กในรายการหนัง (BUGS ข้อ 584.83)
  const [peek, setPeek] = useState<{ src: string; anchor: DOMRect } | null>(null);
  return (
    <aside ref={box} className="detail" data-jav-actress-detail>
      <div className="dhead">
        <span>ข้อมูลนักแสดง</span>
        <button type="button" className="dclose" onClick={p.onClose} aria-label="ปิดแผงรายละเอียด">
          <Swap
            L={LuX}
            c={
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            }
          />
        </button>
      </div>
      <div>
        {/* มีรูปแล้ว กดรูปขยายเต็มจอ ใส่รูปเองใช้ปุ่มใส่รูปเองใต้รูป · ไม่มีรูป กดกรอบว่างเลือกรูป (BUGS ข้อ 584.219 พี่กัน "ทำไมมันกดเเล้วมันให้เลือกรูปวะ") */}
        <div
          className={"javact-detail-photo" + (photoUrl ? " has" : "")}
          onClick={photoUrl ? undefined : () => void pickPhoto()}
          title={photoUrl ? "กดดูรูปเต็มจอ" : "กดเพื่อใส่รูปนักแสดงเอง เลือกรูปจากเครื่องแล้วครอป"}
        >
          {photoUrl ? (
            // ปุ่มมุมขยายเต็มจอ สีจากมุมรูป ตัวเดียวกับหน้ารายละเอียดไฟล์ กดตัวรูปก็ขยาย (BUGS ข้อ 584.218 584.219)
            <HoverBig src={photoUrl} noPop clickOpen name={p.name} className="dpbig javact-photo-hb">
              <img src={photoUrl} alt={p.name} draggable={false} />
            </HoverBig>
          ) : (
            <div className="javact-none">
              <Swap
                L={LuUser}
                c={
                  <svg
                    width="36"
                    height="36"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="8" r="4" />
                    <path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6" />
                  </svg>
                }
              />
              <span>กดเพื่อใส่รูปนักแสดง</span>
            </div>
          )}
        </div>
        {/* รูปทุกรูปของคนนี้ กดสลับ ลบ ดึงจากเว็บ (BUGS ข้อ 584.50) */}
        <JavActressPhotos
          name={p.name}
          javMap={p.javMap}
          tools={
            <>
              {/* ปุ่มเกี่ยวกับรูปอยู่ใต้รูปใหญ่ทันที (BUGS ข้อ 584.220 พี่กัน "เอาตัวนี้ไปใส่ใต้รูปให้หมด") */}
              {/* ปุ่มดูบนชั้นวางเอาออก งานซ้ำกับปุ่มดูหนังบนการ์ด กดตอนดูหนังของคนนั้นอยู่แล้วไม่มีอะไรเปลี่ยน (BUGS ข้อ 584.120 พี่กัน "เอาออก") */}
              {/* ชื่อ ใส่รูปเอง ทุกที่ เลือกไฟล์แล้วครอป ได้รูปเพิ่ม ไม่ได้สลับรูปที่มี (BUGS ข้อ 584.90 · เดิม เปลี่ยนรูป ชวนเข้าใจผิด) */}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                title="เลือกรูปจากเครื่องแล้วครอป ได้รูปเพิ่มและใช้รูปนั้น รูปเดิมยังอยู่"
                onClick={() => void pickPhoto()}
              >
                <IcPoster size={13} />
                ใส่รูปเอง
              </button>
              {list.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  title="ครอปจากปกหนังเรื่องแรกของนักแสดงคนนี้"
                  onClick={() => void cropFromFirstCover()}
                >
                  <IbCrop size={13} />
                  ครอปจากปก
                </button>
              )}
            </>
          }
        />

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 10 }}>
          <div
            className="javact-dname"
            data-elip
            style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}
            title={kanji ? `${p.name} (${kanji})` : undefined}
            data-jav-act-dname
          >
            {p.name}
            {kanji && <ChipKanji key={p.name + kanji} name={kanji} />}
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label={fav ? "นำออกจากนักแสดงที่ชอบ" : "กดหัวใจนักแสดง"}
            onClick={() => void update({ javFavActresses: toggleFavActress(favs, p.name) })}
          >
            <IcLike size={14} fill={fav} stroke={fav ? LIKE_PINK : "currentColor"} />
          </button>
        </div>

        {/* ชื่อหลักตาม FANZA เว็บประวัติอ่านไม่เหมือนกัน บอกไว้ใต้ชื่อ (BUGS ข้อ 916) */}
        {reading && (
          <div className="small javact-reading" data-jav-act-reading>
            minnano-av อ่านว่า {reading}
          </div>
        )}

        {/* ค่ายเป็นป้ายสีฟ้าแบบเดียวกับใต้โปสเตอร์และหน้ารายละเอียดหนัง (BUGS ข้อ 584.221 พี่กัน "ค่ายต้องสีฟ้านี่" · กฎสีข้อ 584.170) */}
        <div className="small javact-studios" style={{ color: "var(--txt2)", marginTop: 2 }} data-jav-act-studios>
          <span>{list.length} เรื่องในคลัง</span>
          {studios.map((s) => (
            <button
              key={s}
              type="button"
              className="javchip studio"
              title={`กดเพื่อดูนักแสดงทุกคนที่มีหนังของค่าย ${s}`}
              onClick={() => p.onFilterStudio(s)}
              data-jav-act-studio={s}
            >
              <span className="javchip-k">ค่าย</span>
              {s}
            </button>
          ))}
        </div>

        <JavActressAliases name={p.name} javMap={p.javMap} />
        {/* อายุ ส่วนสูง สัดส่วน คัพ จาก minnano-av (BUGS ข้อ 584.94) */}
        <JavActressProfile name={p.name} javMap={p.javMap} />
        <ActressPoseBox name={p.name} />

        <div style={{ fontWeight: 700, fontSize: 13, marginTop: 14, marginBottom: 6, color: "var(--txt2)" }}>
          รายการหนัง ({list.length})
        </div>
        {list.length === 0 ? (
          <div className="small" style={{ color: "var(--txt3)" }}>
            ยังไม่มีหนังของนักแสดงคนนี้ในคลัง
          </div>
        ) : (
          <div className="javact-movies">
            {peek && <CoverPeek src={peek.src} anchor={peek.anchor} />}
            {list.map((m) => {
              const meta = p.javMap[m.id];
              // ปกจับคู่ก่อน ไม่มีค่อยใช้ปกในไฟล์ แบบเดียวกับชั้นวาง (BUGS ข้อ 584.68 พี่กัน "ใส่ปกด้วย" · เดิมใช้แค่ปกในไฟล์ หนังที่จับคู่ปกไว้ขึ้นขีด)
              const thumb = thumbUrl(withCover(m, "tall").thumb);
              const full = thumbUrl(withCover(m, "wide").thumb) || thumb;
              return (
                <div key={m.id} className="javact-mrow" onClick={() => p.onOpenMovie(m.id)}>
                  <div
                    className="javact-mthumb"
                    onMouseEnter={(e) => {
                      if (full) setPeek({ src: full, anchor: e.currentTarget.getBoundingClientRect() });
                    }}
                    onMouseLeave={() => setPeek(null)}
                  >
                    {thumb ? (
                      <img src={thumb} alt="" loading="lazy" draggable={false} />
                    ) : (
                      <span className="small" style={{ color: "var(--txt3)" }}>
                        —
                      </span>
                    )}
                  </div>
                  <div className="javact-minfo">
                    <div className="javact-mcode">{meta?.code ? <JavCode>{meta.code}</JavCode> : m.name}</div>
                    <div className="javact-mttl">{meta?.titleOrig || meta?.titleEn || m.name}</div>
                    {meta?.studio && (
                      <div className="small" style={{ color: "var(--txt3)" }}>
                        {meta.studio}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    className={"btn btn-sm " + (m.missing ? "btn-wait" : "btn-ghost")}
                    style={{ padding: "0 7px", flex: "none" }}
                    aria-disabled={m.missing || undefined}
                    title={m.missing ? "หาไฟล์ไม่เจอ ไดรฟ์อาจถอดออกอยู่" : "เปิดเล่น"}
                    aria-label="เปิดเล่น"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!m.missing) p.onPlay(m);
                    }}
                  >
                    <IbPlay size={13} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {cropPath && <JavActressCrop actressName={p.name} imagePath={cropPath} onClose={() => setCropPath(null)} />}
    </aside>
  );
}
