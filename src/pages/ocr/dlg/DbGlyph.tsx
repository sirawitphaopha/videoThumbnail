/* ฝั่งขวาของหน้าต่างฐานตัวอักษร กับตัววาดรูปแบบหนึ่งตัว (แยกจาก OcrDbDialog.tsx BUGS ข้อ 1194) */
import type { OcrDbItem } from "../../../lib/api";
import type { DbDialogPg } from "./useDbDialog";
import { IbTick, IcClose, IcPlus } from "../../../components/icons";
import InfoTip from "../../../components/InfoTip";
import { LINES_TIP } from "../tips";
import { CardIcon, Phr, Switch } from "../../../components/ui";
import ThaiInput from "../../../components/ThaiInput";

/** รูปแบบหนึ่งตัว · nOCR วาดเส้นเทียบบนพื้นเทา (ฐานไม่เก็บภาพ) Binary OCR แสดงภาพ · เส้นเขียวผ่านเนื้อตัว เส้นแดงผ่านที่ว่าง */
export function GlyphView({ it, box, zoom }: { it: OcrDbItem; box?: number; zoom?: number }) {
  const w = Math.max(1, it.w),
    h = Math.max(1, it.h);
  const k = zoom ?? Math.max(1, Math.min(8, (box ?? 60) / Math.max(w, h)));
  const style = { width: w * k, height: h * k };
  if (it.png) return <img className="ocr-gv ocr-gvimg" src={it.png} alt={`ภาพของ ${it.text}`} style={style} />;
  return (
    <svg className="ocr-gv" viewBox={`0 0 ${w} ${h}`} style={style} role="img" aria-label={`เส้นเทียบของ ${it.text}`}>
      <rect x={0} y={0} width={w} height={h} className="ocr-gvbg" />
      {it.bg.map(([a, b, c, d], i) => (
        <line key={"b" + i} x1={a + 0.5} y1={b + 0.5} x2={c + 0.5} y2={d + 0.5} className="miss" />
      ))}
      {it.fg.map(([a, b, c, d], i) => (
        <line key={"f" + i} x1={a + 0.5} y1={b + 0.5} x2={c + 0.5} y2={d + 0.5} className="hit" />
      ))}
    </svg>
  );
}

/** ปุ่มย่อขยายรูปแบบที่เลือก */
function DbZoom({ pg }: { pg: DbDialogPg }) {
  const { z, zoomTo, zoom } = pg;
  return (
    <div className="icv-row">
      <span className="icv-lbl" style={{ width: 80 }}>
        ซูม
      </span>
      <button
        type="button"
        className={"btn btn-sm " + (z > 1 ? "btn-ghost" : "btn-wait")}
        aria-disabled={z <= 1 || undefined}
        title={z > 1 ? "ย่อ" : "ย่อสุดแล้ว"}
        aria-label="ย่อ"
        onClick={() => {
          if (z > 1) zoomTo(z - 1);
        }}
        data-db-zout
      >
        −
      </button>
      <span className="small" style={{ minWidth: 44, textAlign: "center" }} data-db-zoom>
        {z} เท่า
      </span>
      <button
        type="button"
        className={"btn btn-sm " + (z < 20 ? "btn-ghost" : "btn-wait")}
        aria-disabled={z >= 20 || undefined}
        title={z < 20 ? "ขยาย" : "ขยายสุดแล้ว"}
        aria-label="ขยาย"
        onClick={() => {
          if (z < 20) zoomTo(z + 1);
        }}
        data-db-zin
      >
        <IcPlus size={13} />
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (zoom ? "btn-ghost" : "btn-wait")}
        aria-disabled={!zoom || undefined}
        title={zoom ? "ขยายให้พอดีกรอบทุกตัว" : "พอดีกรอบอยู่แล้ว"}
        onClick={() => {
          if (zoom) zoomTo(0);
        }}
        data-db-zfit
      >
        พอดีกรอบ
      </button>
    </div>
  );
}

