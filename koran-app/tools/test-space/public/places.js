/* Markierte Stellen anhören: Zeilen mit „Du“ (eigene Aufnahme) und „Richtig“ (Wort-Audio von quran.com),
 * wie src/components/MistakeLine.tsx. Es klingt immer nur eines. */
(() => {
  const L = window.KoranLogic;
  const WHAT = { wrong: 'falsch', vowel: 'Aussprache prüfen', missing: 'ausgelassen', verse: 'ausgelassen', unsure: 'nicht sicher' };
  const ICONS = {
    play: '<path d="M8.5 5.6v12.8L18.6 12z" fill="currentColor"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>',
    speaker: '<path d="M4 9.6v4.8h3.4L12 18.6V5.4L7.4 9.6z" fill="currentColor"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.4 6.8a7.4 7.4 0 0 1 0 10.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  };

  const node = (tag, props, ...children) => {
    const n = Object.assign(document.createElement(tag), props);
    n.append(...children);
    return n;
  };
  const arabic = (text, kind = '') => node('span', { className: `ar ${kind}`, lang: 'ar', textContent: text });

  /** Was gerade klingt. `key` gehört zum Knopf. */
  let sound = null;

  function stop() {
    const last = sound;
    sound = null;
    last?.end();
    paint();
  }

  /** Alles still, auch die Player in „Meine Aufnahmen“ (außer `except`): vor einer Aufnahme, vor dem Löschen. */
  function silence(except) {
    stop();
    for (const player of document.querySelectorAll('audio')) if (player !== except) player.pause();
  }

  function begin(key, end) {
    silence();
    sound = { key, end };
    paint();
    return sound;
  }

  function finish(mine) {
    if (sound === mine) stop();
  }

  function paint() {
    for (const b of document.querySelectorAll('.listen')) {
      const on = sound?.key === b.dataset.key;
      b.classList.toggle('on', on);
      b.setAttribute('aria-label', on ? `Stopp. ${b.dataset.place}` : `${b.dataset.spoken}. ${b.dataset.place}`);
      b.firstElementChild.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[on ? 'stop' : b.dataset.icon]}</svg>`;
    }
  }

  let context = null;

  /**
   * Nach einer Aufnahme ist ein älterer Ton-Ausgang am iPhone oft unbrauchbar: Er bleibt stumm oder startet nie. Deshalb gibt
   * es nach jeder Aufnahme einen frischen.
   */
  function dropContext() {
    context?.close().catch(() => {});
    context = null;
  }

  /** So lange darf das Einschalten dauern, danach kommt ein Hinweis statt Stille. */
  const START_MS = 2000;

  /** `load`: liefert die Aufnahme als Int16, 16 kHz (dieselben Samples, aus denen die Zeiten stammen). */
  async function playOwn(key, load, { startMs, endMs }, say) {
    const sources = [];
    const mine = begin(key, () => sources.forEach((s) => s.stop()));
    say('');
    try {
      // Sonst schaltet der Lautlos-Schalter am iPhone „Du“ stumm (Web Audio), „Richtig“ aber nicht.
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      // Noch im Tippen starten, vor jedem Warten: Sonst bleibt iOS stumm.
      if (context && context.state !== 'running') dropContext();
      const output = (context ??= new (window.AudioContext || window.webkitAudioContext)());
      const running = Promise.race([output.resume(), new Promise((resolve) => setTimeout(resolve, START_MS))]);
      const samples = await load();
      await running;
      if (sound !== mine) return;
      if (output.state !== 'running') {
        dropContext();
        throw new Error('stumm');
      }
      const part = samples.subarray(L.msToSamples(startMs), L.msToSamples(endMs));
      if (part.length === 0) throw new Error('leer');
      const buffer = output.createBuffer(1, part.length, L.PCM_SAMPLE_RATE);
      buffer.getChannelData(0).set(Float32Array.from(part, (v) => v / 32768));
      const source = output.createBufferSource();
      source.buffer = buffer;
      source.connect(output.destination);
      source.onended = () => finish(mine);
      source.start();
      sources.push(source);
    } catch {
      if (sound !== mine) return; // inzwischen klingt etwas anderes
      finish(mine);
      say('Deine Aufnahme ließ sich nicht abspielen. Tippe nochmal auf „Du“.');
    }
  }

  function playWord(key, surah, { verse, wordIndex }, say) {
    const url = L.wordAudioUrl(surah, verse, wordIndex);
    if (!url) {
      stop();
      say('Für dieses Wort gibt es keine Einzel-Aufnahme.');
      return;
    }
    const audio = new Audio();
    const mine = begin(key, () => audio.pause());
    say('');
    const fail = () => {
      if (sound !== mine) return;
      finish(mine);
      say('Das ließ sich nicht abspielen. Bist du mit dem Internet verbunden? Dann versuch es gleich nochmal.');
    };
    // Mit den Kopfzeilen für mehrere Kerne lädt der Browser fremden Ton nur per CORS.
    audio.crossOrigin = 'anonymous';
    audio.onended = () => finish(mine);
    audio.onerror = fail;
    audio.src = url;
    audio.play().catch(fail);
  }

  function listenButton({ key, icon, label, spoken, place, play }) {
    const b = node('button', { type: 'button', className: 'listen' }, node('span', { className: 'listen-icon' }), node('span', { textContent: label }));
    Object.assign(b.dataset, { key, icon, spoken, place });
    b.addEventListener('click', () => (sound?.key === key ? stop() : play()));
    return b;
  }

  /**
   * Eine Zeile. `scope` macht die Knöpfe eindeutig (Ergebnis oder gespeicherte Aufnahme), `load` siehe playOwn,
   * `say` zeigt einen Hinweis an ('' = löschen).
   */
  function row(place, { scope, surah, load, ownLabel, say }) {
    const { kind, verse, wordIndex, expected, heard, clip } = place;
    const words = node('span', { className: 'place-words' });
    if ((kind === 'wrong' || kind === 'vowel') && heard) words.append('Gehört: ', arabic(heard), ' statt ', arabic(expected, kind));
    else if (kind !== 'verse') words.append(arabic(expected, kind));
    const li = node('li', { className: 'place' },
      node('div', { className: 'place-text' }, node('span', { className: `place-what ${kind}` }, node('i', { className: `mark ${kind}` }), node('b', { textContent: `Vers ${verse}` }), WHAT[kind]), words));
    const key = `${scope}:${verse}:${wordIndex}`;
    const spokenPlace = `Vers ${verse}: ${kind === 'verse' ? 'ganzer Vers' : expected} ${WHAT[kind]}`;
    if (clip && load) {
      li.append(listenButton({ key: `du:${key}`, icon: 'play', label: ownLabel ? ownLabel(place) : 'Du', spoken: 'Deine Stelle anhören', place: spokenPlace, play: () => playOwn(`du:${key}`, load, clip, say) }));
    }
    if (kind !== 'verse') {
      li.append(listenButton({ key: `richtig:${key}`, icon: 'speaker', label: 'Richtig', spoken: 'Richtige Aussprache anhören', place: spokenPlace, play: () => playWord(`richtig:${key}`, surah, place, say) }));
    }
    return li;
  }

  /** Erst `limit` Zeilen, der Rest auf Wunsch: So ist jede markierte Stelle erreichbar. */
  function list(places, limit, options) {
    const ul = node('ul', { className: 'places' });
    const show = (items) => {
      ul.replaceChildren(...items.map((p) => row(p, options)));
      paint();
    };
    // Eine einzelne versteckte Zeile bräuchte so viel Platz wie der Knopf.
    if (places.length <= limit + 1) show(places);
    else {
      show(places.slice(0, limit));
      const more = node('button', { type: 'button', className: 'more', textContent: `Alle ${places.length} Stellen zeigen` });
      more.addEventListener('click', () => show(places));
      ul.append(node('li', {}, more));
    }
    return ul;
  }

  window.KoranPlaces = { dropContext, list, paint, silence, stop };
})();
