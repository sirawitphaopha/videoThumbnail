/* แถบปุ่มใต้ภาพของหน้าดูหนัง (BUGS ข้อ 170 ขั้น 3) เส้นเวลา ปุ่มเล่น เดินทีละเฟรม เวลา ความดัง แทร็ก โหมดเลือกช่วง เต็มจอ
   โหมดเลือกช่วงอยู่ข้างเส้นเวลา (ROADMAP 28.28.5) เปิดแล้วกดเส้นเวลาได้ช่วงย้อน 1 วินาที ไปข้างหน้า 4 วินาที */
import Dropdown, { type DdOption } from "../../components/Dropdown";
import InfoTip from "../../components/InfoTip";
import { FixedTime } from "../../components/ui";
import { IbJumpEnd, IbJumpStart, IbFrameNext, IbFramePrev, IbPause, IbPlay, IbRange, IcExpand, IcFrames } from "../../components/icons";
import { vidApi } from "../../lib/api";
import { keyLabel } from "../../lib/keymap";
import { setRange, setRangeMode, setVolume, setWatch, fileSec } from "../../lib/watchJob";
import { clock, spanMs } from "../framegrab/grabCalc";
import { scenesOf, sceneStep, snapTo, useSceneSt } from "../../lib/sceneJob";
import Timeline from "./Timeline";
import type { WatchCtx } from "./useWatch";

const RANGE_TIP = { w: "เปิดแล้วกดเส้นเวลาตรงไหน จะได้ช่วงที่เริ่มก่อนจุดนั้น 1 วินาทีและจบหลังจุดนั้น 4 วินาที ลากปลายสองข้างของแถบสีปรับได้ แต่ยาวไม่เกิน 10 วินาที\nปิดโหมดนี้แล้วคลิกขวาสั่งแตกเฟรม โปรแกรมจะถามช่วงเวลาอีกครั้งก่อนแตก" };

const lang = (l: string) => (l && l !== "und" ? l.toUpperCase() : "");
const trackName = (t: { title: string; lang: string; codec: string; external: boolean }, i: number) =>
  [t.title || lang(t.lang) || `แทร็ก ${i + 1}`, t.external ? "ไฟล์ที่จับคู่" : ""].filter(Boolean).join(" ");

