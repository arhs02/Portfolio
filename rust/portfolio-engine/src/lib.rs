pub mod search;
pub mod uyuni;
pub mod viseme;

use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub fn engine_version() -> String {
    "portfolio-engine-wasm 0.1.0".to_string()
}
