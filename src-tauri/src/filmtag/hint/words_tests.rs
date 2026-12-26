use super::*;

fn texts(all: &[&str]) -> Vec<String> {
    all.iter().map(ToString::to_string).collect()
}

fn kinds(text: &str) -> Vec<Word> {
    marks(&[&texts(&[text])]).iter().map(|m| m.kind).collect()
}

#[test]
fn every_pattern_compiles() {
    assert!(FINDERS.iter().all(|f| f.found.is_some()));
    assert!(AGAIN.is_some());
}

#[test]
fn hears_each_word_in_every_spelling() {
    for text in ["入れて", "いれて", "挿れる", "入れちゃう", "入った"] {
        assert_eq!(kinds(text), [Word::In], "{text}");
    }
    for text in ["出して", "だして", "出すよ", "出そう"] {
        assert_eq!(kinds(text), [Word::Out], "{text}");
    }
    // ถอดเพี้ยนเป็นคำว่า ไป กับ มีชีวิต
    for text in [
        "イク",
        "いくっ",
        "行くっ",
        "行きそう",
        "生きそう",
        "イッちゃう",
        "逝く！",
    ] {
        assert_eq!(kinds(text), [Word::Climax], "{text}");
    }
}

#[test]
fn leaves_words_that_only_look_alike() {
    for text in [
        "気に入った",
        "手に入れて",
        "受け入れて",
        "思い出して",
        "声出して",
        "一緒に行く人",
        "ケーキ食べて行く?",
        "",
    ] {
        assert_eq!(kinds(text), [], "{text}");
    }
}

#[test]
fn two_models_at_the_same_spot_are_one_mark() {
    let main = texts(&["", "入れて", "", "", "", "出して"]);
    let second = texts(&["", "", "入れて", "", "", "", "", "出して"]);
    let found = marks(&[&main, &second]);
    let brief: Vec<_> = found.iter().map(|m| (m.kind, m.at, m.heard)).collect();
    assert_eq!(
        brief,
        [
            (Word::In, 15.0, 2),
            (Word::Out, 75.0, 1),
            (Word::Out, 105.0, 1)
        ]
    );
    let ids: std::collections::HashSet<_> = found.iter().map(|m| &m.id).collect();
    assert_eq!(ids.len(), 3);
}

#[test]
fn one_model_never_counts_twice() {
    let found = marks(&[&texts(&["出して", "出して"])]);
    assert_eq!(found.iter().map(|m| m.heard).collect::<Vec<_>>(), [1, 1]);
}

#[test]
fn repeated_sounds_are_shortened() {
    let found = marks(&[&texts(&["ああああああああ、出して"])]);
    assert_eq!(found[0].text, "あ〜、出して");
}
