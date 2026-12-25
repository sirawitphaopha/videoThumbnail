/* หน้าเทียบ แท็บรูปคลื่นกับความถี่ทุกช่อง (แยกจาก cmpBody.tsx BUGS ข้อ 1194) */
import type { CmpTabPg } from "./cmpTools";
import { label, pkTxt, RangeTime, THEMES } from "../common";
import { Lane, LaneOff } from "../lanes/Lane";
import { VBar } from "../lanes/vrange";
import { CONV, LABELS } from "../cmpLabels";
import { drawWave, sample } from "../draw";
import { drawSpecCmp, FILE_INK, Stat, TH_FILE } from "../compareParts";
import { FZoom, VZoom } from "../zoom";
import { TimeScroll } from "../lanes/TimeScroll";

/** แท็บรูปคลื่นกับความถี่ทุกช่อง */
export function cmpLanes(pg: CmpTabPg) {
  const {
    union,
    files,
    NM,
    OV,
    toggleCh,
    vis,
    hidden,
    laneH,
    tab,
    t0,
    t1,
    vz,
    hiC,
    maxNyq,
    vrSpec,
    nyq,
    colors,
    others,
    plotRef,
    dur,
    zoomBar,
    ruler,
    cmpGrab,
    setVz,
    panT,
    allTxt,
    cutNote,
    foot,
    n,
  } = pg;
  const lanes = union.flatMap((c) =>
    files.flatMap((_, f) => {
      const names = NM[f],
        ov = OV[f],
        i = names.indexOf(c);
      if (i < 0) return [];
      const l = label(names, c),
        pk = ov.peaks[i],
        k = "abcd"[f];
      const peak = pk == null ? "" : pk <= -119 ? "เงียบทั้งไฟล์" : "ดังสุด " + pkTxt(pk);
      const tog = { onToggle: () => toggleCh(c), last: vis.length <= 1 };
      if (hidden.includes(c))
        return [
          <LaneOff key={c + k + "off"} code={l.code} th={`${l.th} ${LABELS[f]}`} peak={peak} height={laneH} {...tog} />,
        ];
      return [
        tab === "wave" ? (
          <Lane
            key={c + k + tab}
            {...tog}
            code={l.code}
            th={`${l.th} ${LABELS[f]}`}
            peak={peak}
            height={laneH}
            deps={[ov, t0, t1, i, laneH, vz, f, hiC[files[f]]]}
            draw={(g, w, h) => {
              const hi = hiC[files[f]];
              drawWave(
                g,
                w,
                h,
                sample(
                  hi
                    ? { env: hi.env, cols: hi.cols, t0: hi.t0, t1: hi.t1 }
                    : { env: ov.env, cols: ov.cols, t0: 0, t1: ov.duration },
                  i,
                  t0,
                  t1,
                  w,
                ),
                TH_FILE[f],
                "fine",
                vz,
              );
            }}
          />
        ) : (
          <Lane
            key={c + k + tab}
            {...tog}
            code={l.code}
            th={`${l.th} ${LABELS[f]}`}
            peak={peak}
            height={laneH}
            deps={[ov, t0, t1, i, laneH, maxNyq, vrSpec.z, vrSpec.b, hiC[files[f]]]}
            draw={(g, w, h) =>
              drawSpecCmp(g, w, h, i, ov, t0, t1, nyq[f], maxNyq, colors, vrSpec.z, vrSpec.b, hiC[files[f]])
            }
          />
        ),
      ];
    }),
  );
  const pks = OV.map((ov) => Math.max(...ov.peaks));
  const over = others.find((i) => pks[i] > -0.05 && pks[i] > pks[0] + 0.05);
  return (
    <div className="plot cmpplot" data-plot ref={plotRef} data-cmpview={tab}>
      <div className="plotstick">
        <div className="plothead">
          <span>
            <b>{tab === "wave" ? "รูปคลื่นทุกช่อง" : "ความถี่ทุกช่อง"}</b>{" "}
            <span className="prange">
              ช่วง <RangeTime t0={t0} t1={t1} dur={dur} />
            </span>
          </span>
          {zoomBar}
        </div>
        {ruler}
      </div>
      <div className="lanewrap" style={{ position: "relative" }} onWheel={tab === "spec" ? vrSpec.wheel : undefined}>
        <div className={"lanes cmplanes " + cmpGrab.cls} {...cmpGrab.props} data-lanes>
          {lanes}
        </div>
        {tab === "spec" && <VBar dark v={vrSpec} right={34} top={0} bottom={0} />}
        {tab === "wave" ? <VZoom value={vz} onChange={setVz} /> : <FZoom value={vrSpec.z} onChange={vrSpec.setZ} />}
      </div>
      <TimeScroll dur={dur} t0={t0} t1={t1} left={96} right={30} onPan={panT} />
      {tab === "wave" ? (
        over != null ? (
          <Stat
            kind="warn"
            b={`ดังสุดของ${LABELS[over]}ขึ้นเป็น ${pkTxt(pks[over])}`}
            d={`${LABELS[0]} ${pkTxt(pks[0])}${CONV ? " เพราะการแปลงแบบเสียคุณภาพทำให้ยอดคลื่นขยับเล็กน้อย" : ""} ดูแท็บความดังว่าเกิน 0 ช่วงไหน`}
          />
        ) : (
          <Stat
            kind="info"
            b={`รูปคลื่นของ${allTxt}`}
            d={`ดังสุด ${pks.map((p, i) => `${LABELS[i]} ${pkTxt(p)}`).join(", ")}`}
          />
        )
      ) : (
        <Stat {...cutNote} />
      )}
      {foot(
        tab === "wave" ? (
          <>
            <span>
              {TH_FILE.slice(0, n).map((x, i) => (
                <i key={i} style={{ background: x.peak }} />
              ))}
              ดังสุด (Peak)
            </span>
            <span>
              {FILE_INK.slice(0, n).map((x, i) => (
                <i key={i} style={{ background: x }} />
              ))}
              ดังเฉลี่ย (RMS)
            </span>
          </>
        ) : (
          <>
            <span className="nw">−120 dB</span>
            <span
              className="rampbar"
              style={{ background: `linear-gradient(90deg,${THEMES["ชมพู"].ramp.join(",")})` }}
            />
            <span className="nw">0 dB</span>
          </>
        ),
      )}
    </div>
  );
}
