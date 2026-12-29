/* หน้าขอบคุณ ที่มาของไอเดียหน้าตา และแหล่งข้อมูลของคลังหนังผู้ใหญ่ (แยกจาก settings/data.tsx BUGS ข้อ 726) */
import {
  IcAdult,
  IcCompare,
  IcExtract,
  IcFile,
  IcFrames,
  IcGraph,
  IcMix,
  IcPoster,
  IcSearch,
  IcSettings,
} from "../../../components/icons";
import { IcGrain, IcTerminal } from "../../../components/icons/encode";
import { IcTwins } from "../../../components/icons/twin";
import type { ThanksGroup } from "./types";

const LOOKS: ThanksGroup = {
  title: "ไอเดียและหน้าตา",
  note: "ดูเป็นแบบแล้วเขียนเอง ไม่ได้ใช้โค้ดของโปรแกรมเหล่านี้",
  rows: [
    {
      icon: <IcGraph />,
      name: "Spek",
      ver: "0.8.5",
      what: "หน้าความถี่ในกราฟเสียงกับการบันทึกรูป",
      tag: "ไอเดีย",
      url: "github.com/alexkay/spek",
    },
    {
      icon: <IcGraph />,
      name: "Bitrate Viewer",
      ver: "2.3",
      what: "หน้าบิตเรตวิดีโอ หน้าตา สี วิธีคิด 4 แบบ ซูม เส้นค่าเฉลี่ย",
      tag: "ไอเดีย",
      url: "videohelp.com/software/Bitrate-Viewer",
    },
    {
      icon: <IcGraph />,
      name: "FFBitrateViewer",
      ver: "0.9.7.2",
      what: "วิธีอ่านบิตเรตด้วย ffprobe ทีละแพ็กเก็ต ในหน้าบิตเรต",
      tag: "ไอเดีย, MIT",
      url: "github.com/fifonik/FFBitrateViewer",
    },
    {
      icon: <IcExtract />,
      name: "gMKVExtractGUI",
      ver: "2.15.0",
      what: "วิธีแยกไฟล์ในหน้าเสียงและซับ\nchapter แบบ OGM CUE ดีเลย์และรูปแบบชื่อไฟล์",
      tag: "ไอเดีย, Unlicense",
      url: "github.com/Gpower2/gMKVExtractGUI",
    },
    {
      icon: <IcMix />,
      name: "Audacity",
      ver: "4.0.2",
      what: "รูปคลื่นแบบ Audacity ในกราฟเสียง",
      tag: "ไอเดีย",
      url: "audacityteam.org",
    },
    {
      icon: <IcPoster />,
      name: "Kodi",
      ver: "21.3",
      what: "ชื่อไฟล์รูปลงท้าย -poster กับ -landscape ในหน้าจับคู่ปก",
      tag: "ไอเดีย",
      url: "kodi.tv",
    },
    // BUGS ข้อ 175.71 กับ 177.5 · วิธีถอดภาพเล็กของทั้งเรื่องล่วงหน้า (trickplay) ไม่ได้ใช้โค้ด · README รายการขอบคุณแถวเดียวกัน
    {
      icon: <IcFrames />,
      name: "Jellyfin",
      ver: "10.10",
      what: "ภาพเล็กตอนชี้เส้นเวลาในหน้าดูหนัง\nที่ถอดทั้งเรื่องล่วงหน้าครั้งเดียว",
      tag: "ไอเดีย",
      url: "jellyfin.org",
    },
    // หน้าเทียบเฟรม (BUGS ข้อ 1057.1 1057.6 พี่กันสั่ง 23 ธ.ค. 2569 "เอาไอเดียจากเว็บนี้เลย เเละใส่ในหน้าขอบคุนด้วย") · ดูวิธีแล้วเขียนเอง ไม่ได้คัดลอกข้อความหรือโค้ด
    {
      icon: <IcCompare />,
      name: "slow.pics",
      what: "การสลับภาพที่จุดเดียวกันในหน้าเทียบเฟรม",
      tag: "ไอเดีย",
      url: "slow.pics",
    },
    {
      icon: <IcCompare />,
      name: "comp ของ McBaws",
      what: "วิธีเลือกเฟรมมืด สว่าง และเคลื่อนไหวเร็ว\nในหน้าเทียบเฟรม",
      tag: "ไอเดีย, GPLv3",
      url: "github.com/McBaws/comp",
    },
    {
      icon: <IcCompare />,
      name: "JET Encoding Guide",
      what: "วิธีเทียบเฟรมให้ยุติธรรม\nในหน้าเทียบเฟรม",
      tag: "ไอเดีย, CC BY-NC 4.0",
      url: "jaded-encoding-thaumaturgy.github.io/JET-guide",
    },
    // อ่านวิธีแล้วเขียนใหม่ ไม่ได้ยกโค้ด (BUGS ข้อ 1160)
    {
      icon: <IcSearch />,
      name: "ab-av1",
      ver: "0.12.0",
      what: "วิธีลองฉากสั้นแล้วหา crf\nให้ได้คะแนนที่ตั้งไว้",
      tag: "ไอเดีย, MIT",
      url: "github.com/alexheretic/ab-av1",
    },
    // อ่านวิธีแล้วเขียนใหม่ ไม่ได้ยกโค้ด (BUGS ข้อ 1186)
    {
      icon: <IcTwins size={18} />,
      name: "vid_dup_finder_lib",
      ver: "0.4.0",
      what: "วิธีเทียบลายมืดสว่างของภาพ\nที่ใช้หาหนังซ้ำในหน้าตรวจไฟล์",
      tag: "ไอเดีย, MIT หรือ Apache-2.0",
      url: "github.com/Farmadupe/vid_dup_finder_lib",
    },
    {
      icon: <IcSettings />,
      name: "Claude Desktop",
      ver: "4.23118.0",
      what: "รูปแบบเมนูหัวข้อของหน้าตั้งค่า",
      tag: "ไอเดีย",
      url: "claude.ai",
    },
  ],
};

