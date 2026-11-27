use std::collections::HashSet;
use wasm_bindgen::prelude::*;

const DIM: usize = 128;
const FNV_OFFSET_BASIS: u32 = 2_166_136_261;
const FNV_PRIME: u32 = 16_777_619;

const DOMAIN_CONCEPT_CLUSTERS: &[&[&str]] = &[
    &["start", "begin", "launch", "run", "timer", "clock", "countdown", "session", "minutes", "seconds", "hour"],
    &["pause", "hold", "freeze", "wait", "resume", "continue", "unpause", "stop", "end", "finish", "cancel", "abort", "reset", "restart", "skip", "next"],
    &["add", "extend", "more", "extra", "reduce", "subtract", "remove", "interval", "alert", "chime", "every"],
    &["go", "open", "show", "view", "navigate", "home", "dashboard", "routine", "schedule", "reformers", "league", "rewards", "coins", "wallet", "achievements", "log", "book", "analytics", "history", "presets", "templates", "settings", "privacy", "back"],
    &["meditation", "meditate", "mindfulness", "zen", "breath", "breathing", "oxygenation", "pranayama", "inhale", "exhale", "visualization", "visualize", "nsdr", "nidra", "prayer", "gratitude", "decompress"],
    &["workout", "exercise", "fitness", "gym", "stretch", "pushups", "squats", "pullups", "plank", "cardio", "movement", "walk", "run", "jogging", "cycling", "yoga", "mobility", "posture", "sunlight"],
    &["read", "reading", "book", "scribe", "scribing", "journal", "journaling", "write", "writing", "sketch", "brainstorm", "guitar", "piano", "music", "gaming", "duolingo", "language", "figma", "podcast"],
    &["deep", "work", "sprint", "coding", "code", "debug", "focus", "pomodoro", "study", "exam", "revision", "flashcards", "anki", "leetcode", "research", "lecture", "assignment", "email", "inbox", "slack", "meeting", "standup"],
    &["water", "drink", "hydrate", "hydration", "glass", "bottle", "refill", "coffee", "tea", "chai", "matcha", "smoothie", "shake", "electrolytes", "lemon"],
    &["cook", "cooking", "meal", "breakfast", "lunch", "dinner", "snack", "fruit", "boil", "bake", "oven", "groceries", "tiffin", "poha", "oats", "kitchen"],
    &["bed", "made", "clean", "desk", "workspace", "tidy", "dishes", "dishwasher", "laundry", "clothes", "fold", "iron", "trash", "dust", "sweep", "mop", "vacuum", "bathroom", "declutter"],
    &["brush", "teeth", "floss", "mouthwash", "wash", "face", "skincare", "sunscreen", "shower", "bath", "hair", "shave", "beard", "nails", "vitamins", "medicine", "pills", "weigh", "eye", "strain"],
    &["plants", "garden", "prune", "repot", "pet", "dog", "cage", "litter", "repair", "diy", "fix", "wifi", "devices"],
    &["expenses", "budget", "bank", "bills", "invoice", "tickets", "flight", "train", "appointment", "insurance", "errands", "parcel", "delivery", "commute", "drive", "car", "bike", "tire", "fuel"],
    &["call", "mom", "dad", "family", "friends", "mentor", "community", "primer", "morning", "restorer", "evening", "sunset", "unplug", "bedtime", "sleep", "alarm", "nap"],
    &["coop", "co-op", "partner", "peer", "reformer", "invite", "coach", "group", "cluster", "join", "sync", "nudge", "sensor", "eye", "tracking", "gaze", "hands", "free", "audio", "sounds", "mute", "silence", "haptics"],
    &["balance", "redeem", "payout", "cash", "upi", "certificate", "pin", "download", "export", "leaderboard", "analyze", "week", "insights", "movers", "score", "streak", "report"],
];

fn fnv1a_hash(s: &str) -> u32 {
    let mut h = FNV_OFFSET_BASIS;
    for b in s.encode_utf16() {
        h ^= b as u32;
        h = h.wrapping_mul(FNV_PRIME);
    }
    h
}

fn normalize_slice(vec: &mut [f32]) {
    let sum_sq: f32 = vec.iter().map(|v| v * v).sum();
    let norm = sum_sq.sqrt();
    if norm > 0.0 {
        for v in vec.iter_mut() {
            *v /= norm;
        }
    }
}

/// Computes the 128-dimensional deterministic semantic concept & character trigram vector
/// matching `computeDeterministicSemanticVector` in TypeScript.
#[wasm_bindgen]
pub fn compute_deterministic_vector(text: &str) -> Vec<f32> {
    let mut vec = vec![0.0_f32; DIM];
    let lower = text.to_lowercase();
    let cleaned: String = lower
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c.is_whitespace() { c } else { ' ' })
        .collect();
    let tokens: Vec<&str> = cleaned.split_whitespace().collect();

    // 1. Project onto semantic concept dimensions (0..DOMAIN_CONCEPT_CLUSTERS.len())
    for (c_idx, cluster) in DOMAIN_CONCEPT_CLUSTERS.iter().enumerate() {
        for &token in &tokens {
            if cluster.contains(&token) {
                vec[c_idx] += 2.5;
            } else {
                let t_prefix: String = token.chars().take(4).collect();
                let partial = cluster.iter().any(|&w| {
                    if w.len() < 4 {
                        return false;
                    }
                    let w_prefix: String = w.chars().take(4).collect();
                    token.starts_with(&w_prefix) || w.starts_with(&t_prefix)
                });
                if partial {
                    vec[c_idx] += 1.4;
                }
            }
        }
    }

    // 2. Project token & character trigram hashes into remaining dimensions (32..127)
    let bucket_span = (DIM - 32) as i32;
    for &token in &tokens {
        let h = fnv1a_hash(token) as i32;
        let idx = 32 + (h.wrapping_abs() % bucket_span) as usize;
        vec[idx] += 1.0;

        let chars: Vec<char> = token.chars().collect();
        if chars.len() >= 3 {
            for window in chars.windows(3) {
                let tri: String = window.iter().collect();
                let th = fnv1a_hash(&tri) as i32;
                let tidx = 32 + (th.wrapping_abs() % bucket_span) as usize;
                vec[tidx] += 0.45;
            }
        }
    }

    normalize_slice(&mut vec);
    vec
}

