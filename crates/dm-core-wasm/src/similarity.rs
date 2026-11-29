use std::collections::HashSet;
use wasm_bindgen::prelude::*;

const DEFAULT_STOP_WORDS: &[&str] = &[
    "start", "begin", "do", "run", "launch", "timer", "session", "task",
    "take", "make", "get", "have", "give",
    "a", "an", "the", "and", "or", "to", "for", "of", "in", "on", "with",
    "my", "your", "please", "can", "you", "i", "want", "need", "lets", "let",
    "some", "uh", "um", "just", "now", "today", "&",
];

/// Computes Levenshtein edit distance using O(min(m, n)) space.
#[wasm_bindgen]
pub fn levenshtein_distance(a: &str, b: &str) -> u32 {
    let a_chars: Vec<char> = a.chars().collect();
    let b_chars: Vec<char> = b.chars().collect();
    let m = a_chars.len();
    let n = b_chars.len();

    if m == 0 {
        return n as u32;
    }
    if n == 0 {
        return m as u32;
    }

    let mut prev: Vec<u32> = (0..=n as u32).collect();
    let mut curr = vec![0_u32; n + 1];

    for i in 1..=m {
        curr[0] = i as u32;
        for j in 1..=n {
            let cost = if a_chars[i - 1] == b_chars[j - 1] { 0 } else { 1 };
            let del = prev[j] + 1;
            let ins = curr[j - 1] + 1;
            let sub = prev[j - 1] + cost;
            curr[j] = del.min(ins).min(sub);
        }
        std::mem::swap(&mut prev, &mut curr);
    }

    prev[n]
}

/// Computes character-bigram Dice coefficient in [0, 1] after stripping non-alphanumeric chars.
#[wasm_bindgen]
pub fn dice_coefficient(str1: &str, str2: &str) -> f32 {
    let clean1: Vec<char> = str1
        .to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();
    let clean2: Vec<char> = str2
        .to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();

    if clean1.is_empty() || clean2.is_empty() {
        return 0.0;
    }
    if clean1 == clean2 {
        return 1.0;
    }
    if clean1.len() < 2 || clean2.len() < 2 {
        return 0.0;
    }

    let mut b1: HashSet<(char, char)> = HashSet::with_capacity(clean1.len() - 1);
    for w in clean1.windows(2) {
        b1.insert((w[0], w[1]));
    }

    let mut b2: HashSet<(char, char)> = HashSet::with_capacity(clean2.len() - 1);
    for w in clean2.windows(2) {
        b2.insert((w[0], w[1]));
    }

    if b1.is_empty() || b2.is_empty() {
        return 0.0;
    }

    let intersection = b1.iter().filter(|pair| b2.contains(pair)).count();
    (2.0 * intersection as f32) / (b1.len() + b2.len()) as f32
}

#[wasm_bindgen]
pub fn compute_word_similarity(t1: &str, t2: &str) -> f32 {
    if t1.is_empty() || t2.is_empty() {
        return 0.0;
    }
    if t1 == t2 {
        return 1.0;
    }
    if t1.starts_with(t2) || t2.starts_with(t1) {
        let min_l = t1.chars().count().min(t2.chars().count());
        if min_l >= 3 {
            return 0.88;
        }
    }
    let max_l = t1.chars().count().max(t2.chars().count());
    let dist = levenshtein_distance(t1, t2) as usize;
    if dist <= 2 && max_l >= 4 {
        return (1.0 - (dist as f32 / max_l as f32)).max(0.0);
    }
    0.0
}

#[wasm_bindgen]
pub struct WordAlignmentResult {
    pub bidirectional_score: f32,
    pub target_recall: f32,
    pub matched_content_tokens: u32,
}

/// Computes bidirectional fuzzy token alignment matching `computeWordAlignment` in TypeScript.
#[wasm_bindgen]
pub fn compute_word_alignment(
    query_tokens: Vec<String>,
    target_tokens: Vec<String>,
) -> WordAlignmentResult {
    let q_filtered: Vec<&str> = query_tokens
        .iter()
        .map(|s| s.as_str())
        .filter(|t| !DEFAULT_STOP_WORDS.contains(t) && t.chars().count() >= 2)
        .collect();
    let t_filtered: Vec<&str> = target_tokens
        .iter()
        .map(|s| s.as_str())
        .filter(|t| !DEFAULT_STOP_WORDS.contains(t) && t.chars().count() >= 2)
        .collect();

    let q_set: Vec<&str> = if q_filtered.is_empty() {
        query_tokens.iter().map(|s| s.as_str()).collect()
    } else {
        q_filtered
    };
    let t_set: Vec<&str> = if t_filtered.is_empty() {
        target_tokens.iter().map(|s| s.as_str()).collect()
    } else {
        t_filtered
    };

    if q_set.is_empty() || t_set.is_empty() {
        return WordAlignmentResult {
            bidirectional_score: 0.0,
            target_recall: 0.0,
            matched_content_tokens: 0,
        };
    }

    let mut q_matched_sum = 0.0_f32;
    for &qt in &q_set {
        let mut best = 0.0_f32;
        for &tt in &t_set {
            let s = compute_word_similarity(qt, tt);
            if s > best {
                best = s;
            }
        }
        q_matched_sum += best;
    }

    let mut t_matched_sum = 0.0_f32;
    let mut matched_content_tokens = 0_u32;
    for &tt in &t_set {
        let mut best = 0.0_f32;
        for &qt in &q_set {
            let s = compute_word_similarity(qt, tt);
            if s > best {
                best = s;
            }
        }
        t_matched_sum += best;
        if best >= 0.72 {
            matched_content_tokens += 1;
        }
    }

    let max_len = q_set.len().max(t_set.len()) as f32;
    WordAlignmentResult {
        bidirectional_score: q_matched_sum / max_len,
        target_recall: t_matched_sum / t_set.len() as f32,
        matched_content_tokens,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn levenshtein_and_dice_match_expected() {
        assert_eq!(levenshtein_distance("kitten", "sitting"), 3);
        assert_eq!(levenshtein_distance("", "abc"), 3);
        assert!((dice_coefficient("meditate", "meditation") - 0.75).abs() < 1e-4);
        assert_eq!(dice_coefficient("bed", "bed"), 1.0);
    }

    #[test]
    fn word_alignment_filters_stop_words() {
        let res = compute_word_alignment(
            vec!["start".into(), "meditations".into()],
            vec!["meditation".into(), "timer".into()],
        );
        assert!(res.bidirectional_score > 0.8);
        assert_eq!(res.matched_content_tokens, 1);
    }
}
