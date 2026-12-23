/* หน้าต่างปรับภาพ ซ้ายภาพก่อนกับหลัง ขวาแปดหมวด (BUGS ข้อ 1074 · แผนชั้น 1.3 · รายงานข้อ 18.6.3)
   ทุกตัวปิดเป็นค่าตั้งต้น เปิดตัวไหนเห็นผลทันทีจากสายตัวกรองจริง · กดใช้จึงส่งเข้าคิว ยกเลิกหรือ Esc แล้วคิวเหมือนเดิม */
import { useState } from "react";
import { useSplitView } from "../../../components/compare/useSplitView";
import Dialog from "../../../components/Dialog";
import Dropdown from "../../../components/Dropdown";
import ImageCompare from "../../../components/ImageCompare";
import { IbCross, IbTick, IbUndo } from "../../../components/icons";
import { IcAdjust, IcFilmRoll, IcNothing, IcOut } from "../../../components/icons/encode";
import { CardIcon, Phr } from "../../../components/ui";
import { PIC_TABS, SIDE_NAME, type PicTab } from "../../../lib/encode/filters";
import { fpsText, outFps } from "../../../lib/encode/fps";
import type { PictureHost } from "../dialogHosts";
import { CleanTab, SharpTab } from "./CleanTabs";
import ColorTab from "./ColorTab";
import CropTab from "./CropTab";
import FpsTab from "./FpsTab";
import { TAB } from "./picMarks";
import PictureStage from "./PictureStage";
import ScanTab from "./ScanTab";
import SizeTab from "./SizeTab";
import StageBar from "./StageBar";
import TextTab from "./TextTab";
import { useDraftCheck } from "./useDraftCheck";
import { usePicture, type Pic } from "./usePicture";

const BODY: Record<PicTab, (p: { pic: Pic }) => React.ReactNode> = {
  crop: CropTab,
  size: SizeTab,
  scan: ScanTab,
  fps: FpsTab,
  clean: CleanTab,
  sharp: SharpTab,
  color: ColorTab,
  text: TextTab,
};

export default function PictureDialog({ pg, first = "crop" }: { pg: PictureHost; first?: PicTab }) {
  const pic = usePicture(pg, first),
    zoom = useSplitView(),
    [fit, setFit] = useState(1),
    [full, setFull] = useState(false);
  const { it, many, movies, movie, setMovie, preview, odd, gone, apply, reset, adjusted } = pic,
    { shown } = preview;
  const close = () => pg.setDlg(null),
    stuck = gone
      ? "ตัดขอบจนไม่เหลือภาพ"
      : odd.length > 0 && `ขอบ${odd.map((s) => SIDE_NAME[s]).join("กับ")}เป็นเลขคี่ แก้ก่อนจึงใช้ได้`;
  return (
    <>
      <Dialog
        open
        onClose={close}
        width={2400}
        height="calc(100vh - 48px)"
        title={
          <span className="enc-dlgt pic-title">
            <IcAdjust size={17} />
            ปรับภาพ
            {many ? (
              <span className="pic-movies" data-pic-movie>
                <Dropdown
                  portal
                  cap={360}
                  label="ดูตัวอย่างจากเรื่อง"
                  icon={<IcFilmRoll size={14} />}
                  value={movie}
                  options={movies.map((x) => ({ value: x.id, label: x.title, icon: <IcFilmRoll size={14} /> }))}
                  onChange={setMovie}
                />
                <small>ค่าที่ตั้งใช้กับ {movies.length} เรื่อง</small>
              </span>
            ) : (
              it && (
                <b data-elip title={it.job.src} data-enc-title>
                  {it.title}
                </b>
              )
            )}
          </span>
        }
        actions={
          <>
            <button
              type="button"
              className="btn btn-ghost"
              title="กลับเป็นค่าของชุดที่เลือกอยู่ ขอบที่ตัดกับซับที่ฝังถูกเอาออก"
              onClick={reset}
              data-pic-reset
            >
              <IbUndo size={15} />
              คืนค่าทั้งหน้าต่าง
            </button>
            <span className="pic-sum">
              {stuck ? (
                <span className="pic-stuck" role="alert">
                  <CardIcon kind="bad" />
                  {stuck}
                </span>
              ) : (
                <>
                  <NewFile pic={pic} />
                  <span data-elip title={adjusted.join(", ")}>
                    {adjusted.length ? adjusted.join(", ") : "ยังไม่ได้ปรับอะไร"}
                  </span>
                </>
              )}
            </span>
            <button type="button" className="btn btn-ghost" onClick={close} data-pic-cancel>
              <IbCross size={14} />
              ยกเลิก
            </button>
            <button
              type="button"
              className={"btn " + (stuck ? "btn-wait" : "btn-main")}
              aria-disabled={!!stuck || undefined}
              title={stuck || undefined}
              onClick={() => {
                if (stuck) return;
                apply();
                close();
              }}
              data-pic-apply
            >
              <IbTick size={15} />
              ใช้ค่านี้
            </button>
          </>
        }
      >
        <div className="enc-dlg pic" data-encpic data-enc-dlg="picture">
          <Tabs pic={pic} />
          <div className="pic-body">
            <div className="pic-left">
              <PictureStage pic={pic} zoom={zoom} onFit={setFit} />
              <StageBar pic={pic} view={zoom.view} setView={zoom.setView} fit={fit} onFull={() => setFull(true)} />
            </div>
            <Side pic={pic} />
          </div>
        </div>
      </Dialog>
      {full && shown && (
        <ImageCompare
          start="swipe"
          images={[
            { label: "ก่อน", src: shown.before },
            { label: "หลัง", src: shown.after },
          ]}
          onClose={() => setFull(false)}
        />
      )}
    </>
  );
}

