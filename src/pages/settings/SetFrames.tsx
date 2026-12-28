/* หัวข้อเฟรมในหน้าตั้งค่า ภาพเฟรมที่บันทึกจากหน้าเฟรมกับหน้าดูหนัง (BUGS ข้อ 170 ขั้น 8 · ROADMAP 28.15 28.17)
   ชนิดไฟล์ PNG ตั้งต้น เปลี่ยนเป็น JPG WebP HEIC TIFF ได้ ตามตัวแปลงเดียวกับรูปกราฟ · ที่เก็บ โฟลเดอร์ย่อย <ชื่อหนัง> frames ข้างไฟล์หนัง (ตั้งต้น)
   หรือในโฟลเดอร์ที่เลือก แยกโฟลเดอร์ละเรื่องเหมือนกัน · ค่าเก็บในไฟล์ตั้งค่า (store.rs frame_img) */
import SecCard from "./SecCard";
import { useEffect, useState } from "react";
import InfoTip from "../../components/InfoTip";
import { Phr, Seg, Switch } from "../../components/ui";
import Dropdown from "../../components/Dropdown";
// แถบคุณภาพขั้นบันไดคู่ช่องพิมพ์ ชนิดที่ไม่เสียคุณภาพจางกดไม่ได้ (BUGS ข้อ 203.74)
import QualityRange from "../../components/QualityRange";
import { IcFolder } from "../../components/icons";
import { FRAME_IMG_DEFAULT, grabApi, pickFolder, type FrameImg, type SpaceOut } from "../../lib/api";
import { useSettings } from "../../lib/settings";
import type { Tip } from "../../lib/codecAdv";
import type { SetOpen } from "./setCtx";
import { tip } from "../../lib/tips";

const FMT_TIP: Tip = tip("SetFrames.FMT_TIP");

const PNGOPT_TIP: Tip = tip("SetFrames.PNGOPT_TIP");

const CACHE_TIP: Tip = tip("SetFrames.CACHE_TIP");

const PNG16_TIP: Tip = tip("SetFrames.PNG16_TIP");
const HDR_TIP: Tip = tip("SetFrames.HDR_TIP");

