/* ชั้นข้อมูลของกราฟ พื้นที่ซ้อนหรือเส้นแยก (แยกจาก LineChart.tsx ที่ยาวเกินเกณฑ์ BUGS ข้อ 1178)
   ชี้ชื่อชนิดแล้วชั้นนั้นคงสี ชั้นอื่นจาง */
import type { ChartLayout, Shape } from "./lineChartCalc";

const DIM = 0.18;
type Props = { layout: ChartLayout; shape: Shape; hovering: boolean; focus?: string | null };

export default function LineChartLayers({ layout, shape, hovering, focus }: Props) {
  const { areas, totalLine } = layout;
  const ink = (key: string) => (focus == null || focus === key ? 1 : DIM);
  if (shape === "line")
    return (
      <>
        {areas.map((ar) => (
          <path
            key={ar.s.key}
            d={ar.edge}
            className="lst-line"
            stroke={ar.s.color}
            opacity={ink(ar.s.key)}
            data-lines-area={ar.s.key}
          />
        ))}
        <path d={totalLine} className="lst-line total" opacity={focus == null ? 1 : DIM} data-lines-totalline />
      </>
    );
  return (
    <>
      {areas.map((ar) => (
        <path
          key={ar.s.key}
          d={ar.d}
          fill={ar.s.color}
          opacity={hovering ? 0.92 : ink(ar.s.key)}
          data-lines-area={ar.s.key}
        />
      ))}
      {areas
        .filter((ar) => ar.seam)
        .map((ar) => (
          <path key={ar.s.key + "e"} d={ar.edge} className="lst-edge" data-lines-seam={ar.s.key} />
        ))}
    </>
  );
}
