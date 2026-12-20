/* ส่วนของหน้าเฟรม แถบบน กับเมนูคลิกขวา (BUGS ข้อ 170 ขั้น 4 5 6) */
import { useState } from "react";
import { createPortal } from "react-dom";
import { usePageActive } from "../../lib/pageActive";
import CtxMenu, { type CtxItem } from "../../components/CtxMenu";
import { saveMenuItems } from "../../components/saveMenu";
import { copyItem, coverItem, likeItem, openItem, revealItem } from "../../components/menuItems";
import Dropdown from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { Keep, Seg } from "../../components/ui";
import SaveFormat from "./SaveFormat";
import {
  IbBack,
  IbPencil,
  IbSave,
  IcCoverL,
  IcCoverM,
  IcCoverS,
  IcFolder,
  IcFrames,
  IcWatch,
  IbRange,
  IcClose,
} from "../../components/icons";
import { setDiv, setGrab, setSize, type GrabSize, type GrabTab } from "../../lib/grabJob";
import { pickFile } from "../../lib/api";
import { useLibrary } from "../../lib/library";
import type { Framerate } from "../../lib/vidFrames";
import { clock, countOf, DIVS, shownFrames, spanMs, type Div } from "./grabCalc";
import { closeGrab, type GrabCtx } from "./useGrab";
import type { GrabActs } from "./useGrabActs";
import { tip } from "../../lib/tips";
import { L } from "../../lib/ctxLabels";

/** ค่าพิเศษในดรอปดาวน์ชื่อหนัง เปิดกล่องเลือกไฟล์ */
const PICK = "\u0000pick";
const DIV_TIP = tip("GrabParts.DIV_TIP");

/** ปุ่มกลับหน้าที่ส่งหนังมา ไม่มีหน้าให้กลับเป็นว่าง */
export type GrabBack = { label: string; run: () => void } | null;

