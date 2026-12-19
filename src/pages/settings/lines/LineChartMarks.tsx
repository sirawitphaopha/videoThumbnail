/* เส้น commit เส้นรุ่น และป้ายหลักไมล์ในพื้นที่กราฟบรรทัดโค้ด (แยกจาก LineChart.tsx BUGS ข้อ 726) */
import { ML, MT, type ChartLayout, type Pt } from "./lineChartCalc";
import type { milestoneHits } from "./lineMarks";

type Props = { pts: Pt[]; layout: ChartLayout; miles: ReturnType<typeof milestoneHits>; dark: boolean };

export default function LineChartMarks({ pts, layout, miles, dark }: Props) {
  const { pw, ph, X, Y, inView, showCommits, marks, progAt } = layout;
  return (
    <>
      {/* เส้น commit ที่ไม่ใช่รุ่น บางกว่าเส้นรุ่น จุดสีที่หัวเส้นแทนเลขรุ่น วาดก่อนเส้นรุ่น ขึ้นเฉพาะตอนซูมจนห่างพอ (BUGS ข้อ 212 214) */}
      {showCommits &&
        pts.map((p, i) =>
          p.vm || p.now || !inView(i) ? null : (
            <g key={"c" + i} data-lines-commit={i}>
              <line x1={X(i)} x2={X(i)} y1={MT - 4} y2={MT + ph} className="lst-cline" />
              <circle cx={X(i)} cy={MT - 6} r={2} className="lst-cdot" />
            </g>
          ),
        )}
      {marks.map((m) => (
        <line
          key={m.label + m.x}
          x1={m.x}
          x2={m.x}
          y1={MT - 4}
          y2={MT + ph}
          className={m.hot ? "lst-mark hot" : "lst-mark"}
          data-lines-mark={m.ver}
          data-lines-hot={m.hot ? "" : undefined}
        />
      ))}
      {miles
        .filter((m) => inView(m.i))
        .map((m) => {
          const x = X(m.i);
          const left = x > ML + pw / 2;
          const cy = Y(progAt(m.i));
          const y = Math.max(MT + 2, Math.min(MT + ph - 26, cy - 30));
          return (
            <g key={"m" + m.at} data-lines-milestone={m.at} data-lines-milestone-i={m.i}>
              <circle cx={x} cy={cy} r={5} className="lst-mile-dot" />
              <text
                x={left ? x - 10 : x + 10}
                y={y + 16}
                textAnchor={left ? "end" : "start"}
                className="lst-mile-lab"
                style={{ fill: dark ? "#f2b632" : "#a86f00" }}
              >
                ★ {m.label}
              </text>
            </g>
          );
        })}
    </>
  );
}
