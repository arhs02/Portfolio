use std::collections::{HashMap, HashSet};
use wasm_bindgen::prelude::*;

const STOP_WORDS: &[&str] = &[
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "to", "of", "and", "or", "in",
    "on", "at", "for", "with", "about", "me", "my", "you", "your", "i", "we", "they", "it",
    "this", "that", "what", "which", "who", "how", "why", "can", "could", "tell", "show", "have",
    "has", "do", "does", "did", "from", "by", "as", "into", "up", "more", "some", "any", "all",
];

fn is_stop_word(token: &str) -> bool {
    STOP_WORDS.contains(&token)
}

fn tokenize(text: &str) -> Vec<String> {
    let lower = text.to_lowercase();
    let mut tokens = Vec::new();
    let mut current = String::new();

    for ch in lower.chars() {
        if ch.is_ascii_lowercase() || ch.is_ascii_digit() || matches!(ch, '+' | '.' | '#' | '-') {
            current.push(ch);
        } else if !current.is_empty() {
            if current.len() > 1 && !is_stop_word(&current) {
                tokens.push(std::mem::take(&mut current));
            } else {
                current.clear();
            }
        }
    }

    if !current.is_empty() && current.len() > 1 && !is_stop_word(&current) {
        tokens.push(current);
    }

    tokens
}

struct IndexedDoc {
    title_lower: String,
    len: usize,
    tf: HashMap<String, u32>,
}

#[wasm_bindgen]
pub struct PortfolioSearchEngine {
    docs: Vec<IndexedDoc>,
    df: HashMap<String, u32>,
    total_len: usize,
}

impl Default for PortfolioSearchEngine {
    fn default() -> Self {
        Self::new()
    }
}

#[wasm_bindgen]
impl PortfolioSearchEngine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self {
            docs: Vec::new(),
            df: HashMap::new(),
            total_len: 0,
        }
    }

    pub fn add_document(&mut self, _id: &str, title: &str, text: &str) {
        let combined = format!("{title} {title} {text}");
        let tokens = tokenize(&combined);
        let len = tokens.len();

        let mut tf: HashMap<String, u32> = HashMap::new();
        for tok in tokens {
            *tf.entry(tok).or_insert(0) += 1;
        }

        let unique_terms: HashSet<&String> = tf.keys().collect();
        for term in unique_terms {
            *self.df.entry(term.clone()).or_insert(0) += 1;
        }

        self.total_len += len;
        self.docs.push(IndexedDoc {
            title_lower: title.to_lowercase(),
            len,
            tf,
        });
    }

    pub fn doc_count(&self) -> usize {
        self.docs.len()
    }

    /// Returns flattened `[doc_index as f64, score, ...]` sorted descending by score.
    pub fn search_indices(&self, query: &str, top_k: usize) -> Vec<f64> {
        if self.docs.is_empty() || top_k == 0 {
            return Vec::new();
        }

        let q_tokens = tokenize(query);
        let raw_lower = query.to_lowercase();
        let n = self.docs.len() as f64;
        let avg_len = (self.total_len as f64) / n.max(1.0);
        let k1 = 1.4_f64;
        let b = 0.72_f64;

        let mut scored: Vec<(usize, f64)> = self
            .docs
            .iter()
            .enumerate()
            .map(|(idx, doc)| {
                let mut score = 0.0_f64;

                for term in &q_tokens {
                    let freq = *doc.tf.get(term).unwrap_or(&0) as f64;
                    if freq > 0.0 {
                        let df = (*self.df.get(term).unwrap_or(&0) as f64).max(0.5);
                        let idf = (1.0 + (n - df + 0.5) / (df + 0.5)).ln();
                        let num = freq * (k1 + 1.0);
                        let den = freq + k1 * (1.0 - b + (b * (doc.len as f64)) / avg_len.max(1.0));
                        score += idf * (num / den);
                    } else {
                        for doc_term in doc.tf.keys() {
                            if doc_term.contains(term.as_str())
                                || (term.len() > 3 && term.contains(doc_term.as_str()))
                            {
                                score += 0.45;
                                break;
                            }
                        }
                    }
                }

                if !raw_lower.is_empty() && doc.title_lower.contains(&raw_lower) {
                    score += 4.0;
                } else {
                    for t in &q_tokens {
                        if doc.title_lower.contains(t.as_str()) {
                            score += 1.25;
                        }
                    }
                }

                (idx, score)
            })
            .collect();

        scored.sort_by(|a, b_pair| b_pair.1.total_cmp(&a.1).then_with(|| a.0.cmp(&b_pair.0)));

        let limit = top_k.min(scored.len());
        let mut out = Vec::with_capacity(limit * 2);
        for &(idx, score) in scored.iter().take(limit) {
            out.push(idx as f64);
            out.push(score);
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokenizer_drops_stop_words_and_short_tokens() {
        let toks = tokenize("How did a quick Rust-WASM search work on HDFS?");
        assert_eq!(toks, vec!["quick", "rust-wasm", "search", "work", "hdfs"]);
    }

    #[test]
    fn bm25_and_title_boost_rank_exact_match_first() {
        let mut engine = PortfolioSearchEngine::new();
        engine.add_document(
            "proj-alpha",
            "Alpha Gateway",
            "Distributed payment router built with FastAPI and Redis queues.",
        );
        engine.add_document(
            "proj-beta",
            "Beta Verifier",
            "Blind multi-model code reviewer using adversarial isolation.",
        );

        let hits = engine.search_indices("Beta blind isolation", 2);
        assert_eq!(hits.len(), 4);
        assert_eq!(hits[0] as usize, 1);
        assert!(hits[1] > hits[3]);
    }

    #[test]
    fn substring_fallback_matches_hyphenated_compound_term() {
        let mut engine = PortfolioSearchEngine::new();
        engine.add_document("doc-1", "Telemetry", "Uses Rust-WASM kernel indexing.");
        engine.add_document("doc-2", "Cooking", "Bakes sourdough bread in cast iron.");

        let hits = engine.search_indices("wasm", 2);
        assert_eq!(hits[0] as usize, 0);
        assert!(hits[1] > 0.0);
    }
}
