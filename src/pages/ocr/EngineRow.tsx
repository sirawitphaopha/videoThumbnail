/* แถวเลือกตัวอ่านของหน้า OCR (แยกจาก OcrTable.tsx BUGS ข้อ 1194) */
import type { OcrCfg, OcrDbList, OcrTessLang } from "../../lib/api";
import { useOcrJob } from "../../lib/ocrJob";
import { usePaddleLangs } from "../../lib/paddleLangs";
import InfoTip from "../../components/InfoTip";
import { BINERR_TIP, CHECK_TIP, ENGINE_TIP, LINES_TIP, PADDLE_LANGS, setCfg, SIZE_TIP, SPACE_TIP } from "./tips";
import Dropdown from "../../components/Dropdown";
import { IcSettings } from "../../components/icons";
import { Seg } from "../../components/ui";
import { tessName } from "./dlg/langNames";

/* ---------- แถวเลือกตัวอ่าน ---------- */
export const MATCH = ["nocr", "binary", "own"];
export function EngineRow({
  busy,
  dbs,
  tess,
  onDb,
}: {
  busy: boolean;
  dbs: OcrDbList | null;
  tess: OcrTessLang[];
  onDb: () => void;
}) {
  const { cfg } = useOcrJob();
  const plang = usePaddleLangs();
  const why = busy ? "หยุดอ่านก่อนจึงจะเปลี่ยนได้" : undefined;
  const matcher = MATCH.includes(cfg.engine);
  const dbKey = cfg.engine === "binary" ? "binDb" : cfg.engine === "own" ? "ownDb" : "nocrDb";
  const dbList = dbs ? (cfg.engine === "binary" ? dbs.binary : cfg.engine === "own" ? dbs.own : dbs.nocr) : [];
  const dbOpts = [...new Set([...dbList, cfg[dbKey]])].map((d) => ({
    value: d,
    label: `${d}.${cfg.engine === "binary" ? "db" : "nocr"}${dbList.includes(d) ? "" : " ฐานใหม่"}`,
  }));
  const v5 = cfg.engine === "paddle" && cfg.paddle.lang !== "";
  const helper = cfg.helpers[0] ?? "none";
  const num = (v: string, min: number, max: number) => Math.max(min, Math.min(max, parseInt(v, 10) || 0));
  return (
    <div className="ocr-engine" data-ocr-engine>
      <span className="ocr-f">
        ตัวอ่าน
        <InfoTip title="ตัวอ่าน" tip={ENGINE_TIP} />
      </span>
      <Dropdown
        label="ตัวอ่าน"
        value={cfg.engine}
        onChange={(v) => setCfg({ engine: v })}
        disabled={why}
        stretch
        options={[
          { value: "paddle", label: "PaddleOCR" },
          { value: "tesseract", label: "Tesseract 5.5.3" },
          { value: "nocr", label: "nOCR สอนเอง" },
          { value: "binary", label: "Binary OCR สอนเอง" },
          { value: "own", label: "ตัวสอนเองของ Medikammer" },
        ]}
      />
      {matcher ? (
        <>
          <span className="ocr-f">ฐาน</span>
          <Dropdown
            label="ฐานตัวอักษร"
            value={cfg[dbKey]}
            onChange={(v) => setCfg({ [dbKey]: v } as Partial<OcrCfg>)}
            disabled={why}
            stretch
            options={dbOpts}
          />
          <button
            type="button"
            className="btn btn-ghost ocr-dbbtn"
            onClick={onDb}
            title="ฐานใหม่ เปลี่ยนชื่อ ลบฐาน และแก้ตัวอักษรในฐาน"
            aria-label="จัดการฐานตัวอักษร"
            data-ocr-db-open
          >
            <IcSettings size={15} />
          </button>
          {cfg.engine !== "binary" ? (
            <>
              <span className="ocr-f">
                จุดผิดที่ยอม
                <InfoTip title="เส้นที่ใช้เทียบ" tip={LINES_TIP} />
              </span>
              <input
                className="inp ocr-numi"
                inputMode="numeric"
                value={cfg.maxWrong}
                disabled={busy}
                title={why}
                aria-label="จุดผิดที่ยอม"
                onChange={(e) => setCfg({ maxWrong: num(e.target.value, 0, 200) })}
              />
            </>
          ) : (
            <>
              <span className="ocr-f">
                ผิดได้
                <InfoTip title="เปอร์เซ็นต์ผิดสูงสุด" tip={BINERR_TIP} />
              </span>
              <input
                className="inp ocr-numi"
                inputMode="numeric"
                value={Math.round(cfg.binMaxErr * 100)}
                disabled={busy}
                title={why ?? "เปอร์เซ็นต์ที่ภาพต่างจากตัวในฐานได้"}
                aria-label="เปอร์เซ็นต์ผิดสูงสุด"
                onChange={(e) => setCfg({ binMaxErr: num(e.target.value, 0, 100) / 100 })}
              />
              <span className="small">%</span>
            </>
          )}
          {cfg.engine !== "own" && (
            <>
              <span className="ocr-f">
                จุดเว้นวรรค
                <InfoTip title="จุดที่นับเป็นเว้นวรรค" tip={SPACE_TIP} />
              </span>
              <input
                className="inp ocr-numi"
                inputMode="numeric"
                value={cfg.engine === "binary" ? cfg.binSpacePx : cfg.spacePx}
                disabled={busy}
                title={why}
                aria-label="จุดที่นับเป็นเว้นวรรค"
                onChange={(e) =>
                  setCfg(
                    cfg.engine === "binary"
                      ? { binSpacePx: num(e.target.value, 1, 99) }
                      : { spacePx: num(e.target.value, 0, 99) },
                  )
                }
              />
            </>
          )}
        </>
      ) : cfg.engine === "paddle" ? (
        <>
          <span className="ocr-f">
            ขนาด
            <InfoTip title="ขนาดโมเดล" tip={SIZE_TIP} />
          </span>
          <Seg
            small
            label="ขนาดโมเดล"
            value={cfg.paddle.size}
            onChange={(v) => setCfg({ paddle: { ...cfg.paddle, size: v } })}
            disabledReason={why ?? (v5 ? "โมเดลของภาษานี้มีขนาดเดียว" : undefined)}
            options={[
              { value: "tiny", label: "tiny" },
              { value: "small", label: "small" },
              { value: "medium", label: "medium" },
            ]}
          />
          <span className="ocr-f">ภาษา</span>
          <Dropdown
            label="ภาษา"
            value={cfg.paddle.lang}
            onChange={(v) => setCfg({ paddle: { ...cfg.paddle, lang: v } })}
            disabled={why}
            options={PADDLE_LANGS.map((l) => ({
              value: l.value,
              label: plang.langs.some((x) => x.code === l.value && !x.have) ? `${l.label} ต้องโหลด` : l.label,
            }))}
          />
        </>
      ) : (
        <>
          <span className="ocr-f">ภาษา</span>
          <Dropdown
            label="ภาษา"
            value={cfg.tess.lang}
            onChange={(v) => setCfg({ tess: { ...cfg.tess, lang: v } })}
            disabled={why}
            search
            hint="พิมพ์ชื่อภาษา"
            options={(tess.length
              ? tess.filter((l) => l.have)
              : [{ code: "eng", name: "อังกฤษ", have: "bundled" as const }]
            ).map((l) => ({ value: l.code, label: `${tessName(l)} ${l.code}` }))}
          />
        </>
      )}
      <span className="sv-sep" aria-hidden />
      <span className="ocr-f">
        ตัวช่วยตรวจ
        <InfoTip title="ตัวช่วยตรวจ" tip={CHECK_TIP} />
      </span>
      <Dropdown
        label="ตัวช่วยตรวจ"
        value={helper}
        onChange={(v) => setCfg({ helpers: v === "none" ? [] : [v] })}
        disabled={why}
        stretch
        options={[
          { value: "none", label: "ไม่ใช้" },
          { value: "tesseract", label: "Tesseract 5.5.3" },
          { value: "paddle:medium", label: "PaddleOCR medium" },
          { value: "paddle:small", label: "PaddleOCR small" },
          { value: "paddle:tiny", label: "PaddleOCR tiny" },
          { value: "nocr", label: "nOCR" },
          { value: "own", label: "ตัวสอนเองของ Medikammer" },
        ]}
      />
    </div>
  );
}
