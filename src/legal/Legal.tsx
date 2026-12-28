import type { ReactNode } from 'react'
import { Icon } from '../ui/Icon'
import './legal.css'

type Page = 'impressum' | 'datenschutz'

/** Markiert jede Stelle, die der Verein vor dem Start ausfüllen oder bestätigen muss. */
function Open({ children }: { children: ReactNode }) {
  return <mark>PLATZHALTER: {children}</mark>
}

export function Legal({ page }: { page: Page }) {
  return (
    <main className="wrap legal">
      <header>
        <a className="link" href="/">Zurück zu den Aufgaben</a>
        <img src="/logo.png" alt="Verein der Zukunft" width="56" height="56" />
      </header>
      <article>{page === 'impressum' ? <Impressum /> : <Datenschutz />}</article>
      <nav aria-label="Rechtliches">
        <a href="/leitung">Leitung</a>
        {page === 'impressum' ? <a href="/datenschutz">Datenschutz</a> : <a href="/impressum">Impressum</a>}
      </nav>
    </main>
  )
}

function Draft() {
  return (
    <p className="note need">
      <Icon name="alert" />
      <span>Entwurf. Der Verein muss diesen Text prüfen lassen und die markierten Platzhalter ausfüllen, bevor die Seite startet.</span>
    </p>
  )
}

function Club() {
  return (
    <address>
      Verein der Zukunft e.V.<br />
      Am Moosfeld 3<br />
      81829 München
    </address>
  )
}

function Impressum() {
  return (
    <>
      <h1>Impressum</h1>
      <Draft />
      <h2>Angaben nach § 5 DDG</h2>
      <Club />
      <p><Open>Verein bestätigt Name und Anschrift</Open></p>

      <h2>Vertreten durch</h2>
      <p><Open>Vorname und Nachname des Vorstands</Open></p>

      <h2>Kontakt</h2>
      <p>E-Mail: <a href="mailto:info@vereinderzukunft.de">info@vereinderzukunft.de</a></p>
      <p>Telefon: <Open>Telefonnummer des Vereins</Open></p>

      <h2>Vereinsregister</h2>
      <p>Amtsgericht München, VR206505</p>
      <p><Open>Verein bestätigt die Registernummer</Open></p>

      <h2>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2>
      <p><Open>Vorname und Nachname, Anschrift</Open></p>
    </>
  )
}

