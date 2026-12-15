use wasm_bindgen::prelude::*;

fn fract_f32(x: f32) -> f32 {
    x - x.floor()
}

fn mix(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

fn mix3(a: [f32; 3], b: [f32; 3], t: f32) -> [f32; 3] {
    [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
}

fn smoothstep(edge0: f32, edge1: f32, x: f32) -> f32 {
    let t = ((x - edge0) / (edge1 - edge0)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

fn hash2(x: f32, y: f32) -> f32 {
    fract_f32(((x * 127.1 + y * 311.7).sin()) * 43758.547)
}

fn bayer2(col: u32, row: u32) -> f32 {
    match ((col & 1), (row & 1)) {
        (0, 0) => -0.375,
        (1, 0) => 0.375,
        (0, 1) => 0.125,
        _ => -0.125,
    }
}

fn noise2(px: f32, py: f32) -> f32 {
    let ix = px.floor();
    let iy = py.floor();
    let fx = px - ix;
    let fy = py - iy;
    let ux = fx * fx * (3.0 - 2.0 * fx);
    let uy = fy * fy * (3.0 - 2.0 * fy);

    let a = hash2(ix, iy);
    let b = hash2(ix + 1.0, iy);
    let c = hash2(ix, iy + 1.0);
    let d = hash2(ix + 1.0, iy + 1.0);

    mix(mix(a, b, ux), mix(c, d, ux), uy)
}

fn fbm(mut px: f32, mut py: f32) -> f32 {
    let mut v = 0.0_f32;
    let mut a = 0.5_f32;
    for _ in 0..5 {
        v += a * noise2(px, py);
        px *= 2.02;
        py *= 2.02;
        a *= 0.5;
    }
    v
}

fn uyuni_palette(season: f32) -> ([f32; 3], [f32; 3], [f32; 3]) {
    let m = season.rem_euclid(3.0);
    let (w_dawn, w_day, w_dusk) = if m < 1.0 {
        let k = smoothstep(0.55, 1.0, m);
        (1.0 - k, k, 0.0)
    } else if m < 2.0 {
        let k = smoothstep(0.55, 1.0, m - 1.0);
        (0.0, 1.0 - k, k)
    } else {
        let k = smoothstep(0.55, 1.0, m - 2.0);
        (k, 0.0, 1.0 - k)
    };

    let blend = |dawn: [f32; 3], day: [f32; 3], dusk: [f32; 3]| -> [f32; 3] {
        [
            dawn[0] * w_dawn + day[0] * w_day + dusk[0] * w_dusk,
            dawn[1] * w_dawn + day[1] * w_day + dusk[1] * w_dusk,
            dawn[2] * w_dawn + day[2] * w_day + dusk[2] * w_dusk,
        ]
    };

    let zen = blend([0.24, 0.34, 0.54], [0.32, 0.50, 0.72], [0.20, 0.25, 0.44]);
    let mid = blend([0.76, 0.58, 0.66], [0.68, 0.80, 0.90], [0.64, 0.48, 0.61]);
    let hor = blend([0.96, 0.81, 0.67], [0.91, 0.94, 0.96], [0.94, 0.65, 0.48]);
    (zen, mid, hor)
}

fn eval_sky(
    h: f32,
    px: f32,
    uvx: f32,
    zen: [f32; 3],
    mid: [f32; 3],
    hor: [f32; 3],
    time: f32,
) -> ([f32; 3], f32) {
    let hh = h.clamp(0.0, 1.0);
    let mut col = mix3(hor, mid, smoothstep(0.0, 0.42, hh));
    col = mix3(col, zen, smoothstep(0.35, 1.0, hh));

    let cp_x = px * 1.10 + time * 0.008;
    let cp_y = (hh + 0.05) * 3.2 - time * 0.003;
    let mut c = fbm(cp_x * 2.1, cp_y * 2.1);
    c = smoothstep(0.42, 0.88, c);
    c *= smoothstep(0.03, 0.30, hh) * (1.0 - smoothstep(0.74, 1.0, hh) * 0.52);

    let cloud_lit = mix3([1.0, 0.99, 0.97], hor, 0.35);
    col = mix3(col, cloud_lit, c * 0.62);

    let glow = (-hh * 6.5).exp() * 0.14;
    let sun_corr = (-((uvx - 0.52) / 0.24).powi(2)).exp() * (-hh * 4.5).exp() * 0.08;
    let sun_col = mix3(hor, [1.0, 0.98, 0.92], 0.45);

    for i in 0..3 {
        col[i] += hor[i] * glow + sun_col[i] * sun_corr;
        col[i] /= 1.0 + col[i] * 0.14;
    }

    let sky_base = mix(0.28, 0.14, hh);
    let density = mix(sky_base, mix(0.42, 0.72, c), smoothstep(0.05, 0.55, c));
    (col, density)
}

/// Renders a procedural Salar de Uyuni ASCII frame into packed bytes:
/// `[glyph_idx (0..15), r, g, b]` per cell in row-major order.
#[wasm_bindgen]
pub fn render_uyuni_ascii_frame(
    cols: u32,
    rows: u32,
    time_sec: f32,
    season: f32,
    reduced: bool,
) -> Vec<u8> {
    if cols == 0 || rows == 0 {
        return Vec::new();
    }

    let time = if reduced { 120.0 } else { time_sec };
    let aspect = (cols as f32 * 4.6) / ((rows as f32 * 6.4).max(1.0));
    let horizon = 0.50_f32;
    let (zen, mid, hor) = uyuni_palette(season);
    let mut out = Vec::with_capacity((cols * rows * 4) as usize);

    for row in 0..rows {
        let uvy = 1.0 - (row as f32 + 0.5) / (rows as f32);
        let mist_band = (-((uvy - horizon) / 0.055).powi(2)).exp();
        let horizon_sheen = (-((uvy - horizon) / 0.014).powi(2)).exp();
        let mist_col = mix3(hor, mid, 0.18);
        let sheen_col = mix3(hor, [0.96, 0.96, 0.96], 0.35);

        for col_idx in 0..cols {
            let uvx = (col_idx as f32 + 0.5) / (cols as f32);
            let px = (uvx - 0.5) * aspect;

            let (mut col, mut glyph_density) = if uvy >= horizon {
                let h = (uvy - horizon) / (1.0 - horizon);
                eval_sky(h, px, uvx, zen, mid, hor, time)
            } else {
                let d = (horizon - uvy) / horizon;
                let rip = fbm(px * 4.6, d * 13.0 - time * 0.08) - 0.5;
                let rip2 = fbm(px * 10.5 + 4.0, d * 24.0 - time * 0.13) - 0.5;
                let warp = (rip * 0.018 + rip2 * 0.007) * smoothstep(0.0, 0.55, d);

                let h = (d * (1.0 - horizon) / horizon + warp).max(0.0);
                let (mut r_col, sky_density) =
                    eval_sky(h, px + warp * 0.6, uvx + warp * 0.4, zen, mid, hor, time);

                let atten = 1.0 - smoothstep(0.0, 0.90, d) * 0.17;
                let luma = r_col[0] * 0.299 + r_col[1] * 0.587 + r_col[2] * 0.114;
                let desat = smoothstep(0.05, 0.95, d) * 0.15;
                for item in &mut r_col {
                    *item *= atten;
                    *item = mix(*item, luma, desat);
                }

                let seam = 1.0 - smoothstep(0.0, 0.05, (fbm(px * 6.8, d * 8.5) - 0.5).abs());
                let seam_mask = seam * smoothstep(0.24, 0.95, d);
                for item in &mut r_col {
                    *item = mix(*item, *item * 1.05 + 0.02, seam_mask * 0.36);
                }

                let sheen_wave = (d * 52.0 - time * 0.9 + rip * 14.0).sin() * 0.5 + 0.5;
                let sheen = smoothstep(0.58, 0.92, sheen_wave)
                    * smoothstep(0.08, 0.65, d)
                    * (-((uvx - 0.50) / 0.34).powi(2)).exp();
                let water_tint = mix3(hor, [0.95, 0.95, 0.95], 0.3);
                for i in 0..3 {
                    r_col[i] += water_tint[i] * sheen * 0.055;
                }

                let ripple_density = (0.30 + rip * 0.22 + (sky_density - 0.24) * 0.52).clamp(0.22, 0.52);
                let mut wd = mix(sky_density, ripple_density, smoothstep(0.0, 0.22, d));
                wd = mix(wd, 0.56, seam_mask * 0.42);
                wd = mix(wd, 0.48, sheen * 0.35);
                (r_col, wd)
            };

            col = mix3(col, mist_col, mist_band * 0.34);
            col = mix3(col, sheen_col, horizon_sheen * 0.10);
            glyph_density = mix(glyph_density, 0.26, mist_band * 0.45);

            let vgx = uvx - 0.5;
            let vgy = uvy - 0.5;
            let vignette = 1.0 - (vgx * vgx + vgy * vgy) * 0.28;
            for item in &mut col {
                *item = (*item * vignette).clamp(0.0, 1.0);
            }

            let dither = bayer2(col_idx, row) * 0.055;
            let glyph_idx = ((glyph_density + dither).clamp(0.0, 0.999) * 15.99).floor() as u8;

            out.push(glyph_idx.min(15));
            out.push((col[0] * 255.0).round() as u8);
            out.push((col[1] * 255.0).round() as u8);
            out.push((col[2] * 255.0).round() as u8);
        }
    }

    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uyuni_frame_produces_exact_cell_buffer_and_valid_glyphs() {
        let frame = render_uyuni_ascii_frame(24, 14, 1.5, 1.15, false);
        assert_eq!(frame.len(), 24 * 14 * 4);
        for chunk in frame.chunks_exact(4) {
            assert!(chunk[0] < 16);
        }
    }

    #[test]
    fn dawn_and_day_palettes_differ() {
        let dawn = render_uyuni_ascii_frame(12, 8, 2.0, 0.15, true);
        let day = render_uyuni_ascii_frame(12, 8, 2.0, 1.15, true);
        assert_ne!(dawn, day);
    }
}