/** ฝั่งขวา รูปแบบที่เลือก ซูม แก้ข้อความ ลบ */
export function DbGlyph({ pg }: { pg: DbDialogPg }) {
  const {
    kind,
    err,
    msg,
    cur,
    canvas,
    z,
    text,
    running,
    why,
    setText,
    italic,
    setItalic,
    ask,
    delItem,
    setAsk,
    save,
    db,
    chars,
  } = pg;
  return (
    <div className="ocr-dbr">
      <div className="icv-head">รูปแบบที่เลือก{kind !== "binary" && <InfoTip title="เส้นที่ใช้เทียบ" tip={LINES_TIP} />}</div>
      {err && (
        <div className="stat bad" data-db-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1 }}>
            <b>ทำกับฐานไม่สำเร็จ</b>
            <Phr>{err}</Phr>
          </div>
        </div>
      )}
      {msg && !err && (
        <div className="stat ok" data-db-msg>
          <CardIcon kind="ok" />
          <Phr>{msg}</Phr>
        </div>
      )}
      {cur ? (
        <>
          <div className="ocr-dbcanvas" ref={canvas} data-db-canvas>
            <GlyphView it={cur} zoom={z} />
          </div>
          <DbZoom pg={pg} />
          <div className="icv-row">
            <span className="icv-lbl" style={{ width: 80 }}>
              ตัวนี้คือ
            </span>
            <ThaiInput
              style={{ width: 90 }}
              fontSize={18}
              value={text}
              disabled={running}
              title={why}
              label="ข้อความของตัวนี้"
              onChange={setText}
              inputProps={{ "data-db-text": "" }}
            />
          </div>
          <div className="icv-row">
            <span className="icv-lbl" style={{ width: 80 }}>
              ตัวเอียง
            </span>
            <Switch
              on={italic}
              onChange={(v) => {
                if (!running) setItalic(v);
              }}
              label="ตัวเอียง"
            />
          </div>
          <div className="small" data-db-info>
            {`ขนาด ${cur.w} × ${cur.h} จุด ระยะจากบน ${cur.top} จุด`}
            {cur.expand > 1 ? ` ตัวนี้ประกอบจาก ${cur.expand} ชิ้นในภาพ` : ""}
          </div>
          {ask?.kind === "delItem" ? (
            <div className="ocr-dbask" data-db-ask>
              <Phr>{`ลบรูปแบบนี้ของตัว ${cur.text} ออกจากฐาน`}</Phr>
              <div className="ocr-dbtools">
                <button type="button" className="btn btn-danger btn-sm" onClick={delItem} data-db-delitem-ok>
                  ลบรูปแบบนี้
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk(null)}>
                  ยกเลิก
                </button>
              </div>
            </div>
          ) : (
            <div className="ocr-dbtools">
              <button
                type="button"
                className={"btn btn-sm " + (why || !text.trim() ? "btn-wait" : "btn-ghost")}
                aria-disabled={!!why || !text.trim() || undefined}
                title={why ?? (text.trim() ? undefined : "ข้อความของตัวว่างไม่ได้")}
                onClick={() => {
                  if (!why) save();
                }}
                data-db-save
              >
                <IbTick size={14} />
                บันทึก
              </button>
              <button
                type="button"
                className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
                aria-disabled={!!why || undefined}
                title={why}
                onClick={() => {
                  if (!why) setAsk({ kind: "delItem" });
                }}
                data-db-delitem
              >
                <IcClose size={14} />
                ลบรูปแบบนี้
              </button>
            </div>
          )}
        </>
      ) : (
        <span className="small">
          {db ? (chars.length ? "เลือกตัวอักษรทางซ้าย" : "ฐานนี้ยังไม่มีตัวอักษร") : err ? "" : "กำลังเปิดฐาน…"}
        </span>
      )}
    </div>
  );
}
