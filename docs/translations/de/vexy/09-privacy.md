# Datenschutz

Vexyline ist so gebaut, dass das Telefon die Arbeit macht und die Cloud nur genutzt wird, wenn du es wählst.

## Was auf dem Gerät bleibt

Räume, Notizen über dich, die Bibliothek, der Suchindex und Modelle auf dem Gerät werden auf deinem Telefon gespeichert.

## Was das Gerät verlässt

Text wird nur dann an einen Cloud-Anbieter gesendet, wenn du diesen Anbieter hinzugefügt und einer Aufgabe zugewiesen hast, entweder appweit im **Routing** oder für einen Assistenten unter **Antwortet mit**. Die Anfrage enthält, was der Assistent für diese Runde braucht: seine Anweisungen, den relevanten Teil des Raums, nachgeschlagene Passagen und Notizen. **Nachrichteninfo** zeigt genau, was gesendet wurde.

## Verschlüsselte Räume (Ende-zu-Ende)

Ein Raum kann **Ende-zu-Ende-verschlüsselt** sein — nur auf den Geräten seiner Mitglieder lesbar, in der Vexyline Cloud wie auf einem Server, den du selbst betreibst. Die Schlüssel bleiben auf deinen Geräten; 12 Wörter bringen sie auf ein neues. Alles dazu: [Verschlüsselte Räume](29-encryption.md).

## API-Schlüssel

Schlüssel werden im Schlüsselbund des Geräts aufbewahrt, nie in den App-Daten, und nur an den Anbieter gesendet, zu dem sie gehören. Das Entfernen eines Anbieters löscht seinen Schlüssel.

## Löschen

Das Löschen einer Notiz, Nachricht oder eines Bibliothekseintrags löscht sie wirklich. Aufzeichnungen früherer Antworten verweisen auf das, was sie genutzt haben, statt Kopien zu behalten, und zeigen daher **gelöscht** statt des Inhalts.

## Passwörter & Geheimnisse

Einstellungen → Sicherheit und Datenschutz → **Passwörter & Geheimnisse**: der PIN-Code der App und
**Geheimnisse** — Tokens für Dienste, für die die App keinen eingebauten Anbieter hat
(zum Beispiel `CIVITAI_API_KEY`, `RUNPOD_API_KEY`). Sie sind benannt wie
Umgebungsvariablen, liegen im Schlüsselbund des Telefons und werden nach dem Speichern
nie wieder angezeigt. Schlüssel für KI-Anbieter bleiben bei ihrem Anbieter
(Intelligenz → Anbieter).
