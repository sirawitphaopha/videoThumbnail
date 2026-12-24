/* ใต้ตัวเลือก HDR บอกว่าข้อมูลความสว่างรายฉากจะเก็บ แปลง หรือไม่ไปด้วยเพราะอะไร (แผน encode ชั้น 5.2) */
import "../../../styles/encode/dynamic.css";
import { Phr, Skel } from "../../../components/ui";
import { dynamicLines, hasDynamic } from "../../../lib/encode/dynamic";
import type { EncodePg } from "../useEncodePage";
import { fateMark } from "./dynamicMarks";

export default function DynamicLines({ pg }: { pg: EncodePg }) {
  const { items } = pg.target;
  if (!items.some(hasDynamic)) return null;
  const lines = dynamicLines(items, pg.dynamic);
  return (
    <dd className="dyn-say" role="status" data-dyn-say>
      {lines ? (
        lines.map((l) => (
          <p key={l.text} className="dyn-line" data-dyn-line={l.fate}>
            {fateMark(l.fate, 14)}
            <span>
              <Phr>{l.text}</Phr>
            </span>
          </p>
        ))
      ) : (
        <Skel w="82%" h={12} />
      )}
    </dd>
  );
}
