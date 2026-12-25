import type { Messages } from '../en';

export const history: Messages['history'] = {
  title: 'Verlauf',
  of: 'Verlauf von {name}',
  count: { one: '{count} Messung', other: '{count} Messungen' },
  editProfile: 'Profil bearbeiten',
  none: 'Noch keine Messung dieser Maschine',
  noneText:
    'Laden Sie eine hoch, oder öffnen Sie eine vorhandene Messung und wählen Sie dort unter „Maschine“ das Profil dieser Maschine.',
  first:
    'Das ist bisher die einzige Messung. Sobald es eine zweite gibt, zeigt diese Seite, was sich geändert hat.',
  firstHere:
    'Das ist bisher die einzige Messung an dieser Messstelle. Sobald es eine zweite gibt, zeigt diese Seite, was sich geändert hat. Wo gemessen wurde, lässt sich unter „Maschine“ setzen.',
  generic: 'Das allgemeine Profil passt zu jeder Maschine',
  genericText:
    'Seine Messungen müssen also nicht von derselben stammen. Geben Sie Ihrer Maschine ein eigenes Profil, um sie über die Zeit zu verfolgen.',

  point: 'Messstelle',
  noPoint: 'Nicht angegeben',
  measurement: 'Messung',
  comparedWith: 'Verglichen mit',

  changes: {
    title: 'Was sich geändert hat',
    risen:
      'Bei Betriebsdrehzahl ist die Schwingung um {percent} gestiegen, von {before} auf {after}.',
    fallen:
      'Bei Betriebsdrehzahl ist die Schwingung um {percent} gesunken, von {before} auf {after}.',
    steady:
      'Bei Betriebsdrehzahl ist die Schwingung etwa gleich geblieben: {after}, vorher {before}.',
    significantRise:
      'Das ist eine deutliche Zunahme (ab {limit}, einem Viertel des Alarmwerts). Suchen Sie die Ursache, unabhängig von der Bewertung.',
    significantFall:
      'Das ist eine deutliche Änderung (ab {limit}, einem Viertel des Alarmwerts). Wurde an der Maschine nichts gemacht, prüfen Sie, ob beide Male gleich gemessen wurde.',
    insignificant:
      'Das ist weniger als eine deutliche Änderung ({limit}, ein Viertel des Alarmwerts).',
    highestRisen:
      'Die höchste Schwingung über alle Drehzahlen ist um {percent} gestiegen, von {before} auf {after} bei {rpm}.',
    highestFallen:
      'Die höchste Schwingung über alle Drehzahlen ist um {percent} gesunken, von {before} auf {after} bei {rpm}.',
    support:
      'Dort ist sie stärker gewachsen als bei Betriebsdrehzahl. Das liegt oft an der Aufstellung: Prüfen Sie Schwingungsdämpfer, Schrauben und Fundament.',
    line: '{line} hat sich am meisten geändert: {after} bei {frequency}, vorher {before}.',
    unexplained: 'Eine Linie, die kein Teil dieser Maschine erklärt,',
    noPeak: 'kein Ausschlag',
    speeds: 'Die Betriebsdrehzahlen unterscheiden sich: {after}, vorher {before}.',
    speedsAdvice:
      'Die Schwingung hängt von der Drehzahl ab, ein Teil der Änderung kann also daher kommen. Messen Sie zum Vergleichen bei gleicher Drehzahl.',
    bands: 'Die Spektren reichen nicht gleich weit: bis {after}, vorher bis {before}.',
    bandsAdvice: 'Die beiden Bewertungen fassen also nicht dieselben Schwingungen zusammen.',
  },

  overTime: {
    title: 'Über die Zeit',
    rated: 'Bei Betriebsdrehzahl',
    highest: 'Höchste über alle Drehzahlen',
    summary: 'Schwingung bei Betriebsdrehzahl: {from} am {start}, {to} am {end}',
    uploaded:
      'Eine Messung ohne Datum steht an dem Tag, an dem sie hochgeladen wurde. Ihr Datum lässt sich unter „Maschine“ setzen.',
  },

  overSpeed: 'Über die Drehzahl',

  lines: {
    title: 'Linien bei Betriebsdrehzahl',
    line: 'Linie',
    change: 'Änderung',
    unknown: '–: von einer stärkeren Linie daneben verdeckt, oder dort kein Ausschlag.',
  },

  all: {
    title: 'Alle Messungen',
    date: 'Gemessen',
  },

  since: 'Seit dem {date}',
  more: 'Mit anderen Messungen vergleichen',
};
