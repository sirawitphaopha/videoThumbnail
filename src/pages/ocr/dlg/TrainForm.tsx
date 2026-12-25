/* ฝั่งซ้ายของหน้าต่างฝึกจากฟอนต์ (แยกจาก OcrTrainDialog.tsx BUGS ข้อ 1194) */
import { tip } from "../../../lib/tips";
import { DEFAULT_CHARS, type TrainDialogPg } from "./useTrain";
import { Phr, Switch } from "../../../components/ui";
import { IcFile, IcRefresh } from "../../../components/icons";
import ThaiInput from "../../../components/ThaiInput";
import InfoTip from "../../../components/InfoTip";
import Dropdown from "../../../components/Dropdown";

const TRAIN_TIP = tip("OcrTrainDialog.TRAIN_TIP");

/** ตัวอักษรที่จะฝึก */
function TrainChars({ pg }: { pg: TrainDialogPg }) {
  const { own, chars, busy, setChars, importChars, s, setS } = pg;
  return (
    <>
      {own ? (
        <div className="small">
          <Phr>ตัวสอนเองฝึกพยัญชนะ สระ และวรรณยุกต์ไทยครบชุดเอง ไม่ต้องใส่ตัวอักษร</Phr>
        </div>
      ) : (
        <>
          <div className="icv-head">
            ตัวอักษรที่จะฝึก
            <span
              className="small"
              style={{ fontWeight: 400 }}
            >{`${[...chars].filter((c) => !/\s/.test(c)).length} ตัว`}</span>
          </div>
          <textarea
            className="inp ocr-ta ocr-trchars"
            value={chars}
            spellCheck={false}
            disabled={busy}
            title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : undefined}
            onChange={(e) => setChars(e.target.value)}
            aria-label="ตัวอักษรที่จะฝึก"
            data-train-chars
          />
          <div className="ocr-dbtools">
            <button
              type="button"
              className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")}
              aria-disabled={busy || undefined}
              title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : "กลับไปใช้ชุดตัวอักษรตั้งต้น"}
              onClick={() => {
                if (!busy) setChars(DEFAULT_CHARS);
              }}
              data-train-reset
            >
              <IcRefresh size={14} />
              คืนค่าตั้งต้น
            </button>
            <button
              type="button"
              className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")}
              aria-disabled={busy || undefined}
              onClick={() => {
                if (!busy) void importChars();
              }}
              title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : "ใช้ตัวอักษรทุกตัวที่มีในไฟล์ซับตัวหนังสือ"}
              data-train-import
            >
              <IcFile size={14} />
              นำจากไฟล์ซับ
            </button>
          </div>
          <div className="icv-row">
            <span className="icv-lbl">คู่ที่มักติดกัน</span>
            <ThaiInput
              style={{ flex: 1, minWidth: 0 }}
              value={s.merged}
              placeholder="rn fi ff"
              disabled={busy}
              title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : undefined}
              onChange={(t) => setS({ ...s, merged: t })}
              label="คู่ตัวอักษรที่มักติดกัน"
            />
          </div>
        </>
      )}
    </>
  );
}

/** ฝั่งซ้าย ชื่อฐาน ขนาด แบบตัว และตัวอักษรที่จะฝึก */
export function TrainForm({ pg }: { pg: TrainDialogPg }) {
  const { name, current, busy, setName, base, setBase, dbs, s, setS, askOver, start, setAskOver } = pg;
  return (
    <div className="ocr-trl">
      <div className="small">
        <Phr>เลือกฟอนต์ที่ซับเรื่องนี้ใช้ โปรแกรมวาดตัวอักษรทุกตัวแล้วจำไว้ในฐาน ใช้แทนการสอนทีละตัว</Phr>{" "}
        <InfoTip title="ฝึกจากฟอนต์" tip={TRAIN_TIP} />
      </div>
      <div className="icv-row">
        <span className="icv-lbl">ชื่อฐาน</span>
        <ThaiInput
          style={{ flex: 1, minWidth: 0 }}
          value={name}
          placeholder={`เช่น ${current}-ฝึก`}
          disabled={busy}
          title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : undefined}
          onChange={setName}
          label="ชื่อฐานที่จะได้"
          inputProps={{ "data-train-name": "" }}
        />
      </div>
      <div className="icv-row">
        <span className="icv-lbl">เริ่มจาก</span>
        <div style={{ display: "flex", flex: 1, minWidth: 0 }}>
          <Dropdown
            label="ฐานเริ่มต้น"
            value={base}
            onChange={setBase}
            stretch
            disabled={busy ? "กำลังฝึก" : undefined}
            options={[{ value: "", label: "ฐานว่าง" }, ...dbs.map((d) => ({ value: d, label: `ต่อจาก ${d}` }))]}
          />
        </div>
      </div>
      <div className="icv-row">
        <span className="icv-lbl">ขนาด</span>
        <input
          data-digits
          className="inp"
          style={{ width: 110 }}
          value={s.sizes}
          disabled={busy}
          title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : undefined}
          onChange={(e) => setS({ ...s, sizes: e.target.value })}
          aria-label="ขนาดฟอนต์ คั่นด้วยจุลภาค"
          data-train-sizes
        />
        <span className="small">จุด</span>
        <span className="icv-lbl" style={{ width: "auto", marginLeft: 12 }}>
          จำนวนเส้น
        </span>
        <input
          className="inp ocr-numi"
          inputMode="numeric"
          value={s.lines}
          disabled={busy}
          title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : undefined}
          onChange={(e) => setS({ ...s, lines: Math.max(10, Math.min(500, parseInt(e.target.value, 10) || 0)) })}
          aria-label="จำนวนเส้นต่อตัว"
        />
      </div>
      <div className="icv-row">
        <span className="icv-lbl">แบบตัว</span>
        <label className="ocr-only">
          <Switch
            on={s.bold}
            onChange={(v) => {
              if (!busy) setS({ ...s, bold: v });
            }}
            label="ฝึกตัวหนาด้วย"
          />
          <span>หนา</span>
        </label>
        <label className="ocr-only">
          <Switch
            on={s.italic}
            onChange={(v) => {
              if (!busy) setS({ ...s, italic: v });
            }}
            label="ฝึกตัวเอียงด้วย"
          />
          <span>เอียง</span>
        </label>
        <span className="small">ตัวปกติฝึกทุกครั้ง</span>
      </div>
      <TrainChars pg={pg} />
      {askOver && (
        <div className="ocr-dbask" data-train-ask>
          <Phr>{`มีฐานชื่อ ${name.trim()} อยู่แล้ว ฝึกแล้วเขียนทับฐานเดิม`}</Phr>
          <div className="ocr-dbtools">
            <button type="button" className="btn btn-danger btn-sm" onClick={() => void start(true)} data-train-over>
              เขียนทับ
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskOver(false)}>
              ยกเลิก
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
