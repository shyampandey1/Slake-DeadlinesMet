use wasm_bindgen::prelude::*;

use crate::vector::batch_cosine_similarity;

/// Returns interleaved [index_as_f32, score, index_as_f32, score, ...] for the top-k highest cosine matches.
#[wasm_bindgen]
pub fn top_k_cosine(query: &[f32], matrix_flat: &[f32], dim: usize, k: usize) -> Vec<f32> {
    if k == 0 {
        return Vec::new();
    }
    let scores = batch_cosine_similarity(query, matrix_flat, dim);
    if scores.is_empty() {
        return Vec::new();
    }

    let mut indexed: Vec<(usize, f32)> = scores.into_iter().enumerate().collect();
    let keep = k.min(indexed.len());
    indexed.select_nth_unstable_by(keep - 1, |a, b| {
        b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal)
    });
    indexed.truncate(keep);
    indexed.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

    let mut out = Vec::with_capacity(keep * 2);
    for (idx, score) in indexed {
        out.push(idx as f32);
        out.push(score);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn top_k_cosine_returns_sorted_top_indices() {
        let q = vec![1.0, 0.0];
        let m = vec![
            0.0, 1.0, // idx 0 -> 0.0
            0.5, 0.5, // idx 1 -> 0.707
            1.0, 0.0, // idx 2 -> 1.0
        ];
        let res = top_k_cosine(&q, &m, 2, 2);
        assert_eq!(res.len(), 4);
        assert_eq!(res[0] as usize, 2);
        assert!((res[1] - 1.0).abs() < 1e-5);
        assert_eq!(res[2] as usize, 1);
    }
}
