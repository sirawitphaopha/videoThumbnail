// ภาพของไฟล์เทสระบบ encode หกฉาก กับเลขเฟรมบนภาพทุกเฟรม เป็นตัวกรองของ ffmpeg (BUGS ข้อ 1068)
// ค่าสุ่มตายตัวทุกฉาก ทุกเครื่องได้ภาพเดียวกัน · แถบเลขเฟรมอ่านด้วย scripts/lib/frame-code.mjs แก้ตำแหน่งต้องแก้ทั้งสองที่
import { STRIP } from "../lib/frame-code.mjs";

export const FPS = 24;
export const SCENE_FRAMES = 240;
export const TOTAL_FRAMES = SCENE_FRAMES * 6;
/** ชื่อฉากเรียงตามเวลา ใช้เป็นชื่อบทด้วย */
export const SCENES = ["มืดมีเกรน", "เคลื่อนไหวเร็ว", "ไล่สีเรียบ", "ลายละเอียดกับตัวหนังสือ", "ภาพนิ่ง", "สว่างแล้วตัดฉาก"];

const SIZE = `s=1920x1080:r=${FPS}`;
const font = (file) => `fontfile='C\\:/Windows/Fonts/${file}'`;
const text = (words, { file = "tahoma.ttf", size, x, y, color = "white", more = "" }) =>
  `drawtext=${font(file)}:text='${words}':fontsize=${size}:x=${x}:y=${y}:fontcolor=${color}${more}`;
/** ทุกฉากออกมาเป็น bt709 8 บิตเท่ากัน ต่อกันได้โดยไม่แปลงซ้ำ */
const finish = (frames = SCENE_FRAMES) =>
  `scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setsar=1,trim=end_frame=${frames},setpts=PTS-STARTPTS`;
/** ภาพเดียวค้างไว้ คิดภาพครั้งเดียวแล้วใช้ซ้ำ */
const hold = (frames) => `trim=end_frame=1,loop=${frames - 1}:1,setpts=N/${FPS}/TB`;

const DARK = [
  // หมอกมืดคล้ำกับแสงโคมดวงเดียว เกรนเปลี่ยนทุกเฟรม · บล็อกในที่มืดกับเกรนหายดูที่ฉากนี้
  `perlin=${SIZE}:octaves=5:persistence=0.55:xscale=4:yscale=4:tscale=0.6:random_mode=seed:seed=11,format=gbrp,colorlevels=romax=0.16:gomax=0.17:bomax=0.24[fog]`,
  `gradients=${SIZE}:type=radial:n=3:c0=0x6a4a22:c1=0x1c1410:c2=0x000000:x0=620:y0=640:x1=1240:y1=640:speed=0.00001:seed=3,format=gbrp[lamp]`,
  `[fog][lamp]blend=all_mode=screen,${finish()},noise=c0s=7:c0f=t:all_seed=21:c1s=2:c1f=t:c2s=2:c2f=t[s0]`,
];
const FAST = [
  // ภาพทั้งจอเลื่อนเร็วพร้อมของหมุนสวนทาง ตัวค้นการเคลื่อนไหวต้องทำงานเต็มที่
  `mandelbrot=${SIZE}:start_scale=0.02:end_scale=0.02:maxiter=500,${hold(SCENE_FRAMES)},scroll=h=0.028:v=0.011[bg]`,
  `testsrc2=s=460x460:r=${FPS},format=rgba,rotate=a=n*0.23:c=black@0:ow=660:oh=660[spin]`,
  `[bg][spin]overlay=x='(W-w)/2+(W-w)/2*sin(n*0.19)':y='(H-h)/2+140*cos(n*0.31)':shortest=1,${finish()}[s1]`,
];
const SMOOTH = [
  // ฟ้าค่ำไล่สีช้า ๆ ไม่มีเกรนช่วยกลบ แถบสีขึ้นเป็นขั้นดูที่ฉากนี้
  `gradients=${SIZE}:n=4:c0=0x0b1330:c1=0x2a3f78:c2=0x9a6f8e:c3=0xe9b48a:x0=0:y0=0:x1=500:y1=1080:speed=0.002:seed=5,${finish()}[s2]`,
];
const DETAIL = [
  // วงคลื่นถี่ขึ้นเรื่อย ๆ (zone plate) กับตัวหนังสือสามภาษาไล่ขนาด เลื่อนช้า
  `nullsrc=${SIZE},trim=end_frame=1,format=gray,geq=lum='128+110*sin((pow(X-960,2)+pow(Y-540,2))/1100)',${hold(SCENE_FRAMES)},scroll=h=0.0006:v=0.0004,format=yuv420p[zone]`,
  `[zone]drawbox=x=150:y=300:w=1620:h=600:color=0x101014@0.86:t=fill,${[30, 24, 19, 15, 12]
    .flatMap((size, i) => [
      text("น้ำค้างกลั่นตัวอยู่ใต้ปีกผีเสื้อ ก่อนรุ่งเช้าที่ริมฝั่งโขง", { size, x: 190, y: 330 + i * 110 }),
      text("夜明け前の川辺で、蝶の羽の下に露が結ぶ。鑑賞・調整・憂鬱", {
        file: "YuGothR.ttc",
        size,
        x: 190,
        y: 380 + i * 110,
      }),
      text("Encoder test 0123456789 fine print, thin strokes, il1I O0", { size, x: 1010, y: 330 + i * 110 }),
    ])
    .join(",")},${finish()}[s3]`,
];
const STILL = [
  // ภาพเดิมทุกเฟรม ขยับแค่เลขเฟรม ไฟล์ควรเล็กมากและภาพต้องไม่เต้น
  `mandelbrot=${SIZE}:start_scale=0.006:end_scale=0.006:maxiter=900:start_x=-0.7435:start_y=0.1314,${hold(SCENE_FRAMES)},${finish()}[s4]`,
];
/** ฉากสว่างห้าวินาที แล้วตัดฉากทุกหนึ่งวินาที · เฟรมที่ตัดคือ 1320 1344 1368 1392 1416 */
const CUTS = [
  [`gradients=${SIZE}:n=3:c0=0xffffff:c1=0xf4f1e6:c2=0xcfe4f7:x0=300:y0=0:x1=1700:y1=1080:speed=0.004:seed=7`, 120],
  [`gradients=${SIZE}:n=2:c0=0x7a0c1a:c1=0xffb020:x0=0:y0=0:x1=1920:y1=0:speed=0.01:seed=8`, 24],
  [`testsrc2=${SIZE}`, 24],
  [`color=c=0x04060c:${SIZE}`, 24],
  [`mandelbrot=${SIZE}:start_scale=0.4:end_scale=0.4:maxiter=300,${hold(24)}`, 24],
  [`color=c=0xf7f7f7:${SIZE}`, 24],
];
const BRIGHT = [
  ...CUTS.map(([source, frames], i) => `${source},${finish(frames)}[c${i}]`),
  `${CUTS.map((_, i) => `[c${i}]`).join("")}concat=n=${CUTS.length}:v=1:a=0[s5]`,
];

