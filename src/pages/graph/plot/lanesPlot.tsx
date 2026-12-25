/* รูปคลื่นกับความถี่ทุกช่องของหน้ากราฟเสียง (แยกจาก graphPlot.tsx BUGS ข้อ 1194) */
import type { PlotPg } from "./plotTools";
import { dbTxt, label, laneMinH, RAINBOW, RangeTime, TimeRuler, ZOOMS } from "../common";
import { drawAmpRuler, drawWave, lut, sample, WaveStyle } from "../draw";
import { szClampB } from "../useGraphView";
import { WaveIc } from "../graphPrefs";
import Dropdown from "../../../components/Dropdown";
import { composeLanes, drawSpecLane } from "../lanes/drawLanes";
import { FZoom, VZoom } from "../zoom";
import { Overview } from "../lanes/Overview";
import { PLAYBAR_H, PlayHead, seekProps } from "../playBar";
import { Crosshair, Marks } from "../lanes/Marks";
import { Lane, LaneOff } from "../lanes/Lane";
import { LanesFoot } from "./LanesFoot";

/** หัวกราฟ แบบรูปคลื่น แถบซูม ภาพย่อทั้งไฟล์ */
function LanesHead({ pg }: { pg: PlotPg }) {
  const { view, t0, t1, dur, seg, prefs, setPref, zoomBox, ov, th, setCenter, zoom, setZoom, LW, VZ_W } = pg;
  return (
    <div className="plotstick">
      <div className="plothead">
        <span>
          <b>{view === "wave" ? "รูปคลื่นทุกช่อง" : "ความถี่ทุกช่อง"}</b>{" "}
          <span className="prange">
            ช่วง <RangeTime t0={t0} t1={t1} dur={dur} />
          </span>
        </span>
        {/* หัวการ์ดแคบ (จอเล็ก) ตัวเลือกแบบกราฟเป็นดรอปดาวน์ แถบซูมไม่ถูกบีบ (พี่กันสั่ง 11 พ.ย. 2569 "มันบีบเส้นซูมเกินไป ให้เปลี่ยนรูปแบบกราฟเป็นดรอปดาวน์ ถ้าจอมันเล็ก") · สลับด้วย @container ใน app.css */}
        {view === "wave" && (
          <span className="wstyle-seg">
            {seg<WaveStyle>(
              [
                [
                  "aud",
                  <>
                    <WaveIc d="M3 12c2-7 3-7 5 0s3 7 5 0 3-7 5 0 2 4 3 0" />
                    รูปคลื่น
                  </>,
                ],
                [
                  "bars",
                  <>
                    <WaveIc d="M5 9v6M10 5v14M15 8v8M20 10v4" />
                    แท่ง
                  </>,
                ],
                [
                  "real",
                  <>
                    <WaveIc d="M3 12h2V6h2v12h2V4h2v16h2V7h2v10h2V9h2v3h2" />
                    เต็มช่อง
                  </>,
                ],
              ],
              prefs.style,
              (v) => setPref("style", v),
              "data-style",
            )}
          </span>
        )}
        {view === "wave" && (
          <span className="wstyle-dd" data-styledd>
            <Dropdown
              label="แบบกราฟ"
              value={(prefs.style === "fine" ? "aud" : prefs.style) as "aud" | "bars" | "real"}
              onChange={(v) => setPref("style", v)}
              options={[
                { value: "aud", label: "รูปคลื่น" },
                { value: "bars", label: "แท่ง" },
                { value: "real", label: "เต็มช่อง" },
              ]}
            />
          </span>
        )}
        {zoomBox(ZOOMS, "ซูม")}
      </div>
      <Overview
        ov={ov}
        th={th}
        t0={t0}
        t1={t1}
        onPick={(x) => {
          setCenter(x);
          pg.gplay.seek(x);
          if (zoom === "all") setZoom(240);
        }}
        left={LW}
        right={VZ_W}
      />
      <TimeRuler t0={t0} t1={t1} left={LW} right={VZ_W} />
    </div>
  );
}

/** แถบเลื่อนย่านความถี่ตอนซูมแนวตั้ง */
function SpecThumb({ pg }: { pg: PlotPg }) {
  const { view, sz, svRef, VZ_W, svDragRef, svTo, sb } = pg;
  return (
    <>
      {view === "spec" && sz > 1 && (
        <div
          ref={svRef}
          className="spekvs"
          style={{ top: 0, bottom: 0, right: VZ_W + 4 }}
          title="ลากเพื่อเลื่อนย่านความถี่ขึ้นลง หรือหมุนล้อเมาส์บนกราฟก็ได้"
          data-specvs
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            svDragRef.current = true;
            svTo(e.clientY);
          }}
          onPointerMove={(e) => {
            if (svDragRef.current) svTo(e.clientY);
          }}
          onPointerUp={() => {
            svDragRef.current = false;
          }}
          onPointerCancel={() => {
            svDragRef.current = false;
          }}
        >
          <i style={{ height: 100 / sz + "%", bottom: sb * 100 + "%" }} data-specthumb />
        </div>
      )}
    </>
  );
}

