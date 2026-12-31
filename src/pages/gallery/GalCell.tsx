/* หนึ่งช่องในคลังภาพ ภาพนิ่ง ภาพเคลื่อนไหว หรือฉาก (BUGS ข้อ 202.2 · 1113 · มอคอัป docs/mockups/gallery-pick.html)
   ใช้คลาสเดียวกับแท็บเฟรมที่ชอบของหน้าเฟรม (.gcell .gimg .gcap) ภาพมุมเหลี่ยม · ป้ายอยู่ใต้ภาพ ไม่ลอยทับภาพ
   (BUGS ข้อ 203.19 "เอาหัวใจเเละปุ่มเขียวออก มันบัง ไปหาที่ใส่ ใต้รูปภาพก็ได้") */
import { memo, useEffect, useState } from "react";
import { IbPlay, IbSave, IcLike, LIKE_PINK } from "../../components/icons";
import { IcLost } from "../../components/icons/scene";
import { clock1, longText } from "../../lib/scene/scale";
import { clock } from "../framegrab/grabCalc";
import { isCut, isGone, kindOf, type GalItem, type GalScene, type GalShot } from "./galleryCalc";
import { sceneFrames, sceneMs, secondsText } from "./galleryFacts";
import { KIND_ICON, SIDES } from "./galleryIcons";
import type { Mark } from "./galleryOrigin";
import { formatLabel } from "./galleryInfo";
import { usePlaying } from "./galleryPlay";
import { sceneReel } from "./galleryReel";
import { fileUrl, useThumb } from "./galleryThumbs";

const n2 = (v: number) => v.toLocaleString("en-US");
/** ชื่อเรื่องตัดปีท้ายชื่อออก ใช้ใต้ภาพในแบบเรียงตามวันที่ ที่แคบ */
const shortName = (s: string) => s.replace(/\s*\(\d{4}\)$/, "");

export type CellEv = {
  onOpen: (it: GalItem, rect: DOMRect) => void;
  onMenu: (e: React.MouseEvent, it: GalItem) => void;
  /** ปุ่มไปหน้าเฟรมที่หัวกลุ่ม */
  onGrabPage: (movie: string, id: string) => void;
};
type CellProps = {
  it: GalItem;
  /** ใต้ภาพขึ้นชื่อเรื่องแทนเวลา */
  withName: boolean;
  flash: boolean;
  ev: CellEv;
};

export default memo(function GalCell({ it, withName, flash, ev }: CellProps) {
  const th = useThumb(it),
    playing = usePlaying(it.key);
  return (
    <button
      type="button"
      className="gcell"
      title={it.kind === "scene" ? it.scene.name || undefined : undefined}
      onClick={(e) => ev.onOpen(it, e.currentTarget.querySelector(".gimg")!.getBoundingClientRect())}
      onContextMenu={(e) => {
        e.preventDefault();
        ev.onMenu(e, it);
      }}
      data-gal-cell={it.key}
      data-gal-item={it.key}
      data-kind={it.kind}
      data-playing={playing || undefined}
      data-gal-flash={flash ? "1" : undefined}
    >
      <span ref={th.ref} className="gimg galimg">
        {th.src ? (
          <img src={th.src} alt="" draggable={false} onError={th.onError} />
        ) : th.failed ? (
          <span className="galfail small" data-gal-fail>
            ดึงภาพไม่ได้
          </span>
        ) : (
          <span className="gwait" />
        )}
        {playing && it.kind !== "still" && <Moving it={it} />}
      </span>
      {it.kind === "scene" ? <SceneCap it={it} withName={withName} /> : <ShotCap it={it} withName={withName} />}
    </button>
  );
});

/** ภาพที่กำลังเล่นทับหน้าปก · ยังไม่พร้อมมีเส้นวิ่งใต้ภาพ ออกจากช่องแล้วทั้งชิ้นหายไป เหลือหน้าปกเดิม */
function Moving({ it }: { it: GalItem }) {
  const [reel, setReel] = useState<string | null>(null),
    [shown, setShown] = useState(false),
    [bad, setBad] = useState(false),
    scene = it.kind === "scene" ? it.scene : null,
    src = it.kind === "scene" ? reel : fileUrl(it);
  useEffect(() => {
    if (!scene) return;
    let live = true;
    sceneReel(scene).then(
      (url) => live && setReel(url),
      () => live && setBad(true),
    );
    return () => {
      live = false;
    };
  }, [scene]);
  if (bad || (!scene && !src)) return <span className="galnoplay small">เล่นไม่ได้</span>;
  return (
    <>
      {src && (
        <img
          className={"galmove" + (shown ? " on" : "")}
          src={src}
          alt=""
          draggable={false}
          onLoad={() => setShown(true)}
          onError={() => setBad(true)}
          data-gal-moving
        />
      )}
      {!shown && <span className="galload" />}
    </>
  );
}