function Tabs({ pic }: { pic: Pic }) {
  const { tab, setTab, on } = pic;
  return (
    <div className="pic-tabs" role="tablist" aria-label="หมวดของการปรับภาพ">
      {PIC_TABS.map((t) => {
        const { name, Mark } = TAB[t],
          lit = on(t);
        return (
          <button
            key={t}
            type="button"
            role="tab"
            className={"pic-tab" + (t === tab ? " on" : "")}
            aria-selected={t === tab}
            aria-label={lit ? `${name} เปิดใช้อยู่` : name}
            onClick={() => setTab(t)}
            data-pic-tab={t}
            data-on={lit ? "" : undefined}
          >
            <Mark size={15} />
            {name}
            {lit && <i className="pic-lit" />}
          </button>
        );
      })}
    </div>
  );
}

/** หมวดที่เปิดอยู่ หัวบอกว่าเปิดใช้ไหมกับปุ่มปิดทั้งหมวด ตามด้วยเรื่องที่ควรรู้ของหมวดนั้น */
function Side({ pic }: { pic: Pic }) {
  const { tab, on, turnOff } = pic,
    { name, Mark } = TAB[tab],
    lit = on(tab),
    Body = BODY[tab],
    known = useDraftCheck(pic);
  return (
    <aside className="pic-side" role="tabpanel" aria-label={name}>
      <header className="pic-head">
        <Mark size={16} />
        <b>{name}</b>
        <button
          type="button"
          className={"enc-link" + (lit ? "" : " off")}
          aria-disabled={!lit || undefined}
          title={lit ? `ปิดทุกอย่างในหมวด${name} หมวดอื่นคงเดิม` : "หมวดนี้ปิดอยู่แล้ว"}
          onClick={() => {
            if (lit) turnOff(tab);
          }}
          data-pic-off
        >
          <IcNothing size={13} />
          ปิดทั้งหมวด
        </button>
      </header>
      <div className="pic-scroll" key={tab}>
        {known.length > 0 && (
          <ul className="enc-problems pic-known">
            {known.map((p) => (
              <li
                key={p.field + p.text}
                className={p.block ? "bad" : "warn"}
                data-pic-problem={p.field}
                data-block={p.block ? "" : undefined}
              >
                <CardIcon kind={p.block ? "bad" : "warn"} />
                <span>
                  <Phr>{p.text}</Phr>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="enc-secs">
          <Body pic={pic} />
        </div>
      </div>
    </aside>
  );
}

/** ขนาดกับเฟรมเรตของไฟล์ใหม่ เปลี่ยนตามค่าที่ตั้งทันทีโดยไม่รอภาพ */
function NewFile({ pic: { layout, src, draft, gone } }: { pic: Pic }) {
  if (!layout || !src || gone) return null;
  const { w, h } = layout.out;
  return (
    <span className="pic-new" data-pic-out>
      <IcOut size={15} />
      ไฟล์ใหม่{" "}
      <b>
        {w} × {h}
      </b>{" "}
      {fpsText(outFps(draft.filters, src.video))}
    </span>
  );
}
