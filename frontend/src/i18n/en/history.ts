// A machine over time: its measurements, and what has changed between two of
// them (pages/MachineHistory.tsx, lib/changes.ts).
export const history = {
  title: 'History',
  /** The page's title in the browser tab, and links to it. */
  of: 'History of {name}',
  /** Under the machine's name. */
  count: { one: '{count} measurement', other: '{count} measurements' },
  editProfile: 'Edit the profile',
  none: 'No measurement of this machine yet',
  noneText:
    'Upload one, or open a measurement you have and choose this machine’s profile for it, under Machine.',
  first:
    'This is the only measurement so far. As soon as there is a second one, this page shows what has changed.',
  firstHere:
    'This is the only measurement at this measuring point so far. As soon as there is a second one, this page shows what has changed. Where it was measured can be set under Machine.',
  generic: 'The generic profile fits any machine',
  genericText:
    'So its measurements need not be of the same one. Give your machine a profile of its own to follow it over time.',

  /** The choice of the two measurements that are compared. */
  point: 'Measuring point',
  noPoint: 'Not given',
  measurement: 'Measurement',
  comparedWith: 'Compared with',

  changes: {
    title: 'What has changed',
    risen: 'At operating speed the vibration has risen by {percent}, from {before} to {after}.',
    fallen: 'At operating speed the vibration has fallen by {percent}, from {before} to {after}.',
    steady: 'At operating speed the vibration is much the same: {after}, {before} before.',
    significantRise:
      'That is a significant rise ({limit} or more, a quarter of the alarm level). Look for the cause, whatever the rating.',
    significantFall:
      'That is a significant change ({limit} or more, a quarter of the alarm level). If nothing was done to the machine, check that both were measured in the same way.',
    insignificant:
      'That is less than a significant change ({limit}, a quarter of the alarm level).',
    highestRisen:
      'The highest vibration over all speeds has risen by {percent}, from {before} to {after} at {rpm}.',
    highestFallen:
      'The highest vibration over all speeds has fallen by {percent}, from {before} to {after} at {rpm}.',
    support:
      'It has grown more there than at operating speed. That often comes from the support: check the vibration dampers, the bolts and the foundation.',
    line: '{line} has changed most: {after} at {frequency}, {before} before.',
    unexplained: 'A line that no part of this machine explains',
    noPeak: 'no peak',
    speeds: 'The operating speeds differ: {after}, {before} before.',
    speedsAdvice:
      'Vibration depends on the speed, so part of the change can come from that. Measure at the same speed to compare.',
    bands: 'The spectra do not reach equally far: up to {after}, up to {before} before.',
    bandsAdvice: 'So the two ratings do not add up the same vibrations.',
  },

  overTime: {
    title: 'Over time',
    rated: 'At operating speed',
    highest: 'Highest over all speeds',
    summary: 'Vibration at operating speed: {from} on {start}, {to} on {end}',
    uploaded:
      'A measurement without a date stands at the day it was uploaded. Its date can be set under Machine.',
  },

  overSpeed: 'Over speed',

  lines: {
    title: 'Lines at operating speed',
    line: 'Line',
    change: 'Change',
    unknown: '–: hidden by a stronger line beside it, or no peak there.',
  },

  all: {
    title: 'All measurements',
    date: 'Measured',
  },

  /** In a measurement's Condition section and in its report. */
  since: 'Since {date}',
  more: 'Compare with other measurements',
};
