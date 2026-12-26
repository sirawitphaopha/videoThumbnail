/* ชุดเมนูคลิกขวาของภาพในคลังภาพ ใช้ทั้งหน้าคลังภาพ และการ์ดเฟรมที่ชอบในแผงรายละเอียดของชั้นวาง (BUGS ข้อ 203.57
   พี่กันสั่ง "ภาพเล็กๆที่อยู่หน้ารายละเอียดไฟล์ ต้องสามารถคลิกขวาเเล้วได้เมนูเหมือนกับในแกลเลอรี่เลย เเต่เพิ่มเมนูนึง นั่นคือเปิดในแกลเลอรี่")
   แก้ข้อในเมนูที่นี่ที่เดียว สองที่เปลี่ยนตามกัน · ข้อที่ใช้หลายหน้า (ดูภาพ คัดลอก ส่งไปเป็นปก หัวใจ เปิดโฟลเดอร์ บันทึกภาพ) มาจากตัวกลาง components/menuItems.tsx กับ saveMenu.tsx
   ภาพเคลื่อนไหวกับฉากมีเฉพาะข้อที่ใช้ได้กับชนิดนั้น (BUGS ข้อ 1113) */
import type { CtxItem } from "../../components/CtxMenu";
import { IcCompare, IcFrames, IcInfo, IcWatch } from "../../components/icons";
import { IcScene } from "../../components/icons/encode";
import { copyItem, coverItem, likeItem, openItem, revealItem } from "../../components/menuItems";
import { saveMenuItems } from "../../components/saveMenu";
import { IcTag } from "../../components/icons/guide";
import { MOST_FILES } from "../../lib/compare/timing";
import { L } from "../../lib/ctxLabels";
import { isTagged } from "../../lib/poses/asScene";
import { NOT_YET, SCENE_READY } from "../../lib/scene/ready";
import { clock1 } from "../../lib/scene/scale";
import { clock } from "../framegrab/grabCalc";
import type { GalItem, GalScene, GalShot } from "./galleryCalc";
import { IcMoving } from "./galleryIcons";
import type { GalleryActs } from "./useGalleryActs";

/** บรรทัดที่สองใต้หัวเมนู เวลาและเฟรมของภาพ (BUGS ข้อ 203.56) · ฉากบอกช่วงเวลา */
export function galMenuSub(it: GalItem): string {
  if (it.kind === "scene") return `เวลา ${clock1(it.scene.from * 1000)} ถึง ${clock1(it.scene.to * 1000)}`;
  return `${it.ms >= 0 ? `เวลา ${clock(it.ms)}   ` : ""}เฟรม ${it.n.toLocaleString("en-US")}`;
}

type MenuDo = {
  /** ปิดเมนู */
  close: () => void;
  /** ข้อดูภาพเต็มจอ ไม่ส่ง = ไม่มีข้อนี้ เปิดอยู่ในตัวดูรูปแล้ว */
  open?: { why: string | null; run: () => void };
  /** เปิดหน้าต่างรายละเอียด */
  info: () => void;
  /** ข้อเพิ่มต่อจากข้อดูภาพในกลุ่มเดียวกัน */
  extra?: CtxItem[];
};
type Go = (f: () => void) => () => void;

export function galleryMenuGroups(it: GalItem, acts: GalleryActs, o: MenuDo): CtxItem[][] {
  const go: Go = (f) => () => {
    o.close();
    f();
  };
  const top = [...(o.open ? [openItem({ why: o.open.why, run: go(o.open.run) })] : []), ...(o.extra ?? [])];
  return [
    ...(top.length ? [top] : []),
    // ดูรายละเอียดภาพ คล้าย MediaInfo (ข้อ 203.47)
    [
      {
        id: "info",
        label: it.kind === "scene" ? L("info3") : L("info2"),
        icon: <IcInfo size={15} />,
        run: go(o.info),
      },
    ],
    ...(it.kind === "scene"
      ? sceneGroups(it, acts, go)
      : it.kind === "anim"
        ? animGroups(it, acts, go)
        : stillGroups(it, acts, go, o.close)),
  ];
}

const watchItem = (it: GalShot, acts: GalleryActs, go: Go): CtxItem => ({
  id: "watch",
  label: L("watch3"),
  icon: <IcWatch size={15} />,
  why: acts.goneWhy(it),
  run: go(() => void acts.watch(it)),
});
const folderItem = (it: GalShot, acts: GalleryActs, go: Go) =>
  revealItem({ why: acts.revealWhy(it), run: go(() => acts.reveal(it)) });

function stillGroups(it: GalShot, acts: GalleryActs, go: Go, close: () => void): CtxItem[][] {
  const gone = acts.goneWhy(it);
  return [
    // ข้อบันทึกภาพตัวกลาง ชนิดที่บันทึกไว้แล้วกดไม่ได้พร้อมเหตุผล (ข้อ 203.36 203.45 203.49)
    [
      ...saveMenuItems({
        fi: acts.fi,
        why: acts.saveWhy(it),
        fmtWhy: (f) => acts.fmtWhy(it, f),
        onSave: (f, q) => {
          close();
          void acts.saveAs(it, f, q);
        },
      }),
      copyItem({ why: gone, run: go(() => void acts.copy(it)) }),
      coverItem({ why: gone, run: go(() => void acts.cover(it)) }),
    ],
    // เลิกหัวใจ หรือกดหัวใจให้ภาพที่บันทึกโดยไม่ได้กดหัวใจ (ข้อ 203.36)
    [likeItem({ liked: it.liked, why: acts.likeOff(it), run: go(() => void acts.like(it, !it.liked)) })],
    [
      watchItem(it, acts, go),
      {
        id: "grab",
        label: L("grab3"),
        hint: "5 วินาที",
        icon: <IcFrames size={15} />,
        why: gone,
        run: go(() => void acts.grab(it)),
      },
      {
        id: "compare",
        label: L("compareFrames"),
        hint: it.mark?.same ? `${Math.min(it.mark.same.films.length, MOST_FILES)} ไฟล์` : undefined,
        icon: <IcCompare size={15} />,
        why: gone,
        run: go(() => void acts.compare(it)),
      },
      folderItem(it, acts, go),
    ],
  ];
}

const animGroups = (it: GalShot, acts: GalleryActs, go: Go): CtxItem[][] => [
  [watchItem(it, acts, go), folderItem(it, acts, go)],
];

function sceneGroups(it: GalScene, acts: GalleryActs, go: Go): CtxItem[][] {
  const gone = acts.goneWhy(it);
  return [
    [
      {
        id: "watchScene",
        label: L("watchScene"),
        icon: <IcWatch size={15} />,
        why: gone,
        run: go(() => void acts.watchScene(it)),
      },
      ...(isTagged(it.scene)
        ? [{ id: "tagging", label: L("tagging"), icon: <IcTag size={15} />, run: go(() => acts.openScene(it)) }]
        : [
            // หนังหายแล้วหน้าฉากยังแก้ชื่อกับแท็กได้
            { id: "openScene", label: L("openScene"), icon: <IcScene size={15} />, run: go(() => acts.openScene(it)) },
            {
              id: "makeAnim",
              label: L("makeAnim"),
              icon: <IcMoving size={15} />,
              why: gone ?? (SCENE_READY.anim ? null : NOT_YET),
              run: go(() => acts.makeAnim(it)),
            },
          ]),
    ],
    [likeItem({ liked: it.liked, run: go(() => void acts.likeScene(it, !it.liked)) })],
  ];
}
