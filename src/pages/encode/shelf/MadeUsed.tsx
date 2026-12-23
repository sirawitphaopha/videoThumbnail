/* ค่าที่ใช้แปลง ชุดไหน และต่างจากชุดตรงไหน (BUGS ข้อ 1105 · รายงานข้อ 7.16.2) */
import { useEffect, useState } from "react";
import { IcLayers } from "../../../components/icons";
import { Phr, Skel } from "../../../components/ui";
import type { EncodedItem, EncodedMore } from "../../../lib/api";
import { encodeFields, type EncodeFields } from "../../../lib/encode/fields";
import { originOf } from "../../../lib/encode/presets";
import { encodeTable, myPresets } from "../../../lib/encode/shared";
import { usedRows, type UsedRow } from "../../../lib/encode/shelfUsed";
import { lineText } from "../../../lib/encodeTag";
import { groupMark } from "../marks";
import Sec from "../Sec";

/** ช่องของตัวเข้ารหัสนี้ ชื่อกับความหมายอยู่ในไฟล์ใหญ่ โหลดเฉพาะตัวที่เปิดดู · undefined คือยังโหลดไม่เสร็จ */
function useFields(encoder: string | undefined): EncodeFields | null | undefined {
  const [got, setGot] = useState<{ encoder: string; data: EncodeFields | null }>();
  useEffect(() => {
    if (!encoder) return;
    let live = true;
    const put = (data: EncodeFields | null) => {
      if (live) setGot({ encoder, data });
    };
    // โหลดไม่ได้ยังบอกชื่อกับค่าได้ แค่ไม่มีคำอธิบาย
    encodeFields(encoder).then(put, () => put(null));
    return () => {
      live = false;
    };
  }, [encoder]);
  return got?.encoder === encoder ? got?.data : undefined;
}

export default function MadeUsed({ it, more }: { it: EncodedItem; more: EncodedMore | null }) {
  const table = encodeTable.use().data,
    mine = myPresets.use().data,
    data = useFields(more?.spec.video.encoder),
    rows = more && data !== undefined ? usedRows(more.changed, more.spec, table, data) : null,
    from = originOf(it, mine ?? []);
  return (
    <Sec icon={<IcLayers size={15} />} title="ค่าที่ใช้">
      <p className="es-preset" data-es-preset>
        {groupMark(from?.group)}
        <span>
          <b>{it.presetName || "ตั้งเอง"}</b>
          <span className="small">{lineText(it.line)}</span>
        </span>
      </p>
      {rows ? (
        rows.length ? (
          <ul className="es-used" aria-label="ค่าที่ต่างจากชุด">
            {rows.map((r) => (
              <Used key={r.name} r={r} />
            ))}
          </ul>
        ) : (
          <p className="enc-note" data-es-same>
            <Phr>
              {/* ชุดของผู้ใช้ลบได้ เทียบไม่ได้ต้องไม่บอกว่าเหมือนกัน */}
              {from ? "ใช้ค่าตามชุดทุกช่อง" : "ไม่เจอชุดที่ใช้ตอนนั้นแล้ว จึงบอกไม่ได้ว่าต่างจากชุดตรงไหน"}
            </Phr>
          </p>
        )
      ) : (
        <div className="es-used">
          {[62, 48].map((w) => (
            <Skel key={w} w={`${w}%`} h={12} />
          ))}
        </div>
      )}
    </Sec>
  );
}

const Used = ({ r }: { r: UsedRow }) => (
  <li data-es-changed={r.name}>
    <span className="es-used-k">{r.code ? <code>{r.code}</code> : r.label}</span>
    <span className="es-used-v">
      {r.from !== null && <span className="es-was">{r.from} →</span>} <b>{r.to}</b>
    </span>
    {r.what && <span className="es-used-what">{r.what}</span>}
  </li>
);
