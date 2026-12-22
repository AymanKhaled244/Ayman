#!/usr/bin/env bash
# Baut whisper.cpp (feste Version) als WebAssembly für die Testseite.
# Ergebnis: wasm/out/koran-whisper-mt.{js,wasm} (mehrere Threads, braucht COOP/COEP)
#           wasm/out/koran-whisper-st.{js,wasm} (ein Thread, Rückfall z. B. im iframe)
#
# Nur nötig, wenn sich whisper.cpp oder binding.cpp ändert – die fertigen Dateien liegen
# im Repository. Voraussetzung: Emscripten (emsdk), z. B.
#   git clone https://github.com/emscripten-core/emsdk && cd emsdk && ./emsdk install latest && ./emsdk activate latest
#   source emsdk/emsdk_env.sh
set -euo pipefail

WHISPER_TAG="${WHISPER_TAG:-v1.9.6}"
HERE="$(cd "$(dirname "$0")" && pwd)"
CACHE="$HERE/.cache"
OUT="$HERE/out"
JOBS="$(nproc 2>/dev/null || echo 4)"
mkdir -p "$CACHE" "$OUT"

command -v emcc >/dev/null || { echo "emcc fehlt – zuerst emsdk_env.sh laden" >&2; exit 1; }

src_for() { # $1 = mt|st
  local dir="$CACHE/whisper.cpp-$WHISPER_TAG-$1"
  if [ ! -d "$dir" ]; then
    git clone --quiet --depth 1 --branch "$WHISPER_TAG" https://github.com/ggml-org/whisper.cpp "$dir"
    if [ "$1" = st ]; then
      # whisper.cpp setzt für Emscripten immer -pthread – für die Ein-Thread-Variante entfernen.
      sed -i 's/ -pthread")/")/' "$dir/CMakeLists.txt"
    fi
  fi
  echo "$dir"
}

COMMON_LINK=(
  -O3 -msimd128
  -sMODULARIZE=1 -sEXPORT_NAME=createKoranWhisper
  -sENVIRONMENT=web,worker
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=64MB -sMAXIMUM_MEMORY=2GB
  -sSTACK_SIZE=5MB
  -sEXPORTED_FUNCTIONS=_kw_init,_kw_free,_kw_transcribe,_kw_system_info,_malloc,_free
  -sEXPORTED_RUNTIME_METHODS=UTF8ToString,stringToNewUTF8,HEAPF32,HEAPU8
  -sFILESYSTEM=0
)

build() { # $1 = mt|st
  local variant="$1" src build
  src="$(src_for "$variant")"
  build="$CACHE/build-$WHISPER_TAG-$variant"
  # EMSCRIPTEN_SYSTEM_PROCESSOR=wasm32: sonst hält ggml die CPU für „unbekannt“ und nimmt den langsamen Code ohne SIMD.
  emcmake cmake -S "$src" -B "$build" -DCMAKE_BUILD_TYPE=Release -DEMSCRIPTEN_SYSTEM_PROCESSOR=wasm32 \
    -DBUILD_SHARED_LIBS=OFF -DGGML_OPENMP=OFF -DGGML_NATIVE=OFF \
    -DWHISPER_BUILD_EXAMPLES=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF \
    -DWHISPER_SDL2=OFF -DWHISPER_CURL=OFF >/dev/null
  cmake --build "$build" -j"$JOBS" --target whisper >/dev/null
  local libs
  libs=$(find "$build" -name '*.a' | sort)
  local flags=("${COMMON_LINK[@]}")
  if [ "$variant" = mt ]; then
    flags+=(-pthread -sPTHREAD_POOL_SIZE=8)
  fi
  em++ "${flags[@]}" -I"$src/include" -I"$src/ggml/include" "$HERE/binding.cpp" $libs \
    -o "$OUT/koran-whisper-$variant.js"
  echo "fertig: $OUT/koran-whisper-$variant.js"
}

build mt
build st
echo "whisper.cpp $WHISPER_TAG" > "$OUT/VERSION.txt"
ls -la "$OUT"
