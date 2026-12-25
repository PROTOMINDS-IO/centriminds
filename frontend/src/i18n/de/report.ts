import type { Messages } from '../en';

export const report: Messages['report'] = {
  title: 'Schwingungsbericht',
  back: 'Zurück zur Messung',
  print: 'Drucken oder als PDF speichern',
  preparing: 'Der Bericht wird vorbereitet…',
  rating: 'Bewertung',
  spectrum: 'Spektrum bei {rpm}',
  map: 'Spektren über der Drehzahl',
  mapNote:
    'Linien, die mit der Drehzahl steigen, kommen von den Teilen der Maschine, senkrechte nicht.',
  mapZones: 'Gestrichelt: wahrscheinliche Resonanzen.',
  highestAt: 'Jede bei ihrem Höchstwert, über alle Drehzahlen.',
  annotations: 'Anmerkungen',
  basis:
    'Gesamtschwinggeschwindigkeit von {band}. Die Grenzwerte gelten für Messungen an den Gehäusen der Hauptlager.',
};
