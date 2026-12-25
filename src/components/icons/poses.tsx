/* ไอคอนชั่วคราวของท่า ท่าละตัวไม่ซ้ำกัน ใช้จนกว่าพี่กันจะหาภาพวาดมาใส่ (BUGS ข้อ 1220.1 "ตอนนี้ใส่เป็น icon แปลกๆก่อน")
   เป็นรูปสัตว์กับของใช้ ไม่ได้สื่อท่า จำได้ว่าใครเป็นใครเพราะไม่ซ้ำ · ท่าที่เพิ่มเองได้ผี */
import {
  Armchair,
  Beef,
  Bird,
  Bone,
  Clover,
  Dog,
  Flower2,
  Ghost,
  Infinity as Loop,
  Milk,
  Origami,
  Panda,
  PawPrint,
  Rabbit,
  Scissors,
  Soup,
  Squirrel,
  Turtle,
} from "lucide-react";
import { mainPose } from "../../lib/scene/adultTags";
import { make } from "./text";

const ICONS: Record<string, ReturnType<typeof make>> = {
  Missionary: make("M4 16a8 7 0 0 1 16 0zM20 14h2M6 16v3M16 16v3M9 12l3-3 3 3", Turtle),
  "Legs on Shoulders": make("M9 11V4M14 11V4M7 21h10a5 5 0 0 0 0-10H9a5 5 0 0 0-2 10zM10 16h.01", Rabbit),
  "Mating Press": make("M3 9l9 12 9-12-9-5zM3 9h18M12 4v17", Origami),
  Cowgirl: make("M5 9c0-7 14-7 14 0 0 8-6 11-9 11s-5-4-5-11zM11 9h3M9 15l4-1", Beef),
  "Reverse Cowgirl": make("M8 3h8M9 3v4l-3 5v9h12v-9l-3-5V3M6 14h12", Milk),
  "Doggy Style": make("M6 5L4 12l3 2v5h10v-5l3-2-2-7-4 2h-4zM10 12h.01M14 12h.01M11 16h2", Dog),
  "Prone Bone": make("M7 9a2.5 2.5 0 1 0-3 3 2.5 2.5 0 1 0 5 2l6-6a2.5 2.5 0 1 0 5-2 2.5 2.5 0 1 0-5 0L8 13", Bone),
  "Standing Doggy": make("M12 13c-4 0-6 7-3 7h6c3 0 1-7-3-7zM6 9h.01M10 5h.01M14 5h.01M18 9h.01", PawPrint),
  Standing: make("M16 7h4l-3 3v3a6 6 0 0 1-6 6H3l8-9V8a3 3 0 0 1 5-1zM10 19v3M14 18v4", Bird),
  "Stand Cradle": make("M5 7a3 3 0 1 1 4-3h6a3 3 0 1 1 4 3v6a7 7 0 0 1-14 0zM9 11h.01M15 11h.01M11 15h2", Panda),
  Lotus: make("M12 8a3 3 0 1 0 0 .1zM12 11v10M12 21c-6 0-7-4-7-6 4 0 7 2 7 6zM12 21c6 0 7-4 7-6-4 0-7 2-7 6z", Flower2),
  "Reverse Lotus": make(
    "M12 12C5 12 6 4 9 5c1-3 6-2 3 7zM12 12c7 0 8-8 4-7M12 12c0 7-8 8-7 4M12 12c7 0 7 7 4 6M12 12l6 9",
    Clover,
  ),
  Spooning: make("M3 12h18a9 8 0 0 1-18 0zM8 20h8M12 9l6-6M8 8V5", Soup),
  Scissors: make("M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 8l12 12M8 16L20 4", Scissors),
  "Full Nelson": make("M17 21H7a4 4 0 0 1 0-8c-5 0-5-9 1-9 5 0 4 6 4 9l5-4 4 3-4 3zM16 12h.01", Squirrel),
  "69": make("M7 8c5 0 5 8 10 8a4 4 0 0 0 0-8c-5 0-5 8-10 8a4 4 0 0 1 0-8z", Loop),
  Facesitting: make("M6 11V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5M3 11h3v4h12v-4h3v8H3zM6 19v2M18 19v2", Armchair),
};
const Other = make("M5 21V11a7 7 0 0 1 14 0v10l-3-2-2 2-2-2-2 2-2-2zM10 11h.01M14 11h.01", Ghost);

/** pose เขียนแบบมีแบบย่อยกับชนิดต่อท้ายได้ ใช้ไอคอนของท่าหลัก */
export function PoseIcon({ pose, size = 15 }: { pose: string; size?: number }) {
  const Icon = ICONS[mainPose(pose)] ?? Other;
  return <Icon size={size} />;
}
