// What the app's own machine profiles, the generic one and the templates to
// start from, call a machine and its parts (backend/app/physics/templates.py;
// a test there holds the two together). Profiles are stored with these names,
// and shown with the ones of the user's language (lib/machineName.ts).
export const names = {
  anyMachine: 'Any rotating machine',
  decanter: 'Decanter centrifuge',
  genericDescription:
    'Used when a measurement has no machine profile: the rotor turns at the measured speed, and the mains frequency is marked.',

  cyclo: 'Decanter, two-stage Cyclo gearbox',
  cycloDescription:
    'Main motor driving the bowl through a belt; two-stage Cyclo gearbox with a secondary motor on its input shaft. Example values.',
  planetary: 'Decanter, planetary gearbox with back-drive',
  planetaryDescription:
    'Main motor driving the bowl through a belt; planetary gearbox whose pinion a back-drive motor turns through a second belt. Example values.',

  rotor: 'Rotor',
  bowl: 'Bowl',
  scroll: 'Scroll',
  mainMotor: 'Main motor',
  secondaryMotor: 'Secondary motor',
  backDriveMotor: 'Back-drive motor',
  intermediateShaft: 'Gearbox intermediate shaft',
  pinion: 'Gearbox pinion',
  belt: 'Belt',
  beltFlex: 'Belt flex',
  backDriveBelt: 'Back-drive belt',
  backDriveBeltFlex: 'Back-drive belt flex',
  mains: 'Mains',

  differentialSpeed: 'Differential speed',
  firstStage: 'Gearbox 1st stage ratio',
  secondStage: 'Gearbox 2nd stage ratio',
  motorPulley: 'Pulley Ø, motor',
  machinePulley: 'Pulley Ø, machine',
  beltLength: 'Belt length',
  backDriveMotorPulley: 'Back-drive pulley Ø, motor',
  backDriveGearboxPulley: 'Back-drive pulley Ø, gearbox',
  backDriveBeltLength: 'Back-drive belt length',
  mainsFrequency: 'Mains frequency',
  rpm: 'rpm',
};
