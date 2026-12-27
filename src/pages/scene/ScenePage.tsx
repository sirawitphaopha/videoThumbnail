/* หน้าฉาก เมนูย่อยใต้ดูหนัง (BUGS ข้อ 1112 · แผน docs/PLAN-2026-12-23-ระบบ-encode.md ชั้น 2.2 · มอคอัป docs/mockups/scene-page.html)
   หน้านี้แก้แค่ข้อมูลฉาก ไม่แตะไฟล์หนัง · ตัวเล่นยืมจากหน้าดูหนัง ออกไปแล้วหน้านั้นอยู่เวลาเดิม */
import { useEffect } from "react";
import "../../styles/watch.css";
import "../../styles/scene.css";
import type { GrabReq } from "../../lib/grabJob";
import { useHotkeys } from "../../lib/hotkeys";
import { hk } from "../../lib/keymap";
import { usePageActive, usePageActiveRef } from "../../lib/pageActive";
import type { SceneTagGroup } from "../../lib/scene/tagCalc";
import { sceneStep } from "../../lib/sceneJob";
import { keyFrom } from "../watch/keyJump";
import { getWatchPrefs } from "../../lib/watchPrefs";
import AnimWindow from "./anim/AnimWindow";
import CutWindow from "./cut/CutWindow";
import { letGo } from "./letGo";
import RemoveAsk from "./RemoveAsk";
import SceneBar from "./SceneBar";
import SceneEmpty from "./SceneEmpty";
import ScenePanel from "./ScenePanel";
import SceneStage from "./SceneStage";
import SceneTop from "./SceneTop";
import { useScenePage } from "./useScenePage";

/** เปิดหนังเรื่องไหน ฉากไหน จากหน้าอื่น */
/** scene เลือกฉากนี้ให้เลย · anim เปิดหน้าต่างทำภาพเคลื่อนไหวของฉากนั้นต่อ */
/** play เล่นทุกฉากของท่าหรือแท็กนี้ต่อกันทันที ไม่ได้เปิดเรื่องไหนเป็นพิเศษ (เมนูท่า BUGS ข้อ 1232) */
export type SceneReq =
  { path: string; id?: string; scene?: string; anim?: boolean; play?: undefined } | { play: SceneTagGroup };
/** ไปหน้าดูหนังที่เวลาเดียวกัน กับส่งช่วงไปแตกเฟรม · onEncode ไปดูคิวหลังส่งฉากไปเข้ารหัส
    onOcr เปิดเรื่องนี้ในหน้าซับไตเติลเพื่อแปลงซับภาพเป็นตัวหนังสือ */
export type SceneGo = {
  onWatch: () => void;
  onGrab: (r: GrabReq) => void;
  onGallery: () => void;
  onEncode?: () => void;
  onOcr?: (path: string) => void;
};

type PageProps = { req: SceneReq | null; onConsumed: () => void; go: SceneGo };
export default function ScenePage({ req, onConsumed, go }: PageProps) {
  const active = usePageActive(),
    activeRef = usePageActiveRef(),
    pg = useScenePage(active, req, onConsumed, go.onGrab),
    { stage } = pg;
  const jump = (dir: 1 | -1) => {
    const n = sceneStep(pg.cuts, stage.frame, dir);
    if (n !== null) void stage.land(n);
  };
  const toKey = (dir: 1 | -1) => {
    const n = keyFrom(stage.w.table?.keys ?? [], stage.frame, dir, pg.playing ? 12 : 0);
    if (n !== null) void stage.land(n);
  };
  const skip = (dir: 1 | -1) => stage.seekMs(stage.w.posMs + dir * getWatchPrefs().seekSec * 1000);
  useHotkeys(
    pg.gone || !pg.subject
      ? []
      : [
          hk("watch.play", pg.toggle),
          hk("watch.next", () => stage.step(1)),
          hk("watch.prev", () => stage.step(-1)),
          hk("watch.fwd", () => skip(1)),
          hk("watch.back", () => skip(-1)),
          hk("watch.key-next", () => toKey(1)),
          hk("watch.key-prev", () => toKey(-1)),
          hk("watch.mark-in", () => pg.mark("in")),
          hk("watch.mark-out", () => pg.mark("out")),
          hk("watch.scene-next", () => jump(1)),
          hk("watch.scene-prev", () => jump(-1)),
        ],
    activeRef,
  );
  // เข้ามาจากเมนูซ้าย โฟกัสค้างที่ปุ่มเมนู
  useEffect(() => {
    if (active) (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-nav]")?.blur();
  }, [active]);
  // แผงรวมเปิดอยู่ เลิกทำลำดับที่เพิ่งสลับ ไม่ไปย้อนฉากที่มองไม่เห็น
  useHotkeys([hk("scene.undo", () => void (pg.join.open ? pg.join.undo() : pg.set.undo()))], activeRef);

  if (!pg.subject && !pg.asking)
    return (
      <div className="scenepage" data-scenepage data-state={pg.broken ? "broken" : pg.failed ? "failed" : "empty"}>
        <SceneEmpty pg={pg} onWatch={go.onWatch} />
      </div>
    );
  /** หน้านี้แค่ซ่อนตอนไปหน้าอื่น หน้าต่างที่เสร็จงานแล้วต้องปิดก่อน ไม่งั้นกลับมาเจอของเดิมค้าง (BUGS ข้อ 1140) */
  const leave = (close: () => void, to: () => void) => () => {
    close();
    to();
  };
  const away = {
    onGallery: leave(pg.closeCut, go.onGallery),
    ...(go.onEncode && { onEncode: leave(pg.closeCut, go.onEncode) }),
  };
  return (
    <div
      className="scenepage"
      onClick={letGo}
      data-scenepage
      data-state={pg.gone ? "gone" : pg.ready ? "ready" : "loading"}
      data-sp-sel={pg.cur?.id}
    >
      <SceneTop pg={pg} onWatch={go.onWatch} />
      <div className="sp-main">
        <SceneStage pg={pg} />
        <ScenePanel pg={pg} go={go} />
      </div>
      <SceneBar pg={pg} />
      {pg.anim && <AnimWindow req={pg.anim} onClose={pg.closeAnim} onGallery={leave(pg.closeAnim, go.onGallery)} />}
      {pg.cutting && pg.subject && (
        <CutWindow s={pg.cutting} title={pg.subject.title} onClose={pg.closeCut} go={away} />
      )}
      {pg.asking && (
        <RemoveAsk
          s={pg.asking}
          onClose={pg.closeAsk}
          onGo={(trash) => {
            pg.closeAsk();
            void pg.drop(pg.asking!, trash);
          }}
        />
      )}
    </div>
  );
}
