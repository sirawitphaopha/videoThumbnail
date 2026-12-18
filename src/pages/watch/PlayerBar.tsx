/* แถบปุ่มใต้ภาพของหน้าดูหนัง (BUGS ข้อ 170 ขั้น 3) เส้นเวลา ปุ่มเล่น เดินทีละเฟรม เวลา ความดัง แทร็ก โหมดเลือกช่วง เต็มจอ
   โหมดเลือกช่วงอยู่ข้างเส้นเวลา (ROADMAP 28.28.5) เปิดแล้วกดเส้นเวลาได้ช่วงย้อน 1 วินาที ไปข้างหน้า 4 วินาที */
import InfoTip from "../../components/InfoTip";
import type { Tip } from "../../lib/codecAdv";
import { FixedTime } from "../../components/ui";
import { IbJumpEnd, IbJumpStart, IbFrameNext, IbFramePrev, IbPause, IbPlay, IbRange, IcExpand, IcFrames } from "../../components/icons";
import { keyLabel } from "../../lib/keymap";
import { setRange, setRangeMode, setVolume, fileSec, firstMs } from "../../lib/watchJob";
import { useChapters } from "./useChapters";
import { clock, spanMs } from "../framegrab/grabCalc";
import { Framerate } from "../../lib/vidFrames";
import { scenesOf, sceneStep, snapTo, useSceneSt } from "../../lib/sceneJob";
import Timeline from "./Timeline";
import type { WatchCtx } from "./useWatch";
import { fillTip, tip } from "../../lib/tips";

const DROP_TIP: Tip = tip("PlayerBar.DROP_TIP");
const rangeTip = (): Tip => (fillTip(tip("PlayerBar.rangeTip"), { markIn: keyLabel("watch.mark-in"), markOut: keyLabel("watch.mark-out") }));

/** อัตราเฟรมโดยประมาณระหว่างรอตารางเฟรม ใช้แปลงตำแหน่งบนเส้นเวลาเท่านั้น ไม่ขึ้นจอ */
const ROUGH_FPS = 25;

