/* tslint:disable */
/* eslint-disable */

export class PortfolioSearchEngine {
    free(): void;
    [Symbol.dispose](): void;
    add_document(_id: string, title: string, text: string): void;
    doc_count(): number;
    constructor();
    /**
     * Returns flattened `[doc_index as f64, score, ...]` sorted descending by score.
     */
    search_indices(query: string, top_k: number): Float64Array;
}

/**
 * Computes normalized Web Audio time-domain RMS amplitude in `[0.0, 1.0]`.
 */
export function compute_rms_envelope(time_domain: Uint8Array | number[], gain: number): number;

/**
 * Encodes text into a flat buffer:
 * `[total_duration_ms, char_index_0, start_ms_0, end_ms_0, code_0, ...]`.
 */
export function encode_viseme_timeline(text: string, chars_per_second: number): Uint32Array;

export function engine_version(): string;

/**
 * Renders a procedural Salar de Uyuni ASCII frame into packed bytes:
 * `[glyph_idx (0..15), r, g, b]` per cell in row-major order.
 */
export function render_uyuni_ascii_frame(cols: number, rows: number, time_sec: number, season: number, reduced: boolean): Uint8Array;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_portfoliosearchengine_free: (a: number, b: number) => void;
    readonly compute_rms_envelope: (a: number, b: number, c: number) => number;
    readonly encode_viseme_timeline: (a: number, b: number, c: number, d: number) => void;
    readonly engine_version: (a: number) => void;
    readonly portfoliosearchengine_add_document: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => void;
    readonly portfoliosearchengine_doc_count: (a: number) => number;
    readonly portfoliosearchengine_new: () => number;
    readonly portfoliosearchengine_search_indices: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly render_uyuni_ascii_frame: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number) => void;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export3: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
