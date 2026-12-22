// Kleine C-Schnittstelle zu whisper.cpp für die Testseite (läuft im Browser als WebAssembly).
// Dekodier-Einstellungen wie die App (whisper.rn-Standard + TRANSCRIBE_OPTIONS aus
// src/speech/whisper.ts): greedy (best_of 5), Zeitstempel-Dekodierung an, kein Prompt,
// kein Kontext, Temperatur 0 mit +0,2-Fallback, keine Segmentlänge, kein Flash-Attention.
//
// Das Modell wird NICHT als Ganzes in den WASM-Speicher kopiert: der Lader liest es in
// Stücken aus einem Blob (Cache-Speicher des Browsers) – siehe Module.kwRead in worker.js.
#include "whisper.h"

#include <emscripten.h>

#include <string>
#include <vector>

// Daten aus JavaScript in den WASM-Speicher kopieren. Die Speicher-Ansicht wird vorher
// erneuert, falls der Speicher inzwischen gewachsen ist (auch durch andere Threads).
EM_JS(int, kw_js_read, (void * dst, int size), {
    var chunk = Module.kwRead(size);
    if (!chunk || !chunk.length) return 0;
    if (HEAPU8.buffer !== wasmMemory.buffer) updateMemoryViews();
    HEAPU8.set(chunk, dst);
    return chunk.length;
});
EM_JS(int, kw_js_eof, (), { return Module.kwEof() ? 1 : 0; });
EM_JS(void, kw_js_fill_pcm, (float * dst, int n), {
    if (HEAPU8.buffer !== wasmMemory.buffer) updateMemoryViews();
    HEAPF32.set(Module.kwPcm.subarray(0, n), dst >> 2);
});

static whisper_context * g_ctx = nullptr;
static std::string g_out;

static size_t loader_read(void *, void * output, size_t size) {
    size_t done = 0;
    char * out = static_cast<char *>(output);
    while (done < size) {
        const int n = kw_js_read(out + done, static_cast<int>(size - done));
        if (n <= 0) break;
        done += static_cast<size_t>(n);
    }
    return done;
}
static bool loader_eof(void *) { return kw_js_eof() != 0; }
static void loader_close(void *) {}

extern "C" {

EMSCRIPTEN_KEEPALIVE int kw_init(void) {
    if (g_ctx) {
        whisper_free(g_ctx);
        g_ctx = nullptr;
    }
    whisper_model_loader loader = { nullptr, loader_read, loader_eof, loader_close };
    whisper_context_params cparams = whisper_context_default_params();
    cparams.use_gpu = false;
    cparams.flash_attn = false;  // whisper.rn: useFlashAttn false (CONTEXT_OPTIONS)
    g_ctx = whisper_init_with_params(&loader, cparams);
    return g_ctx ? 0 : 1;
}

EMSCRIPTEN_KEEPALIVE void kw_free(void) {
    if (g_ctx) whisper_free(g_ctx);
    g_ctx = nullptr;
}

// Ein Stück (16 kHz mono float, vorher in Module.kwPcm abgelegt) erkennen → Segmenttexte,
// je Zeile ein Segment. nullptr = Fehler.
EMSCRIPTEN_KEEPALIVE const char * kw_transcribe(int n_samples, int n_threads,
                                                const char * language, float temperature, float temperature_inc) {
    if (!g_ctx || n_samples <= 0) return nullptr;
    std::vector<float> pcm(static_cast<size_t>(n_samples));
    kw_js_fill_pcm(pcm.data(), n_samples);
    whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    p.print_realtime   = false;
    p.print_progress   = false;
    p.print_timestamps = false;
    p.print_special    = false;
    p.n_threads        = n_threads > 0 ? n_threads : 1;
    p.translate        = false;
    p.language         = language;
    p.temperature      = temperature;
    p.temperature_inc  = temperature_inc;
    p.no_context       = true;
    p.single_segment   = false;
    p.token_timestamps = false;
    p.max_len          = 0;
    p.initial_prompt   = nullptr;
    if (whisper_full(g_ctx, p, pcm.data(), n_samples) != 0) return nullptr;
    g_out.clear();
    const int n = whisper_full_n_segments(g_ctx);
    for (int i = 0; i < n; ++i) {
        g_out += whisper_full_get_segment_text(g_ctx, i);
        g_out += '\n';
    }
    return g_out.c_str();
}

EMSCRIPTEN_KEEPALIVE const char * kw_system_info(void) { return whisper_print_system_info(); }

}