function Heart({ on }: { on: boolean }) {
  return (
    <span className="galmk">
      {on ? (
        <span title="กดหัวใจไว้" data-gal-liked>
          <IcLike size={13} fill stroke={LIKE_PINK} />
        </span>
      ) : (
        <span className="galmk-off" title="ยังไม่ได้กดหัวใจ" data-gal-noliked>
          <IcLike size={13} />
        </span>
      )}
    </span>
  );
}
/** บันทึกแล้วใช้ไอคอนบันทึกสีเขียว ไฟล์หายสีส้ม (BUGS ข้อ 203.34 "เอาเป็น icon ที่สื่อถึงการบันทึก เเละให้มันสีเขียว") */
function Saved({ it }: { it: GalShot }) {
  const { saved } = it;
  return (
    <span className="galmk">
      {!saved ? (
        <span className="galmk-off" title="ยังไม่ได้บันทึกเป็นไฟล์" data-gal-nosaved>
          <IbSave size={13} />
        </span>
      ) : saved.exists ? (
        <span title={`บันทึกแล้ว ${saved.path}`} data-gal-saved>
          <IbSave size={13} stroke="seagreen" />
        </span>
      ) : (
        <span title={`ไฟล์ที่บันทึกไว้หายไปแล้ว ${saved.path}`} aria-label="ไฟล์หาย" data-gal-lost>
          <IbSave size={13} stroke="#c4610a" />
        </span>
      )}
    </span>
  );
}

/** ภาพนี้มาจากไฟล์ไหน กับเฟรมนี้มีภาพจากกี่ไฟล์ (BUGS ข้อ 1150) */
function From({ mark, path }: { mark: Mark; path: string }) {
  const { name, Icon } = SIDES[mark.side],
    many = mark.same?.films.length;
  return (
    <>
      <span className="galtype" title={path} data-gal-side={mark.side}>
        <Icon size={12} />
        {name}
      </span>
      {many && (
        <span className="galend" title={`เฟรมนี้มีภาพจาก ${many} ไฟล์ คลิกขวาแล้วเลือกเทียบเฟรมได้`} data-gal-same={many}>
          {many} ไฟล์
        </span>
      )}
    </>
  );
}

/** ช่องคงที่ทุกภาพ หัวใจ | บันทึก | เวลาหรือชื่อเรื่อง | เลขเฟรมชิดขวา ของทุกภาพตรงแนวกัน (BUGS ข้อ 203.37) · ภาพเคลื่อนไหวไม่มีหัวใจ ช่องแรกเป็นไอคอนชนิด */
function ShotCap({ it, withName }: { it: GalShot; withName: boolean }) {
  const { saved, mark } = it,
    moving = it.kind === "anim",
    Icon = KIND_ICON.anim;
  return (
    <>
      <span className="gcap">
        {moving ? (
          <span className="galmk galkindmk" title="ภาพเคลื่อนไหว">
            <Icon size={13} />
          </span>
        ) : (
          <Heart on={it.liked} />
        )}
        <Saved it={it} />
        {withName ? <b className="galname">{shortName(it.m.name)}</b> : <b>{it.ms >= 0 ? clock(it.ms) : ""}</b>}
        <span>{withName && it.ms >= 0 ? clock(it.ms, false) : `เฟรม ${n2(it.n)}`}</span>
      </span>
      {(moving || mark) && (
        <span className="galsub">
          {moving && saved && <span className="galtype">{formatLabel(saved.path)}</span>}
          {mark && <From mark={mark} path={it.m.path} />}
          {moving && saved?.seconds != null && <span className="galend">{secondsText(saved.seconds)}</span>}
        </span>
      )}
    </>
  );
}

function SceneCap({ it, withName }: { it: GalScene; withName: boolean }) {
  const { scene: s, pin } = it,
    // หมุดบอกเวลาที่ปัก ไม่ใช่เวลาที่เริ่มเล่นก่อนถึงหมุด
    from = clock1((pin?.at ?? s.from) * 1000),
    cut = isCut(s),
    Icon = KIND_ICON[kindOf(it)],
    long = longText(sceneFrames(it), sceneMs(it));
  return (
    <>
      <span className="gcap">
        <Heart on={it.liked} />
        <span className="galmk">
          {!pin && (
            <span
              className={cut ? undefined : "galmk-off"}
              title={cut ? "ตัดเป็นไฟล์แล้ว" : "ยังไม่ได้ตัดเป็นไฟล์"}
              data-gal-cut={cut ? "yes" : "no"}
            >
              <IbSave size={13} stroke={cut ? "seagreen" : undefined} />
            </span>
          )}
        </span>
        <b className="galname">{withName ? shortName(it.m.name) : s.name || `ฉากที่ ${from}`}</b>
        <span>{from}</span>
      </span>
      <span className="galsub">
        {!isGone(it) && (
          <span className="galplay" title="วิดีโอ กดแล้วเล่น" data-gal-video>
            <IbPlay size={12} />
          </span>
        )}
        <span
          className={"galtype" + (pin ? " pin" : "")}
          title={pin ? "ปักไว้ว่าเสร็จตรงนี้ ไม่ใช่ฉากที่ครอบไว้" : undefined}
          data-gal-pin={pin ? "1" : undefined}
        >
          <Icon size={12} />
          {pin ? "หมุดเสร็จ" : `ฉาก ${long}`}
        </span>
        {isGone(it) ? (
          <span className="galend galgone" title={`หาไฟล์หนังไม่เจอ ${it.m.path}`} data-gal-gone>
            <IcLost size={12} />
            ไม่เจอไฟล์
          </span>
        ) : (
          <span className="galend">
            {pin ? (pin.end === null ? "จุดเดียว" : long) : cut ? "ตัดเป็นไฟล์แล้ว" : "ยังไม่ได้ตัด"}
          </span>
        )}
      </span>
    </>
  );
}