export function PlayerBar({ pg, onFull, full, onGrab }: { pg: WatchCtx; onFull: () => void; full: boolean; onGrab: () => void }) {
  const { w, fr, count, durMs, frame, ready, seekMs, toggle, step } = pg;
  // hook ต้องเรียกก่อนบรรทัดออกก่อน (ผู้ช่วยตรวจทาน ข้อ 16)
  void useSceneSt().ver;
  if (!fr || !w.table || !w.movie) return null;
  const t = w.table;
  const auds = w.tracks.filter((x) => x.kind === "audio"), subs = w.tracks.filter((x) => x.kind === "sub");
  const audOpts: DdOption<string>[] = auds.map((x, i) => ({ value: String(x.id), label: trackName(x, i) }));
  const subOpts: DdOption<string>[] = [{ value: "0", label: "ปิดซับ" }, ...subs.map((x, i) => ({ value: String(x.id), label: trackName(x, i), note: x.image ? "ซับภาพ" : undefined }))];
  const audSel = String(auds.find((x) => x.selected)?.id ?? auds[0]?.id ?? "");
  const subSel = String(subs.find((x) => x.selected)?.id ?? 0);
  const pick = (kind: "audio" | "sub") => (v: string) => {
    setWatch({ tracks: w.tracks.map((x) => (x.kind === kind ? { ...x, selected: String(x.id) === v } : x)) });
    void vidApi.watchTrack(kind, Number(v)).catch(() => {});
  };
  const wait = ready ? undefined : "กำลังเปิดหนัง รอสักครู่";
  // จุดเปลี่ยนฉาก keyframe ในหนังก่อน แบบละเอียดถ้าหาไว้แล้ว (ROADMAP 28.25.3 28.25.4) · ขีดบนเส้นเวลาเฉพาะตอนไม่ถี่เกินจนเป็นแถบทึบ
  const sc = scenesOf(t);
  const ticks = sc.list.length <= 1500 ? sc.list : undefined;
  const snap = (n: number) => snapTo(sc.list, n, Math.round(fr.value / 2));
  const jump = (d: 1 | -1) => { const n = sceneStep(sc.list, frame, d); if (n != null) pg.seekFrame(n); };
  const r = w.range;
  return (
    <div className="wbar" data-wbar>
      <Timeline movie={w.movie} fr={fr} count={count} durMs={durMs} posMs={w.posMs} toFile={(ms) => fileSec(t, ms)} keys={t.keys}
        ticks={ticks} snap={snap} range={r} rangeMode={w.rangeMode} onSeek={seekMs} onRange={setRange} label="ตำแหน่งในหนัง" />
      <div className="wrinfo small" data-wrangeinfo={r ? "1" : "0"}>{r ? `ช่วงที่เลือก ${clock(fr.timeAt(r.a))} ถึง ${clock(fr.timeAt(r.b + 1))} ยาว ${(spanMs(fr, r) / 1000).toFixed(1)} วินาที` : w.rangeMode ? "กดบนเส้นเวลาเพื่อเลือกช่วง ลากปลายแถบสีปรับได้" : "เปิดโหมดเลือกช่วงแล้วกดบนเส้นเวลา หรือกด I กับ O ตั้งจุดเริ่มจุดจบ"}</div>
      <div className="wrow">
        <div className="wgrp">
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => step(-1)} aria-label="ถอยหลังหนึ่งเฟรม" title={`ถอยหลังหนึ่งเฟรม (${keyLabel("watch.prev")})`} data-wstep="-1"><IbFramePrev /></button>
          <button type="button" className="btn btn-main btn-icon wplay" onClick={toggle} aria-disabled={!!wait} title={wait ?? `${w.playing ? "หยุดชั่วคราว" : "เล่น"} (${keyLabel("watch.play")})`} aria-label={w.playing ? "หยุดชั่วคราว" : "เล่น"} data-wplay={w.playing ? "pause" : "play"}>{w.playing ? <IbPause /> : <IbPlay />}</button>
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => step(1)} aria-label="เดินหน้าหนึ่งเฟรม" title={`เดินหน้าหนึ่งเฟรม (${keyLabel("watch.next")})`} data-wstep="1"><IbFrameNext /></button>
          <span className="wtime" data-wtime><FixedTime t={clock(w.posMs)} longest={clock(Math.max(durMs, 3_600_000))} /><span className="wsep">จาก</span><FixedTime t={clock(durMs, false)} longest={clock(Math.max(durMs, 3_600_000), false)} /></span>
          <span className="small wfno" data-wframe>เฟรม {frame.toLocaleString("en-US")}</span>
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => jump(-1)} aria-label="ไปฉากก่อนหน้า" title={`ไปฉากก่อนหน้า (${keyLabel("watch.scene-prev")}) จุดเปลี่ยนฉากจาก${sc.precise ? "การหาแบบละเอียด" : " keyframe ในตัวหนัง"}`} data-wscene="-1"><IbJumpStart /></button>
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => jump(1)} aria-label="ไปฉากถัดไป" title={`ไปฉากถัดไป (${keyLabel("watch.scene-next")})`} data-wscene="1"><IbJumpEnd /></button>
        </div>
        <span className="wfill" />
        <div className="wgrp">
          <button type="button" className={"btn btn-ghost btn-sm" + (w.rangeMode ? " on" : "")} aria-pressed={w.rangeMode} onClick={() => setRangeMode(!w.rangeMode)}
            title={`เลือกช่วงบนเส้นเวลา (${keyLabel("watch.range")})`} data-wrangemode><IbRange />เลือกช่วง</button>
          <InfoTip title="โหมดเลือกช่วง" tip={RANGE_TIP} />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onGrab} title={r ? "แตกทุกเฟรมในช่วงที่เลือกแล้วไปหน้าเฟรม" : "ยังไม่ได้เลือกช่วง กดแล้วโปรแกรมจะถามช่วงเวลาก่อน"} data-wgrab><IcFrames size={15} />แตกเฟรม</button>
        </div>
        <div className="wgrp">
          <input type="range" className="wvol" min={0} max={150} step={1} value={w.volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="ความดัง" title={`ความดัง ${w.volume}%`} data-wvol />
          {auds.length > 1 && <Dropdown label="แทร็กเสียง" value={audSel} options={audOpts} onChange={pick("audio")} />}
          {subs.length > 0 && <Dropdown label="ซับ" value={subSel} options={subOpts} onChange={pick("sub")} />}
          <button type="button" className="btn btn-ghost btn-icon" onClick={onFull} aria-pressed={full} aria-label={full ? "ออกจากเต็มจอ" : "เต็มจอ"} title={`${full ? "ออกจากเต็มจอ" : "เต็มจอ"} (${keyLabel("watch.full")})`} data-wfull><IcExpand /></button>
        </div>
      </div>
    </div>
  );
}
