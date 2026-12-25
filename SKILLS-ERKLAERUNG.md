# Deine Skills, einfach erklärt

Stand: 25.12.2026. Quelle: Instagram-Post von @rohitkhatri.ai (48 Tools), dazu Everything Claude Code.

**In der Bibliothek liegen 1224 Skills. Neu aktiv sind 18.** Alle gleichzeitig zu aktivieren wäre ein Fehler: Claude müsste bei jeder Nachricht über tausend Beschreibungen durchgehen, würde öfter den falschen Skill nehmen und dein Limit schneller verbrauchen.

## So benutzt du sie

- **Aktive Skills** starten von selbst, wenn das Thema passt. Oder du tippst `/name`, zum Beispiel `/humanizer`.
- **Einen weiteren aktivieren:** Schreib in diesem Repo „Aktiviere den Skill cold-email aus der Bibliothek".
- **Wieder ausschalten:** „Deaktiviere ponytail".
- Aktiv sind sie nur in Claude Code mit diesem Repo, nicht automatisch im normalen Claude-Chat.

## Fang mit diesen fünf an

1. `/offers`: „Hilf mir, aus meiner Mathe-Nachhilfe ein Abi-Paket mit festem Preis zu machen."
2. `/pricing`: „Ich nehme X Euro pro Stunde fürs Putzen. Zu wenig?"
3. `/referrals`: „Wie bringe ich Eltern dazu, mich weiterzuempfehlen?"
4. `/humanizer`: Jede Nachricht an Kunden, die Claude geschrieben hat, einmal durchlaufen lassen.
5. `/diagram-design`: Abi-Stoff als Zeitstrahl oder Ablaufdiagramm.

Ehrlich gesagt bringen dir diese fünf mehr als die restlichen zusammen. Skills bringen kein Geld, Kunden schon.

## Neu aktiv

`aso`, `caveman`, `copywriting`, `customer-research`, `diagram-design`, `ffmpeg-skill`, `find-docs`, `humanizer`, `last30days`, `market-research`, `offers`, `playwright-cli`, `ponytail`, `pricing`, `referrals`, `security-audit`, `seo-local`, `social`

## Sicherheit

- Ich habe nur Dateien kopiert und kein Installationsprogramm und keinen Hook ausgeführt.
- Eine automatische Suche nach typischen Schadmustern war unauffällig. Das ist keine vollständige Prüfung aller Dateien.
- Claude Code hat alle neu aktiven Skills erkannt. Die mitgelieferten Skripte habe ich nicht probeweise ausgeführt. Falls einer hakt, schick mir die Fehlermeldung.
- `doc-coauthoring` von Anthropic fehlt, weil keine Lizenzdatei dabei war und dein Repo öffentlich ist.
- Weggelassen sind Tests, Demo-Medien und automatische Startdateien. Bei einigen Tools liegt nur der Skill hier, das Programm dahinter musst du separat installieren.
- API-Keys nie in dieses Repo schreiben, es ist öffentlich.

## Coding-Team: plant, baut und testet Code

### Superpowers

Zwingt Claude zu sauberem Ablauf: erst planen, dann testen, dann bauen.

