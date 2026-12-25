/* ฝั่งขวาของหน้าต่างตัวที่สอนในงานนี้ (แยกจาก OcrDbDialog.tsx BUGS ข้อ 1194) */
import { fmtTime, type HistoryDialogPg } from "./HistoryDialog";
import { IbTick, IcClose, IcPlus } from "../../../components/icons";
import { ocrApi, type OcrTaught } from "../../../lib/api";
import { CardIcon, Phr, Switch } from "../../../components/ui";
import ThaiInput from "../../../components/ThaiInput";
import { getOcrJob } from "../../../lib/ocrJob";

/** ปุ่มย่อขยายภาพตัวที่เลือก */
function HistZoom({ pg }: { pg: HistoryDialogPg }) {
  const { z, setZoom, zoom } = pg;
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
          if (z > 1) setZoom(z - 1);
        }}
      >
        −
      </button>
      <span className="small" style={{ minWidth: 44, textAlign: "center" }} data-hist-zoom>
        {z} เท่า
      </span>
      <button
        type="button"
        className={"btn btn-sm " + (z < 20 ? "btn-ghost" : "btn-wait")}
        aria-disabled={z >= 20 || undefined}
        title={z < 20 ? "ขยาย" : "ขยายสุดแล้ว"}
        aria-label="ขยาย"
        onClick={() => {
          if (z < 20) setZoom(z + 1);
        }}
      >
        <IcPlus size={13} />
      </button>
      <button
        type="button"
        className={"btn btn-sm " + (zoom ? "btn-ghost" : "btn-wait")}
        aria-disabled={!zoom || undefined}
        title={zoom ? "ขยายให้พอดีกรอบ" : "พอดีกรอบอยู่แล้ว"}
        onClick={() => setZoom(0)}
      >
        พอดีกรอบ
      </button>
    </div>
  );
}

/** ปุ่มบันทึกกับลบ หรือคำถามก่อนลบ */
function HistBtns({ pg, cur }: { pg: HistoryDialogPg; cur: OcrTaught }) {
  const { del, run, k, load, setDel, why, text, save } = pg;
  return (
    <>
      {del ? (
        <div className="ocr-dbask" data-hist-ask>
          <Phr>{`ลบตัว ${cur.text || "ไม่ใช่ตัวอักษร"} ที่สอนนี้ออกจากฐาน ${cur.db}`}</Phr>
          <div className="ocr-dbtools">
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() =>
                void run(
                  () => ocrApi.historyDelete(k!),
                  "ลบออกจากฐานแล้ว",
                  () => void load(null),
                )
              }
              data-hist-del-ok
            >
              ลบออกจากฐาน
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDel(false)}>
              ยกเลิก
            </button>
          </div>
        </div>
      ) : (
        <div className="ocr-dbtools">
          <button
            type="button"
            className={"btn btn-sm " + (why || !text ? "btn-wait" : "btn-ghost")}
            aria-disabled={!!why || !text || undefined}
            title={why ?? (text ? undefined : "ข้อความของตัวว่างไม่ได้")}
            onClick={() => save(false)}
            data-hist-save
          >
            <IbTick size={14} />
            บันทึก
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (why || !text ? "btn-wait" : "btn-ghost")}
            aria-disabled={!!why || !text || undefined}
            title={why ?? (text ? undefined : "ข้อความของตัวว่างไม่ได้")}
            onClick={() => save(true)}
            data-hist-saveclose
          >
            <IbTick size={14} />
            บันทึกแล้วปิด
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (why ? "btn-wait" : "btn-ghost")}
            aria-disabled={!!why || undefined}
            title={why}
            onClick={() => {
              if (!why) setDel(true);
            }}
            data-hist-del
          >
            <IcClose size={14} />
            ลบออกจากฐาน
          </button>
        </div>
      )}
    </>
  );
}

/** ฝั่งขวา ตัวที่เลือก ซูม แก้ข้อความ ลบ */
export function HistGlyph({ pg }: { pg: HistoryDialogPg }) {
  const { err, msg, cur, box, setIw, iw, z, italic, text, running, why, setText, save, setItalic, list } = pg;
  return (
    <div className="ocr-dbr">
      <div className="icv-head">ตัวที่เลือก</div>
      {err && (
        <div className="stat bad" data-hist-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1 }}>
            <b>ทำกับฐานไม่สำเร็จ</b>
            <Phr>{err}</Phr>
          </div>
        </div>
      )}
      {msg && !err && (
        <div className="stat ok" data-hist-msg>
          <CardIcon kind="ok" />
          <Phr>{msg}</Phr>
        </div>
      )}
      {cur ? (
        <>
          <div className="ocr-dbcanvas" ref={box} data-hist-canvas>
            {cur.png && (
              <img
                className="ocr-gv ocr-gvimg"
                src={cur.png}
                alt={`ภาพของ ${cur.text}`}
                onLoad={(e) => setIw([e.currentTarget.naturalWidth || 1, e.currentTarget.naturalHeight || 1])}
                style={{ width: iw[0] * z, height: iw[1] * z }}
              />
            )}
          </div>
          <HistZoom pg={pg} />
          <div className="icv-row">
            <span className="icv-lbl" style={{ width: 80 }}>
              ตัวนี้คือ
            </span>
            <ThaiInput
              style={{ width: 90 }}
              fontSize={18}
              italic={italic}
              value={text}
              disabled={running}
              title={why}
              label="ข้อความของตัวนี้"
              onChange={setText}
              onKeyDown={(e) => {
                if (e.key === "Enter" && text) {
                  e.preventDefault();
                  save(true);
                }
              }}
              inputProps={{ "data-hist-text": "" }}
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
          <div className="small" data-hist-info>
            {`สอนจากภาพที่ ${getOcrJob().rows[cur.index]?.item.n ?? cur.index + 1} ฐาน ${cur.db} เวลา ${fmtTime(cur.at)}`}
            {cur.pieces > 1 ? ` ตัวนี้ประกอบจาก ${cur.pieces} ชิ้น` : ""}
          </div>
          <HistBtns pg={pg} cur={cur} />
        </>
      ) : (
        <span className="small">{list.length ? "เลือกตัวทางซ้าย" : ""}</span>
      )}
    </div>
  );
}
