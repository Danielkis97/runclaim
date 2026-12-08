# Verarbeitungsverzeichnis (Art. 30 DSGVO) — RunClaim

**Stand:** 2026-05-25
**Verantwortlicher:** <Vorname Nachname / Firma> (vgl. privacy-policy-de.md)
**Status:** ⚠️ Vorlage — vor Produktiv-Einsatz juristisch finalisieren

Dieses interne Dokument erfüllt die Pflicht zur Führung eines
Verzeichnisses von Verarbeitungstätigkeiten gemäß Art. 30 DSGVO.

---

## Verarbeitungstätigkeit 1 — User-Account-Verwaltung

| Feld | Inhalt |
|---|---|
| **Bezeichnung** | Account-Verwaltung (Registrierung, Login, Profilpflege, Passwort-Reset, OAuth-Verknüpfung) |
| **Zweck** | Identifikation des Nutzers, Authentifizierung, Wiederherstellung von Zugangsdaten, Kontoadministration |
| **Rechtsgrundlage** | Art. 6 Abs. 1 lit. b DSGVO (Vertrag); für OAuth-Verknüpfung zusätzlich Art. 6 Abs. 1 lit. a DSGVO (Einwilligung) |
| **Kategorien betroffener Personen** | Registrierte App-Nutzer |
| **Datenkategorien** | E-Mail, Username, Anzeigename, Passwort-Hash (PBKDF2), JWT-Token (kurzlebig), OAuth-Provider + Subject (optional), Avatar (optional), Altersbestätigung (>16) |
| **Empfänger** | Auftragsverarbeiter: Hosting-Provider. Externe Verantwortliche: Apple / Google bei OAuth-Login |
| **Drittlandübermittlung** | Im MVP keine; Hosting ausschließlich EU/EWR |
| **Löschfristen** | Account-Daten: bis Account-Löschung. Reset-Tokens: 1 h. Backup-Logs: max. 30 Tage nach Löschung. |
| **Technisch-organisatorische Maßnahmen** | TLS in Transit, Datenbank-Verschlüsselung at Rest (Production), Passwort-Hashing PBKDF2-200k-iter mit Salt, JWT-HMAC-SHA256, Per-User-Auth-Checks auf jedem Endpoint |

## Verarbeitungstätigkeit 2 — Standortdaten-Erfassung

| Feld | Inhalt |
|---|---|
| **Bezeichnung** | Live-Tracking von Aktivitäten (GPS-Punkte, Privacy-Zones) |
| **Zweck** | Berechnung von Distanz, Pace, Capture-Zonen; Speicherung der Route für Wiederanzeige durch den Nutzer |
| **Rechtsgrundlage** | Art. 6 Abs. 1 lit. a DSGVO (ausdrückliche Einwilligung über Tracking-Consent-Screen vor erstem GPS-Start) |
| **Kategorien betroffener Personen** | Registrierte App-Nutzer, die aktiv Tracking gestartet haben |
| **Datenkategorien** | GPS-Punkte (Lat, Lng, Zeitstempel, Genauigkeit, Höhe, Geschwindigkeit, Heading), Geräte-Provider-Tag, GPS-Qualitäts-Score, Outlier-Flags, Privacy-Zones (Mittelpunkt, Radius, Typ) |
| **Empfänger** | Ausschließlich der Auftragsverarbeiter (Hoster). Keine Weitergabe an Dritte. |
| **Drittlandübermittlung** | Keine |
| **Löschfristen** | Roh-GPS-Punkte: pro Nutzer konfigurierbar (30/90/365 Tage oder unbegrenzt). Aktivitäts-Summary bleibt nach GPS-Löschung erhalten. Bei Konto-Löschung Cascade-Delete. |
| **Technisch-organisatorische Maßnahmen** | TLS, ortsbezogene Daten werden niemals an Dritte weitergegeben, Privacy-Zones erlauben Maskierung von Heim/Arbeit-Bereichen, `prune_gps`-Tool für regelmäßige Retention-Enforcement (cron). |
| **Besondere Kategorien?** | Nein — Standortdaten sind keine besonderen Kategorien nach Art. 9 DSGVO, aber gelten als hochsensibel; Schutzniveau ist analog erhöht. |

