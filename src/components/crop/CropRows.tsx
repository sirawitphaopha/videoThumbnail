/* แถวตัวเลือกฝั่งขวาของหน้าต่างครอป ช่องปก แบบปก ไฟล์รูปที่ได้ คุณภาพ JPG · แยกจาก CropRight.tsx (BUGS ข้อ 742) */
import { Range, Seg, CardIcon, Phr } from "../ui";
import { IcPoster, IcTall, IcWide, IbCrop, IcFile } from "../icons";
import { digitKey } from "../ColorPick";
import { FORMAT_ROOM, START, fitsSlot, slotRatio } from "./cropCalc";
import type { CrCtx } from "./cropCtx";

/** ช่องปกตั้งหรือปกนอน กับแบบปก ตัดพอดี เติมขอบ ตามรูปเดิม */
export function CoverRows({ pg }: { pg: CrCtx }) {
  const {
    edge,
    freeStart,
    info,
    mode,
    orient,
    p,
    pickOrient,
    setMode,
    setOrient,
    setView,
    short,
    switchSlot,
    tight,
    using,
    wideSlot,
  } = pg;
  /** สัดส่วนช่องปกตั้งของคลังที่หนังอยู่ */
  const slot = p.adult ? "0.705" : "2 : 3";
  const fits = p.adult ? fitsSlot(info.width / info.height, slotRatio(true, false)) : info.twoThree;
  return (
    <>
      {pickOrient && (
        <div
          className="setrow"
          style={{
            borderTop: "1px solid var(--line)",
            paddingTop: edge,
            paddingBottom: tight,
            marginTop: short ? 0 : -5,
            marginLeft: -12,
            paddingLeft: 12,
          }}
          data-crop-orient
        >
          <div className="lbl">ปก</div>
          <Seg
            small
            label="ปก"
            value={p.link ? p.link.orient : orient}
            onChange={(o) => {
              if (p.link) {
                switchSlot(o);
                return;
              }
              if (o === orient || using) return;
              setOrient(o);
              setView(START);
            }}
            options={[
              {
                value: "tall",
                label: (
                  <>
                    <IcTall size={14} />
                    <span className="nw">{p.adult ? "ปกตั้ง 0.705" : "ปกตั้ง 2 : 3"}</span>
                  </>
                ),
              },
              {
                value: "wide",
                label: (
                  <>
                    <IcWide size={14} />
                    <span className="nw">{p.adult ? "ปกนอน 1.487" : "ปกนอน 16 : 9"}</span>
                  </>
                ),
              },
            ]}
          />
        </div>
      )}
      {!wideSlot && (
        <div
          className="setrow"
          style={{
            borderTop: pickOrient ? "1px solid transparent" : "1px solid var(--line)",
            paddingTop: pickOrient ? tight : edge,
            paddingBottom: tight,
            marginTop: pickOrient ? -12 : short ? 0 : -5,
            marginLeft: -12,
            paddingLeft: 12,
          }}
          data-crop-mode
        >
          <div className="lbl">แบบปก</div>
          <Seg
            small
            label="แบบปก"
            value={mode}
            onChange={setMode}
            options={[
              ...(freeStart ? [{ value: "free" as const, label: "สัดส่วนจริง" }] : []),
              {
                value: "crop",
                label: freeStart ? (
                  "ตัดขอบ " + slot
                ) : (
                  <>
                    <IbCrop size={14} />
                    ตัดให้พอดี {slot}
                  </>
                ),
              },
              {
                value: "pad",
                label: freeStart ? (
                  "เติมขอบ"
                ) : (
                  <>
                    <IcPoster size={14} />
                    เติมขอบ
                  </>
                ),
              },
              {
                value: "original",
                label: freeStart ? (
                  "ตามรูปเดิม"
                ) : (
                  <>
                    <IcFile size={14} />
                    ตามรูปเดิม
                  </>
                ),
              },
            ]}
          />
        </div>
      )}
      {/* เลือก ตามรูปเดิม กับรูปที่ไม่ใช่ 2 : 3 เตือนตรงจุดที่กำลังเลือก ไม่ไปขึ้นบนการ์ดหลังเลือกเสร็จ (BUGS ข้อ 8 · พี่กัน "เนี่ย ถ้าเลือกรูปเดิม แบบที่เราเลือก เเล้วระบบมันเตือน") */}
      {!wideSlot && mode === "original" && !fits && (
        <div className="stat warn" style={{ marginTop: -6, marginBottom: 6, padding: "6px 10px" }} data-origwarn>
          <CardIcon kind="warn" />
          <div>
            <b>ปกจะไม่เต็มช่องบนชั้นวาง</b>
            <Phr>{`รูปนี้เป็น${info.aspect.replace(/^รูป/, "")} ไม่ใช่ ${slot} จะเห็นขอบว่างรอบปก`}</Phr>
          </div>
        </div>
      )}
    </>
  );
}

