/* ฝั่งขวาของหน้าต่างฝึกจากฟอนต์ (แยกจาก OcrTrainDialog.tsx BUGS ข้อ 1194) */
import { PRESET, PRESET_THAI, type TrainDialogPg } from "./useTrain";
import ThaiInput from "../../../components/ThaiInput";
import { CardIcon, Phr } from "../../../components/ui";

/** ฝั่งขวา เลือกฟอนต์ ตัวอย่าง และผลฝึก */
export function TrainFonts({ pg }: { pg: TrainDialogPg }) {
  const { s, q, setQ, list, hi, setHi, busy, toggle, fontsAll, setS, prev, show, tick, done, err } = pg;
  return (
    <div className="ocr-trr">
      <div className="icv-head">
        ฟอนต์
        <span className="small" style={{ fontWeight: 400 }} data-train-nfonts>{`เลือก ${s.fonts.length} ฟอนต์`}</span>
      </div>
      <ThaiInput value={q} placeholder="ค้นฟอนต์" onChange={setQ} label="ค้นฟอนต์" inputProps={{ "data-train-q": "" }} />
      <div className="ocr-trfonts" data-train-fonts>
        {list.map((f) => (
          <label key={f} className={"ocr-trfont" + (hi === f ? " on" : "")} onMouseEnter={() => setHi(f)}>
            <input
              type="checkbox"
              checked={s.fonts.includes(f)}
              disabled={busy}
              title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : undefined}
              onChange={() => toggle(f)}
            />
            <span>{f}</span>
          </label>
        ))}
        {!list.length && <span className="small">{fontsAll.length ? "ไม่มีฟอนต์ที่ตรงกับคำค้น" : "กำลังอ่านรายชื่อฟอนต์…"}</span>}
      </div>
      <div className="ocr-dbtools">
        <button
          type="button"
          className={"btn btn-sm " + (busy ? "btn-wait" : "btn-ghost")}
          aria-disabled={busy || undefined}
          title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : "ติ๊กฟอนต์ที่ซับมักใช้ซึ่งมีในเครื่องนี้"}
          onClick={() => {
            if (busy) return;
            setS({
              ...s,
              fonts: fontsAll.filter((f) =>
                (pg.own ? PRESET_THAI : PRESET).some((p) => p.toLowerCase() === f.toLowerCase()),
              ),
            });
            setQ("");
          }}
          data-train-preset
        >
          ฟอนต์ที่ซับมักใช้
        </button>
        <button
          type="button"
          className={"btn btn-sm " + (busy || !s.fonts.length ? "btn-wait" : "btn-ghost")}
          aria-disabled={busy || !s.fonts.length || undefined}
          title={busy ? "กำลังฝึก หยุดฝึกก่อนจึงจะเปลี่ยนได้" : !s.fonts.length ? "ยังไม่ได้ติ๊กฟอนต์" : "เอาติ๊กฟอนต์ออกทั้งหมด"}
          onClick={() => {
            if (!busy && s.fonts.length) setS({ ...s, fonts: [] });
          }}
          data-train-clear
        >
          ล้าง
        </button>
      </div>
      <div className="ocr-trprev" data-train-prev>
        {prev ? (
          <img src={prev} alt={`ตัวอย่างฟอนต์ ${show}`} />
        ) : (
          <span className="small">{show ? "กำลังวาดตัวอย่าง…" : "เลือกฟอนต์เพื่อดูตัวอย่าง"}</span>
        )}
      </div>
      {(busy || tick) && !done && (
        <div className="ocr-prog" data-train-prog>
          <div className="ocr-bar2">
            <span style={{ width: `${tick?.percent ?? 0}%` }} />
          </div>
          <span className="small">
            {tick ? `${tick.font} ขนาด ${tick.size} ${tick.text} เพิ่ม ${tick.learned} ข้าม ${tick.skipped}` : "กำลังเริ่ม…"}
          </span>
        </div>
      )}
      {done && (
        <div className="stat ok" data-train-done>
          <CardIcon kind="ok" />
          <Phr>{`${done.stopped ? "หยุดแล้ว " : ""}บันทึกฐาน ${done.name} แล้ว เพิ่ม ${done.learned} ตัว ข้าม ${done.skipped} ตัว ฐานมี ${done.total} รูปแบบ`}</Phr>
          {done.noThai.length > 0 && <Phr>{`ไม่ได้ใช้ ${done.noThai.join(" ")} เพราะฟอนต์นี้ไม่มีอักษรไทย`}</Phr>}
          {done.failed.map((f) => (
            <Phr key={f.font}>{`ฝึก ${f.font} ไม่สำเร็จ ${f.why}`}</Phr>
          ))}
        </div>
      )}
      {err && (
        <div className="stat bad" data-train-err>
          <CardIcon kind="bad" />
          <div style={{ flex: 1 }}>
            <b>ฝึกไม่สำเร็จ</b>
            <Phr>{err}</Phr>
          </div>
        </div>
      )}
    </div>
  );
}
