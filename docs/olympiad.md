# Trinkspielolympiade

`trinkspielolympiade.html` enthält eine lokale und eine Online-Variante für 2–10 Personen. Die Runde kann in der Spielegalerie auch einzeln ausprobiert werden. Spielstände werden lokal gespeichert; online kann der Raum über die Gerätekennung und einen Raumcode wieder geöffnet werden.

- 22 Disziplinen: Blackjack, Pferderennen, Rubbellose, Würfelserie, Münzwurf, Höher/Tiefer, höchste Karte, Glücksrad, Minenfeld, Farbenroulette, Automat, Schere Stein Papier, Glückssieben, Gerade/Ungerade, Schatzkisten, Kartenfarbe, Kartensymbol, Zahlensuche, Mini-Bingo, Zielscheibe, Geheimtüren, Symbol-Match.
- 1–50 Runden, zufällig gemischte Spielreihenfolge ohne Wiederholung bis alle aktivierten Disziplinen gespielt wurden. Zwei optionale Teams werden abwechselnd zugeteilt.
- 2–10 Startpunkte; 1–10 Punkte Einsatz, begrenzt durch den Kontostand. Standardgewinn: Einsatz ×2 als Gutschrift. Verlust: Abzug des Einsatzes. Sonderregeln stehen in den Spielbeschreibungen. Rubbellose kosten nach dem Gratislos 2 Punkte. Bei drei gleichen Symbolen werden 10 Punkte gutgeschrieben.
- Nach jeder Runde können Punkte freiwillig verschenkt werden; ein Punkt bleibt bis zur Endauswertung als Reserve. Bei einem Kontostand von 0 ist die freie Wahl zwischen +3 Punkten und Ausscheiden möglich. Die Endrangliste bleibt bei abschließenden Punktespenden unverändert.
- Einmal pro Person: Plinko multipliziert/dividiert den Punktestand, Bruchteile werden abgerundet. Ein Blackjack-Duell zwischen zwei Personen überträgt nur den vereinbarten Einsatz; der Gewinn ist nicht als Punktespende verteilbar. Beide wählen einen Einsatz, der Mittelwert wird in Richtung des Herausforderers gerundet.

Alle Einsätze sind rein virtuelle Punkte. Es gibt weder Geldbeträge noch Trinkpflichten.

## Multiplayer

Die Spiellogik in `olympiad-core.js` ist unabhängig von Browser und Netzwerk; `olympiad-store.js` verwendet atomare Firestore-Transaktionen. Gruppenrunden erlauben gleichzeitig eintreffende Einsätze solange der Runde und die Eingabe noch aktuell sind. Andere Aktionen verwenden eine strikte Revisionsprüfung. Wiederverbindung über den gespeicherten Code. Online ist die zugrunde liegende Datenbank genauso wie bei den anderen bestehenden Spielen ein vertrauensbasierter Freundesraum: verdeckte Karten werden in der normalen Oberfläche nur der jeweiligen Person gezeigt, sind aber Teil des synchronisierten Zustands. Das ist keine serverseitig gegen Manipulation abgesicherte Wettbewerbsplattform.

Vor produktiver Online-Nutzung muss Firebase im bestehenden Projekt Zugriffe für die eigene Sammlung `olympiadRooms/{code}` ermöglichen. Bestehende Regeln für die anderen Spiele bleiben unangetastet. Die Projektregeln und administrative Zugänge befinden sich nicht im Repository; produktive Regeln wurden deshalb nicht geändert. Keine pauschale Öffnung der Datenbank vornehmen. Für öffentliche nicht vertrauenswürdige Runden sind Authentifizierung und autoritative serverseitige Spiellogik erforderlich.

## Tests

`npm test` testet den vollständigen Ablauf aller Disziplinen mit zehn Spielern sowie Kontostände, Blackjack, Wiederbelebung, Joker und konkurrierende Online-Einsätze. `npm run test:browser` nutzt getrennte Browserkontexte mit der In-Memory-Firestore-Testbrücke. Der Produktionsdatenbestand wird nicht verändert.

## Visuelle Arenen

Jede Disziplin besitzt eine eigene responsive Spielfläche. Ergebnisse werden durch die Engine ermittelt und anschließend über die animierte Arena dargestellt: Slot-Walzen mit drei unabhängigen Stopps und korrekter Gewinnlinie, 3D-Würfel/Münze, SVG-Pferderennen, Roulette/Rad, Karten, Schatzkisten, Türen, Zielscheibe, Zahlenband und Bingo-Trommel. Rubbellose haben eine abreibbare Canvas-Schicht (auch per Tipp bedienbar). Einzelspiele warten in der persistierten Auflösungsphase auf die Weitergabe; Netzwerk- oder Reload-Rennen führen nicht zu einer zweiten Buchung. Die Einstellung für reduzierte Bewegung überspringt die Auflösungslaufzeit.

`node tests/olympiad-visuals-browser.mjs` prüft alle 22 Arenen, 320-Pixel-Ansichten, die sichtbare Slot-Gewinnlinie, die tatsächliche Bewegung der Walzen, Reloads und das Abreiben der Lose.

## Gemeinsame Runden und 3D

18 Disziplinen sammeln die Einsätze aller Personen und lösen das Ergebnis einmal gemeinsam auf. Auf einem gemeinsamen Gerät können ausstehende Einsätze in beliebiger Reihenfolge gesetzt werden. Auf eigenen Handys laufen auch Blackjack gegen die Bank, Rubbellose, Geheimtüren und Symbol-Match individuell und parallel; eine per-Spieler-Revisionsnummer verhindert doppelte Aktionen und erlaubt gleichzeitig eintreffende Transaktionen. Nur bei einem gemeinsam genutzten Gerät bleiben diese vier Disziplinen und das vertrauliche Karteneinsehen reihum. Aktive Spielstände älterer Versionen behalten ihre bisherige Rundenlogik.

Three.js rendert Münzen, Würfel, Plinko und das Roulette-Rad. Die Animationen folgen der autoritativen Auswertung; WebGL-Ausfälle verwenden die bisherige CSS/SVG-Variante. Roulette verwendet die tatsächliche europäische Farbverteilung. Reloads laden das gespeicherte Resultat ohne erneute Buchung.

## Sichtbare Animationen

Rundenauflösungen öffnen eine bildschirmfüllende Arena. Ein an tatsächlich dargestellte Frames gekoppelter Zeitgeber wartet zunächst auf WebGL oder die 2D-Ausweichdarstellung und zählt bei einem Hintergrund-Tab nicht weiter. Die CSS- und Three.js-Szenen verwenden denselben Zeitgeber. Standardmäßig läuft die vollständige Spieleanimation; die Geräteeinstellung „Systemeinstellung“ oder „Reduziert“ kann unter Einstellungen gewählt werden. Eine laufende Animation kann übersprungen, eine abgeschlossene erneut abgespielt werden, ohne das Ergebnis oder den Kontostand zu verändern.

Der zusätzliche Touch-End-to-End-Test `node tests/olympiad-e2e-browser.mjs` startet jede der 22 Disziplinen über die echte Galerie und spielt zwei Teilnehmer bis zur Endauswertung. Er emuliert mobile Geräte mit eingeschalteter Systemoption „Bewegung reduzieren“ und prüft sichtbare Pixeländerungen in der eigentlichen Arena; bei Rubbellosen prüft er die Folienanimation. `OLYMPIAD_WEBKIT=1` aktiviert WebKit, sofern dessen Laufzeit installiert ist.
