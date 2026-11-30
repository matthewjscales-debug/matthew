/**
 * Konfiguration der Drehbuchanalyse.
 * Alle Angaben sind aus dem Drehbuch „Michael Garcia“ abgeleitet.
 */

// Rollen, ihre Sprecherbezeichnungen (Cues) im Drehbuch und Namensnennungen in Regieanweisungen.
// "mentions" sind reguläre Ausdrücke (Unicode), die als ganze Wörter gesucht werden.
export const ROLE_DEFINITIONS = [
  { id: 'michael', cues: ['MICHEAL', 'MICHAEL'], mentions: ['Mich(?:ea|ae)ls?', 'Mike'] },
  { id: 'riah', cues: ['RIAH'], mentions: ['Riahs?'] },
  { id: 'elijah', cues: ['ELIJAH'], mentions: ['Elijah(?:s|’s|\'s)?'] },
  { id: 'martinez', cues: ['MR.MARTINEZ'], mentions: ['Mr\\.\\s?Martinez'] },
  { id: 'inneres-ich', cues: ['INNERES ICH', 'INNERE ICH'], mentions: ['[Ii]nner(?:e|es|en) Ichs?', 'Person mit der Zigarette'] },
  { id: 't', cues: ['T'], mentions: ['T(?:s|’s|\'s)?', 'Teddy'] },
  { id: 'tierarzt', cues: ['TIERARZT'], mentions: ['Tierarzt(?:es|s)?', 'Arzt'] },
  { id: 'kellnerin', cues: [], mentions: ['Kellnerin'] },
  { id: 'dieb', cues: [], mentions: ['Dieb(?:s|es)?', 'Junge'] },
  { id: 'frau', cues: [], mentions: ['andere Frau'] },
  { id: 'maskierte', cues: [], mentions: ['maskierten?', 'maskierte Personen', 'Anhänger', 'die anderen', 'den anderen'] },
  { id: 'saxofonist', cues: [], mentions: ['Band Mitglied'] },
];

// Manuelle Ergänzungen: Seiten, auf denen eine Figur anwesend ist, ohne namentlich
// genannt zu werden. Jede Ergänzung ist mit der Fundstelle begründet.
export const MANUAL_PRESENCE = [
  { role: 'riah', page: 9, reason: 'anwesend am Tisch (Szenenende Café)' },
  { role: 'riah', page: 30, reason: 'Michaels Antwort ist direkt an Riah gerichtet' },
  { role: 'elijah', page: 42, reason: 'Michael hält Elijah im Arm' },
  { role: 'elijah', page: 48, reason: 'Elijahs Leiche liegt im Behandlungsraum' },
  { role: 'martinez', page: 53, reason: 'Mr. Martinez liegt tot in der Scheune' },
  { role: 't', page: 41, reason: 'Michael zielt auf T und drückt ab' },
  { role: 'maskierte', page: 41, reason: 'anwesend, als Michael abdrückt' },
];

// Drehorte je Szene – abgeleitet aus Szenenüberschrift und Ortsangaben im Text.
export const LOCATIONS = {
  0: { title: 'Scheune', setting: 'Innen', location: { key: 'scheune', name: 'Scheune / Hütte', detail: 'Mr. Martinez’ alte Hütte, in der Michael als Kind gespielt hat (Szene 2 & 12).' } },
  1: { title: 'Café', setting: 'Innen', location: { key: 'cafe', name: 'Café', detail: 'Tisch mit Besteck, Glas und Kuchen; Kellnerin.' } },
  2: { title: 'Kiosk', setting: 'Innen', location: { key: 'kiosk', name: 'Kiosk', detail: 'Laden von Mr. Martinez mit Theke und Kundentoilette (Spiegel). Szene 3 beginnt mit einem Blick auf die Tankstelle.' } },
  3: { title: 'Auto', setting: 'Innen', location: { key: 'auto', name: 'Auto', detail: 'Riah und Michael im Auto bei der Tankstelle, Musik, Popcorn.' } },
  4: { title: 'Traum', setting: 'Innen', location: { key: 'wohnung', name: 'Michaels Wohnung', detail: 'Schlafzimmer und Badezimmer mit Spiegel; Traumsequenz vor komplett schwarzem Hintergrund.' } },
  5: { title: 'U-Bahn', setting: 'Innen', location: { key: 'ubahn', name: 'U-Bahn-Station', detail: 'Rolltreppe, Gleis, einfahrender Zug, Innenraum der Bahn.' } },
  6: { title: 'Jazz Bar', setting: 'Innen', location: { key: 'jazzbar', name: 'Jazz Bar „Elexic“', detail: 'Bar im Skyway (Szene 5): Garderobe, Theke, Stehtisch, Tanzfläche, Band.' } },
  7: { title: 'Micheal bringt Riah nach Hause', setting: 'Außen', location: { key: 'strasse', name: 'Straße vor Riahs Haus', detail: 'Bürgersteig auf dem Heimweg, Riahs Haustür.' } },
  8: { title: 'Der Kampf', setting: 'Innen', location: { key: 'ubahn', name: 'U-Bahn-Station', detail: 'Sitzbank am Bahnsteig.' } },
  9: { title: 'Badezimmer', setting: 'Innen', location: { key: 'wohnung', name: 'Michaels Wohnung', detail: 'Badezimmer: Wasserhahn, Spiegel, Wand, Waffe auf dem Boden.' } },
  10: { title: 'Rastplatz', setting: 'Außen', location: { key: 'rastplatz', name: 'Rastplatz', detail: 'Schwarzes Auto, vier maskierte Personen, Baseballschläger, Seil.' } },
  11: { title: 'Tierarzt', setting: 'Innen', location: { key: 'tierarzt', name: 'Tierarztpraxis', detail: 'Plattenspieler, Behandlungsbank, Tür mit Guckloch und „Geöffnet/Geschlossen“-Schild, Bereich vor dem Behandlungsraum.' } },
  12: { title: 'Scheune', setting: 'Innen', location: { key: 'scheune', name: 'Scheune / Hütte', detail: 'Tisch mit spitzer Kante, Stuhl.' } },
  13: { title: 'Klippe', setting: 'Außen', location: { key: 'klippe', name: 'Klippe', detail: 'Abgrund mit Blick ins Tal; Drohnenaufnahmen (Supertotale).' } },
};
