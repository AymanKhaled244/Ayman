# Hugging Face Docker Space „koran-test“: whisper.cpp + Koran-Modelle der App + Node-Server.
# Wird von build.mjs nach dist/ kopiert; dist/ enthält auch das gebündelte App-TypeScript.

# ---- 1) whisper.cpp bauen (feste Version) -----------------------------------
FROM debian:bookworm-slim AS whisper
ARG WHISPER_TAG=v1.9.6
RUN apt-get update \
 && apt-get install -y --no-install-recommends git cmake build-essential ca-certificates \
 && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 --branch ${WHISPER_TAG} https://github.com/ggml-org/whisper.cpp /src
# Die Build-Maschine ist nicht die Maschine, auf der der Space läuft → kein "native",
# stattdessen alle CPU-Varianten bauen; ggml wählt beim Start die beste aus.
RUN cmake -S /src -B /build -DCMAKE_BUILD_TYPE=Release \
      -DGGML_NATIVE=OFF -DGGML_BACKEND_DL=ON -DGGML_CPU_ALL_VARIANTS=ON -DBUILD_SHARED_LIBS=ON \
      -DWHISPER_BUILD_TESTS=OFF -DWHISPER_SDL2=OFF -DWHISPER_CURL=OFF \
 && cmake --build /build -j"$(nproc)" --target whisper-server \
 && mkdir -p /opt/whisper && cp -a /build/bin /opt/whisper/bin

# ---- 2) Modelle laden (gleiche Dateien wie in der App, mit Prüfsumme) --------
FROM debian:bookworm-slim AS models
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
ARG MODEL_BASE=https://huggingface.co/KoranApp/koran-app-models/resolve/main
RUN mkdir /models && cd /models \
 && curl -fsSL --retry 5 -o quran-turbo-q5_0-v1.bin "${MODEL_BASE}/quran-turbo-q5_0-v1.bin" \
 && curl -fsSL --retry 5 -o quran-small-q8_0-v1.bin "${MODEL_BASE}/quran-small-q8_0-v1.bin" \
 && echo "fa0f8952dd2c9439ac2fad2edb4d9112cb15f200c6d2773944e24740275e56d1  quran-turbo-q5_0-v1.bin" | sha256sum -c - \
 && echo "c78565da1a3c7747f80ecb744acde6a59c17ca63f47c066cdb434a1b18cdf89c  quran-small-q8_0-v1.bin" | sha256sum -c -

# ---- 3) Laufzeit -------------------------------------------------------------
FROM node:22-bookworm-slim
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg libgomp1 ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=whisper /opt/whisper /opt/whisper
COPY --from=models /models /models
ENV LD_LIBRARY_PATH=/opt/whisper/bin \
    WHISPER_SERVER=/opt/whisper/bin/whisper-server \
    MODEL_DIR=/models \
    WHISPER_THREADS=2 \
    PORT=7860 \
    NODE_ENV=production
# Spaces starten den Container als Nutzer 1000 ("node" im Node-Image).
WORKDIR /app
COPY --chown=1000:1000 . /app
USER 1000
EXPOSE 7860
CMD ["node", "server/server.mjs"]