/** บวกบิตเลขเฟรมที่เป็นหนึ่ง แล้วทำช่องสุดท้ายให้จำนวนช่องขาวเป็นเลขคี่ */
const bit = (k) => `gt(bitand(n,${2 ** k}),0)`;
const odd = `not(mod(${Array.from({ length: STRIP.bits }, (_, k) => bit(k)).join("+")},2))`;
const cell = (k, when) =>
  `drawbox=x=${STRIP.x + k * STRIP.cell}:y=${STRIP.y}:w=${STRIP.cell}:h=${STRIP.cell}:color=white:t=fill:enable='${when}'`;
const strip = [
  `drawbox=x=${STRIP.x - STRIP.margin}:y=${STRIP.y - STRIP.margin}:w=${STRIP.cell * (STRIP.bits + 1) + STRIP.margin * 2}:h=${STRIP.cell + STRIP.margin * 2}:color=gray:t=fill`,
  `drawbox=x=${STRIP.x}:y=${STRIP.y}:w=${STRIP.cell * (STRIP.bits + 1)}:h=${STRIP.cell}:color=black:t=fill`,
  ...Array.from({ length: STRIP.bits }, (_, k) => cell(k, bit(k))),
  cell(STRIP.bits, odd),
  // ตัวเลขให้คนอ่าน อยู่กลางภาพใต้แถบ ชุดแนวตั้งตัดข้างแล้วยังเห็น
  text("%{eif\\:n\\:d\\:4}", { size: 64, x: "(w-tw)/2", y: 92, more: ":box=1:boxcolor=black@0.6:boxborderw=10" }),
].join(",");

/** กราฟทั้งเรื่อง ออกที่ [v] · ป้ายสีใส่ท้ายสุดให้ตัวเข้ารหัสเขียนลงไฟล์ */
export const sceneGraph = () =>
  [
    ...[DARK, FAST, SMOOTH, DETAIL, STILL, BRIGHT].flat(),
    `${SCENES.map((_, i) => `[s${i}]`).join("")}concat=n=${SCENES.length}:v=1:a=0,setpts=N/${FPS}/TB,${strip},setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709[v]`,
  ].join(";");
