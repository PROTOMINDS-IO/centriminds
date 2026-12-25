// Die Bezeichnungen aus den eigenen Maschinenprofilen der App.
import type { Messages } from '../en';

export const names: Messages['names'] = {
  anyMachine: 'Jede rotierende Maschine',
  decanter: 'Dekanterzentrifuge',
  genericDescription:
    'Gilt, wenn eine Messung kein Maschinenprofil hat: Der Rotor dreht mit der gemessenen Drehzahl, und die Netzfrequenz ist markiert.',

  cyclo: 'Dekanter mit zweistufigem Cyclo-Getriebe',
  cycloDescription:
    'Der Hauptmotor treibt die Trommel über einen Riemen an; zweistufiges Cyclo-Getriebe mit einem Sekundärmotor an der Eingangswelle. Beispielwerte.',
  planetary: 'Dekanter mit Planetengetriebe und Sekundärantrieb',
  planetaryDescription:
    'Der Hauptmotor treibt die Trommel über einen Riemen an; Planetengetriebe, dessen Ritzel ein Sekundärmotor über einen zweiten Riemen dreht. Beispielwerte.',

  rotor: 'Rotor',
  bowl: 'Trommel',
  scroll: 'Schnecke',
  mainMotor: 'Hauptmotor',
  secondaryMotor: 'Sekundärmotor',
  backDriveMotor: 'Sekundärmotor',
  intermediateShaft: 'Getriebezwischenwelle',
  pinion: 'Getrieberitzel',
  belt: 'Riemen',
  beltFlex: 'Riemenbiegung',
  backDriveBelt: 'Riemen Sekundärantrieb',
  backDriveBeltFlex: 'Riemenbiegung Sekundärantrieb',
  mains: 'Netz',

  differentialSpeed: 'Differenzdrehzahl',
  firstStage: 'Übersetzung 1. Getriebestufe',
  secondStage: 'Übersetzung 2. Getriebestufe',
  motorPulley: 'Riemenscheibe Ø, Motor',
  machinePulley: 'Riemenscheibe Ø, Maschine',
  beltLength: 'Riemenlänge',
  backDriveMotorPulley: 'Riemenscheibe Ø Sekundärantrieb, Motor',
  backDriveGearboxPulley: 'Riemenscheibe Ø Sekundärantrieb, Getriebe',
  backDriveBeltLength: 'Riemenlänge Sekundärantrieb',
  mainsFrequency: 'Netzfrequenz',
  rpm: 'U/min',
};