// พี่กันสั่ง 25 ธ.ค. 2569 "อย่าลืมใส่ในหน้าขอบคุนนะ" (BUGS ข้อ 1182) · ทั้งสามตัวไม่อยู่ในตัวติดตั้ง
const BESIDE: ThanksGroup = {
  title: "ใช้คู่กับหน้า encode",
  note: "ไม่ได้แนบมากับโปรแกรม",
  rows: [
    {
      icon: <IcTerminal />,
      name: "AviSynth+",
      ver: "3.7.6",
      what: "เปิดสคริปต์ .avs เป็นหนังในหน้า encode\nต้องลงในเครื่องเอง",
      tag: "ใช้ร่วม, GPLv2 ขึ้นไป",
      url: "github.com/AviSynth/AviSynthPlus",
    },
    {
      icon: <IcTerminal />,
      name: "VapourSynth",
      ver: "82",
      what: "เปิดสคริปต์ .vpy เป็นหนังในหน้า encode\nต้องลงในเครื่องเอง",
      tag: "ใช้ร่วม, LGPLv2.1 ขึ้นไป",
      url: "github.com/vapoursynth/vapoursynth",
    },
    {
      icon: <IcGrain />,
      name: "av-denoise",
      ver: "0.7.0-alpha5",
      what: "ตัวลดนอยส์ด้วยการ์ดจอ\nที่เอามาเทียบกับตัวลดนอยส์ในหน้า encode",
      tag: "ใช้ทดสอบ, Apache-2.0",
      url: "github.com/ChillFish8/av-denoise",
    },
  ],
};