export function GrabTop({
  pg,
  acts,
  likes,
  onAsk,
  back,
}: {
  pg: GrabCtx;
  acts: GrabActs;
  likes: number;
  onAsk: () => void;
  back?: GrabBack;
}) {
  const { g, fr } = pg;
  const shelf = useLibrary().movies.filter((m) => !m.missing);
  // แถวชื่อไฟล์กับปุ่มขึ้นแถบชื่อโปรแกรมตอนหน้าเฟรมเปิดอยู่ แบบหน้าดูหนัง (BUGS ข้อ 180 พี่กันสั่ง "ย้ายไปบาร์")
  const active = usePageActive();
  const [ttl] = useState(() => document.querySelector<HTMLElement>("[data-ttl-slot]"));
  if (!g.movie) return null;
  const name = g.movie.split(/[\\/]/).pop() ?? g.movie;
  const r = g.range;
  const fps = fr ? Math.round(fr.value * 1000) / 1000 : 0;
  const divOpts = DIVS.map((d) => ({
    value: String(d),
    label: d === 1 ? "ทุกเฟรม" : `หาร ${d}`,
    note: r
      ? `${shownFrames(r, d as Div).length.toLocaleString("en-US")} ภาพ`
      : fps
        ? `${Math.round(fps / d)} ต่อวินาที`
        : undefined,
  }));
  const tabs: { value: GrabTab; label: string }[] = [
    { value: "grid", label: "ตารางเฟรม" },
    { value: "likes", label: likes ? `เฟรมที่ชอบ ${likes}` : "เฟรมที่ชอบ" },
    { value: "scenes", label: "ฉากทั้งเรื่อง" },
  ];
  return (
    <div className="gtop" data-gtop>
      {active &&
        ttl &&
        createPortal(
          <div className="gtop-row gtop-bar" data-gtopbar>
            {back && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={back.run} data-gback>
                <IbBack size={14} />
                {back.label}
              </button>
            )}
            {/* กดชื่อหนังแล้วเลือกเรื่องใหม่จากชั้นวางหรือจากเครื่องได้เลย ไม่ต้องปิดหนังก่อน (BUGS ข้อ 175.40 "ให้มันเลือกเรื่องใหม่จากตรงนี้ด้วยสิ") */}
            <div className="gname" title={g.movie} data-gname>
              <IcFolder size={18} />
              <Dropdown
                label="หนังที่เปิด"
                search
                stretch
                hint="พิมพ์ค้นชื่อหนัง"
                value={g.movie}
                display={() => name}
                options={[
                  { value: PICK, label: "เลือกไฟล์จากเครื่อง" },
                  ...(shelf.some((m) => m.path === g.movie) ? [] : [{ value: g.movie, label: name }]),
                  ...shelf.map((m) => ({
                    value: m.path,
                    label: m.name,
                    note: m.likes?.length ? `หัวใจ ${m.likes.length}` : undefined,
                  })),
                ]}
                onChange={(v) => {
                  if (v === PICK) void pickFile("movie").then((x) => x && pg.openMovie(x, null));
                  else if (v !== g.movie) pg.openMovie(v, shelf.find((m) => m.path === v)?.id ?? null);
                }}
              />
            </div>
            {r && fr && (
              <span className="small grange" data-grange>
                {clock(fr.timeAt(r.a))} ถึง {clock(fr.timeAt(r.b + 1))} ยาว {(spanMs(fr, r) / 1000).toFixed(1)} วินาที{" "}
                {countOf(r).toLocaleString("en-US")} เฟรม
              </span>
            )}
            <span className="gspace" />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onAsk}
              aria-disabled={!g.table}
              title={g.table ? "เลือกช่วงเวลาใหม่ ช่วงเดิมถูกแทนที่" : "กำลังอ่านเวลาของเฟรม"}
              data-gask
            >
              <Keep all={["เปลี่ยนช่วง", "เลือกช่วงเวลา"]} icon={<IbRange size={15} />}>
                {r ? "เปลี่ยนช่วง" : "เลือกช่วงเวลา"}
              </Keep>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={acts.watchHere}
              title={r ? "ดูหนังที่จุดเริ่มของช่วงนี้ในหน้าดูหนัง" : "ดูหนังเรื่องนี้ในหน้าดูหนัง แล้วกดแตกเฟรมตรงฉากที่ต้องการ"}
              data-gwatch
            >
              <Keep all={["ดูหนังตรงนี้", "ดูหนัง"]} icon={<IcWatch size={15} />}>
                {r ? "ดูหนังตรงนี้" : "ดูหนัง"}
              </Keep>
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={closeGrab}
              title="ปิดหนังเรื่องนี้ กลับหน้าเลือกเรื่อง"
              data-gclose
            >
              <IcClose size={15} />
              ปิดหนัง
            </button>
          </div>,
          ttl,
        )}
      {/* ตอนอยู่ในส่วนเลือกช่วง แถวแท็บกับขนาดภาพซ่อนไว้ ยังไม่มีเฟรมให้ใช้ (BUGS ข้อ 180.5 "ตอนอยู่ในหน้าเลือกเเตกเฟรม เอาปุ่มนี้ยังไม่เเสดง ซ้อนไว้") */}
      {/* ตอนโครงจางของส่วนเลือกช่วงก็ซ่อน เดิมแถวนี้ขึ้นแล้วโครงจางต่ำกว่าหน้าจริง 29 จุด ข้อมูลมาแล้วหน้ากระโดด (BUGS ข้อ 201.2.1 เจอตอนเขียนข้อตรวจข้อ 184) */}
      {!g.ask && !(g.askNext && g.load === "busy") && (
        <div className="gtop-row">
          <Seg
            small
            label="แท็บของหน้าเฟรม"
            value={g.tab}
            onChange={(v) => setGrab({ tab: v as GrabTab, view: null })}
            options={tabs}
          />
          {g.tab === "grid" && (
            <>
              <span className="gdiv">
                <Dropdown
                  label="เฟรมที่แสดง"
                  value={String(g.div)}
                  options={divOpts}
                  onChange={(v) => setDiv(Number(v) as Div)}
                />
                <InfoTip title="เฟรมที่แสดงในตาราง" tip={DIV_TIP} />
              </span>
              {/* ไอคอนสี่เหลี่ยมสามขนาดเหมือนปุ่มขนาดปกของชั้นวาง (BUGS ข้อ 175.46 "icon ล่ะ") */}
              <Seg
                small
                label="ขนาดภาพเล็ก"
                value={g.size}
                onChange={(v) => setSize(v as GrabSize)}
                options={[
                  {
                    value: "s",
                    label: (
                      <>
                        <IcCoverS />
                        เล็ก
                      </>
                    ),
                  },
                  {
                    value: "m",
                    label: (
                      <>
                        <IcCoverM />
                        กลาง
                      </>
                    ),
                  },
                  {
                    value: "l",
                    label: (
                      <>
                        <IcCoverL />
                        ใหญ่
                      </>
                    ),
                  },
                ]}
              />
              {g.thumbBusy && (
                <span className="small" data-gthumbbusy>
                  กำลังแตกเฟรม {Object.keys(g.thumbs).length.toLocaleString("en-US")} จาก{" "}
                  {r ? countOf(r).toLocaleString("en-US") : 0}
                </span>
              )}
            </>
          )}
          <span className="gspace" />
          {g.tab === "grid" && g.sel.length > 0 && (
            <>
              <span className="small" data-gselcount>
                เลือก {g.sel.length.toLocaleString("en-US")} ภาพ
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={acts.clearSel} data-gselclear>
                เลิกเลือก
              </button>
              <SaveFormat />
              <button type="button" className="btn btn-main btn-sm" onClick={() => void acts.save(g.sel)} data-gselsave>
                <IbSave size={15} />
                บันทึก {g.sel.length.toLocaleString("en-US")} ภาพ ({acts.fmt})
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** แท็บตารางเฟรมตอนยังไม่เลือกช่วง (กดยกเลิกหน้าต่างเลือกช่วง) · เดิมขึ้นบรรทัดเล็กบรรทัดเดียว หน้าที่เหลือว่าง ไม่มีทางไปต่อ (BUGS ข้อ 175.5)
    มีปุ่มสามทาง เลือกช่วงเวลา ดูหนังแล้วกดแตกเฟรมตรงฉากที่ชอบ ดูภาพแรกของทุกฉากในแท็บฉากทั้งเรื่อง */
/** กล่องตอนยังไม่เลือกช่วง · ปุ่มดูฉากทั้งเรื่องที่แคลร์ใส่เองตอนทำข้อ 175.5 เอาออกแล้ว พี่กันไม่ได้ขอ (BUGS ข้อ 175.39) */
export function NoRange(p: { ready: boolean; onAsk: () => void; onWatch: () => void }) {
  return (
    <div className="gempty" data-gnorange>
      <IcFrames size={28} />
      <b>ยังไม่ได้เลือกช่วงเวลาที่จะแตกเฟรม</b>
      <span className="small" style={{ whiteSpace: "pre-line" }}>
        {"เลือกช่วงไม่เกิน 10 วินาทีบนเส้นเวลา หรือเปิดดูหนังแล้วกดแตกเฟรมตรงฉากที่ชอบ"}
      </span>
      <div className="gempty-btns">
        <button
          type="button"
          className={"btn " + (p.ready ? "btn-main" : "btn-wait")}
          onClick={() => {
            if (p.ready) p.onAsk();
          }}
          aria-disabled={!p.ready || undefined}
          title={p.ready ? undefined : "กำลังอ่านเวลาของเฟรม"}
          data-gempty-ask
        >
          <IcFrames size={15} />
          เลือกช่วงเวลา
        </button>
        <button type="button" className="btn btn-ghost" onClick={p.onWatch} data-gempty-watch>
          <IcWatch size={15} />
          ดูหนัง
        </button>
      </div>
    </div>
  );
}

/** เมนูคลิกขวาบนภาพเดียว (ตาราง ภาพขยาย แท็บเฟรมที่ชอบ) · grabFrame หรือ likes */
export function FrameMenu(p: {
  menu: "grabFrame" | "likes";
  x: number;
  y: number;
  n: number;
  fr: Framerate;
  acts: GrabActs;
  viewing: boolean;
  withSub: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { acts, n } = p;
  const go = (f: () => void) => () => {
    p.onClose();
    f();
  };
  const liked = acts.likedSet.has(n);
  const groups: CtxItem[][] = [
    [openItem({ why: p.viewing ? "ขยายอยู่แล้ว" : null, run: go(p.onOpen) })],
    // ข้อบันทึกภาพตัวกลาง components/saveMenu.tsx เลือกชนิดไฟล์ได้ทุกจุด (BUGS ข้อ 203.49) · หนัง HDR หรือ 10 บิตมีข้อ 10 บิตแยก
    [
      ...saveMenuItems({
        fi: acts.fi,
        rich: !!(acts.color?.hdr || acts.color?.deep),
        fmtWhy: (f) => acts.fmtWhy(n, p.withSub, f),
        onSave: (f, q) => {
          p.onClose();
          void acts.save([n], p.withSub, f, q);
        },
      }),
      // คัดลอก ส่งไปเป็นปก หัวใจ เปิดโฟลเดอร์ ตัวกลาง components/menuItems.tsx (BUGS ข้อ 203.53)
      ...(p.menu === "grabFrame"
        ? [
            copyItem({ run: go(() => void acts.copy(n, p.withSub)) }),
            coverItem({ why: acts.coverWhy(n), run: go(() => acts.cover(n)) }),
          ]
        : []),
      p.menu === "likes"
        ? likeItem({
            id: "unlike",
            liked: true,
            why: liked ? acts.likeWhy : "เฟรมนี้ไม่ได้กดหัวใจ",
            run: go(() => acts.like([n], false)),
          })
        : likeItem({ liked, why: acts.likeWhy, run: go(() => acts.toggleLike(n)) }),
    ],
    [
      { id: "watch", label: L("watch2"), icon: <IcWatch size={15} />, run: go(() => acts.watch(n)) },
      revealItem({ run: go(() => void acts.reveal()) }),
      { id: "rename", label: L("rename2"), icon: <IbPencil size={15} />, why: acts.renameWhy, run: go(acts.rename) },
    ],
  ];
  return (
    <CtxMenu
      menu={p.menu}
      title={`เฟรม ${n.toLocaleString("en-US")} เวลา ${clock(p.fr.timeAt(n))}`}
      x={p.x}
      y={p.y}
      groups={groups}
      onClose={p.onClose}
      attrs={{ "data-gmenu": p.menu }}
    />
  );
}

/** เมนูคลิกขวาตอนเลือกหลายภาพ บันทึกได้ คัดลอกไม่ได้ (28.24.6) */
export function MultiMenu(p: { x: number; y: number; ns: number[]; acts: GrabActs; onClose: () => void }) {
  const go = (f: () => void) => () => {
    p.onClose();
    f();
  };
  const groups: CtxItem[][] = [
    [
      ...saveMenuItems({
        fi: p.acts.fi,
        label: L("saveSelN", { n: p.ns.length }),
        onSave: (f, q) => {
          p.onClose();
          void p.acts.save(p.ns, false, f, q);
        },
      }), // ตัวกลาง เลือกชนิดไฟล์ได้ (BUGS ข้อ 203.49)
      copyItem({ why: "คัดลอกได้ทีละภาพ เลือกภาพเดียวแล้วคลิกขวาอีกครั้ง", run: () => {} }),
    ],
    [
      likeItem({ liked: false, label: L("like3"), why: p.acts.likeWhy, run: go(() => p.acts.like(p.ns, true)) }),
      likeItem({
        id: "unlike",
        liked: true,
        label: L("unlike"),
        why: p.acts.likeWhy,
        run: go(() => p.acts.like(p.ns, false)),
      }),
    ],
    [{ id: "clear", label: L("clear"), run: go(p.acts.clearSel) }],
  ];
  return (
    <CtxMenu
      menu="grabMulti"
      title={`เลือก ${p.ns.length} ภาพ`}
      x={p.x}
      y={p.y}
      groups={groups}
      onClose={p.onClose}
      attrs={{ "data-gmenu": "grabMulti" }}
    />
  );
}
