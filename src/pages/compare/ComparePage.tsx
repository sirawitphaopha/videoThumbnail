/* หน้าเทียบเฟรมจากหลายไฟล์ เปิดจากหัวใจของเฟรมหรือคลิกขวาหนัง ไม่มีปุ่มในเมนู (แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 4.1)
   ภาพที่เทียบเป็นภาพจริงของไฟล์ ปรับอะไรกับภาพ เขียนบอกบนภาพทุกครั้ง · หน้านี้ไม่แก้ไฟล์หนัง */
import { useEffect } from "react";
import "../../styles/compare.css";
import { setFull, useFullscreen } from "../../lib/fullscreen";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { frameBeside, stepped, type Frame } from "../../lib/compare/timing";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import { useFileDrop } from "../encode/useFileDrop";
import { useSame } from "../scene/useSame";
import CompareBar from "./CompareBar";
import { CompareEmpty, CompareSkeleton } from "./CompareEmpty";
import CompareStage from "./CompareStage";
import CompareTop from "./CompareTop";
import FileCards from "./FileCards";
import FrameStrip from "./FrameStrip";
import ScorePanel from "./score/ScorePanel";
import { useScore } from "./score/useScore";
import { useCompare } from "./useCompare";
import { useLinks } from "./useLinks";
import { useLook } from "./useLook";
import { useModes } from "./useModes";
import { useShots } from "./useShots";

/** ไฟล์ที่เทียบ ตัวแรกคือต้นฉบับ · at เวลาของเฟรมที่เปิดมา หน่วยวินาที · on ไฟล์ที่เห็นก่อน ไม่บอกคือต้นฉบับ
    frames รายการเฟรมที่หน้าที่ส่งมาเลือกไว้แล้ว ไม่ต้องหาเฟรมทั้งเรื่อง */
export type CompareReq = { files: { path: string; id?: string }[]; at?: number; on?: string; frames?: Frame[] };

export function useComparePage(req: CompareReq | null, onConsumed: () => void, active: boolean) {
  const cmp = useCompare(req, onConsumed),
    links = useLinks(cmp),
    modes = useModes(cmp),
    shots = useShots(cmp, links, active, modes),
    score = useScore(cmp, links),
    { doc, fps, base } = cmp,
    { shown, world, pts } = shots,
    look = useLook(shown?.mode === "side" ? shown.cells.length : 1, {
      w: world?.width || base?.facts.width || 1920,
      h: world?.height || base?.facts.height || 1080,
    }),
    at = doc.at ?? 0;
  return {
    active,
    cmp,
    links,
    modes,
    shots,
    score,
    look,
    /** เดินทีละเฟรมพร้อมกันทุกไฟล์ */
    step: (dir: 1 | -1) => cmp.go(stepped(at, pts, fps, dir)),
    /** เฟรมก่อนหน้ากับถัดไปในรายการ */
    before: frameBeside(doc.frames, at, fps, -1),
    after: frameBeside(doc.frames, at, fps, 1),
  };
}
export type ComparePg = ReturnType<typeof useComparePage>;

/** กดปุ่มด้วยเมาส์แล้วปล่อยโฟกัส ลูกศรกับแถบปุ่มตอนเต็มจอจึงไม่ค้างอยู่กับปุ่มที่เพิ่งกด · กดด้วยแป้น detail เป็นศูนย์ */
const letGo = (e: React.MouseEvent) => {
  if (e.detail) (e.target as HTMLElement).closest("button")?.blur();
};

export default function ComparePage({ req, onConsumed }: { req: CompareReq | null; onConsumed: () => void }) {
  const active = usePageActive(),
    activeRef = usePageActiveRef(),
    pg = useComparePage(req, onConsumed, active),
    { cmp, modes, look } = pg,
    { files } = cmp.doc,
    [full] = useFullscreen(),
    onGo = useSame(cmp.go),
    onAdd = useSame(cmp.addFrame),
    onDrop = useSame(cmp.dropFrame),
    onAgain = useSame(cmp.pickAgain),
    over = useFileDrop((paths) => void cmp.add(paths)),
    state = cmp.opening ? "opening" : !files.length ? "empty" : files.length === 1 ? "one" : "ready";
  useHotkeys(
    files.length
      ? [
          ...[0, 1, 2, 3].map((i) => hk(`cmp.file-${i + 1}`, () => files[i] && modes.pick(files[i].path))),
          hk("cmp.file-next", () => modes.turn(1)),
          hk("cmp.file-prev", () => modes.turn(-1)),
          hk("cmp.frame-next", () => pg.after && cmp.go(pg.after.at)),
          hk("cmp.frame-prev", () => pg.before && cmp.go(pg.before.at)),
          hk("cmp.step-next", () => pg.step(1)),
          hk("cmp.step-prev", () => pg.step(-1)),
          hk("cmp.fit", look.toFit),
          hk("cmp.real", look.toReal),
          hk("cmp.smooth", look.toggleSmooth),
          hk("cmp.diff", modes.toggleDiff),
          hk("cmp.full", () => void setFull(!full)),
        ]
      : [],
    activeRef,
  );
  // ไปหน้าอื่นทั้งที่เต็มจออยู่ แถบชื่อกับเมนูต้องกลับมา
  useEffect(() => {
    if (!active) void setFull(false);
  }, [active]);
  return (
    <div
      className="cmppage"
      onClick={letGo}
      data-comparepage
      data-state={state}
      data-files={files.length}
      data-drop={over || undefined}
    >
      <CompareTop pg={pg} />
      {state === "opening" ? (
        <CompareSkeleton />
      ) : state === "empty" ? (
        <CompareEmpty pg={pg} />
      ) : (
        <>
          <FileCards pg={pg} />
          <CompareBar pg={pg} />
          <CompareStage pg={pg} />
          {pg.score.open && <ScorePanel score={pg.score} at={cmp.doc.at ?? 0} onGo={onGo} />}
          <FrameStrip
            path={cmp.doc.base}
            frames={cmp.doc.frames}
            at={cmp.doc.at ?? 0}
            index={cmp.index}
            picking={cmp.picking}
            active={active}
            onGo={onGo}
            onAdd={onAdd}
            onDrop={onDrop}
            onAgain={onAgain}
          />
        </>
      )}
    </div>
  );
}
