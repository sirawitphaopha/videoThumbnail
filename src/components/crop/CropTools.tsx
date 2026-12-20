/* แถวเครื่องมือใต้ช่องภาพ ซูมหรือสีขอบ ปรับเอียง หมุนพลิก และตารางคุณภาพ JPG · แยกจาก CropLeft.tsx (BUGS ข้อ 742) */
import { Range } from "../ui";
import { fmtSize } from "../../lib/format";
import { IcRefresh, IbTick, IbRotL, IbRotR, IbFlip, IcCopy } from "../icons";
import { PadCustom } from "../ColorPick";
import { TABLE_ROOM, PADS, QUAL_NOTE, START } from "./cropCalc";
import type { CrCtx } from "./cropCtx";

export function ZoomOrPad({ pg }: { pg: CrCtx }) {
  const { cropping, hexCopied, mode, own, pad, pickPad, setHexCopied, setPad, setZoom, view, wideSlot } = pg;
  return (
    <>
      {/* แถวเดียวกัน แบบเติมขอบใช้ซูมไม่ได้ จึงเป็นสีขอบแทน ไม่มีแถวเพิ่มหรือหาย */}
      {!wideSlot && mode === "pad" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, height: 32, position: "relative" }} data-pads>
          <span style={{ fontSize: 14 }}>สีขอบ</span>
          {PADS.map((c) => (
            <button
              key={c.c}
              type="button"
              className={"swatch" + (pad === c.c ? " on" : "")}
              style={{ background: c.c }}
              aria-label={"สีขอบ " + c.label}
              aria-pressed={pad === c.c}
              title={c.label}
              onClick={() => setPad(c.c)}
            />
          ))}
          {own && (
            <button
              type="button"
              className={"swatch" + (pad === own ? " on" : "")}
              style={{ background: own }}
              aria-label={"สีที่เลือกเอง " + own.toUpperCase()}
              aria-pressed={pad === own}
              title={"สีที่เลือกเอง " + own.toUpperCase()}
              onClick={() => setPad(own)}
              data-own-swatch
            />
          )}
          <PadCustom pad={pad} onPad={pickPad} custom={!PADS.some((c) => c.c === pad)} />
          <span className="small">{PADS.find((c) => c.c === pad)?.label ?? pad.toUpperCase()}</span>
          {/* สีที่เลือกเองมีปุ่มคัดลอกรหัสสีข้างรหัส (BUGS ข้อ 55 ต่อ พี่กันสั่ง 12 พ.ย. 2569 "code เสียง ขอปุ่ม icon copy" หมายถึงรหัสสี) */}
          {!PADS.some((c) => c.c === pad) && (
            <button
              type="button"
              className="padcopy"
              aria-label={hexCopied ? "คัดลอกรหัสสีแล้ว" : "คัดลอกรหัสสี " + pad.toUpperCase()}
              title={hexCopied ? "คัดลอกแล้ว" : "คัดลอกรหัสสี"}
              data-own-copy
              onClick={() => {
                navigator.clipboard
                  ?.writeText(pad.toUpperCase())
                  .then(() => {
                    setHexCopied(true);
                    setTimeout(() => setHexCopied(false), 1500);
                  })
                  .catch(() => {});
              }}
            >
              {hexCopied ? <IbTick size={14} /> : <IcCopy size={14} />}
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 12, height: 32, opacity: cropping ? 1 : 0.45 }}>
          <span style={{ fontSize: 14, whiteSpace: "nowrap" }}>ซูม</span>
          <Range
            value={Math.round(view.z * 100)}
            min={100}
            max={400}
            step={5}
            label="ซูม"
            format={(v) => `${v}%`}
            onChange={(v) => {
              if (cropping) setZoom(v / 100);
            }}
          />
          <span className="small" style={{ whiteSpace: "nowrap", minWidth: 40, textAlign: "right" }}>
            {Math.round(view.z * 100)}%
          </span>
        </div>
      )}
    </>
  );
}

