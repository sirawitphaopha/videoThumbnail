/* การ์ดนักแสดงหนึ่งใบในหน้านักแสดง · จำไว้ทั้งใบ กลับมาหน้านี้แล้วใบที่ไม่เปลี่ยนไม่สร้างใหม่ (BUGS ข้อ 1329 แยกจาก JavActressesView.tsx) */
import { memo, type RefObject } from "react";
import { User as LuUser } from "lucide-react";
import CupBadge from "../../components/CupBadge";
import { IcLike, LIKE_PINK, Swap } from "../../components/icons";
import type { ActressProfile } from "../../lib/api";
import { ageOf } from "../../lib/actressProfiles";
import { GAP_SAY, type NameGap } from "../../lib/nameGap";

export type CardItem = {
  name: string;
  kanji: string;
  /** ชื่อยังตรวจไม่ได้เพราะขาดอะไร ครบแล้วว่าง */
  gap: NameGap;
  count: number;
  studios: string[];
  photoUrl: string | null;
  hasPhoto: boolean;
};
/** สิ่งที่กดได้บนการ์ด อ่านตอนกดเท่านั้น หน้าสร้างใหม่แล้วการ์ดไม่ต้องสร้างตาม */
export type CardActs = {
  open: (name: string) => void;
  menu: (at: { name: string; count: number; hasPhoto: boolean; x: number; y: number }) => void;
  fav: (name: string) => void;
  studio: (studio: string) => void;
};

/** อายุ สัดส่วน คัพ ส่วนสูง แถวเดียวท้ายการ์ด แทนปุ่มดูหนังกับใส่รูปเองที่มีในแผงอยู่แล้ว (BUGS ข้อ 917) */
function CardFacts({ prof }: { prof?: ActressProfile }) {
  const age = prof ? ageOf(prof.birth) : null;
  const size =
    prof && (prof.bust || prof.waist || prof.hip) ? [prof.bust, prof.waist, prof.hip].map((n) => n || "?") : null;
  // ช่องที่เว็บไม่มีใส่ขีด ทุกใบมีสี่ช่องตำแหน่งเดิม (BUGS ข้อ 919)
  const facts = [
    { k: "อายุ", v: age != null ? `${age} ปี` : "" },
    { k: "อก เอว สะโพก", v: size?.join("-") },
    { k: "คัพ", v: prof?.cup },
    { k: "ส่วนสูง", v: prof?.height ? `${prof.height} cm` : "" },
  ];
  if (!facts.some((f) => f.v)) {
    return (
      <div className="javact-facts none" data-jav-act-facts>
        {prof ? "เว็บไม่มีอายุและสัดส่วน" : "ยังไม่ได้ดึงประวัติ"}
      </div>
    );
  }
  return (
    <div className="javact-facts" title={facts.map((f) => `${f.k} ${f.v || "ไม่มีข้อมูล"}`).join("\n")} data-jav-act-facts>
      {facts.map((f) => (
        <span key={f.k}>{f.k === "คัพ" ? <CupBadge cup={f.v} /> : f.v || "-"}</span>
      ))}
    </div>
  );
}

