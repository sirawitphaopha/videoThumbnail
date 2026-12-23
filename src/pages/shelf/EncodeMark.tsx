/* ป้ายบอกว่าไฟล์บนชั้นมาจากหน้า encode ใต้ปก ในตาราง และแถวในแผงรายละเอียดที่กดไปดูรายการแปลง (BUGS ข้อ 1105) */
import { IbNext } from "../../components/icons";
import { IcEncode } from "../../components/icons/encode";
import type { Movie } from "../../lib/api";
import { openEncoded } from "../../lib/encodeBus";
import { againText, encodeFormat, lineText } from "../../lib/encodeTag";

/** สองป้าย Encode กับชนิดภาพของไฟล์ใหม่ · ไม่ใช่ไฟล์ที่แปลงเองไม่มีอะไรขึ้น · bare ป้ายเดียว ในตารางมีคอลัมน์ Video บอกชนิดภาพแล้ว */
export function EncodeTags({ m, bare = false }: { m: Movie; bare?: boolean }) {
  if (!m.encode) return null;
  const format = bare ? "" : encodeFormat(m);
  return (
    <>
      <span className="bt enc" data-encode-tag>
        Encode
      </span>
      {format && (
        <span className="bt encf" data-encode-format>
          {format}
        </span>
      )}
    </>
  );
}

/** แถวในแผงรายละเอียด บอกค่าที่ใช้แปลง กดแล้วไปที่รายการนั้นในชั้นไฟล์ที่แปลง */
export function EncodeLine({ m }: { m: Movie }) {
  const tag = m.encode;
  if (!tag) return null;
  return (
    <button
      type="button"
      className="encline"
      title="ไปดูรายการนี้ในชั้นไฟล์ที่แปลง"
      onClick={() => openEncoded({ id: tag.id, adult: tag.adult })}
      data-encode-line={tag.id}
    >
      <IcEncode size={18} />
      <span>
        <b>{againText(tag.again)}</b>
        <span className="small">{lineText(tag.line)}</span>
      </span>
      <IbNext />
    </button>
  );
}
