/* บันทึกกราฟเป็นรูป ชื่อไฟล์ ที่เก็บ หัวรูป ส่งให้ฝั่ง Rust เขียน และปุ่มบันทึก (แยกจาก draw.tsx BUGS ข้อ 1196) เนื้อโค้ดเดิม */
import { createContext, useContext } from "react";
import { GRAPH_IMG_DEFAULT, graphApi, pickFolder, pickSave, type GraphImg } from "../../lib/api";
import { useToast } from "../../components/Toasts";
import { Keep } from "../../components/ui";
import { canvasFamily } from "../../lib/jaFont";
import { useSettings } from "../../lib/settings";
import { IcFolder, IbSave } from "../../components/icons";
import { exportCanvas } from "./canvas";
import { fitNames } from "../../lib/fitName";

const IMG_EXT: Record<GraphImg["format"], string> = { png: "png", jpg: "jpg", webp: "webp", heic: "heic", tiff: "tif" };
const IMG_LABEL: Record<GraphImg["format"], string> = {
  png: "รูป PNG",
  jpg: "รูป JPG",
  webp: "รูป WebP",
  heic: "รูป HEIC",
  tiff: "รูป TIFF",
};
/** โฟลเดอร์ที่รูปของไฟล์นี้จะลง */
const imgDir = (file: string, o: GraphImg) =>
  o.dirMode === "folder" && o.dir ? o.dir.replace(/[\\/]+$/, "") : file.replace(/[\\/][^\\/]*$/, "");
/** ชื่อไฟล์รูป · films ชื่อเรื่องที่อยู่ในรูป join ต่อชื่อพวกนั้นเข้าด้วยกัน · ยาวเกินที่ Windows รับย่อชื่อเรื่อง ชื่อกราฟอยู่ครบ (BUGS ข้อ 1505) */
export function imgName(
  file: string,
  films: string[],
  view: string,
  o: GraphImg,
  join: (names: string[]) => string = ([only = ""]) => only,
) {
  const tail = (o.nameGraph ? " " + view : " กราฟเสียง") + "." + IMG_EXT[o.format];
  const fixed = join(films.map(() => "")).length + tail.length;
  return join(fitNames(imgDir(file, o), films, fixed)) + tail;
}
/** ที่เก็บตั้งต้นคือโฟลเดอร์ของไฟล์ที่ดูอยู่ (พี่กันสั่ง 9 พ.ย. 2569 "เอาที่อยู่ไฟล์เป็นค่าตั้งต้นด้วย") · เปลี่ยนในกล่องเลือกที่เก็บได้ */
export const beside = (file: string, name: string) => file.replace(/[^\\/]*$/, "") + name;
/** ที่อยู่ไฟล์รูปตามค่าที่ตั้ง · ถามทุกครั้งเปิดกล่องเลือกที่เก็บ · ไม่ถามบันทึกเลย ชื่อซ้ำต่อท้าย (2) ไม่เขียนทับ */
export async function imgTarget(file: string, name: string, o: GraphImg): Promise<string | null> {
  const full = imgDir(file, o) + "\\" + name;
  return o.ask ? pickSave(full, IMG_EXT[o.format], IMG_LABEL[o.format]) : full;
}
export const waitPaint = () => new Promise((r) => setTimeout(r, 40));
/** แถบหัวรูป ชื่อไฟล์ ช่วงเวลา สีของแต่ละไฟล์ · ปิดได้ในหน้าตั้งค่า
    เป็นผ้าใบเล็กแยก กว้างเท่ารูป สูงแค่แถบ ฝั่ง Rust ต่อแถวของแถบไว้บนสุดตอนเขียนไฟล์ทีละแถว
    (BUGS ข้อ 174.12 · เดิม withHeader ทำผ้าใบผืนใหม่เท่ารูปทั้งรูปบวกแถบแล้ววาดกราฟลงไปอีกรอบ ได้ภาพเหมือนกันแต่ถือสองผืน) */