function Datenschutz() {
  return (
    <>
      <h1>Datenschutz</h1>
      <Draft />

      <h2>Wer ist verantwortlich?</h2>
      <Club />
      <p>E-Mail: <a href="mailto:info@vereinderzukunft.de">info@vereinderzukunft.de</a></p>
      <p><Open>Vertretungsberechtigte Person und, falls vorhanden, Datenschutzbeauftragte</Open></p>

      <h2>Was speichern wir, wenn du mithilfst?</h2>
      <ul>
        <li>den Namen, den du eingibst, vom Nachnamen nur den ersten Buchstaben, zum Beispiel „Amina K.“</li>
        <li>eine zufällige Kennung für dein Gerät, damit nur du deine Einträge austragen kannst</li>
        <li>deine Aufgaben mit Datum und den Zeitpunkt, zu dem du dich eingetragen hast</li>
        <li>deine Einwilligung und den Zeitpunkt der letzten Änderung</li>
      </ul>
      <p>Telefonnummer, Adresse und E-Mail-Adresse fragen wir bei Helfern nicht ab. Trägt dich die Leitung ein, speichern wir deinen Namen und die Aufgabe.</p>

      <h2>Wer sieht deinen Namen?</h2>
      <p>Die Seite ist öffentlich: <strong>Jeder, der ihre Adresse kennt, kann deinen Namen im Plan lesen.</strong> In Suchmaschinen erscheint sie nicht. Die Leitung kann den Tagesplan mit Namen in WhatsApp-Gruppen weitergeben. Schickst du selbst die offenen Plätze per WhatsApp weiter, stehen darin keine Namen.</p>

      <h2>Feedback</h2>
      <p>Zettel an der Pinnwand speichern wir ohne Namen, nur mit Text und Uhrzeit. Gegen Massen-Beiträge merken wir uns eine zweite zufällige Kennung und den Zeitpunkt deines letzten Zettels. Sie ist mit deinem Namen nicht verbunden, und die Leitung kann sie nicht lesen. Schreib auf den Zettel keine Namen, denn alle auf der Seite können ihn lesen.</p>

      <h2>Warum dürfen wir das?</h2>
      <p>Du willigst ein, wenn du deinen Namen eingibst und auf „Zu den Aufgaben“ tippst. Rechtsgrundlage ist Art. 6 Abs. 1 Buchstabe a DSGVO. Wer in einer Moschee mithilft, verrät damit oft seine Religion. Solche Daten schützt Art. 9 DSGVO besonders, deshalb stützen wir uns auch auf deine ausdrückliche Einwilligung nach Art. 9 Abs. 2 Buchstabe a DSGVO.</p>
      <p>Die Gerätekennung und die Verbindungsdaten brauchen wir, damit die Seite sicher läuft. Rechtsgrundlage dafür ist Art. 6 Abs. 1 Buchstabe f DSGVO.</p>
      <p>Du musst nicht mitmachen. Ohne Einwilligung kannst du dich hier nicht eintragen. Sprich dann mit der Leitung vor Ort.</p>

      <h2>Wie widerrufst du?</h2>
      <p>Schreib uns an <a href="mailto:info@vereinderzukunft.de">info@vereinderzukunft.de</a> oder sprich die Leitung an. Wir löschen dann deinen Namen und deine Einträge. Was wir bis dahin gespeichert haben, bleibt rechtmäßig.</p>

      <h2>Wo liegen die Daten?</h2>
      <p>Wir nutzen Firebase von Google. Anbieter ist Google Ireland Limited, Gordon House, Barrow Street, Dublin 4, Irland. Google verarbeitet die Daten in unserem Auftrag.</p>
      <ul>
        <li>Namen und Einträge liegen in der Datenbank Firestore in Frankfurt am Main (Region europe-west3).</li>
        <li>Die Gerätekennungen und das Konto der Leitung verwaltet Firebase Authentication. Google kann diese Daten in den USA verarbeiten.</li>
        <li>Die Seite selbst liefert Firebase Hosting aus. Dabei verarbeitet Google deine IP-Adresse, die Uhrzeit und Angaben zu deinem Browser.</li>
      </ul>
      <p>Für Übertragungen in die USA nutzt Google das EU-US Data Privacy Framework und Standardvertragsklauseln der EU.</p>
      <p><Open>Verein bestätigt die Region in Firebase und den Vertrag zur Auftragsverarbeitung mit Google</Open></p>

      <h2>Was speichert dein Gerät?</h2>
      <p>Dein Browser merkt sich in localStorage und IndexedDB deine Anmeldung und den Plan für Zeiten ohne Internet. Ein Service Worker speichert die Seite, damit sie ohne Netz startet. Die Seite braucht das, um zu funktionieren (§ 25 Abs. 2 Nr. 2 TDDDG). Du kannst alles in den Einstellungen deines Browsers löschen. Danach gibst du deinen Namen neu ein und kannst alte Einträge nicht mehr selbst austragen.</p>
      <p>Wir setzen keine Werbung, keine Statistik und keine Tracker ein. Die Schriften liegen auf unserer eigenen Seite.</p>

      <h2>Wann löschen wir?</h2>
      <p>Die Leitung löscht alle Helfernamen nach dem Ramadan von Hand. Lädt sie vorher eine Sicherung oder Liste herunter, löscht sie auch diese Datei, sobald der Verein sie nicht mehr braucht.</p>
      <p><Open>Frist, zum Beispiel „spätestens 4 Wochen nach dem Fest“</Open></p>

      <h2>Zugang der Leitung</h2>
      <p>Die Leitung meldet sich mit einem gemeinsamen Passwort an. Google speichert es verschlüsselt, wir können es nicht lesen. Rechtsgrundlage ist Art. 6 Abs. 1 Buchstabe f DSGVO: Wir müssen den Plan vor fremdem Zugriff schützen.</p>

      <h2>Deine Rechte</h2>
      <p>Du kannst Auskunft über deine Daten verlangen, sie berichtigen oder löschen lassen, die Verarbeitung einschränken lassen, deine Daten in einem gängigen Format bekommen und der Verarbeitung widersprechen. Eine E-Mail an uns reicht.</p>
      <p>Du kannst dich auch beschweren beim Bayerischen Landesamt für Datenschutzaufsicht (BayLDA), Promenade 18, 91522 Ansbach, <a href="https://www.lda.bayern.de" target="_blank" rel="noopener noreferrer">lda.bayern.de</a>.</p>

      <h2>Stand</h2>
      <p><Open>Datum der Freigabe durch den Verein</Open></p>
    </>
  )
}