export function TiltRow({ pg }: { pg: CrCtx }) {
  // รูปที่ส่งมามีการเอียงตั้งแต่เปิด แถบค้างไว้จนปิด แม้เลื่อนกลับเป็นศูนย์แล้ว
  const tilted = !!pg.p.start?.geo.tilt;
  const { setTilt, view } = pg;
  return (
    <>
      {/* หน้าใส่โปสเตอร์ขึ้นแถบนี้เมื่อรูปที่ส่งมาจากปกจับคู่มีการเอียง ปรับคืนได้โดยไม่ต้องล้างกรอบ (AUDIT ข้อ 53) */}
      {tilted && (
        <div style={{ display: "flex", alignItems: "center", gap: 12 }} data-tilt>
          <span style={{ fontSize: 14, whiteSpace: "nowrap" }}>ปรับเอียง</span>
          <Range
            value={view.tilt}
            min={-15}
            max={15}
            step={0.5}
            label="ปรับเอียง"
            format={(v) => `${v}°`}
            onChange={setTilt}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="เอียงทวนเข็มครึ่งองศา"
            data-tilt-minus
            onClick={() => setTilt(view.tilt - 0.5)}
          >
            −
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-label="เอียงตามเข็มครึ่งองศา"
            data-tilt-plus
            onClick={() => setTilt(view.tilt + 0.5)}
          >
            +
          </button>
          <span className="small" style={{ whiteSpace: "nowrap", minWidth: 40, textAlign: "right" }} data-tilt-val>
            {view.tilt > 0 ? "+" : view.tilt < 0 ? "−" : ""}
            {Math.abs(view.tilt)}°
          </span>
        </div>
      )}
    </>
  );
}

export function TurnButtons({ pg }: { pg: CrCtx }) {
  const { setMode, setView, short, turn, view } = pg;
  return (
    <div style={{ marginTop: short ? 0 : 3 }} data-crop-tools>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => turn(-90)}>
        <IbRotL size={15} />
        หมุนซ้าย
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => turn(90)}>
        <IbRotR size={15} />
        หมุนขวา
      </button>
      <button
        type="button"
        className={"btn btn-ghost btn-sm" + (view.flip ? " pressed" : "")}
        aria-pressed={view.flip}
        onClick={() => setView((v) => ({ ...v, flip: !v.flip }))}
      >
        <IbFlip size={15} />
        พลิกซ้ายขวา
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={() => {
          setView(START);
          setMode("crop");
        }}
      >
        <IcRefresh size={15} />
        กลับเป็นแบบเดิม
      </button>
    </div>
  );
}

export function QualityTable({ pg }: { pg: CrCtx }) {
  const { format, quality, render, short, smallCard, smallLeft } = pg;
  return (
    <>
      {/* จองที่เท่าตารางคุณภาพทั้ง JPG และ PNG สลับแล้วหน้าต่างสูงเท่าเดิม */}
      {!short && (
        <div style={{ height: TABLE_ROOM, display: "flex", flexDirection: "column", gap: 12 }} data-table-room>
          {smallLeft && smallCard}
          {format === "jpg" && (
            <>
              {render && render.sizes.length > 0 && (
                <table className="fmt" style={{ fontSize: 13 }} data-qtable>
                  <thead>
                    <tr>
                      <th>คุณภาพ</th>
                      <th>ไฟล์ราว</th>
                      <th>ความต่างที่ตาเห็น</th>
                    </tr>
                  </thead>
                  <tbody>
                    {render.sizes.map(([q, b]) => (
                      <tr key={q} className={q === quality ? "on" : ""}>
                        <td>{q === quality ? <b>{q}%</b> : `${q}%`}</td>
                        <td>
                          <span className="nw">{fmtSize(b)}</span>
                        </td>
                        <td>{QUAL_NOTE[q]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
