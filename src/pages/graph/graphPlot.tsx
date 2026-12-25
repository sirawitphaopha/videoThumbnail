/* ตัวกราฟของแต่ละมุมมอง รูปคลื่น สเปกตรัม ความดัง เทียบช่อง วิเคราะห์ ความถี่เฉลี่ย
   แยกจาก GraphPage.tsx ตอนจัดโครงไฟล์ตามความหมาย (BUGS ข้อ 155 ขั้น 4) เนื้อโค้ดยกมาทั้งก้อน */
import { loudTools, type PlotPg, plotTools } from "./plot/plotTools";
import { SpekView } from "./SpekView";
import { PSD_SPANS, ZOOMS } from "./common";
import { PsdView } from "./PsdView";
import type { B3 } from "./graphCtx";
import { lanesPlot } from "./plot/lanesPlot";
import { CmpView } from "./loud/CmpView";
import { LoudView } from "./LoudView";

/** กราฟความถี่แบบ Spek */
export function spekPlot(pg: PlotPg) {
  const {
    prefs,
    setPref,
    spekRes,
    setSpekRes,
    grabBusy,
    heldShown,
    resetN,
    styleTools,
    panTo,
    scroller,
    ov,
    winNow,
    t,
    fileName,
    names,
    t0,
    t1,
    zoomBox,
    th,
    info,
    play,
    saveImage,
    exportRef,
    plotRef,
    at,
  } = pg;
  return (
    <SpekView
      axis={prefs.spekAxis}
      setAxis={(v) => setPref("spekAxis", v)}
      res={spekRes}
      setRes={setSpekRes}
      onBusy={grabBusy}
      held={heldShown}
      resetN={resetN}
      tools={styleTools}
      light={prefs.spekLight}
      onPanT={panTo}
      scroller={scroller}
      ov={ov}
      win={winNow}
      track={t}
      fileName={fileName}
      names={names}
      t0={t0}
      t1={t1}
      zoomBox={zoomBox(ZOOMS, "ซูม")}
      scmap={prefs.scmap}
      setScmap={(v) => setPref("scmap", v)}
      th={th}
      audioOnly={!!info?.audioOnly}
      play={play}
      save={saveImage}
      exportRef={exportRef}
      plotRef={plotRef}
      at={at}
    />
  );
}

/** กราฟความถี่เฉลี่ย */
export function psdPlot(pg: PlotPg) {
  const {
    t,
    path,
    setZoom,
    setWin,
    setResetN,
    resetN,
    scroller,
    psd,
    psdSeries,
    psdMs,
    names,
    psdCh,
    setPsdCh,
    psdLog,
    setPsdLog,
    psdSize,
    setPsdSize,
    th,
    ov,
    t0,
    t1,
    zoomBox,
    setCenter,
    zoom,
    psdF,
    setPsdF,
    fileName,
    saveImage,
    exportRef,
    plotRef,
    toast,
  } = pg;
  return (
    <PsdView
      codec={t?.codec ?? ""}
      filePath={path ?? ""}
      onReset={() => {
        setZoom("all");
        setWin(null);
        setResetN((n) => n + 1);
      }}
      resetN={resetN}
      scroller={scroller}
      psd={psd && psd.db.length === psdSeries.length + (psdMs ? 2 : 0) ? psd : null}
      names={names}
      psdCh={psdCh}
      setPsdCh={setPsdCh}
      psdLog={psdLog}
      setPsdLog={setPsdLog}
      psdSize={psdSize}
      setPsdSize={setPsdSize}
      th={th}
      ov={ov}
      t0={t0}
      t1={t1}
      zoomBox={zoomBox(PSD_SPANS, "ช่วงที่เลือก")}
      onPick={(x) => {
        setCenter(x);
        if (zoom === "all") setZoom(30);
      }}
      f={psdF}
      setF={setPsdF}
      fileName={fileName}
      save={saveImage}
      exportRef={exportRef}
      plotRef={plotRef}
      toast={toast}
    />
  );
}

export function plotBits(pg: B3) {
  const {
    at,
    dur,
    exportRef,
    grabBusy,
    hover,
    marks,
    names,
    panTo,
    play,
    plotRef,
    resetN,
    saveImage,
    scroller,
    setHover,
    setShowTable,
    showTable,
    t0,
    t1,
    th,
    view,
    zoomBox,
  } = pg;
  const p1 = { ...pg, ...plotTools(pg) };
  const { ov, src } = p1;
  const p2 = { ...p1, ...loudTools(p1) };
  const { loudLive, loudBox } = p2;
  let plot: React.ReactNode = null;
  if (view === "wave" || view === "spec") {
    plot = lanesPlot(p2);
  } else if (view === "loud" && loudLive !== "mix") {
    const cc = loudLive === "lr" ? ["FL", "FR"] : [loudLive];
    plot = (
      <CmpView
        head={loudBox}
        onPan={panTo}
        onBusy={grabBusy}
        resetN={resetN}
        scroller={scroller}
        dur={dur}
        src={src}
        names={names}
        cc={cc}
        t0={t0}
        t1={t1}
        marks={marks}
        zoomBox={zoomBox(ZOOMS, "ซูม")}
        at={at}
        live={hover != null}
        setHover={setHover}
        play={play}
        save={saveImage}
        exportRef={exportRef}
        plotRef={plotRef}
      />
    );
  } else if (view === "loud") {
    plot = (
      <LoudView
        head={loudBox}
        onPan={panTo}
        onBusy={grabBusy}
        resetN={resetN}
        scroller={scroller}
        ov={ov}
        th={th}
        t0={t0}
        t1={t1}
        names={names}
        marks={marks}
        zoomBox={zoomBox(ZOOMS, "ซูม")}
        at={at}
        live={hover != null}
        setHover={setHover}
        showTable={showTable}
        setShowTable={setShowTable}
        save={saveImage}
        exportRef={exportRef}
        plotRef={plotRef}
      />
    );
  } else if (view === "cmp") {
    const cc = ["FL", "FR", "FC"].filter((c) => names.includes(c));
    plot = (
      <CmpView
        onPan={panTo}
        onBusy={grabBusy}
        resetN={resetN}
        scroller={scroller}
        dur={dur}
        src={src}
        names={names}
        cc={cc}
        t0={t0}
        t1={t1}
        marks={marks}
        zoomBox={zoomBox(ZOOMS, "ซูม")}
        at={at}
        live={hover != null}
        setHover={setHover}
        play={play}
        save={saveImage}
        exportRef={exportRef}
        plotRef={plotRef}
      />
    );
  } else if (view === "spek") {
    plot = spekPlot(p2);
  } else {
    plot = psdPlot(p2);
  }
  return { plot };
}
