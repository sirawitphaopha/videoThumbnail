//! แทร็กที่คิวเลือกให้ (BUGS ข้อ 1069 · รายงานข้อ 18.2.5) กฎภาษาที่ผู้ใช้สั่ง กับชุดจำกัดขนาดที่เอาเสียงแทร็กเดียว
//! ผู้ใช้เลือกแทร็กเองแล้ว (own_tracks) โปรแกรมไม่แตะอีก แม้เปลี่ยนชุด
use super::EncodeItem;
use crate::media::lang::short;
use crate::vencode::spec::TrackPick;

struct Stream {
    index: u64,
    lang: String,
}

/// แทร็กชนิดนี้ในไฟล์ kind คือ audio หรือ subs
fn streams(item: &EncodeItem, kind: &str) -> Vec<Stream> {
    let list = item.source.as_ref().and_then(|s| s[kind].as_array());
    list.into_iter()
        .flatten()
        .filter_map(|t| {
            Some(Stream {
                index: t["stream"].as_u64()?,
                lang: t["lang"].as_str().unwrap_or_default().into(),
            })
        })
        .collect()
}

/// ชุดจำกัดขนาดเอาเสียงแทร็กแรกแทร็กเดียว ที่เหลือกินบิตเรตของภาพ · เปลี่ยนไปชุดอื่นกลับไปเอาทุกแทร็กตามกฎของชุด
pub(super) fn auto_tracks(item: &mut EncodeItem) {
    if item.own_tracks {
        return;
    }
    let audio = streams(item, "audio");
    item.job.tracks = if item.job.spec.video.rate.mode == "size" && audio.len() > 1 {
        audio
            .iter()
            .enumerate()
            .map(|(i, a)| TrackPick {
                stream: a.index,
                keep: i == 0,
                audio: None,
            })
            .collect()
    } else {
        vec![]
    };
}

/// เก็บเฉพาะแทร็กภาษาในรายการ รายการว่างคือเก็บหมด · จริงเมื่อไม่มีเสียงภาษาที่เลือกเลยจึงเก็บแทร็กแรกไว้ ไม่ปล่อยให้ได้ไฟล์เงียบ
/// ซับที่ไม่ได้ระบุภาษา ปล่อยตามสวิตช์เก็บซับของชุด · ค่าแปลงเสียงที่ตั้งไว้รายแทร็กคงเดิม
pub(super) fn keep_langs(item: &mut EncodeItem, audio: &[String], subs: &[String]) -> bool {
    let voices = streams(item, "audio");
    let mut keep: Vec<bool> = voices.iter().map(|a| wanted(audio, &a.lang)).collect();
    let silent = !keep.is_empty() && !keep.contains(&true);
    if silent {
        keep[0] = true;
    }
    let old = std::mem::take(&mut item.job.tracks);
    let rule = |stream| {
        let pick = old.iter().find(|p| p.stream == stream)?;
        pick.audio.clone()
    };
    let voices = voices.iter().zip(keep).map(|(a, keep)| TrackPick {
        stream: a.index,
        keep,
        audio: rule(a.index),
    });
    let lines = streams(item, "subs");
    let lines = lines
        .iter()
        .filter(|_| !subs.is_empty())
        .map(|s| TrackPick {
            stream: s.index,
            keep: wanted(subs, &s.lang),
            audio: None,
        });
    item.job.tracks = voices.chain(lines).collect();
    item.own_tracks = true;
    silent
}

/// ภาษาเดียวกันเขียนได้หลายแบบ jpn ja ja-JP · ไม่ระบุภาษาตรงกับ und
fn wanted(list: &[String], lang: &str) -> bool {
    list.is_empty() || list.iter().any(|l| short(l) == short(lang))
}

#[cfg(test)]
#[path = "langs_tests.rs"]
mod tests;
