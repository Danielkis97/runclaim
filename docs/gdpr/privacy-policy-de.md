# Datenschutzerklärung — RunClaim (PACELINE)

**Stand:** 2026-05-25
**Status:** ⚠️ Vorlage — vor Produktiv-Einsatz juristisch prüfen lassen
(e-recht24, iubenda, Datenschutz-Generator, oder Anwalt für DSGVO).

Diese Datenschutzerklärung informiert dich gemäß Art. 13/14 DSGVO darüber,
welche personenbezogenen Daten wir verarbeiten, wenn du die RunClaim-App
nutzt, und welche Rechte dir zustehen.

---

## 1. Verantwortlicher

**Verantwortlicher i. S. d. Art. 4 Nr. 7 DSGVO:**

```
<Vorname Nachname / Firma>
<Straße Hausnummer>
<PLZ Ort>
<Land>
E-Mail: <kontakt@example.com>
```

> *Vor Launch ausfüllen. Bei juristischer Person zusätzlich USt-IdNr.,
> Handelsregister und Geschäftsführung. Bei Privatperson reichen Name und
> Anschrift; eine Anonyme-E-Mail-Adresse genügt nicht.*

## 2. Zwecke der Verarbeitung

Wir verarbeiten deine Daten ausschließlich für die folgenden Zwecke:

1. **Account-Verwaltung**: Registrierung, Login, Profilpflege, Passwort-Reset
2. **Standortdaten-Erfassung**: Aufzeichnung deiner Laufrouten zur Berechnung
   von Distanz, Pace und Gebiets-Capture
3. **Capture- und Leaderboard-Mechanik**: Berechnung welche Hexagon-Zellen
   du als Territorium hältst, Punktevergabe, Ranglistenanzeige
4. **App-Sicherheit**: Erkennung manipulierter GPS-Daten via Anti-Cheat-Score
5. **Optionaler Datenexport / Konto-Löschung**: Erfüllung deiner Rechte
   gemäß Art. 15-22 DSGVO

## 3. Rechtsgrundlagen

| Datenkategorie | Rechtsgrundlage | Erklärung |
|---|---|---|
| Account-Daten (E-Mail, Username, Passwort-Hash) | Art. 6 Abs. 1 lit. b DSGVO | Vertrag zur Nutzung der App |
| Standortdaten | Art. 6 Abs. 1 lit. a DSGVO | Einwilligung (du musst aktiv zustimmen, bevor die App tracked) |
| Avatar (optional) | Art. 6 Abs. 1 lit. a DSGVO | Einwilligung |
| Aktivitätsmetriken (Distanz, Pace, anti_cheat_score) | Art. 6 Abs. 1 lit. b DSGVO | Vertrag (Kern-Funktionalität) |
| Anonymisierung im Leaderboard | Art. 6 Abs. 1 lit. a DSGVO | Einwilligung über Toggle "Anonym im Leaderboard" |

Du kannst deine Einwilligung jederzeit für die Zukunft widerrufen, indem
du in der App `Profile → Konto löschen` ausführst oder das Tracking unter
`Profile → Datenschutz` deaktivierst.

## 4. Datenkategorien

Wir verarbeiten die folgenden Kategorien personenbezogener Daten:

- **Stammdaten:** E-Mail-Adresse, Benutzername, Anzeigename (optional)
- **Authentifizierungsdaten:** Passwort-Hash (PBKDF2-SHA256, niemals
  Klartext), JWT-Tokens (nur im Speicher / Local-Storage des Geräts)
- **Geräte- und Tracking-Einstellungen:** Bevorzugtes Tracking-Profil
  (battery_saver / balanced / high_accuracy), Privacy-Defaults
- **Standortdaten:** GPS-Punkte (Lat, Lng, Zeitstempel, optional
  Genauigkeit / Höhe / Geschwindigkeit) — diese sind die sensibelsten
  Daten und werden gemäß deiner Retention-Einstellung gelöscht
- **Aktivitätsmetriken:** Dauer, Distanz, Durchschnittsgeschwindigkeit,
  Pause-Anteil, GPS-Qualität, Anti-Cheat-Score, Capture-Status
- **Capture-Daten:** H3-Hex-Zellen die du erobert hast oder hieltst,
  Punktezahl, Zeitstempel
- **Bild:** Avatar (optional, hochgeladen vom Nutzer, ~256 px JPEG ohne
  EXIF-Metadaten)
- **Optionale Identifier bei OAuth-Login:** Provider (apple/google),
  Provider-Subject-ID — wir speichern keine Tokens, nur die Verbindung

Wir verarbeiten **keine** besonderen Kategorien personenbezogener Daten
nach Art. 9 DSGVO (Gesundheit, Religion, etc.).

## 5. OAuth-Provider (optional)

Wenn du dich über "Mit Apple anmelden" oder "Mit Google anmelden"
registrierst, übermittelt der jeweilige Provider an uns:
- Eine eindeutige Identifikationsnummer (Subject)
- Deine E-Mail-Adresse (Apple kann diese pseudonymisieren)

Wir speichern keine Token oder Profile-URLs der Provider. Apple und
Google sind in diesem Fall eigenständige Verantwortliche für die
Verarbeitung beim Login. Datenschutzerklärungen:

