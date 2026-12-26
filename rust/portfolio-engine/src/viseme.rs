use wasm_bindgen::prelude::*;

pub const VISEME_SIL: u32 = 0;
pub const VISEME_AA: u32 = 1;
pub const VISEME_EE: u32 = 2;
pub const VISEME_OH: u32 = 3;
pub const VISEME_OO: u32 = 4;
pub const VISEME_MBP: u32 = 5;
pub const VISEME_FF: u32 = 6;
pub const VISEME_TH: u32 = 7;
pub const VISEME_DD: u32 = 8;

fn classify_char_pair(ch: char, next: Option<char>) -> u32 {
    if let Some(nx) = next {
        match (ch, nx) {
            ('o', 'o') | ('o', 'u') | ('o', 'w') => return VISEME_OO,
            ('t', 'h') | ('s', 'h') | ('c', 'h') => return VISEME_TH,
            _ => {}
        }
    }

    match ch {
        'u' | 'w' => VISEME_OO,
        'o' => VISEME_OH,
        'a' => VISEME_AA,
        'e' | 'i' | 'y' => VISEME_EE,
        'm' | 'b' | 'p' => VISEME_MBP,
        'f' | 'v' => VISEME_FF,
        ' ' | ',' | '.' | ';' | '!' | '?' => VISEME_SIL,
        _ => VISEME_DD,
    }
}

/// Computes normalized Web Audio time-domain RMS amplitude in `[0.0, 1.0]`.
#[wasm_bindgen]
pub fn compute_rms_envelope(time_domain: &[u8], gain: f32) -> f32 {
    if time_domain.is_empty() {
        return 0.0;
    }

    let mut sum_sq = 0.0_f64;
    for &sample in time_domain {
        let norm = (f64::from(sample) - 128.0) / 128.0;
        sum_sq += norm * norm;
    }

    let rms = (sum_sq / (time_domain.len() as f64)).sqrt() as f32;
    (rms * gain.max(0.0)).clamp(0.0, 1.0)
}

/// Encodes text into a flat buffer:
/// `[total_duration_ms, char_index_0, start_ms_0, end_ms_0, code_0, ...]`.
#[wasm_bindgen]
pub fn encode_viseme_timeline(text: &str, chars_per_second: f32) -> Vec<u32> {
    let clean = text.to_lowercase();
    let chars: Vec<char> = clean.chars().collect();
    let cps = if chars_per_second.is_finite() && chars_per_second > 0.1 {
        chars_per_second
    } else {
        15.5
    };
    let char_dur = (1000.0 / cps).round().max(1.0) as u32;

    let mut out = Vec::with_capacity(1 + chars.len() * 4);
    out.push(400);

    let mut cursor_ms = 0_u32;
    for (i, &ch) in chars.iter().enumerate() {
        let next = chars.get(i + 1).copied();
        let viseme = classify_char_pair(ch, next);
        let dur_ms = if matches!(ch, '.' | '!' | '?' | '\n') {
            240
        } else if matches!(ch, ',' | ';' | ':') {
            140
        } else if ch == ' ' {
            55
        } else {
            char_dur
        };

        out.push(i as u32);
        out.push(cursor_ms);
        out.push(cursor_ms + dur_ms);
        out.push(viseme);
        cursor_ms += dur_ms;
    }

    out[0] = cursor_ms.max(400);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rms_envelope_returns_zero_for_silence_and_empty() {
        assert_eq!(compute_rms_envelope(&[], 3.4), 0.0);
        assert_eq!(compute_rms_envelope(&[128, 128, 128, 128], 3.4), 0.0);
    }

    #[test]
    fn rms_envelope_clamps_loud_waveforms() {
        let loud = [0_u8, 255, 0, 255];
        let val = compute_rms_envelope(&loud, 3.4);
        assert!(val > 0.9 && val <= 1.0);
    }

    #[test]
    fn viseme_timeline_encodes_pauses_and_digraphs() {
        let encoded = encode_viseme_timeline("hi!", 15.5);
        // Header + 3 chars * 4 fields = 13 elements
        assert_eq!(encoded.len(), 13);
        assert!(encoded[0] >= 400);
        // '!' pause is last cue
        assert_eq!(encoded[12], VISEME_SIL);
        assert_eq!(encoded[11] - encoded[10], 240);
    }
}
