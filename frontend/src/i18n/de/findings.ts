import type { Messages } from '../en';

export const findings: Messages['findings'] = {
  title: 'Was auffällt',
  note: 'Faustregeln, zu Ihrer Beurteilung.',
  attention: 'Erfordert Aufmerksamkeit:',
  alarm: 'Bei Betriebsdrehzahl ist die Alarmgrenze von {limit} erreicht.',
  alarmAdvice: 'Betreiben Sie die Maschine so nur für begrenzte Zeit, und suchen Sie die Ursache.',
  shutdown: 'Bei Betriebsdrehzahl ist die Abschaltgrenze von {limit} erreicht.',
  shutdownAdvice:
    'Das kann die Maschine beschädigen. Finden Sie die Ursache, bevor sie weiterläuft.',
  below: 'Unterhalb der Betriebsdrehzahl erreicht die Schwingung {value} bei {rpm} ({zone}).',
  belowAtMode:
    'Unterhalb der Betriebsdrehzahl erreicht die Schwingung {value} bei {rpm} ({zone}): Dort trifft {line} auf die Strukturmode bei {frequency} ({mode}).',
  belowAdvice: 'Durchfahren Sie diese Drehzahl, ohne anzuhalten.',
  resonance:
    'Nicht bei {speeds} verweilen: Dort durchläuft {line} eine wahrscheinliche Resonanz ({range}).',
  resonanceAdvice: 'Die Betriebsdrehzahl liegt {percent} darüber.',
  nearResonance:
    'Die Betriebsdrehzahl liegt nur {percent} neben einer wahrscheinlichen Resonanz ({range}), die {line} bei {speeds} durchläuft.',
  nearResonanceAdvice: 'Üblich ist ein Abstand von mindestens {percent}.',
  atResonance:
    'Die Betriebsdrehzahl liegt in einer wahrscheinlichen Resonanz, die {line} dort durchläuft ({range}).',
  atResonanceAdvice:
    'Eine andere zulässige Drehzahl weicht ihr aus. Eine steifere Aufstellung würde sie verschieben.',
  strongest: 'Die stärkste Linie bei Betriebsdrehzahl ist {line}: {value} bei {frequency}.',
  causes: {
    rotor:
      'Meist Unwucht: Ablagerungen, Verschleiß oder ein Schaden. Spülen Sie die Maschine und messen Sie erneut; was bleibt, ist keine Ablagerung.',
    shaft: 'Meist Unwucht dieses Teils.',
    second: 'Oft ein Ausrichtfehler oder ein loser Sitz.',
    higher: 'Oft ist etwas lose: Prüfen Sie Schrauben, Lagersitze und Fundament.',
    belt: 'Prüfen Sie Spannung und Zustand des Riemens und ob die Riemenscheiben fluchten.',
    gearMesh: 'Die Verzahnung des Getriebes. Nimmt sie mit der Zeit zu, deutet das auf Verschleiß.',
    electrical:
      'Sie kommt aus der Stromversorgung, nicht aus der Drehung. Sehen Sie sich den Motor an.',
  },
  unknown:
    'Die stärkste Linie bei Betriebsdrehzahl, {value} bei {frequency}, passt zu keinem Teil dieser Maschine.',
  unknownAdvice:
    'Prüfen Sie unter „Maschine“ die Werte dieser Messung, etwa die Differenzdrehzahl. Auch eine Maschine in der Nähe kann die Ursache sein.',
  unknownGeneric:
    'Das allgemeine Profil kennt nur den Rotor und das Netz. Ein Profil Ihrer Maschine benennt den Rest.',
  mains: 'Das Netz zeigt sich bei {frequencies}, unabhängig von der Drehzahl.',
  mainsAdvice: 'Das kommt aus der Stromversorgung, nicht aus der Drehung.',
  unexplained: {
    one: 'Eine Linie bei {frequencies} bleibt bei jeder Drehzahl, und kein Teil dieser Maschine erklärt sie.',
    other:
      'Linien bei {frequencies} bleiben bei jeder Drehzahl, und kein Teil dieser Maschine erklärt sie.',
  },
  unexplainedAdvice: 'Messen Sie einmal bei stehender Maschine: Was bleibt, kommt von außen.',
  oneSpeed:
    'Die Drehzahl ändert sich in dieser Messung kaum, daher kann sie keine Resonanzen zeigen.',
  oneSpeedAdvice: 'Ein Hoch- oder Auslauf zeigt sie.',
  coarse:
    'Mit einem Wert alle {step} sind die Spektren zu grob, um dicht beieinanderliegende Teile zu trennen, und Resonanzen können verborgen bleiben.',
  coarseAdvice: 'Messen Sie mit einem Wert alle {step} oder feiner.',
};
