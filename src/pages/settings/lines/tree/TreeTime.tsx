/* แถบเลื่อนเวลา ย้อนดูว่าแต่ละวันโปรเจกต์มีไฟล์อะไร กดเล่นแล้วเห็นต้นไม้โตทีละวัน (BUGS ข้อ 1181) */
import { useEffect, useState } from "react";
import InfoTip from "../../../../components/InfoTip";
import { IbPause, IbPlay } from "../../../../components/icons";
import { Keep, Range } from "../../../../components/ui";
import { tip } from "../../../../lib/tips";
import { fmt } from "../lineCalc";
import { dayText } from "./treeData";

const STEP_MS = 420;

type Props = {
  days: string[];
  /** ลำดับวัน ตัวสุดท้ายคือตอนนี้ */ day: number;
  onDay: (d: number) => void;
  files: number;
  lines: number;
  /** ไฟล์ที่เกิดในวันที่เลือก */ born: number;
};

export default function TreeTime({ days, day, onDay, files, lines, born }: Props) {
  const end = days.length - 1;
  const [playing, setPlaying] = useState(false);
  const name = (d: number) => (d >= end ? "ตอนนี้" : dayText(days[d]));
  const run = playing && day < end;
  useEffect(() => {
    if (!run) return;
    const id = setTimeout(() => onDay(day + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [run, day, onDay]);
  const press = () => {
    if (!run && day >= end) onDay(0);
    setPlaying(!run);
  };
  return (
    <div className="tree-time" data-tree-time={day}>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        onClick={press}
        title={run ? "หยุดไว้ที่วันนี้" : "เล่นตั้งแต่วันแรก ดูต้นไม้โตทีละวัน"}
        data-tree-play
      >
        <Keep all={["เล่น", "หยุด"]} icon={run ? <IbPause size={14} /> : <IbPlay size={14} />}>
          {run ? "หยุด" : "เล่น"}
        </Keep>
      </button>
      <Range
        label="ย้อนเวลาของผังไฟล์"
        value={day}
        min={0}
        max={end}
        onChange={(d) => {
          setPlaying(false);
          onDay(d);
        }}
        format={name}
      />
      <b className="tree-day">{name(day)}</b>
      <span className="small tree-sum">
        {fmt(files)} ไฟล์ {fmt(lines)} บรรทัด{born > 0 ? ` เกิด${day >= end ? "วันนี้" : "วันนั้น"} ${fmt(born)} ไฟล์` : ""}
      </span>
      <InfoTip title="แถบเลื่อนเวลา" tip={tip("files.TREE_TIME")} />
    </div>
  );
}
