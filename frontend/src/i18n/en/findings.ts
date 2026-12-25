// What stands out in a measurement, as sentences (lib/findings.ts): in the
// Condition section and in the report.
export const findings = {
  title: 'What stands out',
  note: 'Rules of thumb, for you to judge.',
  /** Read out before the findings that show a warning sign. */
  attention: 'Needs attention:',
  alarm: 'At operating speed the vibration has reached the alarm level, {limit}.',
  alarmAdvice: 'Run the machine like this for a limited time only, and look for the cause.',
  shutdown: 'At operating speed the vibration has reached the shutdown level, {limit}.',
  shutdownAdvice: 'This can damage the machine. Find the cause before it runs on.',
  below: 'Below operating speed the vibration reaches {value} at {rpm} ({zone}).',
  belowAtMode:
    'Below operating speed the vibration reaches {value} at {rpm} ({zone}): there {line} meets the structural mode at {frequency} ({mode}).',
  belowAdvice: 'Run through this speed without stopping.',
  resonance: 'Do not stay at {speeds}: {line} passes a likely resonance there ({range}).',
  resonanceAdvice: 'The operating speed is {percent} above it.',
  nearResonance:
    'The operating speed is only {percent} away from a likely resonance ({range}), which {line} passes at {speeds}.',
  nearResonanceAdvice: 'A distance of at least {percent} is usual.',
  atResonance:
    'The operating speed lies in a likely resonance, which {line} passes there ({range}).',
  atResonanceAdvice: 'Another permitted speed avoids it. Stiffer supports would move it.',
  strongest: 'The strongest line at operating speed is {line}: {value} at {frequency}.',
  /** What is usually behind the strongest line. */
  causes: {
    rotor:
      'Usually unbalance: deposits, wear or damage. Flush the machine and measure again; what stays is not a deposit.',
    shaft: 'Usually unbalance of that part.',
    second: 'Often misalignment or a loose fit.',
    higher: 'Often something loose: check the bolts, the bearing seats and the foundation.',
    belt: 'Check the belt’s tension and condition, and that the pulleys are in line.',
    gearMesh: 'The teeth of the gearbox. A rise over time points to wear.',
    electrical: 'It comes from the electrical supply, not from the rotation. Look at the motor.',
  },
  unknown:
    'The strongest line at operating speed, {value} at {frequency}, matches no part of this machine.',
  unknownAdvice:
    'Check this measurement’s values under Machine, such as the differential speed. A machine nearby can cause it, too.',
  unknownGeneric:
    'The generic profile knows only the rotor and the mains. A profile of your machine names the rest.',
  mains: 'The mains show at {frequencies}, whatever the speed.',
  mainsAdvice: 'That comes from the electrical supply, not from the rotation.',
  unexplained: {
    one: 'A line at {frequencies} stays whatever the speed, and no part of this machine explains it.',
    other:
      'Lines at {frequencies} stay whatever the speed, and no part of this machine explains them.',
  },
  unexplainedAdvice: 'Measure once with the machine stopped: what remains comes from outside.',
  oneSpeed: 'The speed hardly changes in this measurement, so it cannot show resonances.',
  oneSpeedAdvice: 'A run-up or coast-down shows them.',
  coarse:
    'With a value every {step}, the spectra are too coarse to tell parts close together apart, and can miss resonances.',
  coarseAdvice: 'Measure with a value every {step} or finer.',
};