export function headerBand(
  width: number,
  title: string,
  sub: string,
  legend: [string, string][] = [],
): HTMLCanvasElement | null {
  const k = Math.max(1, width / 1000),
    band = Math.round(50 * k),
    out = exportCanvas(width, band);
  const g = out.getContext("2d");
  if (!g) return null;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, out.width, out.height);
  g.textBaseline = "alphabetic";
  g.textAlign = "left";
  g.fillStyle = "#4a2b38";
  g.font = "700 " + 15 * k + "px " + canvasFamily();
  g.fillText(title, 10 * k, 22 * k);
  g.fillStyle = "#6b4a58";
  g.font = 12 * k + "px " + canvasFamily();
  g.fillText(sub, 10 * k, 40 * k);
  let x = out.width - 10 * k;
  g.textAlign = "right";
  g.font = "600 " + 12.5 * k + "px Sarabun, sans-serif";
  for (let i = legend.length - 1; i >= 0; i--) {
    const [txt, col] = legend[i],
      tw = g.measureText(txt).width;
    g.fillStyle = "#4a2b38";
    g.fillText(txt, x, 28 * k);
    x -= tw + 6 * k;
    g.fillStyle = col;
    g.fillRect(x - 14 * k, 21 * k, 14 * k, 4 * k);
    x -= 14 * k + 14 * k;
  }
  return out;
}
/** ผ้าใบเป็นไฟล์ PNG แบบข้อความ base64 · toBlob เข้ารหัสจากภาพในแรมตรง ไม่ทำสำเนาภาพอีกก้อนแบบ toDataURL ของผ้าใบการ์ดจอ */
const pngB64 = (cv: HTMLCanvasElement) =>
  new Promise<string>((ok, bad) =>
    cv.toBlob((b) => {
      if (!b) {
        bad(new Error("ทำรูปจากผ้าใบไม่ได้"));
        return;
      }
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => bad(new Error("อ่านรูปจากผ้าใบไม่ได้"));
      r.readAsDataURL(b);
    }, "image/png"),
  );
/** ส่งรูปกราฟให้ฝั่ง Rust เขียนไฟล์ · หัวรูปส่งแยกเป็นผ้าใบเล็ก ฝั่ง Rust ต่อไว้บนสุด
    พื้นโปร่งใสคิดฝั่ง Rust ทีละแถวด้วยสูตรเดิมของ alphaOf ไม่ต้องอ่านภาพทั้งรูปออกมาแล้วทำผ้าใบผืนใหม่ (BUGS ข้อ 174.12) */
export async function saveGraphImage(
  where: string,
  cv: HTMLCanvasElement,
  head: { title: string; sub: string; legend?: [string, string][] } | null,
  o: GraphImg,
) {
  const band = head ? headerBand(cv.width, head.title, head.sub, head.legend) : null;
  const top = band ? await pngB64(band) : null;
  return graphApi.saveImage(where, await pngB64(cv), o, top);
}

/** กำลังบันทึกอยู่ไหม ปุ่มบันทึกทุกกราฟอ่านจากตัวนี้ */
export const SavingCtx = createContext(false);
/** ปุ่มบันทึกเป็นรูป · ระหว่างบันทึกไอคอนเป็นวงกลมหมุน (พี่กันสั่ง 9 พ.ย. 2569 "เราขอปุ่มหมุน ๆ ที่ปุ่มนี้ วงกลมเหมือนเส้นแปลง") */
export function SaveBtn({ onClick }: { onClick: () => void }) {
  const busy = useContext(SavingCtx);
  // ปุ่มเปลี่ยนที่บันทึกอยู่ติดกัน ใช้ค่าเดียวกับหน้าตั้งค่า (พี่กันสั่ง 9 พ.ย. 2569 "ข้าง ๆ ปุ่มเราอยากให้มีปุ่มเปลี่ยนที่บันทึกด้วย")
  const { settings, update } = useSettings();
  const toast = useToast();
  const o = settings?.graphImg ?? GRAPH_IMG_DEFAULT;
  const inFolder = o.dirMode === "folder" && !!o.dir;
  const changeDir = async () => {
    const d = await pickFolder("เลือกโฟลเดอร์เก็บรูปกราฟ");
    if (!d) return;
    if (await update({ graphImg: { ...o, dirMode: "folder", dir: d } }))
      toast({ kind: "ok", title: "รูปกราฟจะเก็บที่โฟลเดอร์นี้", detail: d });
  };
  return (
    <span style={{ display: "inline-flex", gap: 4 }}>
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        style={{ width: 32, padding: 0, flex: "none" }}
        aria-label="เปลี่ยนที่บันทึกรูป"
        title={(inFolder ? "เก็บรูปที่ " + o.dir : "เก็บรูปข้างไฟล์ที่ดูอยู่") + "\nกดเพื่อเปลี่ยนที่บันทึก และกลับไปเก็บข้างไฟล์ได้ที่หน้าตั้งค่า"}
        onClick={changeDir}
        data-graphsavedir
      >
        <IcFolder size={15} />
      </button>
      <button
        type="button"
        className={"btn btn-ghost btn-sm" + (busy ? " pressed" : "")}
        aria-disabled={busy || undefined}
        aria-busy={busy || undefined}
        onClick={() => {
          if (!busy) onClick();
        }}
        data-graphsave
      >
        {busy ? <span className="spinner" aria-hidden="true" /> : <IbSave size={15} />}
        <Keep all={["กำลังบันทึก…", "บันทึกเป็นรูป"]}>{busy ? "กำลังบันทึก…" : "บันทึกเป็นรูป"}</Keep>
      </button>
    </span>
  );
}