## Verarbeitungstätigkeit 3 — Capture- und Leaderboard-Mechanik

| Feld | Inhalt |
|---|---|
| **Bezeichnung** | H3-Hex-Capture, Punktevergabe, Leaderboard-Anzeige |
| **Zweck** | Spielmechanik: Berechnung welcher Nutzer welche Zelle hält, Aggregierung in Wochen/Monats/Tages-Ranglisten |
| **Rechtsgrundlage** | Art. 6 Abs. 1 lit. b DSGVO (Vertrag); Anzeige im Leaderboard für andere Nutzer auf Basis Einwilligung Art. 6 Abs. 1 lit. a DSGVO (Toggle "Anonym") |
| **Kategorien betroffener Personen** | Nutzer, die mindestens eine Aktivität abgeschlossen haben |
| **Datenkategorien** | Aktivitätsmetriken (Distanz, Dauer, anti_cheat_score), Capture-Events, gehaltene H3-Cells, Punktezahl, Anzeige-Name im Leaderboard (Username oder anonym `runner-<id-prefix>`) |
| **Empfänger** | Andere App-Nutzer sehen Leaderboard-Einträge (Username oder anonym). Keine Weitergabe an Dritte außerhalb der App. |
| **Drittlandübermittlung** | Keine |
| **Löschfristen** | Bis Konto-Löschung. Eigene Cells werden bei Konto-Löschung auf `status=neutral` gesetzt (Owner entfernt). |
| **Technisch-organisatorische Maßnahmen** | Anonymisierungs-Toggle pro Nutzer in `Profile → Datenschutz`. Server liefert bei `anonymous_leaderboard=true` automatisch Pseudonym statt Username an Dritte aus. |

---

## Übergreifende Maßnahmen

- **Zugriffskontrolle**: Nur authentifizierte Nutzer sehen ihre eigenen Daten;
  alle API-Endpoints filtern auf `user.id == current_user.id`.
- **Verschlüsselung in Transit**: TLS 1.2+ (Production).
- **Verschlüsselung at Rest**: Hosting-Provider-Standardverschlüsselung
  (vor Produktiv-Setup zu spezifizieren).
- **Pseudonymisierung**: User-IDs sind UUIDv4 ohne personenbeziehbaren
  Inhalt.
- **Backups**: Automatisches Backup täglich (Production). Bei
  Konto-Löschung werden Backups innerhalb der nächsten Rotation entfernt.
- **Audit-Log**: API-Server loggen Request-Method + Pfad + Status. Keine
  PII in Application-Logs.
- **Incident Response**: Datenschutzvorfälle werden binnen 72 h an die
  Aufsichtsbehörde gemeldet (Art. 33 DSGVO).

## Risikoabschätzung

Eine Datenschutz-Folgenabschätzung (DSFA) nach Art. 35 DSGVO ist
empfehlenswert, weil:

- Standortdaten gelten als hochsensibel
- Verfolgung von Bewegungsmustern über Zeit möglich

Eine erste Bewertung legt nahe, dass folgende Maßnahmen das Risiko
ausreichend mindern:

1. Einwilligung mit klarer Aufklärung über Tracking-Consent-Screen
2. Privacy-Zones zur Maskierung sensibler Orte
3. Per-User konfigurierbare GPS-Retention
4. Anonymisierungs-Option für Leaderboards
5. Vollständige Exportier- und Löschbarkeit der Daten

**Empfohlene Aktion vor Launch:** Formale DSFA-Dokumentation erstellen
mit Risiko-Matrix (Eintrittswahrscheinlichkeit × Schweregrad) und
gegenüberstellenden Maßnahmen.
