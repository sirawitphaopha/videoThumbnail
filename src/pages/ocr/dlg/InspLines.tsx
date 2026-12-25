/* คอลัมน์เส้นที่วาดกับตัวอย่างของหน้าต่างตรวจบรรทัด (แยกจาก OcrInspectDialog.tsx BUGS ข้อ 1194) */
import { tip } from "../../../lib/tips";
import type { InspectDialogPg } from "./useInspect";
import InfoTip from "../../../components/InfoTip";
import { Seg } from "../../../components/ui";
import { ocrApi, type OcrInspView } from "../../../lib/api";
import { getOcrJob } from "../../../lib/ocrJob";
import { IbRedo, IbUndo, IcPlus, IcRefresh } from "../../../components/icons";
import { LINES_TIP } from "../tips";

const DRAW_TIP = tip("OcrInspectDialog.DRAW_TIP");

/** คอลัมน์เส้นที่วาด */
export function InspLines({ pg }: { pg: InspectDialogPg }) {
  const {
    hasLines,
    mode,
    setMode,
    nLines,
    setNLines,
    numBtn,
    m,
    li,
    changeLines,
    setErr,
    lines,
    undo,
    setRedo,
    setLines,
    setUndo,
    redo,
  } = pg;
  return (
    <>
      {hasLines && (
        <div className="ocr-inspcol">
          <div className="icv-head">
            เส้นที่วาด
            <InfoTip title="วาดเส้นเทียบเอง" tip={DRAW_TIP} />
          </div>
          <Seg
            small
            label="เส้นที่วาดใหม่"
            value={mode}
            onChange={setMode}
            options={[
              { value: "fg", label: "ผ่านเนื้อตัว" },
              { value: "bg", label: "ผ่านที่ว่าง" },
            ]}
          />
          <div className="icv-row">
            <span className="icv-lbl" style={{ width: 64 }}>
              จำนวนเส้น
            </span>
            <input
              className="inp ocr-numi"
              inputMode="numeric"
              value={nLines}
              aria-label="จำนวนเส้นที่วาดเอง"
              onChange={(e) => setNLines(Math.max(0, Math.min(500, parseInt(e.target.value, 10) || 0)))}
              data-insp-n
            />
          </div>
          <div className="ocr-inspbtns">
            {numBtn(
              !m,
              "ตัวนี้ยังไม่มีในฐาน",
              "ลบเส้นเดิมแล้ววาดตามจำนวนที่ตั้ง",
              () => {
                void ocrApi.inspectDraw(li, nLines, getOcrJob().cfg).then(
                  (l) => changeLines(l),
                  (e) => setErr(String(e)),
                );
              },
              <>
                <IcRefresh size={14} />
                วาดใหม่
              </>,
              "draw",
            )}
            {numBtn(
              !m || !(lines.fg.length + lines.bg.length),
              "ไม่มีเส้นให้ล้าง",
              "ล้างเส้นทั้งหมด",
              () => changeLines({ fg: [], bg: [] }),
              "ล้างทั้งหมด",
              "clear",
            )}
            {numBtn(
              !m || !lines.fg.length,
              "ไม่มีเส้นผ่านเนื้อตัว",
              "ล้างเส้นผ่านเนื้อตัว",
              () => changeLines({ ...lines, fg: [] }),
              "ล้างเส้นเนื้อตัว",
              "clearfg",
            )}
            {numBtn(
              !m || !lines.bg.length,
              "ไม่มีเส้นผ่านที่ว่าง",
              "ล้างเส้นผ่านที่ว่าง",
              () => changeLines({ ...lines, bg: [] }),
              "ล้างเส้นที่ว่าง",
              "clearbg",
            )}
          </div>
          <div className="ocr-inspbtns">
            {numBtn(
              !undo.length,
              "ยังไม่มีเส้นให้ย้อน",
              "ย้อนเส้นล่าสุด Ctrl+Z",
              () => {
                setRedo((r) => [...r, lines]);
                setLines(undo[undo.length - 1]);
                setUndo((u) => u.slice(0, -1));
              },
              <IbUndo size={14} />,
              "undo",
            )}
            {numBtn(
              !redo.length,
              "ยังไม่มีเส้นให้ทำซ้ำ",
              "ทำซ้ำ Ctrl+Y",
              () => {
                setUndo((u) => [...u, lines]);
                setLines(redo[redo.length - 1]);
                setRedo((r) => r.slice(0, -1));
              },
              <IbRedo size={14} />,
              "redo",
            )}
            <span className="small">{`เขียว ${lines.fg.length} แดง ${lines.bg.length} เส้น`}</span>
          </div>
        </div>
      )}
    </>
  );
}

