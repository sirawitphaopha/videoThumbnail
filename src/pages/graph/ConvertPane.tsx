/* โหมดแปลงเสียงของหน้ากราฟเสียง (แผนเสียงและซับ ขั้น 8 · มอคอัปหัวข้อ 7 หน้าแปลงเสียง)
   แปลงไฟล์เสียงอย่างเดียว ไม่รวมเข้าหนัง · ลากหลายไฟล์ได้ ตั้งทีเดียวทั้งคิวหรือทีละไฟล์ด้วยแผงตั้งค่าเสียงเดียวกับหน้าเสียงและซับ
   Monkey's Audio กับ TAK มีเฉพาะที่นี่ · ไฟล์ใหม่ข้างไฟล์เดิมหรือโฟลเดอร์ที่เลือก ชื่อชนต่อท้าย (2) ไม่เขียนทับ · ข้อมูลเพลงกับรูปปกติดไป
   แปลงเสร็จกดเทียบความถี่ เปิดหน้ากราฟเสียงแบบเทียบสองไฟล์ · กดชื่อไฟล์ดูข้อมูลเพลงกับรูปปก (ดูอย่างเดียว) */
import { type ConvProps, useConvBase, useConvCount } from "./convert/useConvPane";
import { QueueMenu } from "./graphMenus";
import { removeItem, setPickedAll } from "../../lib/convertJob";
import { specLabel } from "./convert/convText";
import { QRow, Tick } from "./convert/QRow";
import { dropClick, Phr } from "../../components/ui";
import { IcPlus } from "../../components/icons";
import { ConvAll, ConvFoot, ConvPanel } from "./convert/ConvBits";
import "../../styles/av.css";

export default function ConvertPane(pg: ConvProps) {
  const c1 = { ...pg, ...useConvBase() };
  const { qm, q, toast } = c1;
  const c = { ...c1, ...useConvCount(c1) };
  const { n, done, work, wait, waiting, ticked, fail, pick } = c;

  return (
    <div className="cq" data-convert>
      {qm.at &&
        (() => {
          const it = q.items.find((x) => x.id === qm.at!.v.id) ?? qm.at.v;
          return (
            <QueueMenu
              it={it}
              x={qm.at.x}
              y={qm.at.y}
              onClose={qm.close}
              toast={toast}
              openGraph={(path) => pg.onOpen?.(path)}
              remove={() => removeItem(it.id)}
              compare={() => {
                if (it.result)
                  pg.onCompare(
                    it.path,
                    it.result.out,
                    `แปลงเป็น ${specLabel(it.spec)}\nด้วย ${it.result.tool}`,
                    it.track,
                  );
              }}
            />
          );
        })()}
      <div className="card">
        <h3>
          <span>คิวแปลง {n} ไฟล์</span>
          <span className="small" style={{ fontWeight: 400 }} data-qsum>
            {n
              ? [`เสร็จ ${done}`, `กำลังทำ ${work}`, `รอ ${wait}`, fail ? `ไม่สำเร็จ ${fail}` : ""]
                  .filter(Boolean)
                  .join(", ") + " แปลงทีละไฟล์ตามลำดับ"
              : "ยังไม่มีไฟล์"}
          </span>
        </h3>
        {n > 0 && (
          <div className="cqlist" data-qlist>
            <div className="cqrow head">
              <Tick
                on={ticked > 0 && ticked === waiting.length}
                some={ticked > 0 && ticked < waiting.length}
                off={!waiting.length}
                label="เลือกทุกไฟล์ที่รอแปลง"
                onChange={(v) => setPickedAll(ticked < waiting.length ? true : v)}
                data="data-qtickall"
              />
              <span></span>
              <span>ไฟล์</span>
              <span></span>
              <span>แปลงเป็น</span>
              <span>สถานะ</span>
              <span></span>
            </div>
            {q.items.map((it) => (
              <QRow key={it.id} pg={c} it={it} />
            ))}
          </div>
        )}
        <div
          className="drop"
          style={{ marginTop: n ? 8 : 0, minHeight: n ? 0 : 120 }}
          data-qdrop
          onClick={dropClick(pick)}
        >
          <button type="button" className="btn btn-ghost btn-sm" onClick={pick} data-qadd>
            <IcPlus />
            เพิ่มไฟล์
          </button>
          <span>
            <b style={{ color: "var(--txt2)" }}>{n ? "ลากไฟล์เสียงมาวางเพิ่ม" : "ลากไฟล์เสียงมาวางตรงนี้ ได้หลายไฟล์"}</b>{" "}
            <Phr>รับ MP3 FLAC WAV M4A AAC AC3 E-AC3 DTS OGG OPUS WV APE TAK และเสียงในไฟล์หนัง</Phr>
          </span>
        </div>
      </div>
      <ConvAll pg={c} />
      <ConvFoot pg={c} />
      <ConvPanel pg={c} />
    </div>
  );
}