const ADULT: ThanksGroup = {
  title: "คลังหนังผู้ใหญ่ ไอเดียและแหล่งข้อมูล",
  note: "นำแนวคิดสถาปัตยกรรม การแกะรหัส มาตรฐาน .nfo และสูตรดึงข้อมูลมาเขียนใหม่เป็น Rust ล้วน ไม่ได้คัดลอกโค้ดโดยตรง",
  rows: [
    {
      icon: <IcAdult />,
      name: "Stash / CommunityScrapers",
      what: "แนวคิดระบบนักแสดง สตูดิโอ แท็ก และสูตรดึงข้อมูลจากหลายแหล่ง (r18.dev, JavDB, JavBus, JavLibrary, MGStage, DMM)",
      tag: "ไอเดีย, AGPL-3.0",
      url: "github.com/stashapp/CommunityScrapers",
    },
    {
      icon: <IcSearch />,
      name: "MetaTube (SDK Go)",
      what: "แนวคิดโครงสร้าง Provider + Fallback และตัวแกะ/แปลงรหัสหนัง (เช่น SSIS-001 ↔ ssis00001, MGS, SOD, FC2)",
      tag: "ไอเดีย, MIT",
      url: "github.com/metatube-community/metatube-sdk-go",
    },
    {
      icon: <IcFile />,
      name: "Javinizer",
      what: "แนวคิดการจัดระเบียบชื่อไฟล์ตามแพตเทิร์น .nfo ของ Kodi/Jellyfin การรวมข้อมูลหลายแหล่งต่อช่อง\nและรายชื่อนักแสดง 10,520 คน (jvThumbs.csv) ที่ฝังมาเป็นชื่อตั้งต้น",
      tag: "ไอเดีย, ข้อมูล, MIT",
      url: "github.com/javinizer/Javinizer",
    },
    // พจนานุกรมคันจิ ใช้ในหน้าพจนานุกรม (BUGS ข้อ 1037) กับป้าย อ่านคันจิผิด ในหน้าเทียบข้อมูล (BUGS ข้อ 1035.3 พี่กัน "ใส่ในหน้าขอบคุณด้วยนะ")
    {
      icon: <IcSearch />,
      name: "KANJIDIC2 ของ EDRDG",
      what: "พจนานุกรมคันจิ 13,108 ตัว\nเสียงอ่านกับความหมายอังกฤษ\nใช้บอกด้วยว่าเว็บอ่านชื่อนักแสดงผิด",
      tag: "ข้อมูล, CC BY-SA 4.0",
      url: "edrdg.org/wiki/index.php/KANJIDIC_Project",
    },
    // ต้นทางของคำแปลไทยทีละคันจิ (BUGS ข้อ 1037.6)
    {
      icon: <IcSearch />,
      name: "วิกิพจนานุกรม ภาษาญี่ปุ่น",
      what: "ความหมายภาษาญี่ปุ่นของคันจิ 6,202 ตัว\nใช้แปลเป็นไทยในพจนานุกรมคันจิ",
      tag: "ข้อมูล, CC BY-SA 4.0",
      url: "ja.wiktionary.org",
    },
    // ความหมายของคันจิหายากที่ KANJIDIC2 ไม่ได้ให้ไว้ (BUGS ข้อ 1037.4)
    {
      icon: <IcSearch />,
      name: "Unihan ของ Unicode",
      what: "ความหมายของคันจิหายาก 563 ตัว\nที่พจนานุกรมหลักไม่ได้ให้ไว้",
      tag: "ข้อมูล, Unicode-3.0",
      url: "unicode.org/charts/unihan.html",
    },
    {
      icon: <IcSearch />,
      name: "CC-CEDICT",
      what: "พจนานุกรมจีนอังกฤษ\nความหมายของคันจิหายาก 317 ตัว",
      tag: "ข้อมูล, CC BY-SA 4.0",
      url: "cc-cedict.org/wiki/",
    },
    // ยกวิธีดึงเว็บชุดสองกับปกความละเอียดสูงมาจากรุ่น Go (BUGS ข้อ 475.2)
    // ชุดเทสแกะรหัส 653 ชื่อไฟล์ใช้วัดตัวแกะรหัส test-data/javsp (BUGS ข้อ 584.137 พี่กัน "ให้เครดิตเขา เเละใส่ในหน้าขอบคุณ")
    {
      icon: <IcSearch />,
      name: "JavSP",
      what: "ชุดเทสแกะรหัสหนัง 653 ชื่อไฟล์ ใช้วัดตัวแกะรหัสของเรา\nแนวคิดคุกกี้ Cloudflare ครอปปกตามใบหน้า\nรายชื่อเว็บที่ดึงข้อมูลได้ และการทดสอบตัวดึงทุกวัน",
      tag: "ไอเดีย, ข้อมูล, GPLv3",
      url: "github.com/Yuukiy/JavSP",
    },
    {
      icon: <IcFile />,
      name: "Javinizer Go",
      what: "วิธีดึงข้อมูลจาก libredmm\nAVEntertainment กับ DLgetchu\nและหาปกความละเอียดสูงจาก\nXCITY กับ av-channel",
      tag: "ไอเดีย, MIT",
      url: "github.com/javinizer/javinizer-go",
    },
    // เว็บที่ตัวดึงข้อมูลเรียกจริงทุกเว็บ แยกตามงาน (BUGS ข้อ 584.105 พี่กัน "หน้าขอบคุณ ใส่เว็บด้วยนะ" · เดิมมีแค่ห้าเว็บแรก)
    {
      icon: <IcPoster />,
      name: "r18.dev, JavDB, JavBus, JavLibrary, MGStage",
      what: "แหล่งข้อมูลเรื่องหลักและมาตรฐานรหัสหนังญี่ปุ่น\nโหมดดึงข้อมูลออนไลน์แบบ Opt-in",
      tag: "แหล่งข้อมูล",
      url: "r18.dev, javdb.com, javbus.com, javlibrary.com, mgstage.com",
    },
    {
      icon: <IcPoster />,
      name: "JAV321, libredmm, AV Entertainment, DLgetchu, FC2",
      what: "แหล่งข้อมูลเรื่องสำรอง\nเรื่องที่เว็บหลักไม่มี และเรื่องค่ายสมัครเล่น",
      tag: "แหล่งข้อมูล",
      url: "jav321.com, libredmm.com, aventertainments.com, dl.getchu.com, adult.contents.fc2.com",
    },
    // av-wiki ชื่อนักแสดงจริงของหนังสมัครเล่น (BUGS ข้อ 584.131)
    {
      icon: <IcPoster />,
      name: "AV女優の名前が知りたい！ (av-wiki)",
      what: "ชื่อนักแสดงจริงของหนังสมัครเล่น\nเช่น 200GANA SIRO ที่เว็บอื่นไม่บอก",
      tag: "แหล่งข้อมูล",
      url: "av-wiki.net",
    },
    {
      icon: <IcPoster />,
      name: "1Pondo, Caribbeancom, Tokyo-Hot, Heydouga",
      what: "ข้อมูลเรื่องค่ายไม่เซ็นเซอร์",
      tag: "แหล่งข้อมูล",
      url: "1pondo.tv, caribbeancom.com, my.tokyo-hot.com, heydouga.com",
    },
    {
      icon: <IcPoster />,
      name: "DMM, XCITY, av-channel",
      what: "ปกความละเอียดสูง กับรูปนักแสดง",
      tag: "แหล่งข้อมูล",
      url: "pics.dmm.co.jp, xcity.jp, av-channel.com",
    },
    {
      icon: <IcPoster />,
      name: "みんなのAV (minnano-av)",
      what: "ประวัตินักแสดง วันเกิด ส่วนสูง สัดส่วน คัพ ชื่ออื่น\nฐานข้อมูลที่ผู้ใช้ช่วยกันเขียนแบบวิกิ อ่านผ่านหน้าต่างเว็บ",
      tag: "แหล่งข้อมูล",
      url: "minnano-av.com",
    },
  ],
};

export const IDEAS: ThanksGroup[] = [LOOKS, BESIDE, ADULT];
