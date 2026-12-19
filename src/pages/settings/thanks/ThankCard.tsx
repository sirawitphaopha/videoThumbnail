/* การ์ดหนึ่งใบในหน้าขอบคุณ โลโก้ ชื่อ รุ่น ป้ายสัญญา และลิงก์ (แยกจาก SetThanks.tsx BUGS ข้อ 726) */
import { IcFile } from "../../../components/icons";
import { Phr } from "../../../components/ui";
import { WHITE_ICON, thankImg, thankImg2 } from "./images";
import type { ThanksGroup } from "./types";

/** ป้ายยาวแบ่งได้ไม่เกินสองบรรทัด (BUGS ข้อ 236.13.1) */
function linesOfTag(tag: string): string[] {
  if (tag.length <= 18) return [tag];
  const parts = tag.split(", ");
  const half = Math.ceil(parts.length / 2);
  return [parts.slice(0, half), parts.slice(half)].filter((x) => x.length).map((x) => x.join(", "));
}

type Props = { r: ThanksGroup["rows"][number]; openFile: (f: string) => void; openLink: (u: string) => void };

export default function ThankCard({ r, openFile, openLink }: Props) {
  const tagLines = linesOfTag(r.tag);
  return (
    <div className="thankcard" data-thanks-row>
      <div className="thankhead">
        <span className={"thankicon" + (WHITE_ICON.has(r.name) ? " white" : "") + (thankImg2(r.name) ? " two" : "")}>
          {thankImg(r.name) ? <img src={thankImg(r.name)} alt="" draggable={false} /> : r.icon}
          {thankImg2(r.name) && <img src={thankImg2(r.name)} alt="" draggable={false} />}
        </span>
        <span className="thankname">
          <b>{r.name}</b>
          {r.ver && (
            <span className="thankver" data-thankver>
              v{r.ver}
            </span>
          )}
          {r.sub && (
            <span className="thankver" data-thanksub>
              {r.sub}
            </span>
          )}
        </span>
        {/* ป้ายยาวแยกบรรทัดตรง · ป้ายสั้นอยู่บรรทัดเดียว ทุกป้ายอยู่มุมขวาบนแถวเดียวกับชื่อ (BUGS ข้อ 3) */}
        <span className={"thanktag" + (r.tag.length > 18 ? " lines" : "")} title={r.tag} data-thanks-tag>
          {tagLines.map((line, i) => (
            <span key={line}>
              {line}
              {i < tagLines.length - 1 ? ", " : ""}
            </span>
          ))}
        </span>
      </div>
      {/* ตัดบรรทัดตรงเว้นวรรคเท่านั้น ขยายเต็มจอแล้วไม่ตัดกลางคำ อ่า|น (BUGS ข้อ 4) */}
      <div className="thankwhat">
        <Phr>{r.what}</Phr>
      </div>
      <div className="thankfoot">
        <span className="thankurl">
          {r.url.split(", ").map((u) => (
            <button
              key={u}
              type="button"
              className="thanklink"
              title={"เปิด " + u}
              data-thanks-link={u}
              onClick={() => {
                openLink(u);
              }}
            >
              {u}
            </button>
          ))}
        </span>
        {/* ปุ่มเล็กเปิดไฟล์รวมสัญญาจากการ์ด (BUGS ข้อ 236.13) */}
        {r.file && (
          <button
            type="button"
            className="thankfile"
            data-thanks-file={r.file}
            title={"ดูรายชื่อใน " + r.file}
            onClick={() => openFile(r.file ?? "")}
          >
            <IcFile size={13} />
            ดูรายชื่อ
          </button>
        )}
      </div>
    </div>
  );
}
