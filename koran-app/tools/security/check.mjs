#!/usr/bin/env node
/**
 * Sicherheits-Prüflauf vor jedem Veröffentlichen:  npm run sicherheit  (mit fertiger App: npm run sicherheit -- app.apk)
 * Was er prüft und warum: docs/sicherheit.md. Kostet nichts und lädt nichts hoch.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const apk = process.argv[2];
const run = (cmd, args) => execFileSync(cmd, args, { cwd: app, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'pipe'] });
const read = (f) => fs.readFileSync(path.join(app, f), 'utf8');
let failed = 0;
const report = (title, problems, hint = '') => {
  if (problems.length) failed++;
  console.log(`${problems.length ? 'FEHLER' : 'ok    '} ${title}${problems.length ? `\n         ${problems.slice(0, 8).join('\n         ')}${hint ? `\n         → ${hint}` : ''}` : ''}`);
};

// 1. Geheimnisse: auch in alten Ständen, denn das Repo ist öffentlich
const SECRETS = {
  'Hugging Face': /\bhf_[A-Za-z0-9]{34,}\b/,
  GitHub: /\b(gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})\b/,
  AWS: /\bAKIA[0-9A-Z]{16}\b/,
  Google: /\bAIza[0-9A-Za-z_-]{35}\b/,
  'OpenAI/Anthropic/Stripe': /\b(sk-(ant-|proj-)?[A-Za-z0-9_]{32,}|[sr]k_(live|test)_[A-Za-z0-9]{20,})\b/,
  'Slack/GitLab': /\b(xox[abprs]-[A-Za-z0-9-]{20,}|glpat-[A-Za-z0-9_-]{20,})\b/,
  'privater Schlüssel': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  'Passwort in Adresse': /\b[a-z]+:\/\/[^\s/:@'"`]+:[^\s/@'"`]{6,}@[a-z0-9.-]+/i,
};
const PLACEHOLDER = /hf_proxyinjected/;
const found = new Set();
let commit = '';
for (const line of run('git', ['log', '--all', '-p', '--no-color', '--format=@@%h', '-U0', '--no-ext-diff']).split('\n')) {
  if (line.startsWith('@@') && !line.startsWith('@@ ')) commit = line.slice(2);
  if (line[0] !== '+' || line.length > 20_000) continue;
  for (const [name, re] of Object.entries(SECRETS)) if (re.test(line) && !PLACEHOLDER.test(line)) found.add(`${name} in Stand ${commit}`);
}
report('Keine Passwörter oder Schlüssel, auch nicht in alten Ständen', [...found], 'Schlüssel beim Anbieter sofort ungültig machen. Löschen allein reicht nicht.');

const tracked = run('git', ['ls-files', '--full-name', ':/']).split('\n');
report(
  'Keine geheimen Dateien, fremden Aufnahmen oder Modelle im Repo',
  tracked.filter((f) => /(^|\/)\.env|\.(pem|p12|p8|jks|keystore|key|mobileprovision|onnx|parquet|m4b|ogg|opus)$|google-services\.json|service-account/i.test(f) || (/\.(wav|mp3|m4a)$/i.test(f) && !/koran-app\/(assets\/sounds|docs\/sound-options)\//.test(f))),
);

// 2. Mit wem spricht die App?
const HOSTS = new Set(['huggingface.co', 'api.mp3quran.net', 'cdn.mp3quran.net', 'api.qurancdn.com', 'audio.qurancdn.com', 'download.quranicaudio.com']);
/** Nur Links zum Antippen oder in Kommentaren */
const LINKS = new Set(['tanzil.net', 'mp3quran.net', 'docs.mp3quran.net', 'quran.foundation', 'qurancomplex.gov.sa', 'github.com', 'creativecommons.org', 'www.apache.org']);
const sources = [];
const walk = (dir) => {
  for (const e of fs.readdirSync(path.join(app, dir), { withFileTypes: true })) {
    const f = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (!/__tests__|node_modules|\/build$/.test(f)) walk(f);
    } else if (/\.(tsx?|js|kt|swift)$/.test(e.name)) sources.push(f);
  }
};
walk('src');
walk('modules');
const strange = [];
for (const f of sources) {
  const text = read(f);
  for (const [, scheme, host] of text.matchAll(/\b(https?|wss?):\/\/([A-Za-z0-9.-]+)/g)) {
    if (!HOSTS.has(host) && !LINKS.has(host)) strange.push(`${f}: ${host}`);
    else if (scheme === 'http') strange.push(`${f}: unverschlüsselt zu ${host}`);
  }
  if (/EXPO_PUBLIC_/.test(text)) strange.push(`${f}: EXPO_PUBLIC_ steht für jeden lesbar in der App`);
  if (/\beval\(|new Function\(|dangerouslySetInnerHTML/.test(text)) strange.push(`${f}: führt fremden Text aus`);
  if (text.split('\n').some((l) => /console\.(log|warn|error|info)\(/.test(l) && !/__DEV__/.test(l))) strange.push(`${f}: schreibt auch in der fertigen App ins Protokoll`);
}
report('Nur bekannte Adressen, alles verschlüsselt', strange, 'Gehört die Adresse dazu? Dann hier, in build.mjs (CSP) und in der Datenschutzerklärung eintragen.');

// 3. Was Geld kosten oder Nutzer ausspähen könnte, kommt nicht unbemerkt hinein
const pkg = JSON.parse(read('package.json'));
const SERVICES = /supabase|firebase|convex|appwrite|aws-|amplify|stripe|revenuecat|purchases|openai|anthropic|@google\/gen|replicate|clerk|auth0|sentry|bugsnag|amplitude|mixpanel|posthog|segment|facebook|admob|google-mobile-ads|appsflyer|adjust/i;
report('Kein Dienst, der abrechnet, Werbung zeigt oder Nutzer verfolgt', Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((d) => SERVICES.test(d)), 'Erst docs/sicherheit.md lesen: Datenbank-Regeln, Abruf-Grenzen und Kostendeckel gehören dann dazu. Werbung ist verboten (Muaalem-Lizenz).');

// 4. Rechte der App
const { expo } = JSON.parse(read('app.json'));
const rights = [];
if (expo.android.allowBackup !== false) rights.push('Android sichert Aufnahmen in die Cloud (allowBackup)');
const ios = Object.keys(expo.ios.infoPlist ?? {}).filter((k) => /UsageDescription$/.test(k) && k !== 'NSMicrophoneUsageDescription');
rights.push(...ios, ...(expo.android.permissions ?? []));
if (expo.ios.infoPlist?.NSAppTransportSecurity) rights.push('unverschlüsselte Verbindungen auf iOS erlaubt');
report('Nur das Mikrofon, keine weiteren Rechte', rights);

// 5. Web-Fassung
const dist = path.join(app, 'tools/web-app/dist');
if (fs.existsSync(path.join(dist, 'index.html'))) {
  const files = fs.readdirSync(dist, { recursive: true }).map(String);
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const web = files.filter((f) => /\.map$|(^|\/)\.(git|env)/.test(f));
  const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? '';
  if (!csp) web.push('Schutzregeln (CSP) fehlen');
  if (/script-src[^;]*'unsafe-(inline|eval)'/.test(csp)) web.push('CSP erlaubt fremde Skripte');
  for (const [, host] of csp.matchAll(/https:\/\/([A-Za-z0-9.*-]+)/g)) if (!HOSTS.has(host) && host !== '*.hf.co') web.push(`CSP erlaubt ${host}`);
  for (const f of files.filter((x) => /\.(js|html|txt|json)$/.test(x))) {
    const text = fs.readFileSync(path.join(dist, f), 'utf8');
    for (const [name, re] of Object.entries(SECRETS)) if (name !== 'Passwort in Adresse' && re.test(text)) web.push(`${name} in ${f}`);
  }
  report('Web-Fassung: Schutzregeln an, kein Quelltext, keine Schlüssel', web);
} else console.log('–      Web-Fassung nicht gebaut, übersprungen');

// 6. Bekannte Lücken in fremden Bausteinen
let audit = {};
try {
  audit = JSON.parse(run('npm', ['audit', '--omit=dev', '--json']));
} catch (e) {
  try {
    audit = JSON.parse(e.stdout);
  } catch {
    // unten gemeldet
  }
}
if (!audit.vulnerabilities) report('Bausteine auf bekannte Lücken geprüft', ['npm audit hat nicht geantwortet (Internet?)']);
else {
  const all = Object.values(audit.vulnerabilities);
  report('Keine schweren bekannten Lücken in Bausteinen der App', all.filter((v) => /high|critical/.test(v.severity)).map((v) => `${v.name} (${v.severity})`), 'npm audit fix, danach alle Tests');
  const rest = all.filter((v) => !/high|critical/.test(v.severity)).map((v) => v.name);
  if (rest.length) console.log(`         mittlere, noch ohne verträgliches Update: ${rest.join(', ')}`);
}

// 7. Fertige Android-App
if (apk) {
  const tools = path.join(process.env.ANDROID_HOME ?? '', 'build-tools');
  const bin = path.join(tools, fs.readdirSync(tools).sort().at(-1));
  const ALLOWED = /^(android\.permission\.(FOREGROUND_SERVICE|FOREGROUND_SERVICE_MEDIA_PLAYBACK|INTERNET|MODIFY_AUDIO_SETTINGS|RECORD_AUDIO|VIBRATE|ACCESS_NETWORK_STATE|WAKE_LOCK)|com\.aymankhaled\.koranapp\..*)$/;
  const perms = [...run(path.join(bin, 'aapt'), ['dump', 'permissions', path.resolve(process.cwd(), apk)]).matchAll(/uses-permission: name='([^']+)'/g)].map((m) => m[1]);
  const manifest = run(path.join(bin, 'aapt'), ['dump', 'xmltree', path.resolve(process.cwd(), apk), 'AndroidManifest.xml']);
  const bad = perms.filter((p) => !ALLOWED.test(p));
  if (/android:debuggable\([^)]*\)=\(type 0x12\)0xffffffff/.test(manifest)) bad.push('Testmodus (debuggable) ist an');
  if (/usesCleartextTraffic\([^)]*\)=\(type 0x12\)0xffffffff/.test(manifest)) bad.push('unverschlüsselte Verbindungen erlaubt');
  report('Fertige App: nur nötige Rechte, kein Testmodus', bad);
  const cert = run(path.join(bin, 'apksigner'), ['verify', '--print-certs', path.resolve(process.cwd(), apk)]);
  if (/CN=Android Debug/.test(cert)) console.log('ACHTUNG Unterschrieben mit dem öffentlichen Testschlüssel. Zum Testen in Ordnung, nicht für den Store.');
}

console.log(failed ? `\n${failed} Punkt(e) zuerst beheben, dann veröffentlichen.` : '\nAlles in Ordnung.');
process.exit(failed ? 1 : 0);
