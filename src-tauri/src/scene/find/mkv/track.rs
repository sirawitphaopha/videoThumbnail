//! แทร็กซับข้อความใน MKV เลขของแทร็กและวิธีบีบของแต่ละประโยค (BUGS ข้อ 1112 แผน encode ชั้น 2.6)
use std::io::Read;

use super::{Res, Want, kids, number};

const TRACK_ENTRY: u32 = 0xAE;
const TRACK_NUMBER: u32 = 0xD7;
const TRACK_TYPE: u32 = 0x83;
const SUBTITLE: u64 = 0x11;
const CODEC_ID: u32 = 0x86;
const ENCODINGS: u32 = 0x6D80;
const ENCODING: u32 = 0x6240;
const ENCODING_SCOPE: u32 = 0x5032;
const ENCODING_TYPE: u32 = 0x5033;
const COMPRESSION: u32 = 0x5034;
const ALGORITHM: u32 = 0x4254;
const SETTINGS: u32 = 0x4255;
/// ประโยคเดียวแตกออกมาได้ไม่เกินเท่านี้ กันไฟล์ที่ตั้งใจทำให้บวม
const MOST_TEXT: u64 = 4 << 20;

#[derive(Debug, PartialEq)]
enum Packing {
    None,
    Zlib,
    /// ไบต์ต้นที่เหมือนกันทุกประโยคถูกตัดไปเก็บที่หัวไฟล์
    Head(Vec<u8>),
}

#[derive(Debug, PartialEq)]
pub struct Track {
    pub number: u64,
    /// ASS กับ SSA มีช่องอื่นนำหน้าข้อความ
    layered: bool,
    packing: Packing,
}

impl Track {
    pub fn pick(tracks: &[u8], wants: &[Want]) -> Res<Vec<Self>> {
        let entries = kids(tracks).filter(|(id, _)| *id == TRACK_ENTRY);
        let subs: Vec<&[u8]> = entries
            .map(|(_, entry)| entry)
            .filter(|entry| number(entry, TRACK_TYPE) == Some(SUBTITLE))
            .collect();
        let track = |want: &Want| Self::of(subs.get(want.nth).ok_or("หาแทร็กซับไม่เจอ")?);
        wants.iter().map(track).collect()
    }

    fn of(entry: &[u8]) -> Res<Self> {
        let part = |want: u32| {
            kids(entry)
                .find(|(id, _)| *id == want)
                .map(|(_, body)| body)
        };
        let codec = String::from_utf8_lossy(part(CODEC_ID).unwrap_or_default());
        let layered = match codec.trim_end_matches('\0') {
            "S_TEXT/ASS" | "S_TEXT/SSA" | "S_ASS" | "S_SSA" => true,
            "S_TEXT/UTF8" | "S_TEXT/ASCII" | "S_TEXT/WEBVTT" => false,
            other => return Err(format!("ซับชนิด {other} ไม่ใช่ข้อความ")),
        };
        Ok(Self {
            number: number(entry, TRACK_NUMBER).ok_or("แทร็กซับไม่มีเลข")?,
            layered,
            packing: part(ENCODINGS).map_or(Ok(Packing::None), packing)?,
        })
    }

    /// ข้อความของประโยค
    pub fn unpack(&self, body: Vec<u8>) -> Res<Vec<u8>> {
        let whole = match &self.packing {
            Packing::None => body,
            Packing::Head(head) => [head.as_slice(), &body].concat(),
            Packing::Zlib => {
                let mut text = vec![];
                flate2::read::ZlibDecoder::new(&body[..])
                    .take(MOST_TEXT + 1)
                    .read_to_end(&mut text)
                    .map_err(|e| format!("แตกซับที่บีบไว้ไม่ได้ {e}"))?;
                if text.len() as u64 > MOST_TEXT {
                    return Err("ซับที่บีบไว้แตกออกมาใหญ่ผิดปกติ".into());
                }
                text
            }
        };
        if !self.layered {
            return Ok(whole);
        }
        // ลำดับ ชั้น สไตล์ ชื่อ ขอบซ้าย ขวา ล่าง เอฟเฟกต์ แล้วถึงข้อความที่มีลูกน้ำได้
        let text = whole.splitn(9, |b| *b == b',').nth(8);
        Ok(text.ok_or("บรรทัดของ ASS ช่องไม่ครบ")?.to_vec())
    }
}

fn packing(encodings: &[u8]) -> Res<Packing> {
    let mut all = kids(encodings).filter(|(id, _)| *id == ENCODING);
    let (Some((_, encoding)), None) = (all.next(), all.next()) else {
        return Err("ซับถูกบีบหลายชั้น".into());
    };
    let every_block = number(encoding, ENCODING_SCOPE).unwrap_or(1) & 1 == 1;
    if !every_block || number(encoding, ENCODING_TYPE).unwrap_or(0) != 0 {
        return Err("ซับถูกเข้ารหัสไว้".into());
    }
    let how = kids(encoding).find(|(id, _)| *id == COMPRESSION);
    let how = how.map_or(&[][..], |(_, body)| body);
    match number(how, ALGORITHM).unwrap_or(0) {
        0 => Ok(Packing::Zlib),
        3 => {
            let head = kids(how).find(|(id, _)| *id == SETTINGS);
            Ok(Packing::Head(
                head.map_or_else(Vec::new, |(_, b)| b.to_vec()),
            ))
        }
        _ => Err("ซับถูกบีบด้วยวิธีที่โปรแกรมไม่รู้จัก".into()),
    }
}
