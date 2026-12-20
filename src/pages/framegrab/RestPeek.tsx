/* ภาพที่ค้างในที่ว่างของหน้าต่างเลือกช่วงตอนไม่ได้ชี้เส้นเวลา (BUGS ข้อ 175.15 พี่กันถาม "เเล้วทำไมเอาเมส์ออกเเล้วภาพมันไม่คงอยู่ล่่ะ")
   เดิมเมาส์ออกจากเส้นแล้วภาพหาย กลับเป็นกรอบคำแนะนำ · ตอนนี้ขึ้นภาพตรงเฟรมเริ่มของช่วงที่เลือกค้างไว้ วางเหนือจุดนั้นบนเส้นทั้งเรื่อง
   เลือกหรือลากช่วงใหม่แล้วภาพเปลี่ยนตาม · ภาพตรงเฟรมยังไม่มา ใช้ภาพตอนชี้ของคีย์เฟรมก่อนจุดนั้นหรือภาพที่ใกล้ที่สุดไปก่อน (peekCache.ts)
   กดภาพแล้วเปิดตัวดูรูปเต็มจอ เป็นภาพขนาดจริงของหนังตรงเฟรมเริ่มของช่วง (BUGS ข้อ 175.16 "ให้กดขยายได้") */
import type { CoverImage } from "../poster/PosterPage";
import { useEffect, useState } from "react";
import type { Framerate } from "../../lib/vidFrames";
import { clock } from "./grabCalc";
import RestSides from "./RestSides";
import RestViewer, { useRestView, type RestMenu } from "./RestViewer";
import { useRestCover } from "./useRestCover";
import { useRestImage } from "./useRestImage";
import CtxMenu from "../../components/CtxMenu";
import { useToast } from "../../components/Toasts";
import { useLibrary } from "../../lib/library";
import { api, grabApi, FRAME_IMG_DEFAULT, type FrameImg, type VidTable } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import { colorOf } from "../../lib/hdrAsk";
import { saveMenuItems, useFrameSave } from "../../components/saveMenu";
import { rangePeekGroups } from "./rangePeekMenu";
import { copyFrame, itemOf, likeWhy, saveFrames, setLike } from "./grabActions";

