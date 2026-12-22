/* ตัวห่อกราฟ Chart.js ของหน้าแดชบอร์ดนักแสดง (BUGS ข้อ 944)
   สีกับสไตล์มาจาก chartStyle.ts ดึงจากตัวแปรธีมของโปรแกรม เปลี่ยนโทนแล้วกราฟเปลี่ยนตาม · กดแท่งหรือจุดแล้วส่งเลขกลุ่มกลับ ให้หน้าขึ้นรายชื่อ */
import { useEffect, useRef, useState } from "react";
import { IbZoomIn, IbZoomOut, IcExpand } from "../../components/icons";
import { useJaFont } from "../../lib/jaFont";
import { attachZoom, type Zoom } from "./chartZoom";
import { Chart, registerables, type ChartConfiguration } from "chart.js";
import { cupTicks, meanLine, nameTicks, pointIcons, spanHover, themeColors, valueTag, type C } from "./chartStyle";

Chart.register(...registerables, valueTag, meanLine, nameTicks, pointIcons, cupTicks, spanHover);

type Props = {
  /** สร้างค่าตั้งของกราฟจากสีธีม */
  make: (c: C) => ChartConfiguration;
  /** กดกลุ่มไหน ส่งเลขกลุ่มกับเลขชุดข้อมูล */
  onPick?: (index: number, dataset: number) => void;
  height?: number;
  label: string;
  /** หมุนล้อซูม ลากเลื่อน และปุ่มซูมมุมล่างขวา */
  zoom?: boolean;
  /** ชี้แท่งหรือจุดไหน ส่งเลขกลุ่มกับตำแหน่งเมาส์ ให้หน้าขึ้นการ์ดรูป · มีตัวนี้แล้วซ่อนป้ายข้อความของกราฟ */
  onPeek?: (index: number | null, x: number, y: number) => void;
};

export default function ChartBox({ make, onPick, height = 220, label, zoom = false, onPeek }: Props) {
  const cv = useRef<HTMLCanvasElement>(null);
  const pick = useRef(onPick);
  const z = useRef<Zoom | null>(null);
  const peek = useRef(onPeek);
  const [zoomed, setZoomed] = useState(false);
  // เปลี่ยนฟอนต์อักษรญี่ปุ่นแล้ววาดกราฟใหม่ (BUGS ข้อ 1034)
  const ja = useJaFont();
  // จำตัวรับการกดล่าสุดหลังวาดเสร็จ ไม่แตะค่าอ้างอิงระหว่างวาด
  useEffect(() => {
    pick.current = onPick;
    peek.current = onPeek;
  }, [onPick, onPeek]);
  useEffect(() => {
    const el = cv.current;
    if (!el) return;
    const c = themeColors(el);
    Chart.defaults.font.family = c.font;
    Chart.defaults.font.size = 12;
    Chart.defaults.color = c.faint;
    const cfg = make(c);
    // ขึ้นการ์ดรูปแทนป้ายข้อความ
    if (peek.current && cfg.options?.plugins)
      cfg.options.plugins.tooltip = { ...cfg.options.plugins.tooltip, enabled: false };
    const chart = new Chart(el, {
      ...cfg,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        ...cfg.options,
        onClick: (_e, els) => {
          const hit = els[0];
          if (hit && !z.current?.moved()) pick.current?.(hit.index, hit.datasetIndex);
        },
        onHover: (e, els) => {
          const t = e.native?.target as HTMLElement | undefined;
          if (t) t.style.cursor = els.length && pick.current ? "pointer" : "default";
          const n = e.native as MouseEvent | null;
          if (n) peek.current?.(els[0]?.index ?? null, n.clientX, n.clientY);
        },
      },
    });
    z.current = zoom ? attachZoom(chart, el, setZoomed) : null;
    const leave = () => peek.current?.(null, 0, 0);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointerleave", leave);
      z.current?.dispose();
      chart.destroy();
    };
  }, [make, zoom, ja]);
  return (
    <div className="adash-chart" ref={(el) => el?.style.setProperty("min-height", `${height}px`)}>
      <canvas ref={cv} role="img" aria-label={label} />
      {zoom && (
        <div className="adash-map-zoom adash-chart-zoom">
          <button type="button" aria-label="ซูมเข้า" onClick={() => z.current?.by(1.5)}>
            <IbZoomIn size={15} />
          </button>
          <button type="button" aria-label="ซูมออก" onClick={() => z.current?.by(1 / 1.5)}>
            <IbZoomOut size={15} />
          </button>
          <button type="button" aria-label="กลับมาทั้งหมด" disabled={!zoomed} onClick={() => z.current?.reset()}>
            <IcExpand size={14} />
            ทั้งหมด
          </button>
        </div>
      )}
    </div>
  );
}