/** รูปคลื่นกับความถี่ทุกช่อง */
export function lanesPlot(pg: PlotPg) {
  const {
    names,
    paneH,
    ovFold,
    laneAdj,
    prefs,
    th,
    plotRef,
    view,
    t0,
    t1,
    ov,
    LW,
    VZ_W,
    marks,
    sz,
    setSb,

    lanesGrab,
    setBoxEl,
    onMove,
    setHover,
    toggleCh,
    vis,
    hidden,
    peakTxt,
    src,
    vz,
    winNow,
    heldShown,
    sb,
    t,
    hover,
    boxEl,
    at,
    valueAt,
    setSz,
    setVz,
    scroller,
    exportRef,
  } = pg;
  // แถบสูงขึ้นจากเดิม (พี่กัน 7 พ.ย. 2569 *"ใ้ห้ระบบมันขยายกราฟลงมาได้มากกว่านี้ ตอนนี้มันเเค่สองเเถบที่โคตรจะชิดกัน"*) · ลากที่จับใต้กราฟขยายต่อได้ถึง 4 เท่า
  const minH = laneMinH(names.length, false);
  // 252 คือหัวกราฟ แถบเลื่อน แถวปุ่มท้าย ระยะขอบรวมกัน (คอมเมนต์เดิมเขียน 234 ไม่ตรงค่า AUDIT ข้อ 101)
  const laneH = Math.max(
    minH,
    Math.floor(
      (paneH - 252 - PLAYBAR_H + (ovFold ? 44 : 0) + laneAdj - (names.length - 1) * 6) / Math.max(1, names.length),
    ),
  );
  const colors = lut(prefs.cmap === "rainbow" ? RAINBOW : th.ramp);
  const plot = (
    <div className="plot" data-plot ref={plotRef}>
      <LanesHead pg={pg} />
      <div
        className="lanewrap"
        style={{ marginTop: marks.some((m) => m.to > t0 && m.from < t1) ? 28 : 6, position: "relative" }}
        onWheel={(e) => {
          if (view !== "spec" || sz <= 1 || e.ctrlKey) return;
          e.stopPropagation();
          setSb((b) => szClampB(b + (e.deltaY < 0 ? 0.25 : -0.25) / sz, sz));
        }}
      >
        <div
          className={"lanes " + lanesGrab.cls}
          data-wstyle={view === "wave" ? prefs.style : undefined}
          ref={setBoxEl}
          style={{ marginTop: 0 }}
          {...lanesGrab.props}
          {...seekProps(pg.gplay.seek, t0, t1, LW, 0)}
          onPointerMove={(e) => {
            if (!lanesGrab.move(e)) onMove(LW, 0)(e);
          }}
          onPointerLeave={() => setHover(null)}
          data-lanes
        >
          {names.map((c) => {
            const i = names.indexOf(c),
              l = label(names, c);
            // ทั้งสามแบบ (รูปคลื่น แท่ง เต็มช่อง) ช่องสูงเท่ากัน มีแกนตัวเลขซ้ายเหมือนกัน ช่องคั่นเท่ากัน กรอบกราฟอยู่ตำแหน่งเดียวกันทุกแบบ
            // (พี่กันทัก 11 พ.ย. 2569 "มันไม่เท่ากันเลย" · เดิมแบบแท่งไม่มีแกนตัวเลข แบบเต็มช่องไม่มีช่องคั่น ช่องล่างกับแถบเลื่อนขึ้นไป 6 จุด)
            // แท่งสูงครึ่งละ ดังสุด × ครึ่งช่อง ตรงกับสเกลของแกนตัวเลขอยู่แล้ว
            const tog = { onToggle: () => toggleCh(c), last: vis.length <= 1 };
            if (hidden.includes(c))
              return (
                <LaneOff
                  key={c + "off"}
                  meter={i}
                  code={l.code}
                  th={l.th}
                  peak={peakTxt(c)}
                  height={view === "wave" ? Math.max(laneH, 60) : laneH}
                  {...tog}
                />
              );
            return view === "wave" ? (
              <Lane
                key={c + view}
                meter={i}
                room
                {...tog}
                code={l.code}
                th={l.th}
                peak={peakTxt(c)}
                height={Math.max(laneH, 60)}
                deps={[src, t0, t1, th, prefs.style, i, vz, laneH]}
                draw={(g, w, h) => drawWave(g, w, h, sample(src, i, t0, t1, w), th, prefs.style, vz)}
                ruler={(g, w, h) => drawAmpRuler(g, w, h, vz)}
              />
            ) : (
              <Lane
                key={c + view}
                meter={i}
                {...tog}
                code={l.code}
                th={l.th}
                peak={peakTxt(c)}
                height={laneH}
                deps={[src, winNow, heldShown, t0, t1, prefs.cmap, th, i, laneH, sz, sb]}
                draw={(g, w, h) =>
                  drawSpecLane(g, w, h, i, winNow, ov, t0, t1, t?.rate ?? 48000, colors, sz, sb, heldShown)
                }
              />
            );
          })}
          <Marks marks={marks} t0={t0} t1={t1} left={LW} right={0} />
          <PlayHead t0={t0} t1={t1} left={LW} right={0} />
          {/* เส้นตั้งกับกล่องบอกค่าขึ้นเฉพาะตอนเมาส์ชี้ (พี่กัน 7 พ.ย. 2569 *"ต้องให้เเสดงเฉพาะเมาส์ชี้"*) */}
          {hover != null && (
            <Crosshair
              box={boxEl}
              left={LW}
              right={0}
              t0={t0}
              t1={t1}
              at={at}
              rows={vis.map((c) => ({
                v: "ดังเฉลี่ย " + dbTxt(valueAt(names.indexOf(c), at)) + " dB",
                k: `${label(names, c).code} ${label(names, c).th}`,
              }))}
            />
          )}
        </div>
        <SpecThumb pg={pg} />
        {view === "spec" ? <FZoom value={sz} onChange={setSz} /> : VZ_W > 0 && <VZoom value={vz} onChange={setVz} />}
      </div>
      {scroller(LW, VZ_W)}
      <LanesFoot pg={pg} />
    </div>
  );
  exportRef.current = (outW) => composeLanes(boxEl, outW);
  return plot;
}