export default function RestPeek(p: {
  movie: string;
  table: VidTable;
  fr: Framerate;
  n: number;
  durMs: number;
  aspect: number;
  band: HTMLDivElement | null;
  hidden?: boolean;
  onStep?: (d: number) => void;
  onCover?: (image: CoverImage) => void;
}) {
  /** เมนูคลิกขวาที่ภาพ (BUGS ข้อ 179.3 พี่กันตอบ "ใส่เมนู" เดิมขึ้นเมนูของเบราว์เซอร์ในโหมดพัฒนา ตัวจริงไม่มีอะไรขึ้น) */
  // ขนาดจริงของภาพท้ายข้อเมนู ชิดขวา (BUGS ข้อ 179.5 "เขียนขนาดด้วย")
  /** n เฟรมของภาพที่คลิกขวา ภาพค้างหรือภาพในตัวดูรูปเต็มจอ · view คลิกขวาในตัวดูรูป (BUGS ข้อ 179.18) */
  const [menu, setMenu] = useState<RestMenu | null>(null);
  const view = useRestView(p.movie, p.table, setMenu);
  /** ไฟล์ที่เพิ่งบันทึกจากเมนูนี้ เปิดโฟลเดอร์แล้วเลือกไฟล์นั้นให้ */
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const { coverBusy, toCover } = useRestCover(p.movie, p.table, p.onCover);
  const toast = useToast();
  const { movies } = useLibrary();
  const { settings } = useSettings();
  const fsave = useFrameSave();
  /** หนัง HDR หรือ 10 บิต อ่านจากข้อมูลสีของหนังที่จำไว้ (lib/hdrAsk.ts) */
  const [rich, setRich] = useState(false);
  useEffect(() => {
    let live = true;
    void colorOf(p.movie).then((c) => {
      if (live) setRich(!!(c?.hdr || c?.deep));
    });
    return () => {
      live = false;
    };
  }, [p.movie]);
  const { bw, bh, ar, restH, sideH, reqH, img, shown, ms } = useRestImage(p);
  const peekW = Math.round(restH * ar);
  // อยู่กลางที่ว่างเสมอ (BUGS ข้อ 175.23 พี่กันบอก "รูปมันไปอยู่ฝั่งซ้ายทำไม ต้องกลางนี่" เดิมวางเหนือจุดเริ่มของช่วงบนเส้นทั้งเรื่อง)
  const x = bw / 2;
  // กดภาพ ขอภาพขนาดจริงตรงเฟรมเริ่มของช่วงแล้วเปิดตัวดูรูปเต็มจอ ระหว่างขอขึ้นตัวหมุนบนภาพ
  const open = () => view.open(p.n, img);
  // บันทึกกับคัดลอกใช้คำสั่งเดียวกับภาพในหน้าเฟรม ได้ภาพขนาดจริงของเฟรมนั้น ชื่อไฟล์แบบเดียวกัน
  // ชนิดไฟล์ที่จะได้ ตามค่าตั้ง หรือคำตอบ HEIC ที่จำไว้ของเรื่องนี้ (BUGS ข้อ 179.9 "ใส่นามสกุลด้วยไหม เเละมีให้เลือกนามสกุลตรงนี้ลเลย")
  const fi: FrameImg = { ...FRAME_IMG_DEFAULT, ...settings?.frameImg };
  const rec = movies.find((m) => m.path.toLowerCase() === p.movie.toLowerCase()) ?? null;
  const gm = { movie: p.movie, id: rec?.id ?? null, table: p.table };
  /** กดหัวใจภาพนี้ ตัวเดียวกับหน้าเฟรม จดในคลังของเรื่อง (BUGS ข้อ 188 "เพิ่มการใส่หัวใจให้รูปที่หน้านี้ด้วย") */
  const liked = (n: number) => !!rec?.likes?.some((l) => l.n === n);
  const size = `${p.table.w} × ${p.table.h}`;
  // บันทึกเป็นชนิดที่เลือก ข้อบันทึกภาพกับตัวเตรียมค่าตั้งเป็นตัวกลางของทั้งโปรแกรม components/saveMenu.tsx (BUGS ข้อ 203.49) เดิมเขียนในไฟล์นี้ (BUGS ข้อ 179.11 179.14 179.15 179.17 179.20)
  const mn = menu?.n ?? p.n;
  const saveAs = (format: FrameImg["format"], q?: number) => {
    void fsave
      .prepare(p.movie, gm.id, format, q)
      .then(() => saveFrames(gm, [itemOf(p.table, mn)], toast, undefined, format))
      .then((o) => {
        const x = o.find((y) => y.path);
        if (x?.path) setLastSaved(x.path);
      });
  };
  const saveItems = saveMenuItems({ fi, rich, hint: size, onSave: saveAs });
  if (!bw) return null;
  return (
    <>
      <div
        ref={view.box}
        className="wtl-peek rest"
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (shown) setMenu({ x: e.clientX, y: e.clientY, n: p.n });
        }}
        style={{
          left: x,
          visibility: p.hidden ? "hidden" : undefined,
          ["--lab-gap" as string]: `${Math.max(0, Math.round((bh - restH) / 2))}px`,
        }}
        aria-hidden={p.hidden || undefined}
        role="button"
        tabIndex={0}
        aria-label="ดูภาพขนาดเต็มของจุดเริ่มของช่วงที่เลือก"
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        }}
        data-wtlrest
      >
        {shown ? (
          <span className="wtl-peekimg">
            <img
              src={shown.img}
              alt=""
              style={{ width: peekW, height: restH, opacity: p.onStep ? 0 : undefined }}
              data-wtlexact={img ? "1" : "0"}
            />
            {view.opening && <span className="spinner" role="status" aria-label="กำลังโหลดภาพขนาดเต็ม" />}
          </span>
        ) : (
          <span className="wtl-peekwait" style={{ width: peekW }} role="status" aria-label="กำลังโหลดภาพ" data-wtlwait>
            <span className="spinner" />
          </span>
        )}
        {/* เวลาละเอียดถึงมิลลิวินาทีกับเลขเฟรม เลื่อนทีละเฟรมแล้วเห็นว่าเปลี่ยน (BUGS ข้อ 179.24 "เรากดลูกษรมันไม่ไปเลย") */}
        <b data-rest-label>
          {p.onStep
            ? `${clock(p.fr.timeAt(p.n))} เฟรม ${p.n.toLocaleString("en-US")} จุดที่เลือก`
            : `${clock(ms, false)} จุดที่เลือก`}
        </b>
      </div>
      {p.onStep && (
        <RestSides
          movie={p.movie}
          table={p.table}
          n={p.n}
          count={p.table.times.length}
          mainW={Math.round(restH * ar)}
          mainH={restH}
          mainImg={img ?? null}
          imgH={reqH}
          sideH={sideH}
          aspect={ar}
          hidden={p.hidden}
          onStep={p.onStep}
        />
      )}
      {menu && (
        <CtxMenu
          menu="rangePeek"
          title={`ภาพที่ ${clock(p.fr.timeAt(mn))}`}
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          attrs={{ "data-rangepeekmenu": "1", ...(menu.view ? { "data-onviewer": "1" } : {}) }}
          groups={rangePeekGroups({
            view: !!menu.view,
            size,
            imgReady: !!img,
            saveItems,
            liked: liked(mn),
            likeWhy: likeWhy(gm.id),
            cover: !!p.onCover,
            coverBusy,
            onOpen: open,
            onCopy: () => {
              void copyFrame(gm, itemOf(p.table, mn), toast);
            },
            onLike: () => {
              void setLike(gm.id, [{ n: mn, ms: p.table.times[mn] ?? 0 }], !liked(mn), toast);
            },
            onCover: () => toCover(mn),
            onReveal: () => {
              void (
                lastSaved ? api.revealMovie(lastSaved) : grabApi.dir(p.movie).then((d) => api.revealMovie(d))
              ).catch((e) => toast({ kind: "bad", title: "เปิดโฟลเดอร์ไม่ได้", detail: String(e) }));
            },
          })}
        />
      )}
      {view.big && <RestViewer view={view} movie={p.movie} table={p.table} fr={p.fr} n={p.n} />}
    </>
  );
}