export function PlayerBar({ pg, onFull, full, onGrab }: { pg: WatchCtx; onFull: () => void; full: boolean; onGrab: () => void }) {
  const { w, durMs, frame, ready, seekMs, toggle, step } = pg;
  // hook ต้องเรียกก่อนบรรทัดออกก่อน (ผู้ช่วยตรวจทาน ข้อ 16)
  void useSceneSt().ver;
  const chs = useChapters(w.movie);
  const t = w.table;
  // ตารางเฟรมยังไม่มา ใช้อัตราเฟรมโดยประมาณให้เส้นเวลาเลื่อนได้ก่อน ปุ่มที่ต้องใช้เลขเฟรมจริงรอตาราง (BUGS ข้อ 682.2)
  const count = t ? pg.count : Math.max(1, Math.round((durMs / 1000) * ROUGH_FPS));
  const fr = pg.fr ?? Framerate.fps(ROUGH_FPS, count);
  if (!fr || !w.movie) return null;
  const noTable = t ? undefined : w.load === "err" ? "ใช้ปุ่มนี้กับเรื่องนี้ไม่ได้" : "ยังไม่พร้อม รอสักครู่";
  // เวลาบทจาก ffprobe เป็นเวลาจริงในไฟล์ แปลงเป็นเวลานับจากเฟรมแรกของเส้นเวลา (BUGS ข้อ 177.3)
  const chapters = chs.map((c) => ({ ms: firstMs(t, t ? c.start - t.start : c.start), title: c.title }));
  const wait = ready ? undefined : "กำลังเปิดหนัง รอสักครู่";
  // จุดเปลี่ยนฉาก keyframe ในหนังก่อน แบบละเอียดถ้าหาไว้แล้ว (ROADMAP 28.25.3 28.25.4) · ส่งทุกจุด เส้นเวลาเว้นขีดที่ชิดกันเอง
  // (BUGS ข้อ 175.100 "ทำไมหนังเราไม่มีเเถบคีย์เฟรมแบบนี้" เดิมเกิน 1,500 จุดไม่วาดเลย หนังยาวสองชั่วโมงไม่มีขีด)
  const sc = t ? scenesOf(t) : { list: [], precise: false };
  const ticks = sc.list;
  const snap = (n: number) => snapTo(sc.list, n, Math.round(fr.value / 2));
  const jump = (d: 1 | -1) => { if (!t) return; const n = sceneStep(sc.list, frame, d); if (n != null) pg.seekFrame(n); };
  const r = w.range;
  return (
    <div className="wbar" data-wbar data-overmpv={full ? "" : undefined}>
      <Timeline movie={w.movie} fr={fr} count={count} durMs={durMs} posMs={w.posMs} toFile={(ms) => fileSec(t, ms)} keys={t?.keys ?? []} rough={!t}
        ticks={ticks} chapters={chapters} likes={pg.movieRec?.likes?.map((l) => l.n)} snap={snap} range={r} rangeMode={w.rangeMode && !!t} onSeek={seekMs} onRange={setRange} label="ตำแหน่งในหนัง"
        aspect={t?.w && t.h ? t.w / t.h : undefined} />{/* สัดส่วนของหนัง กรอบภาพตัวอย่างกว้างเท่าภาพจริง เดิมใช้ 16:9 หนังจอกว้างโดนย่อมีขอบดำ (BUGS ข้อ 175.70) */}
      <div className="wrow">
        <div className="wgrp">
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => step(-1)} aria-label="ถอยหลังหนึ่งเฟรม" title={`ถอยหลังหนึ่งเฟรม (${keyLabel("watch.prev")})`} data-wstep="-1"><IbFramePrev /></button>
          <button type="button" className="btn btn-main btn-icon wplay" onClick={toggle} aria-disabled={!!wait} title={wait ?? `${w.playing ? "หยุดชั่วคราว" : "เล่น"} (${keyLabel("watch.play")})`} aria-label={w.playing ? "หยุดชั่วคราว" : "เล่น"} data-wplay={w.playing ? "pause" : "play"}>{w.playing ? <IbPause /> : <IbPlay />}</button>
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => step(1)} aria-label="เดินหน้าหนึ่งเฟรม" title={`เดินหน้าหนึ่งเฟรม (${keyLabel("watch.next")})`} data-wstep="1"><IbFrameNext /></button>
          <span className="wtime" data-wtime><FixedTime t={clock(w.posMs)} longest={clock(9 * 3_600_000)} /><span className="wsep">จาก</span><FixedTime t={clock(durMs, false)} longest={clock(9 * 3_600_000, false)} /></span>
          {/* จองที่ให้เลขเฟรมยาวสุดของหนังเรื่องนี้ เลขยาวขึ้นแล้วของข้าง ๆ ไม่ขยับ (BUGS ข้อ 175.68 "กันที่ไว้ให้ตัวเลข") */}
          <span className="small wfno" style={{ minWidth: `${"เฟรม 999,999".length + 1}ch` }} data-wframe>เฟรม {t ? frame.toLocaleString("en-US") : "–"}</span>
          {/* เฟรมที่ตกตอนเล่น เครื่องวาดไม่ทันจึงข้ามไป ภาพกระตุก มีตกขึ้นสีส้ม (BUGS ข้อ 175.59 "เล่นหนังเเล้วมัน lag ให้ระบบมันเเสดงเฟรมที่ติดลบด้วย") */}
          <span className={"small wdrop" + (w.drop > 0 ? " bad" : "")} data-wdrop={w.drop}><span className="wdropn">ตก {w.drop.toLocaleString("en-US")}</span><InfoTip title="เฟรมที่ตก" tip={DROP_TIP} /></span>
          <button type="button" className="btn btn-ghost btn-icon wneed" aria-disabled={!!noTable || undefined} onClick={() => jump(-1)} aria-label="ไปฉากก่อนหน้า" title={noTable ?? `ไปฉากก่อนหน้า (${keyLabel("watch.scene-prev")}) จุดเปลี่ยนฉากจาก${sc.precise ? "การหาแบบละเอียด" : " keyframe ในตัวหนัง"}`} data-wscene="-1"><IbJumpStart /></button>
          <button type="button" className="btn btn-ghost btn-icon wneed" aria-disabled={!!noTable || undefined} onClick={() => jump(1)} aria-label="ไปฉากถัดไป" title={noTable ?? `ไปฉากถัดไป (${keyLabel("watch.scene-next")})`} data-wscene="1"><IbJumpEnd /></button>
        </div>
        {/* ช่วงที่เลือกอยู่ในแถวปุ่ม ไม่กินแถวของตัวเอง คำแนะนำวิธีเลือกช่วงอยู่ในกล่อง ⓘ ข้างปุ่มเลือกช่วง (BUGS ข้อ 175.56 "เอาคำบรรยายไปไว้ที่อื่น กินที่") */}
        {r && <span className="small wrinfo" data-wrangeinfo="1">ช่วง {clock(fr.timeAt(r.a))} ถึง {clock(fr.timeAt(r.b + 1))} ยาว {(spanMs(fr, r) / 1000).toFixed(1)} วินาที</span>}
        <span className="wfill" />
        <div className="wgrp">
          <button type="button" className={"btn btn-ghost btn-sm wneed" + (w.rangeMode ? " on" : "")} aria-pressed={w.rangeMode} aria-disabled={!!noTable || undefined} onClick={() => { if (!noTable) setRangeMode(!w.rangeMode); }}
            title={noTable ?? `เลือกช่วงบนเส้นเวลา (${keyLabel("watch.range")})`} data-wrangemode><IbRange />เลือกช่วง</button>
          <InfoTip title="โหมดเลือกช่วง" tip={rangeTip()} />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onGrab} title={r ? "แตกทุกเฟรมในช่วงที่เลือกแล้วไปหน้าเฟรม" : "ยังไม่ได้เลือกช่วง กดแล้วโปรแกรมจะถามช่วงเวลาก่อน"} data-wgrab><IcFrames size={15} />แตกเฟรม</button>
        </div>
        <div className="wgrp">
          {/* ไอคอนลำโพงแบบแถบเล่นเสียงของหน้ากราฟ ตัวเลขเปอร์เซ็นต์ดูได้ตอนชี้ ใส่ตัวเลขแล้วแถวปุ่มล้นหน้าต่าง 1280 บอกว่าเป็นที่ปรับเสียง (BUGS ข้อ 175.51 "ไหน icon ที่บ่งบอกว่ามันคือที่เพิ่มเสียง") */}
          <label className="gp-vol" title={`ความดัง ${w.volume}%`} data-wvolbox>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" fillOpacity=".15" />{w.volume > 0 ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 5 6M21 9l-5 6" />}</svg>
            <input type="range" className="wvol" min={0} max={150} step={1} value={w.volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="ความดัง" title={`ความดัง ${w.volume}%`} data-wvol />
          </label>
          {/* ดรอปดาวน์เลือกเสียงเอาออก เลือกเสียงจากเมนูคลิกขวา (BUGS ข้อ 277 พี่กันสั่ง "ปุ่มเลือกเสียงตรงนี้เอาออก") */}
          {/* ปุ่มเลือกซับย้ายไปอยู่เมนูคลิกขวาบนภาพหนัง ไม่กินที่แถบล่าง (BUGS ข้อ 175.87 "เอาปุ่มซับนี้ออก") */}
          <button type="button" className="btn btn-ghost btn-icon" onClick={onFull} aria-pressed={full} aria-label={full ? "ออกจากเต็มจอ" : "เต็มจอ"} title={`${full ? "ออกจากเต็มจอ" : "เต็มจอ"} (${keyLabel("watch.full")})`} data-wfull><IcExpand /></button>
        </div>
      </div>
    </div>
  );
}