- Apple: https://www.apple.com/legal/privacy/de-ww/
- Google: https://policies.google.com/privacy

## 6. Empfänger

Wir geben deine Daten nicht an Dritte weiter, mit folgenden Ausnahmen:

- **Hosting-Provider** als Auftragsverarbeiter nach Art. 28 DSGVO
  (Datenbank, Server-Infrastruktur). Mit jedem Hoster wird ein
  Auftragsverarbeitungsvertrag (AVV) abgeschlossen. *Vor Launch
  konkretisieren: Anbietername, Standort EU/EWR.*
- **Apple bzw. Google** als unabhängige Verantwortliche, falls du den
  OAuth-Login nutzt (siehe Abschnitt 5)
- **Strafverfolgungsbehörden** auf gerichtliche Anordnung, falls wir
  rechtlich dazu verpflichtet werden

Wir nutzen **keine** Analytics-Dienste (z. B. Google Analytics, Firebase),
**keine** Werbe-SDKs und **keine** Drittland-Datenverarbeitung.

## 7. Speicherdauer

| Daten | Speicherdauer |
|---|---|
| Account-Daten | bis du dein Konto löschst |
| Aktivitätszusammenfassungen | bis du dein Konto löschst |
| Rohe GPS-Punkte | gemäß deiner Einstellung in `Profile → Datenschutz` (30 / 90 / 365 Tage oder Nie). Default: unbegrenzt bis Account-Löschung. |
| Avatar | bis du es entfernst oder Konto löschst |
| Capture-Daten / Leaderboard | bis du dein Konto löschst (anonymisiert nicht-vorhanden bei `anonymous_leaderboard=true`) |
| Passwort-Reset-Token | 1 Stunde nach Erstellung oder sofort nach Nutzung |

Nach Konto-Löschung werden alle deine Daten innerhalb von 30 Tagen
endgültig gelöscht. Logs, Backups und revisionssichere Aufzeichnungen
können kurzfristig länger bestehen, sind aber dann vom aktiven System
getrennt und nicht mehr personenbezogen abrufbar.

## 8. Deine Rechte

Du hast jederzeit folgende Rechte:

- **Auskunft** (Art. 15 DSGVO): Welche Daten wir über dich verarbeiten.
  In der App: `Profile → Datenschutz → Meine Daten exportieren` erzeugt
  eine vollständige JSON-Kopie.
- **Berichtigung** (Art. 16 DSGVO): Falsche Daten korrigieren.
  In der App: `Profile → Account` editieren.
- **Löschung** (Art. 17 DSGVO): „Recht auf Vergessenwerden".
  In der App: `Profile → Konto löschen` (irreversibel).
- **Einschränkung der Verarbeitung** (Art. 18 DSGVO)
- **Datenübertragbarkeit** (Art. 20 DSGVO): Maschinenlesbare Kopie
  deiner Daten. JSON-Export wie bei Auskunft.
- **Widerspruch** (Art. 21 DSGVO)
- **Widerruf der Einwilligung** (Art. 7 Abs. 3 DSGVO): Für Standort-
  Tracking jederzeit über das Beenden der App oder Konto-Löschung.
- **Beschwerde bei der Aufsichtsbehörde** (Art. 77 DSGVO): In Deutschland
  bei der Datenschutzbehörde deines Bundeslandes oder beim Bundesbeauftragten
  für den Datenschutz und die Informationsfreiheit (BfDI).

Zur Ausübung deiner Rechte schreibe an die in Abschnitt 1 genannte
E-Mail-Adresse.

## 9. Datensicherheit

Wir setzen folgende technische und organisatorische Maßnahmen ein:

- **Passwörter**: Niemals im Klartext gespeichert. PBKDF2-SHA256 mit
  200.000 Iterationen und individuellem Salt.
- **JWT-Tokens**: HMAC-SHA256-signiert, Ablauf nach konfigurierbarer
  Zeit. Token-Secret nur auf dem Server.
- **EXIF-Strip bei Avatar-Upload**: Bilder werden vor dem Speichern
  neu kodiert; EXIF-Metadaten (insbesondere Aufnahme-GPS) werden
  entfernt.
- **TLS** in Production (HTTPS, vor Launch zu konfigurieren).
- **Datenbank-Verschlüsselung at Rest** (vor Launch zu konfigurieren).
- **Per-User-Isolation**: Alle API-Endpoints prüfen die Authentifizierung
  und liefern ausschließlich Daten des angemeldeten Nutzers aus.
- **Kein Tracking bei Pause**: Wenn du das Tracking pausierst oder
  beendest, werden keine GPS-Punkte mehr erhoben.

## 10. Altersbeschränkung

Die App ist nicht für Personen unter 16 Jahren bestimmt (Art. 8 Abs. 1
DSGVO). Bei der Registrierung musst du aktiv bestätigen, dass du
mindestens 16 Jahre alt bist.

## 11. Änderungen dieser Datenschutzerklärung

Wir behalten uns vor, diese Datenschutzerklärung anzupassen, etwa wenn
sich gesetzliche Anforderungen ändern oder neue Funktionen hinzukommen.
Eine wesentliche Änderung wird dir im App-Onboarding angezeigt; du wirst
um erneute Bestätigung gebeten.