type Props = {
  it: CardItem;
  fav: boolean;
  sel: boolean;
  onlyImages: boolean;
  /** ค่ายที่กรองอยู่ */
  studio: string;
  prof: ActressProfile | undefined;
  acts: RefObject<CardActs>;
};
export default memo(JavActressCard);
function JavActressCard(p: Props) {
  const { it } = p;
  return (
    <div
      className={"javact-card" + (p.sel ? " sel" : "")}
      onClick={() => p.acts.current.open(it.name)}
      onContextMenu={(e) => {
        e.preventDefault();
        p.acts.current.menu({ name: it.name, count: it.count, hasPhoto: it.hasPhoto, x: e.clientX, y: e.clientY });
      }}
    >
      <div className="javact-photo" title={p.onlyImages ? it.name : "กดเพื่อดูรูปและรายการหนังฝั่งขวา"}>
        {it.photoUrl ? (
          <img src={it.photoUrl} alt={it.name} loading="lazy" draggable={false} />
        ) : (
          <div className="javact-none">
            <Swap
              L={LuUser}
              c={
                <svg
                  width="34"
                  height="34"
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
            <span>ยังไม่มีรูป</span>
          </div>
        )}
        {/* หัวใจลอยบนรูปเฉพาะแบบดูแค่รูป แบบปกติย้ายลงแถวปุ่มข้างล่าง (BUGS ข้อ 584.54 พี่กัน "เอาปุ่มหัวใจไปไว้ใต้") */}
        {p.onlyImages && (
          <button
            type="button"
            className={"javact-heart" + (p.fav ? "" : " off")}
            title={p.fav ? "นำออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"}
            aria-label={p.fav ? "นำออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"}
            aria-pressed={p.fav}
            onClick={(e) => {
              e.stopPropagation();
              p.acts.current.fav(it.name);
            }}
            data-jav-act-heart={p.fav ? "on" : "off"}
          >
            <IcLike size={14} fill={p.fav} stroke={p.fav ? LIKE_PINK : "currentColor"} />
          </button>
        )}
      </div>
      {!p.onlyImages && (
        <div className="javact-info">
          {/* หัวใจท้ายแถวชื่อ ใต้รูป แถวปุ่มไม่เบียด (BUGS ข้อ 584.54 584.58 · รอบแรกใส่ในแถวปุ่ม ปุ่มดูหนังโดนบีบ) */}
          <div className="javact-namerow">
            <div>
              <div className="javact-name" title={it.name}>
                {it.name}
              </div>
              {(it.kanji || it.gap) && (
                <div className="javact-kanji">
                  {it.kanji && (
                    <span lang="ja" title={it.kanji} data-jav-act-kanji>
                      {it.kanji}
                    </span>
                  )}
                  {/* แถวเดียวกับชื่อญี่ปุ่น การ์ดสูงเท่าเดิม (BUGS ข้อ 1436.2) */}
                  {it.gap && (
                    <small title={GAP_SAY[it.gap].full} data-jav-name-gap={it.gap}>
                      {GAP_SAY[it.gap].short}
                    </small>
                  )}
                </div>
              )}
            </div>
            <button
              type="button"
              className={"btn btn-sm javact-heart2" + (p.fav ? " on" : "")}
              title={p.fav ? "นำออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"}
              aria-label={p.fav ? "นำออกจากนักแสดงที่ชอบ" : "เพิ่มเป็นนักแสดงที่ชอบ"}
              aria-pressed={p.fav}
              onClick={(e) => {
                e.stopPropagation();
                p.acts.current.fav(it.name);
              }}
              data-jav-act-heart={p.fav ? "on" : "off"}
            >
              <IcLike size={14} fill={p.fav} stroke={p.fav ? LIKE_PINK : "currentColor"} />
            </button>
          </div>
          <div className="small javact-studios">
            {/* จำนวนเรื่องเป็นป้ายเล็ก แยกจากชื่อค่าย (BUGS ข้อ 584.95 พี่กัน "จำนวนเรื่อง ใส่การ์ดเล็กๆ") */}
            <span className="javact-count" data-jav-act-count>
              {it.count} เรื่อง
            </span>
            {/* ค่ายเป็นป้ายสีฟ้ากดกรองได้ แบบเดียวกับในแผง (BUGS ข้อ 924) */}
            {it.studios.slice(0, 2).map((s) => (
              <button
                key={s}
                type="button"
                className={"javchip studio" + (p.studio === s ? " on" : "")}
                aria-pressed={p.studio === s}
                title={p.studio === s ? "กดอีกครั้งเพื่อเลิกกรอง" : `กดเพื่อดูเฉพาะนักแสดงของค่าย ${s}`}
                onClick={(e) => {
                  e.stopPropagation();
                  p.acts.current.studio(s);
                }}
                data-jav-card-studio={s}
              >
                <span className="javchip-k">ค่าย</span>
                {s}
              </button>
            ))}
          </div>
          <CardFacts prof={p.prof} />
        </div>
      )}
    </div>
  );
}