/// Computes cosine similarity between two equal-length vectors in [-1, 1].
#[wasm_bindgen]
pub fn cosine_similarity(vec_a: &[f32], vec_b: &[f32]) -> f32 {
    let len = vec_a.len().min(vec_b.len());
    if len == 0 {
        return 0.0;
    }

    let mut dot = 0.0_f32;
    let mut norm_a = 0.0_f32;
    let mut norm_b = 0.0_f32;

    for i in 0..len {
        let a = vec_a[i];
        let b = vec_b[i];
        dot += a * b;
        norm_a += a * a;
        norm_b += b * b;
    }

    let denom = norm_a.sqrt() * norm_b.sqrt();
    if denom == 0.0 {
        0.0
    } else {
        dot / denom
    }
}

/// Batch-scores a single query vector against a flattened row-major matrix of N vectors (each of length `dim`).
#[wasm_bindgen]
pub fn batch_cosine_similarity(query: &[f32], matrix_flat: &[f32], dim: usize) -> Vec<f32> {
    if dim == 0 || query.len() < dim || matrix_flat.is_empty() {
        return Vec::new();
    }

    let count = matrix_flat.len() / dim;
    let mut scores = Vec::with_capacity(count);
    let q_slice = &query[..dim];

    let q_norm_sq: f32 = q_slice.iter().map(|x| x * x).sum();
    let q_norm = q_norm_sq.sqrt();
    if q_norm == 0.0 {
        return vec![0.0; count];
    }

    for row in matrix_flat.chunks_exact(dim) {
        let mut dot = 0.0_f32;
        let mut r_norm_sq = 0.0_f32;
        for i in 0..dim {
            let r = row[i];
            dot += q_slice[i] * r;
            r_norm_sq += r * r;
        }
        let denom = q_norm * r_norm_sq.sqrt();
        scores.push(if denom == 0.0 { 0.0 } else { dot / denom });
    }

    scores
}

/// Computes Levenshtein edit distance between two strings in O(min(m, n)) space.
#[wasm_bindgen]
pub fn levenshtein_distance(a: &str, b: &str) -> usize {
    let a_chars: Vec<char> = a.chars().collect();
    let b_chars: Vec<char> = b.chars().collect();
    let m = a_chars.len();
    let n = b_chars.len();
    if m == 0 {
        return n;
    }
    if n == 0 {
        return m;
    }

    let mut prev: Vec<usize> = (0..=n).collect();
    let mut curr = vec![0_usize; n + 1];

    for i in 1..=m {
        curr[0] = i;
        for j in 1..=n {
            let cost = if a_chars[i - 1] == b_chars[j - 1] { 0 } else { 1 };
            curr[j] = (prev[j] + 1)
                .min(curr[j - 1] + 1)
                .min(prev[j - 1] + cost);
        }
        std::mem::swap(&mut prev, &mut curr);
    }

    prev[n]
}

/// Computes character bigram Sørensen-Dice coefficient in [0, 1].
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

    let b1: HashSet<(char, char)> = clean1.windows(2).map(|w| (w[0], w[1])).collect();
    let b2: HashSet<(char, char)> = clean2.windows(2).map(|w| (w[0], w[1])).collect();

    if b1.is_empty() || b2.is_empty() {
        return 0.0;
    }

    let intersection = b1.iter().filter(|bg| b2.contains(bg)).count();
    (2.0 * intersection as f32) / (b1.len() + b2.len()) as f32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deterministic_vector_is_unit_normalized() {
        let v = compute_deterministic_vector("start meditation for 10 minutes");
        assert_eq!(v.len(), DIM);
        let norm: f32 = v.iter().map(|x| x * x).sum::<f32>().sqrt();
        assert!((norm - 1.0).abs() < 1e-5);
    }

    #[test]
    fn batch_cosine_matches_pairwise() {
        let q = compute_deterministic_vector("drink a glass of water");
        let a = compute_deterministic_vector("hydrate with water");
        let b = compute_deterministic_vector("open settings");
        let mut flat = Vec::new();
        flat.extend_from_slice(&a);
        flat.extend_from_slice(&b);

        let batch = batch_cosine_similarity(&q, &flat, DIM);
        assert_eq!(batch.len(), 2);
        assert!(batch[0] > batch[1]);
        assert!((batch[0] - cosine_similarity(&q, &a)).abs() < 1e-5);
    }

    #[test]
    fn fuzzy_metrics_work() {
        assert_eq!(levenshtein_distance("kitten", "sitting"), 3);
        assert!((dice_coefficient("meditation", "meditate") - 0.5).abs() > 0.0);
        assert_eq!(dice_coefficient("focus", "focus"), 1.0);
    }
}