- **Für dich:** „Lass uns Feature X planen" startet das Brainstorming.
- **Braucht:** Nichts. Läuft bei dir schon als Plugin.
- **Status:** **Aktiv** (war schon da)
- **Ordner:** `skills-bibliothek/1-coding/superpowers` · [Quelle](https://github.com/obra/superpowers)

<details><summary>Alle Skills darin (15)</summary>

brainstorming, diagnosing-superpowers, dispatching-parallel-agents, executing-plans, finishing-a-development-branch, receiving-code-review, requesting-code-review, subagent-driven-development, systematic-debugging, test-driven-development, using-git-worktrees, using-superpowers, verification-before-completion, writing-plans, writing-skills

</details>

### gstack

Komplettes Arbeitssystem von Garry Tan (Y-Combinator-Chef): Review, Tests, Schutz vor zerstörerischen Befehlen.

- **Für dich:** Erst sinnvoll, wenn du ernsthaft an einer App baust.
- **Braucht:** Eigenes Setup am Computer (`./setup`), Bun. Schickt für Zweitmeinungen Code an andere KI-Dienste.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/1-coding/gstack` · [Quelle](https://github.com/garrytan/gstack)

<details><summary>Alle Skills darin (73)</summary>

autoplan, benchmark, benchmark-models, browse, build-check, canary, captain, careful, ci-audit, codex, complexity-killer, context-restore, context-save, design-consultation, design-html, design-motion, design-shotgun, design-taste, deslop-shared-libs, devex-review, diagram, digital-twin, document-generate, document-release, eval-plan, freeze, gstack, gstack-openclaw-ceo-review, gstack-openclaw-office-hours, gstack-openclaw-retro, gstack-plan, gstack-review, gstack-ship, gstack-upgrade, guard, hackernews-frontpage, health, ios-clean, ios-design-review, ios-fix, ios-qa, ios-sync, land-and-deploy, landing-report, learn, make-pdf, merge-queue, modernize, office-hours, open-gstack-browser, pair-agent, plan-ceo-review, plan-design-review, plan-devex-review, plan-eng-review, plan-tune, port, retro, review, runaway-stopper, scrape, setup-browser-cookies, setup-deploy, setup-gbrain, skillify, spec, sync-gbrain, test-audit, ubicloud, unfreeze, write-skill

</details>

### Addy Osmani Skills

Arbeitsweisen erfahrener Entwickler: Code-Review, API-Design, Barrierefreiheit, CI.

- **Für dich:** Gutes Nachschlagewerk, wenn du Programmieren lernen willst.
- **Braucht:** Nichts.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/1-coding/addy-osmani-skills` · [Quelle](https://github.com/addyosmani/agent-skills)

<details><summary>Alle Skills darin (26)</summary>

accessibility-engineering, api-and-interface-design, browser-testing-with-devtools, ci-cd-and-automation, code-review-and-quality, code-simplification, constraint-driven-development, context-engineering, debugging-and-error-recovery, deprecation-and-migration, documentation-and-adrs, doubt-driven-development, frontend-ui-engineering, git-workflow-and-versioning, idea-refine, incremental-implementation, interview-me, observability-and-instrumentation, performance-optimization, planning-and-task-breakdown, security-and-hardening, shipping-and-launch, source-driven-development, spec-driven-development, test-driven-development, using-agent-skills

</details>

### Ponytail

Claude schreibt nur so viel Code wie nötig. JetBrains hat rund 15 % weniger Code gemessen, der Hersteller wirbt mit 54 %.

- **Für dich:** „ponytail" sagen oder einfach programmieren lassen. Aus mit „stop ponytail".
- **Braucht:** Nichts.
- **Status:** **Aktiv:** `ponytail`
- **Ordner:** `skills-bibliothek/1-coding/ponytail` · [Quelle](https://github.com/DietrichGebert/ponytail)

<details><summary>Alle Skills darin (7)</summary>

ponytail, ponytail-audit, ponytail-debt, ponytail-gain, ponytail-help, ponytail-review, ponytail-task-to-pr

</details>

### CLI-Anything

Steuert fertige Programme wie Blender, Audacity oder Calibre per Befehl.

- **Für dich:** Nur am eigenen Computer nützlich.
- **Braucht:** `pip install cli-anything-hub` und das jeweilige Programm.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/1-coding/cli-anything` · [Quelle](https://github.com/HKUDS/CLI-Anything)

<details><summary>Alle Skills darin (76)</summary>

cli-anything-adguardhome, cli-anything-anygen, cli-anything-audacity, cli-anything-blender, cli-anything-browser, cli-anything-calibre, cli-anything-ccswitch, cli-anything-chromadb, cli-anything-cloudanalyzer, cli-anything-cloudcompare, cli-anything-comfyui, cli-anything-dify-workflow, cli-anything-drawio, cli-anything-eez-studio, cli-anything-eth2-quickstart, cli-anything-exa, cli-anything-firefly-iii, cli-anything-freecad, cli-anything-gimp, cli-anything-godot, cli-anything-inkscape, cli-anything-intelwatch, cli-anything-iterm2, cli-anything-iterm2-ctl, cli-anything-joplin, cli-anything-jumpserver, cli-anything-kdenlive, cli-anything-krita, cli-anything-libreoffice, cli-anything-live2d, cli-anything-lldb, cli-anything-macrocli, cli-anything-mailchimp, cli-anything-mermaid, cli-anything-minimax, cli-anything-mubu, cli-anything-musescore, cli-anything-n8n, cli-anything-notebooklm, cli-anything-novita, cli-anything-nsight-graphics, cli-anything-nslogger, cli-anything-obs-studio, cli-anything-obsidian, cli-anything-ollama, cli-anything-openrefine, cli-anything-openscreen, cli-anything-pm2, cli-anything-qgis, cli-anything-quietshrink, cli-anything-rekordbox, cli-anything-renderdoc, cli-anything-rms, cli-anything-safari, cli-anything-sbox, cli-anything-seaclip, cli-anything-shotcut, cli-anything-siyuan, cli-anything-slay-the-spire-ii, cli-anything-threemf, cli-anything-tigris, cli-anything-unimol-tools, cli-anything-unrealinsights, cli-anything-videocaptioner, cli-anything-wavetone, cli-anything-web-yu-pri, cli-anything-wiremock, cli-anything-zoom, cli-anything-zotero, cli-hub-matrix-3d-cad, cli-hub-matrix-game-development, cli-hub-matrix-image-design, cli-hub-matrix-knowledge-research, cli-hub-matrix-video-creation, cli-hub-meta-skill

</details>

### Context7

Holt aktuelle Dokumentation zu Programmier-Bibliotheken, damit Claude nichts Veraltetes schreibt.

- **Für dich:** „Schau in den Docs nach, wie Expo Push-Nachrichten gehen."
- **Braucht:** Node.js. Kostenloser API-Key empfohlen.
- **Status:** **Aktiv:** `find-docs`
- **Ordner:** `skills-bibliothek/1-coding/context7` · [Quelle](https://github.com/upstash/context7)

<details><summary>Alle Skills darin (3)</summary>

context7-cli, context7-mcp, find-docs

</details>


## Design-Team: gegen den typischen KI-Look

### UI UX Pro Max

Große Sammlung an Design-Regeln, Farben und Schriften für Apps und Websites.

- **Für dich:** „Gestalte eine Landingpage für meine Nachhilfe."
- **Braucht:** Python. Eine ältere Version war bei dir schon aktiv und bleibt es, hier liegt die neueste.
- **Status:** **Aktiv** (war schon da)
- **Ordner:** `skills-bibliothek/2-design/ui-ux-pro-max` · [Quelle](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)

<details><summary>Alle Skills darin (7)</summary>

banner-design, brand, design, design-system, slides, ui-styling, ui-ux-pro-max

</details>

### Awesome DESIGN.md

Design-Systeme bekannter Marken als je eine Datei (Apple, Notion, Stripe, Spotify und viele mehr).

- **Für dich:** „Nimm design-md/notion als Vorlage für meine Seite." Stil als Inspiration ja, Logos oder Markennamen kopieren nein.
- **Braucht:** Nichts. Kein Skill, sondern Vorlagen.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/2-design/awesome-design-md` · [Quelle](https://github.com/VoltAgent/awesome-design-md)

### Taste

Art Direction für Websites: Layout, Bildsprache, Texte, Prüfung im Browser.

- **Für dich:** Alternative zu Impeccable, nicht beides gleichzeitig nutzen.
- **Braucht:** Node.js. Die mitgelieferten Fotos habe ich weggelassen (rund 65 MB).
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/2-design/taste` · [Quelle](https://github.com/Leonxlnx/taste-skill)

<details><summary>Alle Skills darin (17)</summary>

design-taste-frontend, taste-brand-mark, taste-copywriting, taste-data-picture, taste-illustrate, taste-image-direction, taste-mascot, taste-style-character, taste-style-index, taste-style-objects, taste-style-operations, taste-style-photographic, taste-style-print, taste-style-signal, taste-style-space, taste-style-type, taste-style-workspace

</details>

### Impeccable

Poliert und prüft bestehende Seiten.

- **Für dich:** „Prüf meine Seite mit impeccable."
- **Braucht:** Nichts. War bei dir schon aktiv.
- **Status:** **Aktiv** (war schon da)
- **Ordner:** `skills-bibliothek/2-design/impeccable` · [Quelle](https://github.com/pbakaus/impeccable)

### Hallmark

Blockiert generische KI-Designs bei neuen Seiten.

- **Für dich:** „Bau die Seite mit Hallmark."
- **Braucht:** Nichts.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/2-design/hallmark` · [Quelle](https://github.com/Nutlope/hallmark)

### Astryx

Metas offenes Design-System für React-Apps.

- **Für dich:** Nur für React-Webprojekte.
- **Braucht:** React 19 und die Astryx-Pakete. Noch Beta.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/2-design/astryx` · [Quelle](https://github.com/meta/astryx)


## Web-Team: liest und bedient Websites

### Firecrawl

Macht aus Websites sauberen Text.

- **Für dich:** Preise von Nachhilfe-Anbietern in deiner Stadt sammeln.
- **Braucht:** Läuft begrenzt ohne Key. Kostenloses Konto: 1.000 Credits im Monat.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/3-web/firecrawl` · [Quelle](https://github.com/firecrawl/firecrawl)

<details><summary>Alle Skills darin (5)</summary>

firecrawl-build, firecrawl-build-interact, firecrawl-build-onboarding, firecrawl-build-scrape, firecrawl-build-search

</details>

### Agent Reach

Liest X, Reddit, YouTube und viele chinesische Plattformen.

- **Für dich:** Für dich ist Last 30 Days die einfachere Wahl.
- **Braucht:** Installation am Computer, teils Login-Cookies. Nimm dafür nie deinen Hauptaccount. Anleitung auf Chinesisch.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/3-web/agent-reach` · [Quelle](https://github.com/Panniantong/Agent-Reach)

### Browser Use

KI klickt sich selbst durch Websites.

- **Für dich:** Wiederkehrende Klickarbeit automatisieren.
- **Braucht:** Python 3.11+ und ein bezahltes KI-Modell oder die Browser-Use-Cloud.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/3-web/browser-use` · [Quelle](https://github.com/browser-use/browser-use)

<details><summary>Alle Skills darin (6)</summary>

browser-use, cloud, open-source, qa, remote-browser, x402

</details>

### Chrome DevTools

Öffnet Chrome und sucht Fehler auf einer laufenden Seite.

- **Für dich:** „Warum lädt meine Seite so langsam?"
- **Braucht:** Chrome und Node.js. Google sammelt Nutzungsdaten, abschaltbar mit `--no-usage-statistics`.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/3-web/chrome-devtools` · [Quelle](https://github.com/ChromeDevTools/chrome-devtools-mcp)

<details><summary>Alle Skills darin (8)</summary>

a11y-debugging, chrome-devtools, chrome-devtools-cli, cookie-debugging, debug-optimize-lcp, inspect-in-devtools, memory-leak-debugging, troubleshooting

</details>

### Agent Browser

Browser von Vercel, den Claude per Befehl steuert.

- **Für dich:** Alternative zu Playwright, eins von beiden reicht.
- **Braucht:** Installation per npm.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/3-web/agent-browser` · [Quelle](https://github.com/vercel-labs/agent-browser)

<details><summary>Alle Skills darin (12)</summary>

agent-browser, agentcore, core, derive-client, dogfood, electron, modern-web-guidance, poppy, slack, vercel, vercel-sandbox, webmcp-gen

</details>

### Playwright MCP

Microsofts Browser-Steuerung als MCP-Server.

- **Für dich:** Ist ein Server und kein Skill, deshalb liegt hier nur die Anleitung.
- **Braucht:** `claude mcp add playwright npx @playwright/mcp@latest`
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/3-web/playwright-mcp` · [Quelle](https://github.com/microsoft/playwright-mcp)

### Playwright CLI (Zugabe)

Dasselbe als echter Skill. Microsoft empfiehlt diese Variante für Coding-Agenten.

- **Für dich:** „Öffne meine Seite, teste das Kontaktformular und mach Screenshots."
- **Braucht:** Node.js.
- **Status:** **Aktiv:** `playwright-cli`
- **Ordner:** `skills-bibliothek/3-web/playwright-cli` · [Quelle](https://github.com/microsoft/playwright-cli)


## Memory-Team: merkt sich Dinge und zeichnet sie auf

### Claude-Mem

Merkt sich, was du in früheren Sitzungen gemacht hast.

- **Für dich:** Lohnt sich nur am eigenen Computer.
- **Braucht:** `npx claude-mem install`. Nutzungsstatistik ist an, aus mit `npx claude-mem telemetry disable`.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/4-memory/claude-mem` · [Quelle](https://github.com/thedotmack/claude-mem)

<details><summary>Alle Skills darin (36)</summary>

2026, agent-cost-report, babysit, backup-setup, build, build-and-release, ccs-align, childhood, cloud-sync, codex-setup, design-is, do, gbrain, handoff, how-it-works, knowledge-agent, learn-codebase, make-plan, mem-search, mode-creator, oh-my-issues, owner-goals, pathfinder, release, repo-index-trace, request-progress, screenpipe, set-mode, smart-explore, standup, timeline-report, top-of-mind, version-bump, weekly-digests, what-the, wowerpoint

</details>

### Graphify

Macht aus Dateien und Code eine Wissenskarte, die du befragen kannst.

- **Für dich:** Lernmaterial oder größere Projekte erschließen.
- **Braucht:** `uv tool install graphifyy` (mit zwei y).
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/4-memory/graphify` · [Quelle](https://github.com/Graphify-Labs/graphify)

### Understand Anything

Erklärt fremden Code als interaktive Karte.

- **Für dich:** Wenn du ein fremdes Projekt verstehen willst.
- **Braucht:** Node.js. Verbraucht bei großen Projekten viele Tokens.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/4-memory/understand-anything` · [Quelle](https://github.com/KnowifyLab/Understand-Anything)

<details><summary>Alle Skills darin (10)</summary>

understand, understand-chat, understand-dashboard, understand-diff, understand-domain, understand-explain, understand-figma, understand-knowledge, understand-onboard, understand-publish

</details>

### Archify

Macht aus einer Idee ein klickbares Diagramm.

- **Für dich:** Abläufe interaktiv zeigen, zum Beispiel für ein Referat.
- **Braucht:** Node.js.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/4-memory/archify` · [Quelle](https://github.com/tt-a1i/archify)

### Obsidian Skills

Claude schreibt korrekte Obsidian-Notizen, Datenbanken und Canvas-Mindmaps.

- **Für dich:** Stark fürs Abi, falls du Obsidian nutzt.
- **Braucht:** Obsidian (kostenlos).
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/4-memory/obsidian-skills` · [Quelle](https://github.com/obsidianmd/obsidian-skills)

<details><summary>Alle Skills darin (7)</summary>

defuddle, json-canvas, knap, obsidian-bases, obsidian-cli, obsidian-headless, obsidian-markdown

</details>

### Diagram Design

Schöne, ruhige Diagramme: Ablauf, Zeitstrahl, Quadrant und mehr.

- **Für dich:** „Mach einen Zeitstrahl zur Weimarer Republik."
- **Braucht:** Nichts.
- **Status:** **Aktiv:** `diagram-design`
- **Ordner:** `skills-bibliothek/4-memory/diagram-design` · [Quelle](https://github.com/cathrynlavery/diagram-design)


## Studio-Team: Videos und Posts

### HyperFrames

Videos aus HTML bauen und schneiden, von HeyGen.

- **Für dich:** Kurze Werbeclips für Nachhilfe oder deine App.
- **Braucht:** Node.js und FFmpeg. Alternative zu Remotion.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/5-studio/hyperframes` · [Quelle](https://github.com/heygen-com/hyperframes)

<details><summary>Alle Skills darin (10)</summary>

agent-wrapped, figma, hyperframes, hyperframes-cli, hyperframes-registry, media-use, remotion-to-hyperframes, reverse-any-video, slideshow, style-sampling

</details>

### Remotion

Videos mit React-Code.

- **Für dich:** „Mach ein 15-Sekunden-Video mit animiertem Text."
- **Braucht:** War bei dir schon aktiv. Kostenlos für Einzelpersonen. Das Skill-Repo hat keine Lizenz, darum keine zweite Kopie.
- **Status:** **Aktiv** (war schon da)

### Opuscar

99 Filmstile, komplett im Code gemacht.

- **Für dich:** Kreative Kurzfilme.
- **Braucht:** Lädt beim ersten Start seine Stil-Bibliothek nach. Braucht viele Tokens. Anleitungen nur nicht kommerziell weitergeben, eigene Filme gehören dir.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/5-studio/opuscar` · [Quelle](https://github.com/lemomo-ai/lemo-opuscar)

### AutoClip

Schneidet lange Videos in kurze Clips.

- **Für dich:** Aus einer Erklärstunde fünf Reels machen, nur mit Einverständnis der Leute im Bild.
- **Braucht:** AutoClip-Programm, FFmpeg und API-Key oder lokales Modell. Anleitung auf Chinesisch.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/5-studio/autoclip` · [Quelle](https://github.com/zhouxiaoka/autoclip)

<details><summary>Alle Skills darin (3)</summary>

autoclip, product-board, template-cloner

</details>

### FFmpeg Skill

Schneidet Video und Ton lokal: kürzen, Hochformat, Untertitel, Lautstärke.

- **Für dich:** „Schneid die ersten 10 Sekunden weg und mach es zu 9:16."
- **Braucht:** FFmpeg und Python.
- **Status:** **Aktiv:** `ffmpeg-skill`
- **Ordner:** `skills-bibliothek/5-studio/ffmpeg-skill` · [Quelle](https://github.com/kajisho5/ffmpeg-skill)

### Postiz

Plant Posts auf über 28 Plattformen.

- **Für dich:** Eine Woche Posts auf einmal planen.
- **Braucht:** Postiz-Konto oder eigener Server, plus API-Key. Der Skill liegt im Schwester-Repo `postiz-agent`.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/5-studio/postiz` · [Quelle](https://github.com/gitroomhq/postiz-agent)


## Growth-Team: Kunden, Texte, Sichtbarkeit

### Last 30 Days

Fasst zusammen, was Leute im letzten Monat zu einem Thema gesagt haben.

- **Für dich:** `/last30days Nachhilfe Mathe Abitur`
- **Braucht:** Python 3.12+. Reddit, Hacker News und GitHub gehen ohne Key, X und TikTok brauchen Extras.
- **Status:** **Aktiv:** `last30days`
- **Ordner:** `skills-bibliothek/6-growth/last30days` · [Quelle](https://github.com/mvanhorn/last30days-skill)

### Marketing Skills

Marketing-Paket: Angebot, Preise, Texte, Social Media, Empfehlungen und mehr.

- **Für dich:** „Welchen Stundenpreis soll ich für Mathe-Nachhilfe Oberstufe nehmen?" oder „Bau mir ein Empfehlungsprogramm für Putzkunden."
- **Braucht:** Nichts. Sieben davon sind aktiv.
- **Status:** **Aktiv:** `aso`, `copywriting`, `customer-research`, `offers`, `pricing`, `referrals`, `social`
- **Ordner:** `skills-bibliothek/6-growth/marketing-skills` · [Quelle](https://github.com/coreyhaines31/marketingskills)

<details><summary>Alle Skills darin (53)</summary>

ab-testing, ad-creative, ads, ai-seo, analytics, aso, attribution, churn-prevention, co-marketing, cold-email, community-marketing, competitor-profiling, competitors, content-strategy, conversion-tracking, copy-editing, copywriting, cro, customer-research, directory-submissions, emails, events, free-tools, image, influencer-marketing, launch, lead-magnets, link-building, marketing-council, marketing-ideas, marketing-loops, marketing-plan, marketing-psychology, offers, onboarding, paywalls, popups, pricing, product-marketing, programmatic-seo, prospecting, public-relations, referrals, reverse-engineer-marketing, revops, sales-enablement, schema, seo-audit, signup, site-architecture, sms, social, video

</details>

### Humanizer

Entfernt typische KI-Muster aus Texten.

- **Für dich:** „Humanize diese Nachricht an Eltern." Für Englisch gebaut, bei Deutsch gegenlesen.
- **Braucht:** Nichts.
- **Status:** **Aktiv:** `humanizer`
- **Ordner:** `skills-bibliothek/6-growth/humanizer` · [Quelle](https://github.com/blader/humanizer)

### Claude SEO

Kompletter SEO-Check einer Website.

- **Für dich:** „Prüf mein Google-Unternehmensprofil mit seo-local."
- **Braucht:** Basis kostenlos, einige Zusatzdaten brauchen bezahlte APIs.
- **Status:** **Aktiv:** `seo-local`
- **Ordner:** `skills-bibliothek/6-growth/claude-seo` · [Quelle](https://github.com/AgriciDaniel/claude-seo)

<details><summary>Alle Skills darin (38)</summary>

seo, seo-agentic, seo-audit, seo-backlinks, seo-bing, seo-cluster, seo-competitor-pages, seo-content, seo-content-brief, seo-dataforseo, seo-drift, seo-ecommerce, seo-firecrawl, seo-flow, seo-geo, seo-google, seo-hreflang, seo-image-gen, seo-images, seo-local, seo-maps, seo-matomo, seo-page, seo-plan, seo-posthog, seo-programmatic, seo-publish, seo-schema, seo-shopify, seo-sitemap, seo-sxo, seo-technical, seo-unlighthouse

</details>

### GEO-SEO

Sorgt dafür, dass ChatGPT und Co. deine Seite zitieren.

- **Für dich:** Erst relevant, wenn du eine Website hast.
- **Braucht:** Python.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/6-growth/geo-seo` · [Quelle](https://github.com/zubair-trabzada/geo-seo-claude)

<details><summary>Alle Skills darin (16)</summary>

geo, geo-audit, geo-brand-mentions, geo-citability, geo-compare, geo-content, geo-crawlers, geo-llmstxt, geo-platform-optimizer, geo-proposal, geo-prospect, geo-report, geo-report-pdf, geo-schema, geo-technical, geo-update

</details>

### Claude Ads

Prüft Werbekonten auf 12 Plattformen.

- **Für dich:** Erst relevant, wenn du Geld für Anzeigen ausgibst.
- **Braucht:** Export aus deinem Werbekonto. Ändert ohne Freigabe nichts.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/6-growth/claude-ads` · [Quelle](https://github.com/AgriciDaniel/claude-ads)

<details><summary>Alle Skills darin (34)</summary>

ads, ads-amazon, ads-apple, ads-attribution, ads-audit, ads-budget, ads-competitor, ads-create, ads-creative, ads-dna, ads-generate, ads-google, ads-landing, ads-launch, ads-linkedin, ads-math, ads-meta, ads-microsoft, ads-monitor, ads-optimize, ads-photoshoot, ads-pinterest, ads-plan, ads-reddit, ads-report, ads-research, ads-server-side-tracking, ads-setup, ads-snapchat, ads-test, ads-tiktok, ads-validate, ads-x, ads-youtube

</details>


## Office-Team: Alltagsarbeit

### Anthropic Skills

Offizielle Skills für Word, Excel, PDF, PowerPoint und mehr.

- **Für dich:** „Mach mir eine Rechnungsvorlage in Word."
- **Braucht:** Die wichtigsten sind in Claude schon eingebaut.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/7-office/anthropic-skills` · [Quelle](https://github.com/anthropics/skills)

<details><summary>Alle Skills darin (18)</summary>

academy-guide, algorithmic-art, brand-guidelines, canvas-design, claude-api, discernment-nudge, docx, frontend-design, internal-comms, mcp-builder, pdf, pptx, skill-creator, slack-gif-creator, theme-factory, web-artifacts-builder, webapp-testing, xlsx

</details>

### Knowledge Work

Plugins für Vertrieb, Finanzen, Recht, Support, Kleinunternehmen.

- **Für dich:** Interessant für dich: `small-business` (Cashflow, Monatsabschluss, Verträge). Ersetzt keine Steuerberatung und kennt oft nur US-Recht.
- **Braucht:** Teilweise verbundene Dienste. Sales und PDF-Viewer laufen bei dir schon.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/7-office/knowledge-work` · [Quelle](https://github.com/anthropics/knowledge-work-plugins)

<details><summary>Alle Skills darin (256)</summary>

accessibility-review, account-context, account-plan, account-research, account-tiering, ad-manager, analyze, ap-processor, architecture, audit-support, brand-review, brand-style, brand-voice-enforcement, brief, build-agent, build-connector, build-dashboard, build-zoom-bot, build-zoom-contact-center-app, build-zoom-meeting-app, build-zoom-meeting-sdk-app, build-zoom-phone-integration, build-zoom-rest-api-app, build-zoom-team-chat-app, build-zoom-video-sdk-app, build-zoom-virtual-agent, business-pulse, call-list, call-prep, call-summary, campaign-plan, canva-creator, capacity-plan, cash-flow-snapshot, change-request, choose-zoom-approach, close-management, close-month, close-plan, code-review, comp-analysis, competitive-brief, competitive-intelligence, compliance-check, compliance-tracking, compose-outreach, contact-actions, contact-center/android, contact-center/ios, contact-center/web, contact-research, content-creation, content-strategy, contract-review, cowork-plugin-customizer, create-an-asset, create-cowork-plugin, create-viz, crm-autopilot, crm-hygiene-check, customer-escalation, customer-health, customer-research, customer-voice, daily-briefing, data-context-extractor, data-visualization, deal-advance-gap, deal-review, deal-signals, deal-slip-scenario, debug, debug-zoom, debug-zoom-integration, deploy-checklist, design-critique, design-handoff, design-mcp-workflow, design-system, digest, discover-brand, documentation, draft-content, draft-offer, draft-outreach, draft-response, email-sequence, end-of-day, enrich-lead, expansion-whitespace, explore-data, financial-statements, forecast, grant-rfp-writer, grow-pipeline, growth-pulse, guideline-generation, handle-objection, hiring-screener, inbox-manager, inbox-sweep, incident-response, instrument-data-to-allotrope, interview-prep, inventory-planner, invoice-chase, job-post-builder, journal-entry, journal-entry-prep, kb-article, knowledge-synthesis, lead-finder, lead-triage, legal-response, legal-risk-assessment, log-activity, manager-report, marketing-monday, meeting-briefing, meeting-sdk/linux, memory-management, metrics-review, monday-brief, month-end-prep, nextflow-development, onboarding, org-planning, outreach-composer, pay-the-bills, payroll-prep, people-report, performance-report, performance-review, pipeline-review, plan-payroll, plan-zoom-integration, plan-zoom-product, policy-lookup, probe-sdk, process-doc, process-optimization, product-brainstorming, proposal-builder, prospect, reactivate, reconciliation, recruiting-pipeline, renewal-radar, rep-context, report-builder, report-pack, research-synthesis, restock, review-contract, review-reputation, risk-assessment, rivet-sdk, roadmap-update, roi-attribution, route-lead, runbook, schedule-meeting, scientific-problem-selection, scribe, scvi-tools, search, search-strategy, seo-ai-visibility, seo-audit, sequence-load, setup, setup-zoom-mcp, setup-zoom-oauth, setup-zoom-webhooks, setup-zoom-websockets, signature-request, single-cell-rna-qc, slack-messaging, slack-search, smb-onboard, smb-router, social-content-engine, source-management, sox-testing, speed-to-lead, sprint-planning, sql-queries, stakeholder-map, stakeholder-update, standup, start, statistical-analysis, status-report, synthesize-research, system-design, task-management, tax-prep, tax-season-organizer, team-pipeline, tech-debt, testing-strategy, ticket-deflector, ticket-triage, triage-nda, ui-toolkit/web, update, update-opportunity, user-research, ux-copy, validate-data, variance-analysis, vendor-check, vendor-review, video-sdk/linux, video-sdk/web, video-sdk/windows, view-pdf, virtual-agent/android, virtual-agent/ios, virtual-agent/web, watchlist, weekly-prep-brief, weekly-wrap, win-loss-review, write-query, write-spec, zoom-apps-sdk, zoom-cobrowse-sdk, zoom-general, zoom-mcp, zoom-mcp/whiteboard, zoom-meeting-sdk-android, zoom-meeting-sdk-electron, zoom-meeting-sdk-ios, zoom-meeting-sdk-macos, zoom-meeting-sdk-react-native, zoom-meeting-sdk-unreal, zoom-meeting-sdk-web, zoom-meeting-sdk-web-client-view, zoom-meeting-sdk-web-component-view, zoom-meeting-sdk-windows, zoom-oauth, zoom-rtms, zoom-video-sdk-android, zoom-video-sdk-flutter, zoom-video-sdk-ios, zoom-video-sdk-macos, zoom-video-sdk-react-native, zoom-video-sdk-unity

</details>

### Composio

Verbindet Claude mit über 1.000 Apps.

- **Für dich:** Nur wenn ein normaler Claude-Connector fehlt.
- **Braucht:** Konto und Login. Du gibst einem Drittanbieter Zugriff auf deine Apps.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/7-office/composio` · [Quelle](https://github.com/ComposioHQ/composio)

### n8n MCP

Claude baut Automatisierungen in n8n.

- **Für dich:** Neue Anfrage kommt rein, Kalender und Antwort laufen automatisch.
- **Braucht:** Eine n8n-Instanz und den MCP-Server `n8n-mcp`.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/7-office/n8n-mcp` · [Quelle](https://github.com/czlonkowski/n8n-mcp)

<details><summary>Alle Skills darin (15)</summary>

n8n-agents, n8n-binary-and-data, n8n-code-javascript, n8n-code-python, n8n-code-tool, n8n-error-handling, n8n-expression-syntax, n8n-mcp-tools-expert, n8n-multi-instance, n8n-node-configuration, n8n-self-hosting, n8n-subworkflows, n8n-validation-expert, n8n-workflow-patterns, using-n8n-mcp-skills

</details>

### Twenty

Offenes CRM, also Kundenverwaltung.

- **Für dich:** Für unter 30 Kunden reicht eine Tabelle.
- **Braucht:** Twenty-Konto oder eigener Server.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/7-office/twenty` · [Quelle](https://github.com/twentyhq/twenty)

<details><summary>Alle Skills darin (6)</summary>

create-app, develop-app, manage-app, publish-app, twenty-record-presentation, use-twenty-mcp

</details>

### Caveman

Extrem kurze Antworten, spart Tokens.

- **Für dich:** `/caveman` an, „normal mode" aus.
- **Braucht:** Nichts. Das separate Caveman-Programm (nicht installiert) sendet Nutzungsdaten.
- **Status:** **Aktiv:** `caveman`
- **Ordner:** `skills-bibliothek/7-office/caveman` · [Quelle](https://github.com/JuliusBrussee/caveman)

<details><summary>Alle Skills darin (22)</summary>

cavecrew, caveman, caveman-commit, caveman-compress, caveman-discover, caveman-evidence-review, caveman-explore, caveman-help, caveman-learn, caveman-manage, caveman-optimize, caveman-review, caveman-setup, caveman-stats, investigate-first, lean-build, megacave, migration, safe-refactor, surgical-patch, ultracave, verify-and-stop

</details>


## Expert-Team: prüft, bevor etwas live geht

### Security Audit

Cloudflares Sicherheitsprüfung für Code.

- **Für dich:** „Mach ein Security-Audit meiner App" vor jedem Release.
- **Braucht:** Node.js 18+. Braucht viele Tokens.
- **Status:** **Aktiv:** `security-audit`
- **Ordner:** `skills-bibliothek/8-expert/security-audit` · [Quelle](https://github.com/cloudflare/security-audit-skill)

### BugHunter

Skills für Bug-Bounty, also bezahlte Suche nach Sicherheitslücken.

- **Für dich:** Nur auf eigenen Systemen oder in offiziellen Programmen (HackerOne, Bugcrowd, Intigriti).
- **Braucht:** **Achtung:** Fremde Systeme ohne Erlaubnis zu testen ist in Deutschland strafbar (§ 202a ff. StGB).
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/8-expert/bughunter` · [Quelle](https://github.com/elementalsouls/Claude-BugHunter)

<details><summary>Alle Skills darin (88)</summary>

apk-redteam-pipeline, bb-local-toolkit, bb-methodology, bug-bounty, bugcrowd-reporting, cloud-iam-deep, enterprise-vpn-attack, evidence-hygiene, exploit-completion, exploit-research, grill-me, hunt-api-misconfig, hunt-aspnet, hunt-ato, hunt-auth-bypass, hunt-brute-force, hunt-business-logic, hunt-cache-poison, hunt-captcha-bypass, hunt-cicd, hunt-clickjacking, hunt-cloud-misconfig, hunt-cors, hunt-crypto, hunt-csrf, hunt-deserialization, hunt-dispatch, hunt-dom, hunt-exceptional-conditions, hunt-file-upload, hunt-fintech-graphql, hunt-forgot-password, hunt-graphql, hunt-grpc, hunt-host-header, hunt-html-injection, hunt-http-smuggling, hunt-idor, hunt-jwt-crypto, hunt-k8s, hunt-laravel, hunt-ldap, hunt-lfi, hunt-llm-ai, hunt-mfa-bypass, hunt-misc, hunt-nextjs, hunt-nodejs, hunt-nosqli, hunt-ntlm-info, hunt-oauth, hunt-open-redirect, hunt-race-condition, hunt-rag-vector, hunt-rce, hunt-saml, hunt-session, hunt-shadow-api, hunt-sharepoint, hunt-source-leak, hunt-spa-api, hunt-springboot, hunt-sqli, hunt-ssrf, hunt-ssti, hunt-subdomain, hunt-tls-network, hunt-websocket, hunt-xss, hunt-xxe, ios-redteam-pipeline, m365-entra-attack, meme-coin-audit, mid-engagement-ir-detection, offensive-osint, okta-attack, osint-methodology, recon-scope-triage, redteam-mindset, redteam-report-template, regression-hunting, report-writing, security-arsenal, supply-chain-attack-recon, triage-validation, vmware-vcenter-attack, web2-recon, web3-audit

</details>

### Plannotator

Du markierst Claudes Plan im Browser, bevor gebaut wird.

- **Für dich:** Nur am eigenen Computer.
- **Braucht:** Plugin: `/plugin marketplace add backnotprop/plannotator`
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/8-expert/plannotator` · [Quelle](https://github.com/backnotprop/plannotator)

<details><summary>Alle Skills darin (13)</summary>

diagram, plannotator, plannotator-annotate, plannotator-compound, plannotator-inbox, plannotator-last, plannotator-review, plannotator-setup-goal, plannotator-visual-explainer

</details>

### LLM Council

Mehrere KIs beraten und geben eine gemeinsame Antwort.

- **Für dich:** „Council this: Soll ich nach dem Abi studieren oder erst ein Jahr arbeiten?"
- **Braucht:** Bei dir läuft schon ein Plugin nach dieser Idee. Karpathys Original ist eine Web-App ohne Lizenz und braucht einen OpenRouter-Key, deshalb nur verlinkt: https://github.com/karpathy/llm-council
- **Status:** **Aktiv** (war schon da)

### The Agency

Sammlung fertiger KI-Rollen, von Frontend bis Vertrieb.

- **Für dich:** „Nutze die Rolle aus the-agency/marketing für meinen Instagram-Plan."
- **Braucht:** Nichts. Rollen, keine Skills.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/8-expert/the-agency` · [Quelle](https://github.com/msitarzewski/agency-agents)

### 100+ Subagents

Sammlung spezialisierter Helfer für Claude Code.

- **Für dich:** Einzelne Datei nach `.claude/agents/` kopieren.
- **Braucht:** Nichts. Agenten, keine Skills.
- **Status:** In der Bibliothek, nicht aktiv
- **Ordner:** `skills-bibliothek/8-expert/100-subagents` · [Quelle](https://github.com/VoltAgent/awesome-claude-code-subagents)


## Extra: von dir zusätzlich gewünscht

### Everything Claude Code (Affaan Mustafa)

Riesiges Komplettpaket: Skills, Agenten, Befehle, Regeln und Hooks. Heißt inzwischen „ECC".

- **Für dich:** Such dir einzelne Skills raus, statt alles zu laden. Aktiv ist `market-research`.
- **Braucht:** Komplett nur als Plugin am Computer: `/plugin marketplace add affaan-m/ECC`, dann `/plugin install ecc@ecc`. Die Hooks laufen dann automatisch mit, ich habe sie hier nicht eingeschaltet.
- **Status:** **Aktiv:** `market-research`
- **Ordner:** `skills-bibliothek/9-extra/everything-claude-code` · [Quelle](https://github.com/affaan-m/ECC)

<details><summary>Alle Skills darin (329)</summary>

accessibility, agent-architecture-audit, agent-eval, agent-harness-construction, agent-introspection-debugging, agent-payment-x402, agent-runtime-gateway-smoke-test, agent-security-hardening, agent-self-evaluation, agent-sort, agentic-engineering, agentic-os, ai-first-engineering, ai-regression-testing, android-clean-architecture, angular-developer, api-connector-builder, api-design, architecture-decision-records, article-writing, automation-audit-ops, autonomous-agent-harness, autonomous-loops, backend-patterns, benchmark, benchmark-methodology, benchmark-optimization-loop, bengali-nlp, blender-motion-state-inspection, blueprint, brand-discovery, brand-voice, brownfield-retrospective, browser-qa, bun-runtime, canary-watch, carrier-relationship-management, change-impact, cisco-ios-patterns, ck, click-path-audit, clickhouse-io, code-tour, codebase-onboarding, codehealth-mcp, coding-standards, competitive-platform-analysis, competitive-report-structure, compose-multiplatform-patterns, config-gc, config-health, configure-ecc, connections-optimizer, content-engine, content-hash-cache-pattern, context-and-decisions, context-budget, continuous-agent-loop, continuous-learning, continuous-learning-v2, contract-first, conventional-commit-review, cost-aware-llm-pipeline, cost-tracking, council, council-multi-model, counterparty-channel-discipline, cpp-coding-standards, cpp-testing, crosspost, csharp-testing, customer-billing-ops, customs-trade-compliance, dart-flutter-patterns, dashboard-builder, data-scraper-agent, data-throughput-accelerator, database-migrations, deep-research, deepseek-harness-setup, defi-amm-security, delivery-gate, deployment-patterns, design-system, dev-team, devfleet, django-celery, django-patterns, django-security, django-tdd, django-verification, dmux-workflows, docker-patterns, docs-governance, documentation-lookup, dotnet-patterns, dynamic-workflow-mode, e2e-testing, ecc-contribution-review, ecc-guide, ecc-recipes, ecc-tools-cost-audit, email-ops, energy-procurement, enterprise-agent-ops, error-handling, esign-field-placement, eval-harness, evm-token-decimals, exa-search, fal-ai-media, fastapi-patterns, finance-billing-ops, flox-environments, flutter-dart-code-review, foundation-models-on-device, frontend-a11y, frontend-design-direction, frontend-patterns, frontend-slides, fsharp-testing, gan-style-harness, gateguard, generating-python-installer, git-workflow, github-ops, godot-patterns, godot-testing, golang-patterns, golang-testing, google-workspace-ops, growth-log, healthcare-cdss-patterns, healthcare-emr-patterns, healthcare-eval-harness, healthcare-phi-compliance, hermes-imports, hexagonal-architecture, hipaa-compliance, homelab-network-readiness, homelab-network-setup, homelab-pihole-dns, homelab-vlan-segmentation, homelab-wireguard-vpn, hookify-rules, i18n-sync, inherit-legacy-style, intent-driven-development, inventory-demand-planning, investor-materials, investor-outreach, ios-icon-gen, issue-review, iterative-retrieval, ito-baskets, ito-compute, ito-inference, ito-training, java-coding-standards, jira-integration, jpa-patterns, knowledge-ops, kotlin-coroutines-flows, kotlin-exposed-patterns, kotlin-ktor-patterns, kotlin-patterns, kotlin-testing, kubernetes-patterns, laravel-patterns, laravel-plugin-discovery, laravel-security, laravel-tdd, laravel-verification, latency-critical-systems, lead-intelligence, leanrea, liquid-glass-design, living-docs-governance, llm-trading-agent-security, logistics-exception-management, loop-design-check, mailtrap-email-integration, make-interfaces-feel-better, manim-video, market-research, marketing-campaign, master-agreement-generator, mcp-dependency-review, mcp-server-patterns, messages-ops, metric-reconciliation, ml-adoption-playbook, mle-workflow, module-governance, module-regression, motion-advanced, motion-foundations, motion-patterns, mybatis-patterns, mysql-patterns, nanoclaw-repl, nasiko-control-plane, nestjs-patterns, netmiko-ssh-automation, network-bgp-diagnostics, network-config-validation, network-interface-health, nextjs-turbopack, nodejs-keccak256, nutrient-document-processing, nuxt4-patterns, openclaw-persona-forge, opensource-pipeline, operator-approval-loop, orch-add-feature, orch-build-mvp, orch-change-feature, orch-fix-defect, orch-pipeline, orch-refine-code, osint-investigation, parallel-execution-optimizer, perl-patterns, perl-security, perl-testing, plan-canvas, plan-orchestrate, plankton-code-quality, platform-factory, postgres-patterns, prediction-market-oracle-research, prediction-market-risk-review, prisma-patterns, product-capability, product-lens, production-audit, production-scheduling, project-flow-ops, prompt-caching-strategy, prompt-optimizer, python-patterns, python-testing, pytorch-patterns, quality-nonconformance, quarkus-patterns, quarkus-security, quarkus-tdd, quarkus-verification, rails-patterns, rails-security, ralphinho-rfc-pipeline, react-native-patterns, react-patterns, react-performance, react-testing, recsys-pipeline-architect, recursive-decision-ledger, redis-patterns, regex-vs-llm-structured-text, remotion-video-creation, repo-scan, research-ops, returns-reverse-logistics, roundhouse-x402, rules-distill, rust-patterns, rust-testing, safety-guard, santa-method, scientific-db-openalex-database, scientific-db-pubmed-database, scientific-db-uspto-database, scientific-pkg-gget, scientific-thinking-literature-review, scientific-thinking-scholar-evaluation, search-first, security-bounty-hunter, security-review, security-scan, seo, short-video-distribution, skill-comply, skill-host-compat, skill-scout, skill-stocktake, social-graph-ranker, social-publisher, springboot-patterns, springboot-security, springboot-tdd, springboot-verification, story-lifecycle, strategic-compact, swift-actor-persistence, swift-concurrency-6-2, swift-protocol-di-testing, swiftui-patterns, taste, taste-application, taste-distillation, tasteforge-video, tdd-workflow, team-agent-orchestration, team-builder, terminal-opener, terminal-ops, terraform-patterns, test-collaboration, tinystruct-patterns, token-budget-advisor, token-card, typescript-patterns, ui-canvas, ui-demo, ui-to-vue, uncloud, unified-memory, unified-notifications-ops, verification-loop, video-editing, videodb, visa-doc-translate, vite-patterns, vue-patterns, web-perimeter-owasp-2025-audit, windows-desktop-e2e, workspace-surface-audit, x-api, yoruba-localization-testing

</details>
