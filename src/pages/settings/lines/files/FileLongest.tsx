/* สิบไฟล์โค้ดที่ยาวที่สุดตามตัวกรอง ไว้ดูว่าไฟล์ไหนน่าแบ่ง (BUGS ข้อ 1178) */
import InfoTip from "../../../../components/InfoTip";
import { tip } from "../../../../lib/tips";
import { fmt } from "../lineCalc";
import { groupColor, type Group, type GroupId } from "../lineData";
import { longest, type FileFilter, type FileStats } from "./fileCalc";
import Swatch from "../Swatch";

type Props = { fs: FileStats; f: FileFilter; groups: Group[]; dark: boolean };

export default function FileLongest({ fs, f, groups, dark }: Props) {
  const list = longest(fs, f);
  return (
    <div className="lst-tablewrap">
      <table className="lst-table fst-long" data-files-longest>
        <thead>
          <tr>
            <th>
              <span className="fst-name">
                ไฟล์โค้ดที่ยาวที่สุด <InfoTip title="ไฟล์โค้ดที่ยาวที่สุด" tip={tip("files.LONG_TIP")} />
              </span>
            </th>
            <th>กลุ่ม</th>
            <th className="num">บรรทัด</th>
          </tr>
        </thead>
        <tbody>
          {list.map((x) => {
            const cut = x.path.lastIndexOf("/") + 1;
            return (
              <tr key={x.path}>
                <td title={x.path}>
                  <span className="fst-path">
                    <span>{x.path.slice(0, cut)}</span>
                    <b>{x.path.slice(cut)}</b>
                  </span>
                </td>
                <td>
                  <span className="fst-name">
                    <Swatch color={groupColor(x.role as GroupId, dark)} />
                    {groups.find((g) => g.id === x.role)?.name}
                  </span>
                </td>
                <td className="num">{fmt(x.lines)}</td>
              </tr>
            );
          })}
          {!list.length && (
            <tr>
              <td colSpan={3} className="small">
                ชนิดที่เลือกไว้ไม่มีไฟล์โค้ด
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
