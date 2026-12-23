/* ช่องภาพของหน้าต่างปรับภาพ ก่อนกับหลังซ้อนกัน ลากเส้นแบ่งเทียบ ซูมและเลื่อนแบบเดียวกับ ImageCompare (BUGS ข้อ 1074)
   ภาพหลังวางทับจุดเดียวกันของฉากในภาพก่อนเสมอ ตำแหน่งคิดจากค่าที่ภาพนั้นทำจาก ไม่ใช่ค่าที่กำลังลาก */
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { IcRefresh } from "../../../components/icons";
import { IcAdjust, IcFilmRoll, IcWarn } from "../../../components/icons/encode";
import { Phr } from "../../../components/ui";
import type { useSplitView } from "../../../components/compare/useSplitView";
import { filtersOf, NO_EDGES } from "../../../lib/encode/filtersOff";
import { chromaOf, layoutOf, type Box, type Size } from "../../../lib/encode/picture";
import CropLines from "./CropLines";
import { cropBox, placeOf, screenOf } from "./stageCalc";
import type { Pic } from "./usePicture";

const vars = (name: string, { x, y, w, h }: Box) => ({
  [`--${name}-x`]: `${x}px`,
  [`--${name}-y`]: `${y}px`,
  [`--${name}-w`]: `${w}px`,
  [`--${name}-h`]: `${h}px`,
});

/** ขนาดช่องภาพตามหน้าต่าง */
function useRoom() {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Size>({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return { ref, room };
}

type Props = {
  pic: Pic;
  zoom: ReturnType<typeof useSplitView>;
  /** ขนาดจอต่อหนึ่งจุดภาพตอนพอดีช่อง ให้ปุ่มขนาดจริงใช้ */
  onFit: (scale: number) => void;
};

export default function PictureStage({ pic, zoom, onFit }: Props) {
  const { src, tab, many, preview, draft, layout } = pic,
    { shown, busy, error } = preview,
    { ref, room } = useRoom(),
    before = useRef<HTMLImageElement>(null),
    cropping = tab === "crop" && !many;

  const place = (() => {
    if (!shown) return null;
    const { spec, crop } = shown.job,
      { rotate, flip } = filtersOf(spec.picture),
      made = layoutOf(spec.picture, shown.video, chromaOf(spec, shown.video), crop);
    return { ...placeOf(made, !!rotate || !!flip, cropping), full: made.full };
  })();
  const screen = place && room.w ? screenOf(place.world, room, zoom.view) : null,
    fit = place && room.w ? screenOf(place.world, room, { k: 1, x: 0, y: 0 }).scale : 1,
    kept =
      cropping && layout ? cropBox(draft.crop ?? NO_EDGES, layout.full) : place?.how === "same" ? place.after : null;
  useLayoutEffect(() => onFit(fit), [fit]); // eslint-disable-line react-hooks/exhaustive-deps

  const look =
    place && screen
      ? ({
          ...vars("before", screen.of(place.before)),
          ...vars("after", screen.of(place.after)),
          ...(kept ? vars("kept", screen.of(kept)) : {}),
          "--split-x": `${zoom.split * room.w}px`,
          "--cap-y": `${screen.of(kept ?? place.before).y}px`,
        } as CSSProperties)
      : undefined;
  const splits = place?.how !== "inset";
  return (
    <div
      ref={ref}
      className={
        "pic-stage " + (place?.how ?? "") + (screen && screen.scale * (window.devicePixelRatio || 1) >= 2 ? " raw" : "")
      }
      style={look}
      {...zoom.paneEvents(splits ? "split" : "pan")}
      data-pic-stage
      data-how={place?.how}
    >
      {shown && place && (
        <>
          <img
            ref={before}
            className="pic-before"
            src={shown.before}
            alt="ภาพก่อนปรับ"
            draggable={false}
            data-pic-before
          />
          <img
            className={"pic-after" + (splits ? "" : " inset")}
            src={shown.after}
            alt="ภาพหลังปรับ"
            draggable={false}
            data-pic-after
          />
          {kept && <span className="pic-kept" />}
          {splits && (
            <>
              <span className="pic-split" data-pic-split>
                <i />
              </span>
              <span className="pic-cap left">
                <b>ก่อน</b> {place.full.w} × {place.full.h}
              </span>
            </>
          )}
          <span className={"pic-cap right" + (splits ? "" : " inset")}>
            <b>หลัง</b> {shown.width} × {shown.height}
          </span>
          {cropping && screen && kept && (
            <CropLines pic={pic} box={screen.of(kept)} scale={screen.scale} before={before} />
          )}
        </>
      )}
      {busy && (
        <span className="pic-busy" role="status" data-pic-busy>
          <span className="spinner" aria-hidden="true" />
          กำลังทำภาพ
        </span>
      )}
      {error && (
        <div className="pic-error" role="alert" data-pic-error>
          <IcWarn size={18} />
          <span>
            <b>{error.title}</b>
            {error.detail.map((x) => (
              <small key={x}>
                <Phr>{x}</Phr>
              </small>
            ))}
          </span>
        </div>
      )}
      {!src && <NoPicture pic={pic} />}
    </div>
  );
}

/** ไม่มีหนังให้ดู ยังตั้งค่าไว้ก่อนได้ */
function NoPicture({ pic: { it } }: { pic: Pic }) {
  const [icon, text] = !it
    ? [<IcFilmRoll size={30} key="i" />, "เพิ่มไฟล์เข้าคิวก่อน จึงเห็นภาพก่อนกับหลัง ค่าที่ตั้งไว้ตอนนี้ใช้กับไฟล์ที่จะเพิ่ม"]
    : it.bad
      ? [<IcWarn size={30} key="i" />, it.bad]
      : [<IcRefresh size={30} key="i" />, "กำลังอ่านไฟล์ ภาพขึ้นเองเมื่ออ่านเสร็จ"];
  return (
    <div className="pic-none" data-pic-none>
      {icon ?? <IcAdjust size={30} />}
      <span>
        <Phr>{String(text)}</Phr>
      </span>
    </div>
  );
}