export default function SetFrames({ pg }: { pg: SetOpen }) {
  const { sec } = pg;
  const { settings, update } = useSettings();
  const fi: FrameImg = { ...FRAME_IMG_DEFAULT, ...settings?.frameImg };
  const up = (p: Partial<FrameImg>) => void update({ frameImg: { ...fi, ...p } });
  const lossy = fi.format === "jpg" || fi.format === "heic";
  const pickDir = async () => {
    const d = await pickFolder("เลือกโฟลเดอร์เก็บภาพเฟรม");
    if (d) up({ dirMode: "folder", dir: d });
  };
  const pickCache = async () => {
    const d = await pickFolder("เลือกโฟลเดอร์แคชภาพเต็มของหน้าเฟรม");
    if (d) up({ cacheDir: d });
  };
  // ที่ว่างของไดรฟ์ที่เก็บแคช (BUGS ข้อ 170.5 ③)
  const [space, setSpace] = useState<SpaceOut | null>(null);
  useEffect(() => {
    if (sec === "frames") grabApi.space("cache", null, 0, 0, 0, false).then(setSpace, () => setSpace(null));
  }, [sec, fi.cacheDir]);
  const gb = (b: number) => `${(b / 1024 ** 3).toFixed(1)} GB`;
  const hdrN = Object.keys(fi.hdrPick ?? {}).length;
  return (
    <SecCard id="frames" sec={sec}>
      <h3>เฟรม</h3>
      <div className="small" style={{ marginBottom: 6 }}>
        <Phr>ภาพที่บันทึกจากหน้าเฟรมกับหน้าดูหนัง ชื่อไฟล์บอกชื่อหนัง เวลา และเลขเฟรม เฟรมที่บันทึกไว้แล้วโปรแกรมไม่บันทึกซ้ำ</Phr>
      </div>
      <div className="setrow" data-frames-row="format">
        <div className="lbl">
          ชนิดไฟล์
          <span className="small">
            <Phr>PNG ไม่เสียคุณภาพจึงเป็นค่าตั้งต้น เมนูคลิกขวาบอกชนิดที่ตั้งไว้</Phr>
          </span>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Seg
            small
            label="ชนิดไฟล์ภาพเฟรม"
            value={fi.format}
            onChange={(format) => up({ format })}
            options={[
              { value: "png", label: "PNG" },
              { value: "jpg", label: "JPG" },
              { value: "webp", label: "WebP" },
              { value: "heic", label: "HEIC" },
              { value: "tiff", label: "TIFF" },
            ]}
          />
          <InfoTip title="ชนิดไฟล์ภาพเฟรม" tip={FMT_TIP} />
        </span>
      </div>
      <div className="setrow" data-frames-row="quality">
        <div className="lbl">
          คุณภาพ
          <span className="small">
            <Phr>
              {lossy ? "ใช้กับ JPG และ HEIC ยิ่งสูงภาพยิ่งใกล้ต้นฉบับแต่ไฟล์ใหญ่ขึ้น" : "ใช้กับ JPG และ HEIC เท่านั้น ชนิดที่เลือกอยู่ไม่เสียคุณภาพ"}
            </Phr>
          </span>
        </div>
        <QualityRange
          value={fi.quality}
          onChange={(quality) => up({ quality })}
          label="คุณภาพภาพเฟรม"
          why={lossy ? null : `${fi.format.toUpperCase()} ไม่เสียคุณภาพ ไม่ต้องตั้งคุณภาพ ใช้กับ JPG และ HEIC เท่านั้น`}
          attrs={{ "data-frames-q": "1" }}
        />
      </div>
      {/* บีบไฟล์ PNG ด้วย oxipng ไม่เสียคุณภาพ (BUGS ข้อ 309 · ROADMAP 64.6) */}
      <div className="setrow" data-frames-row="pngopt">
        <div className="lbl">
          บีบไฟล์ PNG
          <span className="small">
            <Phr>
              {fi.format === "png"
                ? "บีบด้วย crate oxipng (ห้องสมุด Rust) ไฟล์เล็กลงโดยภาพเหมือนเดิมทุกพิกเซล บันทึกช้าลงเล็กน้อย"
                : "ใช้กับ PNG เท่านั้น ชนิดที่เลือกอยู่ไม่ใช้ค่านี้"}
            </Phr>
          </span>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Switch on={!!fi.pngOptimize} onChange={(pngOptimize) => up({ pngOptimize })} label="บีบไฟล์ PNG" />
          <InfoTip title="บีบไฟล์ PNG" tip={PNGOPT_TIP} />
        </span>
      </div>
      {/* PNG 16 บิตของหนัง 10 บิตและ HDR (AUDIT-2026-12-12 ข้อ 84 · BUGS ข้อ 482.9 พี่กันสั่ง "มีในตั้งค่าด้วย") */}
      <div className="setrow" data-frames-row="png16">
        <div className="lbl">
          PNG 16 บิต
          <span className="small">
            <Phr>
              {fi.format === "png"
                ? "หนัง 10 บิตและ HDR บันทึกเป็น PNG 16 บิตไม่ตัดบิต หนัง HDR ใส่ข้อมูลสีของหนังด้วย"
                : "ใช้กับ PNG เท่านั้น ชนิดที่เลือกอยู่ไม่ใช้ค่านี้"}
            </Phr>
          </span>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <Switch on={fi.png16 !== false} onChange={(png16) => up({ png16 })} label="PNG 16 บิต" />
          <InfoTip title="PNG 16 บิตของหนัง 10 บิตและ HDR" tip={PNG16_TIP} />
        </span>
      </div>
      {/* ภาพสรุปทั้งเรื่อง จำนวนภาพตั้งต้น (AUDIT-2026-12-12 ข้อ 85 · BUGS ข้อ 482.10 พี่กันสั่ง "มีตัวตั้งค่าด้วยว่าจะเอากี่ภาพ") */}
      <div className="setrow" data-frames-row="sheet">
        <div className="lbl">
          ภาพสรุปทั้งเรื่อง
          <span className="small" data-frames-sheet-n>
            {/* ตัดบรรทัดตรงรอยความหมาย ค่าตั้งต้นบรรทัดหนึ่ง วิธีปรับอีกบรรทัด (BUGS ข้อ 493.2) */}
            <Phr>{`ตั้งต้น ${fi.sheetCols ?? 4} คอลัมน์ ${fi.sheetRows ?? 4} แถว รวม ${(fi.sheetCols ?? 4) * (fi.sheetRows ?? 4)} ภาพ กว้าง ${fi.sheetWidth ?? 1920} จุด`}</Phr>
            <br />
            <Phr>คลิกขวาที่หนังบนชั้นวางแล้วปรับได้อีกก่อนบันทึก</Phr>
          </span>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, flex: "none" }}>
          <Dropdown
            label="คอลัมน์ของภาพสรุป"
            value={String(fi.sheetCols ?? 4)}
            onChange={(v) => up({ sheetCols: Number(v) })}
            options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} คอลัมน์` }))}
          />
          <Dropdown
            label="แถวของภาพสรุป"
            value={String(fi.sheetRows ?? 4)}
            onChange={(v) => up({ sheetRows: Number(v) })}
            options={Array.from({ length: 10 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} แถว` }))}
          />
          <Dropdown
            label="ความกว้างของภาพสรุป"
            value={String(fi.sheetWidth ?? 1920)}
            onChange={(v) => up({ sheetWidth: Number(v) })}
            options={["1280", "1920", "2560", "3840"].map((v) => ({ value: v, label: `กว้าง ${v}` }))}
          />
          <InfoTip title="ภาพสรุปทั้งเรื่อง" tip={tip("SetFrames.SHEET_TIP")} />
        </span>
      </div>
      <div className="setrow" data-frames-row="dir">
        <div className="lbl">
          ที่เก็บ
          <span className="small">
            <Phr>
              {fi.dirMode === "folder" && fi.dir
                ? `โฟลเดอร์ ${fi.dir} แล้วแยกโฟลเดอร์ย่อยละเรื่อง`
                : "โฟลเดอร์ย่อยชื่อหนังตามด้วย frames ข้างไฟล์หนัง"}
            </Phr>
          </span>
        </div>
        <span style={{ display: "inline-flex", gap: 6, marginRight: 32 }}>
          <Seg
            small
            label="ที่เก็บภาพเฟรม"
            value={fi.dirMode === "folder" && fi.dir ? "folder" : "beside"}
            onChange={(v) => {
              if (v === "beside") up({ dirMode: "beside" });
              else if (fi.dir) up({ dirMode: "folder" });
              else void pickDir();
            }}
            options={[
              { value: "beside", label: "ข้างไฟล์หนัง" },
              { value: "folder", label: "โฟลเดอร์ที่เลือก" },
            ]}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void pickDir()} data-frames-pick>
            <IcFolder size={15} />
            เลือกโฟลเดอร์
          </button>
        </span>
      </div>
      <div className="setrow" data-frames-row="cache">
        <div className="lbl">
          แคชภาพเต็ม
          <span className="small" data-frames-cache-at>
            <Phr>{`${fi.cacheDir ? `โฟลเดอร์ ${fi.cacheDir} บนไดรฟ์ ${fi.cacheDir[0].toUpperCase()}` : "ในข้อมูลโปรแกรมบนไดรฟ์ C"}${space && space.free < Number.MAX_SAFE_INTEGER ? ` ซึ่งเหลือที่ว่าง ${gb(space.free)}` : ""}`}</Phr>
          </span>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => void pickCache()}
            data-frames-cache-pick
          >
            <IcFolder size={15} />
            เลือกโฟลเดอร์
          </button>
          <button
            type="button"
            className={"btn btn-sm " + (fi.cacheDir ? "btn-ghost" : "btn-wait")}
            onClick={() => {
              if (fi.cacheDir) up({ cacheDir: "" });
            }}
            aria-disabled={!fi.cacheDir || undefined}
            title={fi.cacheDir ? "กลับไปเก็บในข้อมูลโปรแกรมบนไดรฟ์ C" : "ใช้ที่ตั้งต้นอยู่แล้ว"}
            data-frames-cache-reset
          >
            ที่ตั้งต้น
          </button>
          <InfoTip title="แคชภาพเต็มของหน้าเฟรม" tip={CACHE_TIP} />
        </span>
      </div>
      <div className="setrow" data-frames-row="hdr">
        <div className="lbl">
          หนัง HDR
          <span className="small" data-frames-hdr-count>
            <Phr>
              {hdrN
                ? `จำคำตอบไว้ ${hdrN} เรื่อง ว่าจะเปลี่ยนเป็น HEIC หรือบันทึกเป็นภาพธรรมดา`
                : "ยังไม่มีคำตอบที่จำไว้ บันทึกเฟรมของหนัง HDR ครั้งแรกโปรแกรมจะถามก่อน"}
            </Phr>
          </span>
        </div>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className={"btn btn-sm " + (hdrN ? "btn-ghost" : "btn-wait")}
            aria-disabled={!hdrN || undefined}
            title={hdrN ? "ลืมคำตอบทุกเรื่อง บันทึกครั้งหน้าโปรแกรมถามใหม่" : "ยังไม่มีคำตอบที่จำไว้"}
            onClick={() => {
              if (hdrN) up({ hdrPick: {} });
            }}
            data-frames-hdr-clear
          >
            ลืมคำตอบ
          </button>
          <InfoTip title="บันทึกเฟรมของหนัง HDR" tip={HDR_TIP} />
        </span>
      </div>
    </SecCard>
  );
}