/** ชนิดไฟล์กับคุณภาพ */
export function FormatRows({ pg }: { pg: CrCtx }) {
  const {
    edge,
    format,
    pickOrient,
    pngCard,
    qText,
    quality,
    setFormat,
    setQText,
    setQuality,
    short,
    tag,
    tight,
    typeQ,
    wideSlot,
  } = pg;
  return (
    <>
      {/* แบบปกนอนไม่มีแถวแบบปก เส้นใต้ตัวอย่างย้ายมาอยู่แถวนี้ ให้เส้นแบ่งตรงกับแบบปกตั้ง (BUGS ข้อ 58 พี่กันสั่ง "ครอปเเนวนอน…ใส่เส้นเเบ่งให้เหมือนเพื่อน") */}
      <div
        className="setrow"
        style={
          wideSlot && !pickOrient
            ? {
                borderTop: "1px solid var(--line)",
                paddingBlock: edge,
                marginTop: short ? 0 : -5,
                marginLeft: -12,
                paddingLeft: 12,
              }
            : { borderTop: "1px solid transparent", marginTop: -12, paddingTop: tight, paddingBottom: tight }
        }
        data-crop-format
      >
        <div className="lbl">
          ไฟล์รูปที่ได้{" "}
          {tag && (
            <span className="extag extcv" style={{ marginLeft: 6 }}>
              {tag}
            </span>
          )}
        </div>
        <Seg
          small
          label="ไฟล์รูปที่ได้"
          value={format}
          onChange={setFormat}
          options={[
            { value: "jpg", label: "JPG" },
            { value: "png", label: "PNG" },
          ]}
        />
      </div>
      {/* แถบคุณภาพอยู่ใต้แถว ไฟล์รูปที่ได้ ทันที ตามที่เลือกชนิดไฟล์ (BUGS ข้อ 55 ต่อ พี่กันสั่ง 12 พ.ย. 2569 "ขอเเถบคุณภาพอยู่ใต้ ไฟล์ที่ได้") */}
      {format === "jpg" ? (
        <div style={{ display: "flex", alignItems: "center", gap: 12, minHeight: FORMAT_ROOM }}>
          <span style={{ fontSize: 14, whiteSpace: "nowrap" }}>คุณภาพ JPG</span>
          <Range
            value={Math.max(50, quality)}
            min={50}
            max={100}
            step={5}
            label="คุณภาพ JPG"
            format={(v) => `${v}%`}
            onChange={(v) => {
              setQText(null);
              setQuality(v);
            }}
          />
          <span className="qnum">
            <input
              value={qText ?? String(quality)}
              inputMode="numeric"
              maxLength={3}
              aria-label="คุณภาพ JPG พิมพ์เลข 1 ถึง 100"
              data-quality-input
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => typeQ(e.target.value)}
              onBlur={() => setQText(null)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                } else digitKey(e, typeQ);
              }}
            />
            %
          </span>
        </div>
      ) : (
        pngCard
      )}
    </>
  );
}
