// App shell and pages: top bar and account menu, About, sign-in and sign-up,
// the list of measurements, upload, machines, settings.
//
// {name} placeholders are filled by t(); a few sentences carry React elements
// instead (e.g. {odx}, the file-type chip), which <RichText> puts in place.
export const app = {
  shell: {
    home: 'CentriMinds by Protominds: home',
    accountMenu: 'Account menu',
    signedIn: 'Signed in',
    thisComputer: 'On this computer',
    restoring: 'Restoring session…',
  },

  brand: {
    newTab: '(opens in a new tab)',
  },

  about: {
    open: 'About CentriMinds',
    body: 'Vibration analysis for decanter centrifuges. Free and open source, under the MIT licence.',
    notice:
      'CentriMinds supports the judgement of the people responsible for a machine. It replaces neither the manufacturer’s limits nor the machine’s own protection.',
    source: 'Source code and documentation',
    releases: 'Versions and what is new',
    problem: 'Report a problem',
    licences: 'Licences of the software inside',
  },

  errorPage: {
    unexpected: 'An unexpected error occurred.',
    reload: 'Reload',
  },

  auth: {
    tagline: 'Vibration analysis for decanter centrifuges.',
    heroTitle: 'Vibration analysis for decanter centrifuges, {em}.',
    heroEm: 'in 3D',
    heroBody:
      'Upload a speed sweep, a VIBXPERT / Omnitrend {odx} export or a {csv} table, and see it as an interactive waterfall, rated against general vibration limits or those of your machine.',
    capabilities: {
      findings: 'What stands out, in plain sentences',
      changes: 'What has changed since the last measurement',
      report: 'A report to print',
    },
    name: 'Name',
    email: 'Email',
    emailPlaceholder: 'you@company.com',
    password: 'Password',
    confirmPassword: 'Confirm password',
    display: 'Language and theme',
    signIn: {
      title: 'Sign in',
      subtitle: 'Welcome back. Your measurements are waiting.',
      submit: 'Sign in',
      submitting: 'Signing in…',
      noAccount: 'No account yet?',
      createOne: 'Create one',
      needAccess: 'No account yet? Ask whoever runs this CentriMinds.',
    },
    signUp: {
      title: 'Create account',
      subtitle: 'Your measurements stay private to your account.',
      firstTitle: 'Set up CentriMinds',
      firstSubtitle: 'Nobody has an account here yet. Create yours to get started.',
      closedSubtitle: 'Sign-up is closed here.',
      closedBody:
        'Whoever runs this CentriMinds can create an account for you, with the command {command}.',
      submit: 'Create account',
      submitting: 'Creating account…',
      haveAccount: 'Already have an account?',
      signIn: 'Sign in',
    },
    /** The desktop app, in a browser that did not come from the program. */
    local: {
      title: 'Start CentriMinds once more',
      subtitle: 'It runs on this computer and opens without a password.',
      body: 'Open the CentriMinds program again, also when it is still running. It brings you here signed in.',
    },
  },

  /** Rules for a new password (sign-up and Settings). */
  password: {
    hint: 'At least {min} characters',
    tooShort: 'The password needs at least {min} characters.',
    tooLong:
      'The password is too long: at most {max} characters, where letters such as ä or é count as two.',
    mismatch: 'The passwords do not match.',
  },

  dashboard: {
    count: { one: '{count} measurement', other: '{count} measurements' },
    attention: '{count} at alarm level or above',
    searchPlaceholder: 'Search names, files or machines',
    searchLabel: 'Search measurements',
    conditionLabel: 'Filter by condition',
    condition: {
      all: 'All conditions',
      attention: 'Alarm or worse',
      unrated: 'Not analysed',
    },
    sortLabel: 'Sort',
    sort: {
      recent: 'Last added',
      measured: 'Last measured',
      severity: 'Highest vibration',
      name: 'Name (A–Z)',
    },
    columns: {
      spectrum: 'Spectrum',
      measurement: 'Measurement',
      machine: 'Machine',
      condition: 'Condition',
      measured: 'Measured',
    },
    added: 'added {when}',
    notAnalysed: 'Not analysed',
    deleteLabel: 'Delete {name}',
    deleteTitle: 'Delete measurement',
    deleteQuestion: 'Delete “{name}”?',
    deleteBody: 'The measurement, its analyses and its annotations are removed for good.',
    noMatch: 'No measurement matches those filters.',
    empty: {
      title: 'Start with a measurement',
      body: 'Upload a VIBXPERT / Omnitrend {odx} export, or a {csv} table from another instrument. The sweep opens as a 3D waterfall, rated right away.',
      action: 'Upload a measurement',
      samples: 'Load sample data',
      samplesHint:
        'The sample data is a made-up decanter with three run-ups, for looking around. You can delete it at any time.',
    },
  },

  upload: {
    title: 'Upload measurements',
    intro:
      'Upload VIBXPERT / Omnitrend {odx} exports, or {csv} tables from other instruments. Each is analysed and rated as it comes in.',
    drop: 'Drop measurements here, or browse',
    more: 'Drop more here, or browse',
    limit: 'Several at once if you like, up to {max_mb} MB each',
    wrongType: 'Only .odx exports and .csv tables can be read, not {files}.',
    tooLarge: 'Larger than {max_mb} MB: {files}.',
    files: 'Files',
    remove: 'Remove {name}',
    open: 'Open',
    table: {
      title: 'What a CSV table has to look like',
      shape:
        'The first row holds the frequencies in Hz, in even steps, and the first column the speeds in rpm. Each cell is the vibration velocity at that speed and frequency, in mm/s RMS.',
      corner: 'rpm',
      cells:
        'Semicolons, tabs or commas separate the cells, as Excel saves them. A table with the speeds across works too, if its first cell says “Hz”.',
    },
    name: 'Name',
    namePlaceholder: 'Taken from the file name if left empty',
    progress: 'Uploading… {percent}%',
    reading: 'Analysing…',
    submit: 'Upload and analyse',
    submitMany: 'Upload and analyse {count}',
    submitting: 'Uploading…',
    machine: 'Machine',
    machineAuto: 'Recognise from the file',
    machineHint:
      'A profile whose match patterns appear in the file’s path or name is chosen by itself; without one, the generic profile is used.',
    manageMachines: 'Machine profiles',
    pointHint:
      'Only measurements at the same point are compared. One that is not listed can be entered later, under Machine.',
  },

  machines: {
    title: 'Machines',
    intro:
      'What the analysis knows about each machine: its drive train as parameters and speed formulas, its operating points, structural modes and known resonance zones. Profiles are your data, kept with your account.',
    import: 'Import…',
    importing: 'Importing…',
    importHint:
      'Import a profile file (.json) that was exported here or in another installation of CentriMinds.',
    new: 'New profile',
    fromTemplate: 'Start from a template',
    fromTemplateHint:
      'The drive train’s formulas with example values; enter your machine’s values in the editor.',
    builtin: 'Built in',
    components: { one: '{count} component', other: '{count} components' },
    recognises: 'Recognises files containing {patterns}',
    duplicate: 'Duplicate {name}',
    export: 'Export {name} as JSON',
    delete: 'Delete {name}',
    deleteQuestion: 'Delete the profile “{name}”?',
    deleteUnused:
      'No measurement uses it. It cannot be brought back; export it first to keep a copy.',
    deleteUsed: {
      one: '{count} measurement uses it and will fall back to the generic profile. It cannot be brought back; export it first to keep a copy.',
      other:
        '{count} measurements use it and will fall back to the generic profile. It cannot be brought back; export it first to keep a copy.',
    },
    copyName: '{name} (copy)',
    imported: { one: '{count} profile imported', other: '{count} profiles imported' },
    importedFrom: 'from {source}',
    assigned: {
      one: 'now used by {count} measurement it recognised',
      other: 'now used by {count} measurements it recognised',
    },
  },

  /** The machine profile editor (/machines/:id). */
  profile: {
    notFoundTitle: 'Profile not found',
    notFoundText: 'It may have been deleted, or it belongs to another account.',
    builtinNote: 'Built in and read-only. Duplicate it to make your own.',
    unsaved: 'Unsaved changes',
    saved: 'All changes saved',
    export: 'Export as JSON',
    duplicate: 'Duplicate',
    delete: 'Delete profile',
    revert: 'Revert',
    problems: {
      one: 'The profile cannot be saved yet: {count} problem',
      other: 'The profile cannot be saved yet: {count} problems',
    },
    general: 'General',
    generalHint: 'How the profile is named and recognised.',
    name: 'Name',
    machineType: 'Machine type',
    machineTypePlaceholder: 'e.g. Decanter centrifuge',
    patterns: 'Match patterns',
    patternsHint:
      'Text in an export’s path or file name that identifies this machine, separated by commas. The longest match wins.',
    description: 'Description',
    limits: 'Vibration limits',
    limitsHint:
      'What the machine’s manual permits on the housings of its main bearings, in mm/s RMS. All of its measurements are rated against it. Empty: general limits after ISO\u00a020816-1 (shown faintly).',
    parameters: 'Parameters',
    parametersHint:
      'Named values the formulas use: gear ratios, pulley diameters, belt lengths. Mark those that change between measurements (differential speed, mains frequency) as per run: each measurement shows them to override.',
    key: 'Name in formulas',
    label: 'Label',
    value: 'Value',
    unit: 'Unit',
    runSpecific: 'Per run',
    runSpecificLabel: '{name} changes between measurements',
    remove: 'Remove {name}',
    addParameter: 'Add parameter',
    newParameter: 'New parameter',
    components: 'Components',
    componentsHint:
      'The parts that excite vibration, each with its speed as a formula. Order k of a component vibrates at k × speed / 60 Hz; lines closer than the measurement can resolve are drawn as one.',
    kind: 'Kind',
    kinds: {
      shaft: 'Shaft',
      belt: 'Belt',
      gear_mesh: 'Gear mesh',
      electrical: 'Electrical',
      other: 'Other',
    },
    formula: 'Speed (rpm)',
    formulaFor: 'Speed formula of {name}',
    maxOrder: 'Up to order',
    moveUp: 'Move up',
    moveDown: 'Move down',
    addComponent: 'Add component',
    newComponent: 'New component',
    formulaHelpTitle: 'How formulas work',
    formulaHelpN: 'n is the bowl speed in rpm — the speed an export records at every spectrum.',
    formulaHelpNames:
      'Use the parameters by their names, and the components declared above by theirs (e.g. 2 * belt).',
    formulaHelpOps:
      'Numbers, + − × / ** and brackets, pi, abs(), sign(), min(), max(), sqrt(). Nothing else runs, so a shared profile is safe to import.',
    formulaHelpOrders:
      'A negative speed is a direction of rotation; vibration sees its size, so −363 rpm and 363 rpm give the same lines.',
    formulaHelpKinds:
      'Electrical components (the mains) do not follow the speed: they are drawn dashed and left out of the resonance search.',
    points: 'Operating points and check',
    pointsHint:
      'Speeds the machine is specified at, with the values of the per-run parameters there. Each component’s speed is computed at every point. Enter the one its manual gives, and the two are compared.',
    component: 'Component',
    pointLabel: 'Name of the operating point',
    bowlRpm: 'Bowl rpm',
    manual: 'Manual',
    manualFor: 'Speed of {name} at {point} from the manual',
    differs: 'differs by {delta} rpm',
    matches: 'matches the manual',
    pointsNote:
      'Directions are not compared: a manual often lists sizes only. Where a formula and the manual disagree, check both: the manual can be wrong too.',
    addPoint: 'Add operating point',
    newPoint: 'Nominal',
    modes: 'Structural modes',
    modesHint:
      'Natural frequencies known from FE studies or tests. The waterfall draws them, and the analysis reports where the bowl crosses them.',
    modeName: 'Name',
    frequency: 'Frequency (Hz)',
    source: 'Source',
    addMode: 'Add structural mode',
    newMode: 'Rigid-body mode, vertical',
    newModeSource: 'FE modal analysis',
    zones: 'Known resonance zones',
    zonesHint:
      'Frequency ranges known to amplify vibration; every measurement of this machine shows them.',
    from: 'From (Hz)',
    to: 'To (Hz)',
    addZone: 'Add zone',
    newZone: 'Resonance zone',
  },

  settings: {
    intro: 'Choose how CentriMinds looks and works for you.',
    savedToAccount: 'Changes are saved to your account and follow you to every device.',
    savedHere: 'Changes are saved as you make them.',
    profile: {
      title: 'Profile',
      description: 'Your name as it appears in the account menu.',
      name: 'Name',
      email: 'Email',
      emailHint: 'You sign in with this address. It cannot be changed here.',
    },
    appearance: {
      title: 'Appearance',
      description: 'A dark or light look, or whichever your device uses.',
      dark: 'Dark',
      light: 'Light',
      system: 'System',
      systemHint: 'Follows your device',
    },
    language: {
      title: 'Language',
      description: 'The language of menus, labels and messages.',
      auto: 'Automatic ({language})',
      autoHint: 'Follows your browser',
    },
    view: {
      title: '3D view',
      description: 'Defaults for the 3D view. They apply when you open a measurement.',
      autoRotate: 'Auto-rotate when idle',
      autoRotateHint:
        'Turns slowly while you are not using it. Off by default if your device asks for less motion.',
      defaultView: 'Default view',
      defaultViewHint: 'How a measurement opens: in perspective or from above.',
      view3d: '3D',
      viewTop: 'Top view',
      scale: 'Amplitude scale',
      scaleHint: 'Log brings out small peaks next to large ones.',
      linear: 'Linear',
      log: 'Log',
      spread: 'Colour spread',
      spreadHint:
        'On the linear scale: Even colours in proportion to the amplitude; Balanced colours logarithmically, so small waves and their peaks show while heights stay true; Detail shows the noise as well.',
      spreadEven: 'Even',
      spreadBalanced: 'Balanced',
      spreadDetail: 'Detail',
      colormap: 'Surface colours',
      colormapHint:
        'Colour scheme of the waterfall and of the thumbnails in the list. Each has a dark and a light version, so quiet areas fade into the background and peaks stand out.',
    },
    security: {
      title: 'Security',
      description:
        'Change the password you sign in with. This signs you out on your other devices.',
      current: 'Current password',
      new: 'New password',
      confirm: 'Confirm new password',
      submit: 'Change password',
      submitting: 'Changing password…',
      changed: 'Your password has been changed. You are now signed out on your other devices.',
    },
    sessions: {
      title: 'Sessions',
      description:
        'Signed in on a shared or lost device? Sign out everywhere to end all your sessions, this one included.',
      submit: 'Sign out everywhere',
      submitting: 'Signing out…',
    },
  },
};
