/* แถวปุ่มบนสุดของหน้าผังไฟล์ ค้นหา ชุดไฟล์ การเรียง ธีม และมุมมองของจอกว้าง (BUGS ข้อ 1181) */
import Dropdown from "../../../../components/Dropdown";
import InfoTip from "../../../../components/InfoTip";
import SearchBox from "../../../../components/SearchBox";
import { Seg } from "../../../../components/ui";
import { tip } from "../../../../lib/tips";
import ThemeThumb from "./ThemeThumb";
import type { Preset, Sort } from "./treeCalc";
import { THEMES } from "./treeThemes";
import type { Look, TreeState } from "./useTreeState";

type Props = {
  st: TreeState;
  q: string;
  onQ: (q: string) => void;
  /** คำที่ใช้ค้นจริงตอนลืมสลับแป้น */ swap: string;
};

export default function TreeBar({ st, q, onQ, swap }: Props) {
  const { s, save } = st;
  return (
    <div className="tree-bar">
      <SearchBox
        value={q}
        onChange={onQ}
        placeholder="ค้นชื่อไฟล์หรือคำอธิบาย"
        label="ค้นในผังไฟล์"
        swapLabel={swap}
        width={240}
      />
      <Seg<Preset>
        label="เลือกชุดไฟล์"
        small
        value={s.preset}
        onChange={(preset) => save({ preset })}
        options={[
          { value: "all", label: "ทั้งหมด" },
          { value: "code", label: "เฉพาะ Code" },
          { value: "live", label: "ใช้งานจริง" },
        ]}
      />
      <span className="tree-pick">
        <span className="small">เรียงตาม</span>
        <InfoTip title="เรียงตาม" tip={tip("files.TREE_SORT")} />
        <Seg<Sort>
          label="เรียงตาม"
          small
          value={s.sort}
          onChange={(sort) => save({ sort })}
          options={[
            { value: "name", label: "ชื่อ" },
            { value: "lines", label: "บรรทัด" },
            { value: "born", label: "วันที่สร้าง" },
          ]}
        />
      </span>
      <span className="tree-pick" data-tree-themepick>
        <span className="small">ธีม</span>
        <InfoTip title="ธีมของผังไฟล์" tip={tip("files.TREE_THEME")} />
        <Dropdown
          label="ธีม"
          value={s.theme}
          onChange={(theme) => save({ theme })}
          options={THEMES.map((t) => ({
            value: t.id,
            label: t.name,
            group: t.group,
            hint: t.about,
            icon: <ThemeThumb t={t} />,
          }))}
        />
      </span>
      <span className="tree-pick tree-look">
        <Seg<Look>
          label="มุมมอง"
          small
          value={s.look}
          onChange={(look) => save({ look })}
          options={[
            { value: "pair", label: "ดูคู่" },
            { value: "long", label: "เลื่อนยาว" },
          ]}
        />
        <InfoTip title="มุมมองของจอกว้าง" tip={tip("files.TREE_LOOK")} />
      </span>
    </div>
  );
}
