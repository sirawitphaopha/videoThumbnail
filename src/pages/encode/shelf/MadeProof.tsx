/* ใบตรวจเทียบต้นฉบับ ภาพ เสียงทุกแทร็ก ซับ บท ฟอนต์ ปก ครบไหม (BUGS ข้อ 1212 · AUDIT encode ข้อ 105) */
import { IbFilm, IbFont, IcGraph, IcPoster, IcSubtitle } from "../../../components/icons";
import { IcChapter, IcOut, IcWarn } from "../../../components/icons/encode";
import { Phr, Skel } from "../../../components/ui";
import type { EncodedMore, ProofItem } from "../../../lib/api";
import { proofLines, proofWhy, type ProofLine } from "../../../lib/encode/proof";
import { tip } from "../../../lib/tips";
import Sec from "../Sec";

const MARK: Record<ProofItem, React.ReactNode> = {
  picture: <IbFilm size={14} />,
  sound: <IcGraph size={14} />,
  subs: <IcSubtitle size={14} />,
  chapters: <IcChapter size={14} />,
  fonts: <IbFont size={14} />,
  cover: <IcPoster size={14} />,
};

export default function MadeProof({ more }: { more: EncodedMore | null }) {
  const rows = more?.proof ?? [],
    why = proofWhy(rows);
  return (
    <Sec
      icon={<IcOut size={15} />}
      title="เทียบกับต้นฉบับ"
      tip={tip("encode.shelf.proof")}
      data-es-proof=""
      aria-label="เทียบกับต้นฉบับ"
    >
      {!more ? (
        <Skel w={220} h={11} />
      ) : rows.length ? (
        <table className="es-proof">
          <thead>
            <tr>
              <th>รายการ</th>
              <th>ต้นฉบับ</th>
              <th>ไฟล์ใหม่</th>
              <th>ผล</th>
            </tr>
          </thead>
          <tbody>
            {proofLines(rows).map((line) => (
              <Line key={line.key} line={line} />
            ))}
          </tbody>
        </table>
      ) : (
        <p className="enc-note" data-es-noproof>
          <Phr>เรื่องนี้แปลงไว้ก่อนที่โปรแกรมจะมีใบตรวจ จึงไม่มีผลเทียบ</Phr>
        </p>
      )}
      {why && (
        <p className="enc-note es-short" data-es-short>
          <IcWarn size={14} />
          <Phr>{why}</Phr>
        </p>
      )}
    </Sec>
  );
}

function Line({ line }: { line: ProofLine }) {
  return (
    <tr data-es-proof-row={line.key} data-verdict={line.verdict}>
      <th scope="row" title={line.more || undefined}>
        {MARK[line.item]}
        {line.name}
        {line.more && <span>{line.more}</span>}
      </th>
      <td>{line.old}</td>
      <td>{line.now}</td>
      <td>{line.said}</td>
    </tr>
  );
}
