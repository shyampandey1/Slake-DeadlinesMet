use wasm_bindgen::prelude::*;

pub const DIM: usize = 128;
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

#[inline]
fn fnv1a_js_bucket(s: &str) -> usize {
    let mut h: i32 = FNV_OFFSET_BASIS as i32;
    for unit in s.encode_utf16() {
        h ^= unit as i32;
        h = h.wrapping_mul(FNV_PRIME as i32);
    }
    let abs_h = h.wrapping_abs() as u32 as usize;
    32 + (abs_h % (DIM - 32))
}

#[inline]
pub fn normalize_slice(vec: &mut [f32]) {
    let sum_sq: f32 = vec.iter().map(|v| v * v).sum();
    let norm = sum_sq.sqrt();
    if norm > 0.0 {
        let inv = 1.0 / norm;
        for v in vec.iter_mut() {
            *v *= inv;
        }
    }
}

/// L2-normalizes a vector so dot product equals cosine similarity.
#[wasm_bindgen]
pub fn normalize_vector(vec: &[f32]) -> Vec<f32> {
    let mut out = vec.to_vec();
    normalize_slice(&mut out);
    out
}

/// Computes cosine similarity between two equal-length (or prefix-matched) vectors in [-1, 1].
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

/// Batch-scores a query vector against a flattened row-major f32 matrix (N x dim).
#[wasm_bindgen]
pub fn batch_cosine_similarity(query: &[f32], matrix_flat: &[f32], dim: usize) -> Vec<f32> {
    if dim == 0 || query.len() < dim || matrix_flat.len() < dim {
        return Vec::new();
    }

    let count = matrix_flat.len() / dim;
    let mut scores = vec![0.0_f32; count];

    let q = &query[..dim];
    let q_norm = q.iter().map(|v| v * v).sum::<f32>().sqrt();
    if q_norm == 0.0 {
        return scores;
    }

    for (r, score_slot) in scores.iter_mut().enumerate() {
        let row = &matrix_flat[r * dim..(r + 1) * dim];
        let mut dot = 0.0_f32;
        let mut r_norm_sq = 0.0_f32;
        for i in 0..dim {
            let val = row[i];
            dot += q[i] * val;
            r_norm_sq += val * val;
        }
        let denom = q_norm * r_norm_sq.sqrt();
        *score_slot = if denom == 0.0 { 0.0 } else { dot / denom };
    }

    scores
}

/// Computes the 128-dimensional deterministic semantic concept & character trigram vector
/// matching `computeDeterministicSemanticVector` in TypeScript.
#[wasm_bindgen]
pub fn compute_deterministic_vector(text: &str) -> Vec<f32> {
    let mut vec = vec![0.0_f32; DIM];
    let lower = text.to_lowercase();
    let cleaned: String = lower
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c.is_whitespace() {
                c
            } else {
                ' '
            }
        })
        .collect();
    let tokens: Vec<&str> = cleaned.split_whitespace().collect();

    // 1. Project onto semantic concept dimensions (0..DOMAIN_CONCEPT_CLUSTERS.len())
    for (c_idx, cluster) in DOMAIN_CONCEPT_CLUSTERS.iter().enumerate() {
        for &token in &tokens {
            if cluster.contains(&token) {
                vec[c_idx] += 2.5;
            } else {
                let tok_prefix: String = token.chars().take(4).collect();
                let partial = cluster.iter().any(|&w| {
                    if w.len() < 4 {
                        return false;
                    }
                    let w_prefix: String = w.chars().take(4).collect();
                    token.starts_with(&w_prefix) || w.starts_with(&tok_prefix)
                });
                if partial {
                    vec[c_idx] += 1.4;
                }
            }
        }
    }

    // 2. Project token & character trigram hashes into remaining dimensions (32..127)
    for &token in &tokens {
        vec[fnv1a_js_bucket(token)] += 1.0;

        let chars: Vec<char> = token.chars().collect();
        if chars.len() >= 3 {
            for win in chars.windows(3) {
                let tri: String = win.iter().collect();
                vec[fnv1a_js_bucket(&tri)] += 0.45;
            }
        }
    }

    normalize_slice(&mut vec);
    vec
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deterministic_vector_is_unit_length_and_self_similar() {
        let v1 = compute_deterministic_vector("start meditation 10 minutes");
        let v2 = compute_deterministic_vector("begin meditation session");
        assert_eq!(v1.len(), DIM);
        let norm: f32 = v1.iter().map(|x| x * x).sum::<f32>().sqrt();
        assert!((norm - 1.0).abs() < 1e-5);
        assert!(cosine_similarity(&v1, &v2) > 0.4);
    }

    #[test]
    fn batch_cosine_matches_pairwise() {
        let q = vec![1.0, 2.0, 3.0];
        let m = vec![1.0, 2.0, 3.0, -1.0, -2.0, -3.0, 0.0, 0.0, 0.0];
        let scores = batch_cosine_similarity(&q, &m, 3);
        assert_eq!(scores.len(), 3);
        assert!((scores[0] - 1.0).abs() < 1e-5);
        assert!((scores[1] + 1.0).abs() < 1e-5);
        assert_eq!(scores[2], 0.0);
    }
}