/** คอลัมน์ตัวอย่าง ลากเมาส์วาดเส้นได้ */
export function InspView({ pg, cur }: { pg: InspectDialogPg; cur: OcrInspView["letters"][number] }) {
  const {
    hasLines,
    box,
    svg,
    canDraw,
    z,
    toPx,
    setDrag,
    drag,
    changeLines,
    mode,
    lines,
    lineEls,
    numBtn,
    setZoom,
    zoom,
  } = pg;
  return (
    <div className="ocr-inspcol">
      <div className="icv-head">ตัวอย่าง{hasLines && <InfoTip title="เส้นที่ใช้เทียบ" tip={LINES_TIP} />}</div>
      <div className="ocr-dbcanvas" ref={box} data-insp-canvas>
        <svg
          ref={svg}
          className={"ocr-gv ocr-inspsvg" + (canDraw ? " draw" : "")}
          viewBox={`0 0 ${cur.w} ${cur.h}`}
          style={{ width: cur.w * z, height: cur.h * z }}
          role="img"
          aria-label={`ภาพตัวที่เลือกพร้อมเส้นเทียบ`}
          onPointerDown={(e) => {
            if (!canDraw) return;
            const p = toPx(e);
            if (p) {
              (e.target as Element).setPointerCapture?.(e.pointerId);
              setDrag([p[0], p[1], p[0], p[1]]);
            }
          }}
          onPointerMove={(e) => {
            if (!drag) return;
            const p = toPx(e);
            if (p) setDrag([drag[0], drag[1], p[0], p[1]]);
          }}
          onPointerUp={() => {
            if (!drag) return;
            const d = drag;
            setDrag(null);
            if (d[0] !== d[2] || d[1] !== d[3])
              changeLines(mode === "fg" ? { ...lines, fg: [...lines.fg, d] } : { ...lines, bg: [...lines.bg, d] });
          }}
        >
          <rect x={0} y={0} width={cur.w} height={cur.h} fill="black" />
          <image
            href={cur.png}
            x={0}
            y={0}
            width={cur.w}
            height={cur.h}
            preserveAspectRatio="none"
            style={{ imageRendering: "pixelated" }}
          />
          {hasLines && (
            <>
              {lineEls(lines.bg, "miss")}
              {lineEls(lines.fg, "hit")}
            </>
          )}
          {drag && (
            <line
              x1={drag[0] + 0.5}
              y1={drag[1] + 0.5}
              x2={drag[2] + 0.5}
              y2={drag[3] + 0.5}
              className={mode === "fg" ? "hit" : "miss"}
            />
          )}
        </svg>
      </div>
      <div className="icv-row">
        {numBtn(z <= 1, "ย่อสุดแล้ว", "ย่อ", () => setZoom(z - 1), "−", "zout")}
        <span className="small" style={{ minWidth: 44, textAlign: "center" }} data-insp-zoom>
          {z} เท่า
        </span>
        {numBtn(z >= 20, "ขยายสุดแล้ว", "ขยาย", () => setZoom(z + 1), <IcPlus size={13} />, "zin")}
        {numBtn(!zoom, "พอดีกรอบอยู่แล้ว", "ขยายให้พอดีกรอบ", () => setZoom(0), "พอดีกรอบ", "zfit")}
      </div>
    </div>
  );
}
