/* ฝั่งซ้ายของหน้าต่างฐานตัวอักษร (แยกจาก OcrDbDialog.tsx BUGS ข้อ 1194) */
import { type DbDialogPg, EXT } from "./useDbDialog";
import ThaiInput from "../../../components/ThaiInput";
import { Phr } from "../../../components/ui";
import Dropdown from "../../../components/Dropdown";
import { GlyphView } from "./DbGlyph";

/** ช่องตั้งชื่อฐาน คำถามก่อนลบ หรือแถวปุ่มของฐาน */
function DbAsk({ pg }: { pg: DbDialogPg }) {
  const {
    ask,
    nameBox,
    setAsk,
    submitName,
    name,
    kind,
    db,
    delDb,
    tbtn,
    why,
    fileWhy,
    setHist,
    setTrain,
    opt,
    optStop,
    stopOptimize,
  } = pg;
  return (
    <>
      {ask && (ask.kind === "new" || ask.kind === "rename") ? (
        <div className="icv-row" data-db-ask>
          <ThaiInput
            inputRef={nameBox}
            style={{ flex: 1, minWidth: 0 }}
            value={ask.value}
            label={ask.kind === "new" ? "ชื่อฐานใหม่" : "ชื่อใหม่ของฐาน"}
            placeholder="ชื่อฐาน"
            onChange={(t) => setAsk({ ...ask, value: t })}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitName();
              } else if (e.key === "Escape") {
                e.stopPropagation();
                setAsk(null);
              }
            }}
            inputProps={{ "data-db-name": "" }}
          />
          <button
            type="button"
            className={"btn btn-sm " + (ask.value.trim() ? "btn-main" : "btn-wait")}
            aria-disabled={!ask.value.trim() || undefined}
            title={ask.value.trim() ? undefined : "พิมพ์ชื่อฐานก่อน"}
            onClick={submitName}
            data-db-ok
          >
            ตกลง
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk(null)}>
            ยกเลิก
          </button>
        </div>
      ) : ask?.kind === "delete" ? (
        <div className="ocr-dbask" data-db-ask>
          <Phr>{`ลบฐาน ${name}.${EXT[kind]} ที่มี ${(db?.total ?? 0).toLocaleString("en-US")} รูปแบบลงถังขยะ`}</Phr>
          <div className="ocr-dbtools">
            <button type="button" className="btn btn-danger btn-sm" onClick={delDb} data-db-del-ok>
              ลบฐาน
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk(null)}>
              ยกเลิก
            </button>
          </div>
        </div>
      ) : (
        <div className="ocr-dbtools">
          {tbtn("ฐานใหม่", () => setAsk({ kind: "new", value: "" }), why, "new")}
          {tbtn("เปลี่ยนชื่อ", () => setAsk({ kind: "rename", value: name }), why ?? fileWhy, "rename")}
          {tbtn("ลบฐาน", () => setAsk({ kind: "delete" }), why ?? fileWhy, "delete")}
          {tbtn("ตัวที่สอนในงานนี้", () => setHist(true), why, "history")}
          {tbtn(
            "ฝึกจากฟอนต์",
            () => setTrain(true),
            why ?? (kind === "binary" ? "Binary OCR ฝึกจากฟอนต์ไม่ได้ เก็บเป็นภาพจากซับจริงเท่านั้น" : undefined),
            "train",
          )}
          {kind === "nocr" &&
            tbtn(
              opt ? (opt[1] ? `ย่อฐาน ${Math.round((opt[0] * 100) / opt[1])}%` : "กำลังเตรียมย่อฐาน…") : "ย่อฐาน",
              () => setAsk({ kind: "optimize" }),
              why ?? (opt ? "กำลังย่อฐาน" : !db?.total ? "ฐานนี้ยังไม่มีตัวอักษร" : undefined),
              "optimize",
            )}
          {opt &&
            tbtn(
              optStop ? "กำลังหยุด…" : "หยุดย่อฐาน",
              stopOptimize,
              optStop ? "รอภาพที่วาดอยู่จบก่อน แล้วจะหยุดเอง ฐานไม่เปลี่ยน" : undefined,
              "optimize-stop",
            )}
        </div>
      )}
    </>
  );
}

/** ฝั่งซ้าย เลือกตัวอักษร รูปแบบที่สอนไว้ และปุ่มของฐาน */
export function DbChars({ pg }: { pg: DbDialogPg }) {
  const { db, chars, ch, setCh, vars, key, setKey, ask, setAsk, name, optimize } = pg;
  return (
    <div className="ocr-dbl">
      <div className="icv-head">
        ตัวอักษร
        <span className="small" style={{ fontWeight: 400 }}>
          {db ? `${chars.length.toLocaleString("en-US")} ตัว ${db.total.toLocaleString("en-US")} รูปแบบ` : ""}
        </span>
      </div>
      <div style={{ display: "flex" }}>
        <Dropdown
          label="ตัวอักษร"
          value={ch}
          onChange={setCh}
          search
          stretch
          hint="พิมพ์ตัวที่หา"
          disabled={chars.length ? undefined : "ฐานนี้ยังไม่มีตัวอักษร"}
          display={(o) => o?.label ?? "ฐานว่าง"}
          options={chars.map(([c, n]) => ({ value: c, label: `${c}  ${n} รูปแบบ` }))}
        />
      </div>
      <div className="ocr-dbvars" data-db-vars>
        {vars.map((v, i) => (
          <button
            key={v.key}
            type="button"
            className={"ocr-lch" + (key === v.key ? " on" : "")}
            onClick={() => setKey(v.key)}
            data-db-var={v.key}
          >
            <GlyphView it={v} box={56} />
            <span className="small">{v.italic ? "ตัวเอียง" : v.expand > 1 ? `${v.expand} ชิ้น` : `รูปแบบ ${i + 1}`}</span>
          </button>
        ))}
        {db && !chars.length && (
          <span className="small ocr-dbempty">
            <Phr>ฐานนี้ยังว่าง สอนตัวอักษรระหว่างอ่านหรือฝึกจากฟอนต์แล้วตัวจะขึ้นที่นี่</Phr>
          </span>
        )}
      </div>
      <DbAsk pg={pg} />
      {ask?.kind === "optimize" && (
        <div className="ocr-dbask" data-db-ask>
          <Phr>{`ย่อฐาน ${name}.nocr เอาเส้นเทียบที่ไม่ช่วยแยกตัวคล้ายออก ฐานเล็กลงและอ่านเร็วขึ้น ฐานเดิมสำรองไว้เป็นไฟล์ .bak ก่อน`}</Phr>
          <div className="ocr-dbtools">
            <button type="button" className="btn btn-main btn-sm" onClick={() => void optimize()} data-db-opt-ok>
              ย่อฐาน
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsk(null)}>
              ยกเลิก
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
