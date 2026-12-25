import type { Messages } from '../en';

export const app: Messages['app'] = {
  shell: {
    home: 'CentriMinds by Protominds: Startseite',
    accountMenu: 'Kontomenü',
    signedIn: 'Angemeldet',
    thisComputer: 'Auf diesem Computer',
    restoring: 'Sitzung wird wiederhergestellt…',
  },

  brand: {
    newTab: '(öffnet in einem neuen Tab)',
  },

  about: {
    open: 'Über CentriMinds',
    body: 'Schwingungsanalyse für Dekanterzentrifugen. Frei und quelloffen, unter der MIT-Lizenz.',
    notice:
      'CentriMinds unterstützt das Urteil der Fachleute, die für eine Maschine verantwortlich sind. Es ersetzt weder die Grenzwerte des Herstellers noch die Schutzeinrichtungen der Maschine.',
    source: 'Quellcode und Dokumentation',
    releases: 'Versionen und Neuerungen',
    problem: 'Problem melden',
    licences: 'Lizenzen der enthaltenen Software',
  },

  errorPage: {
    unexpected: 'Ein unerwarteter Fehler ist aufgetreten.',
    reload: 'Neu laden',
  },

  auth: {
    tagline: 'Schwingungsanalyse für Dekanterzentrifugen.',
    heroTitle: 'Schwingungsanalyse für Dekanterzentrifugen – {em}.',
    heroEm: 'in 3D',
    heroBody:
      'Laden Sie einen Hochlauf hoch, als {odx}-Export aus VIBXPERT / Omnitrend oder als {csv}-Tabelle, und sehen Sie ihn als interaktives Wasserfalldiagramm, bewertet nach allgemeinen Schwingungsgrenzwerten oder denen Ihrer Maschine.',
    capabilities: {
      findings: 'Was auffällt, in klaren Sätzen',
      changes: 'Was sich seit der letzten Messung geändert hat',
      report: 'Ein Bericht zum Drucken',
    },
    name: 'Name',
    email: 'E-Mail-Adresse',
    emailPlaceholder: 'name@firma.de',
    password: 'Passwort',
    confirmPassword: 'Passwort bestätigen',
    display: 'Sprache und Darstellung',
    signIn: {
      title: 'Anmelden',
      subtitle: 'Willkommen zurück. Ihre Messungen warten auf Sie.',
      submit: 'Anmelden',
      submitting: 'Anmeldung läuft…',
      noAccount: 'Noch kein Konto?',
      createOne: 'Jetzt registrieren',
      needAccess: 'Noch kein Konto? Wer dieses CentriMinds betreibt, kann Ihnen eines anlegen.',
    },
    signUp: {
      title: 'Konto erstellen',
      subtitle: 'Ihre Messungen bleiben privat in Ihrem Konto.',
      firstTitle: 'CentriMinds einrichten',
      firstSubtitle: 'Hier gibt es noch kein Konto. Legen Sie Ihres an, um loszulegen.',
      closedSubtitle: 'Die Registrierung ist hier geschlossen.',
      closedBody:
        'Wer dieses CentriMinds betreibt, kann Ihnen ein Konto anlegen: mit dem Befehl {command}.',
      submit: 'Konto erstellen',
      submitting: 'Konto wird erstellt…',
      haveAccount: 'Sie haben bereits ein Konto?',
      signIn: 'Anmelden',
    },
    local: {
      title: 'CentriMinds noch einmal starten',
      subtitle: 'Es läuft auf diesem Computer und öffnet sich ohne Passwort.',
      body: 'Öffnen Sie das Programm CentriMinds erneut, auch wenn es noch läuft. Es bringt Sie angemeldet hierher.',
    },
  },

  password: {
    hint: 'Mindestens {min} Zeichen',
    tooShort: 'Das Passwort muss mindestens {min} Zeichen lang sein.',
    tooLong:
      'Das Passwort ist zu lang: höchstens {max} Zeichen, wobei Buchstaben wie ä oder é doppelt zählen.',
    mismatch: 'Die Passwörter stimmen nicht überein.',
  },

  dashboard: {
    count: { one: '{count} Messung', other: '{count} Messungen' },
    attention: 'davon {count} mit Alarm oder schlechter',
    searchPlaceholder: 'Namen, Dateien oder Maschinen suchen',
    searchLabel: 'Messungen durchsuchen',
    conditionLabel: 'Nach Zustand filtern',
    condition: {
      all: 'Alle Zustände',
      attention: 'Alarm oder schlechter',
      unrated: 'Nicht analysiert',
    },
    sortLabel: 'Sortierung',
    sort: {
      recent: 'Neu hinzugefügt',
      measured: 'Zuletzt gemessen',
      severity: 'Höchste Schwingung',
      name: 'Name (A–Z)',
    },
    columns: {
      spectrum: 'Spektrum',
      measurement: 'Messung',
      machine: 'Maschine',
      condition: 'Zustand',
      measured: 'Gemessen',
    },
    added: '{when} hinzugefügt',
    notAnalysed: 'Nicht analysiert',
    deleteLabel: '{name} löschen',
    deleteTitle: 'Messung löschen',
    deleteQuestion: '„{name}“ löschen?',
    deleteBody: 'Die Messung, ihre Analysen und Anmerkungen werden endgültig entfernt.',
    noMatch: 'Keine Messung entspricht diesen Filtern.',
    empty: {
      title: 'Beginnen Sie mit einer Messung',
      body: 'Laden Sie einen {odx}-Export aus VIBXPERT / Omnitrend hoch oder eine {csv}-Tabelle aus einem anderen Gerät. Die Messung öffnet sich als 3D-Wasserfall, sofort bewertet.',
      action: 'Messung hochladen',
      samples: 'Beispieldaten laden',
      samplesHint:
        'Die Beispieldaten sind ein erfundener Dekanter mit drei Hochläufen zum Ausprobieren. Sie können sie jederzeit löschen.',
    },
  },

  upload: {
    title: 'Messungen hochladen',
    intro:
      'Laden Sie {odx}-Exporte aus VIBXPERT / Omnitrend hoch oder {csv}-Tabellen aus anderen Geräten. Jede Messung wird beim Hochladen analysiert und bewertet.',
    drop: 'Messungen hier ablegen oder auswählen',
    more: 'Weitere hier ablegen oder auswählen',
    limit: 'Gern mehrere auf einmal, bis {max_mb} MB je Datei',
    wrongType: 'Lesbar sind nur .odx-Exporte und .csv-Tabellen, nicht {files}.',
    tooLarge: 'Größer als {max_mb} MB: {files}.',
    files: 'Dateien',
    remove: '{name} entfernen',
    open: 'Öffnen',
    table: {
      title: 'So muss eine CSV-Tabelle aussehen',
      shape:
        'Die erste Zeile enthält die Frequenzen in Hz in gleichen Schritten, die erste Spalte die Drehzahlen in U/min. Jede Zelle ist die Schwinggeschwindigkeit bei dieser Drehzahl und Frequenz, in mm/s effektiv (RMS).',
      corner: 'U/min',
      cells:
        'Semikolons, Tabulatoren oder Kommas trennen die Zellen, so wie Excel sie speichert. Die Drehzahlen dürfen auch nebeneinander stehen, wenn in der ersten Zelle „Hz“ steht.',
    },
    name: 'Name',
    namePlaceholder: 'Leer lassen, um den Dateinamen zu übernehmen',
    progress: 'Wird hochgeladen… {percent} %',
    reading: 'Wird analysiert…',
    submit: 'Hochladen und analysieren',
    submitMany: '{count} hochladen und analysieren',
    submitting: 'Wird hochgeladen…',
    machine: 'Maschine',
    machineAuto: 'Aus der Datei erkennen',
    machineHint:
      'Ein Profil, dessen Erkennungsmuster im Pfad oder Namen der Datei vorkommen, wird von selbst gewählt; ohne passendes Profil gilt das allgemeine.',
    manageMachines: 'Maschinenprofile',
    pointHint:
      'Verglichen werden nur Messungen an derselben Messstelle. Eine, die hier fehlt, lässt sich später unter „Maschine“ eintragen.',
  },

  machines: {
    title: 'Maschinen',
    intro:
      'Was die Analyse über jede Maschine weiß: ihren Antriebsstrang als Parameter und Drehzahlformeln, ihre Betriebspunkte, Strukturmoden und bekannten Resonanzbereiche. Profile sind Ihre Daten und bleiben in Ihrem Konto.',
    import: 'Importieren…',
    importing: 'Wird importiert…',
    importHint:
      'Importieren Sie eine Profildatei (.json), die hier oder in einer anderen CentriMinds-Installation exportiert wurde.',
    new: 'Neues Profil',
    fromTemplate: 'Mit einer Vorlage beginnen',
    fromTemplateHint:
      'Die Formeln des Antriebsstrangs mit Beispielwerten; tragen Sie im Editor die Werte Ihrer Maschine ein.',
    builtin: 'Eingebaut',
    components: { one: '{count} Komponente', other: '{count} Komponenten' },
    recognises: 'Erkennt Dateien mit {patterns}',
    duplicate: '{name} duplizieren',
    export: '{name} als JSON exportieren',
    delete: '{name} löschen',
    deleteQuestion: 'Das Profil „{name}“ löschen?',
    deleteUnused:
      'Keine Messung nutzt es. Es lässt sich nicht wiederherstellen; exportieren Sie es vorher, um eine Kopie zu behalten.',
    deleteUsed: {
      one: '{count} Messung nutzt es und fällt auf das allgemeine Profil zurück. Es lässt sich nicht wiederherstellen; exportieren Sie es vorher, um eine Kopie zu behalten.',
      other:
        '{count} Messungen nutzen es und fallen auf das allgemeine Profil zurück. Es lässt sich nicht wiederherstellen; exportieren Sie es vorher, um eine Kopie zu behalten.',
    },
    copyName: '{name} (Kopie)',
    imported: { one: '{count} Profil importiert', other: '{count} Profile importiert' },
    importedFrom: 'aus {source}',
    assigned: {
      one: 'jetzt von {count} erkannten Messung genutzt',
      other: 'jetzt von {count} erkannten Messungen genutzt',
    },
  },

  profile: {
    notFoundTitle: 'Profil nicht gefunden',
    notFoundText: 'Es wurde möglicherweise gelöscht oder gehört zu einem anderen Konto.',
    builtinNote: 'Eingebaut und schreibgeschützt. Duplizieren Sie es für ein eigenes.',
    unsaved: 'Ungespeicherte Änderungen',
    saved: 'Alle Änderungen gespeichert',
    export: 'Als JSON exportieren',
    duplicate: 'Duplizieren',
    delete: 'Profil löschen',
    revert: 'Verwerfen',
    problems: {
      one: 'Das Profil lässt sich noch nicht speichern: {count} Problem',
      other: 'Das Profil lässt sich noch nicht speichern: {count} Probleme',
    },
    general: 'Allgemein',
    generalHint: 'Wie das Profil heißt und erkannt wird.',
    name: 'Name',
    machineType: 'Maschinenart',
    machineTypePlaceholder: 'z. B. Dekanterzentrifuge',
    patterns: 'Erkennungsmuster',
    patternsHint:
      'Text im Pfad oder Dateinamen eines Exports, der diese Maschine kennzeichnet, durch Kommas getrennt. Der längste Treffer gewinnt.',
    description: 'Beschreibung',
    limits: 'Schwingungsgrenzwerte',
    limitsHint:
      'Was die Betriebsanleitung der Maschine an den Gehäusen der Hauptlager zulässt, in mm/s Effektivwert. Danach werden alle ihre Messungen bewertet. Leer: allgemeine Grenzwerte nach ISO\u00a020816-1 (blass angezeigt).',
    parameters: 'Parameter',
    parametersHint:
      'Benannte Werte, die die Formeln nutzen: Übersetzungen, Scheibendurchmesser, Riemenlängen. Markieren Sie, was sich zwischen Messungen ändert (Differenzdrehzahl, Netzfrequenz), als „je Lauf“: Jede Messung bietet es zum Überschreiben an.',
    key: 'Name in Formeln',
    label: 'Bezeichnung',
    value: 'Wert',
    unit: 'Einheit',
    runSpecific: 'Je Lauf',
    runSpecificLabel: '{name} ändert sich zwischen Messungen',
    remove: '{name} entfernen',
    addParameter: 'Parameter hinzufügen',
    newParameter: 'Neuer Parameter',
    components: 'Komponenten',
    componentsHint:
      'Die Teile, die Schwingungen anregen, jedes mit seiner Drehzahl als Formel. Die Ordnung k einer Komponente schwingt mit k × Drehzahl / 60 Hz; Linien, die die Messung nicht trennen kann, werden als eine gezeichnet.',
    kind: 'Art',
    kinds: {
      shaft: 'Welle',
      belt: 'Riemen',
      gear_mesh: 'Zahneingriff',
      electrical: 'Elektrisch',
      other: 'Sonstige',
    },
    formula: 'Drehzahl (U/min)',
    formulaFor: 'Drehzahlformel von {name}',
    maxOrder: 'Bis Ordnung',
    moveUp: 'Nach oben',
    moveDown: 'Nach unten',
    addComponent: 'Komponente hinzufügen',
    newComponent: 'Neue Komponente',
    formulaHelpTitle: 'So funktionieren Formeln',
    formulaHelpN:
      'n ist die Trommeldrehzahl in U/min – die Drehzahl, die ein Export zu jedem Spektrum aufzeichnet.',
    formulaHelpNames:
      'Verwenden Sie die Parameter und die weiter oben angelegten Komponenten über ihre Namen (z. B. 2 * belt).',
    formulaHelpOps:
      'Zahlen, + − × / ** und Klammern, pi, abs(), sign(), min(), max(), sqrt(). Sonst wird nichts ausgeführt, ein weitergegebenes Profil ist also sicher zu importieren.',
    formulaHelpOrders:
      'Eine negative Drehzahl ist eine Drehrichtung; die Schwingung sieht nur ihren Betrag, −363 und 363 U/min ergeben dieselben Linien.',
    formulaHelpKinds:
      'Elektrische Komponenten (das Netz) folgen nicht der Drehzahl: Sie werden gestrichelt gezeichnet und bei der Resonanzsuche ausgelassen.',
    points: 'Betriebspunkte und Abgleich',
    pointsHint:
      'Drehzahlen, für die die Maschine ausgelegt ist, mit den Werten der Parameter je Lauf dort. Die Drehzahl jeder Komponente wird an jedem Punkt berechnet. Tragen Sie die aus der Betriebsanleitung ein, und beide werden verglichen.',
    component: 'Komponente',
    pointLabel: 'Name des Betriebspunkts',
    bowlRpm: 'Trommel U/min',
    manual: 'Anleitung',
    manualFor: 'Drehzahl laut Betriebsanleitung für {name} bei {point}',
    differs: 'weicht um {delta} U/min ab',
    matches: 'stimmt mit der Anleitung überein',
    pointsNote:
      'Drehrichtungen werden nicht verglichen: Eine Betriebsanleitung nennt oft nur Beträge. Wo sie und die Formel abweichen, prüfen Sie beide: Auch die Anleitung kann irren.',
    addPoint: 'Betriebspunkt hinzufügen',
    newPoint: 'Nennbetrieb',
    modes: 'Strukturmoden',
    modesHint:
      'Eigenfrequenzen aus FE-Studien oder Versuchen. Der Wasserfall zeigt sie, und die Analyse meldet, wo die Trommel sie kreuzt.',
    modeName: 'Name',
    frequency: 'Frequenz (Hz)',
    source: 'Quelle',
    addMode: 'Strukturmode hinzufügen',
    newMode: 'Rigid-body mode, vertical',
    newModeSource: 'FE-Modalanalyse',
    zones: 'Bekannte Resonanzbereiche',
    zonesHint:
      'Frequenzbereiche, die Schwingungen bekanntermaßen verstärken; jede Messung dieser Maschine zeigt sie.',
    from: 'Von (Hz)',
    to: 'Bis (Hz)',
    addZone: 'Bereich hinzufügen',
    newZone: 'Resonanzbereich',
  },

  settings: {
    intro: 'Legen Sie fest, wie CentriMinds für Sie aussieht und arbeitet.',
    savedToAccount:
      'Änderungen werden in Ihrem Konto gespeichert und gelten auf allen Ihren Geräten.',
    savedHere: 'Änderungen werden sofort gespeichert.',
    profile: {
      title: 'Profil',
      description: 'Ihr Name, wie er im Kontomenü erscheint.',
      name: 'Name',
      email: 'E-Mail-Adresse',
      emailHint: 'Mit dieser Adresse melden Sie sich an. Sie kann hier nicht geändert werden.',
    },
    appearance: {
      title: 'Darstellung',
      description: 'Dunkel oder hell – oder so, wie Ihr Gerät eingestellt ist.',
      dark: 'Dunkel',
      light: 'Hell',
      system: 'System',
      systemHint: 'Folgt Ihrem Gerät',
    },
    language: {
      title: 'Sprache',
      description: 'Die Sprache von Menüs, Beschriftungen und Meldungen.',
      auto: 'Automatisch ({language})',
      autoHint: 'Folgt Ihrem Browser',
    },
    view: {
      title: '3D-Ansicht',
      description: 'Voreinstellungen für die 3D-Ansicht. Sie gelten, wenn Sie eine Messung öffnen.',
      autoRotate: 'Automatisch drehen, wenn unbenutzt',
      autoRotateHint:
        'Die Ansicht dreht sich langsam, solange Sie sie nicht bedienen. Standardmäßig aus, wenn Ihr Gerät weniger Bewegung wünscht.',
      defaultView: 'Standardansicht',
      defaultViewHint: 'Wie eine Messung geöffnet wird: perspektivisch oder von oben.',
      view3d: '3D',
      viewTop: 'Draufsicht',
      scale: 'Amplitudenskalierung',
      scaleHint: 'Logarithmisch macht kleine Spitzen neben großen sichtbar.',
      linear: 'Linear',
      log: 'Logarithmisch',
      spread: 'Farbverteilung',
      spreadHint:
        'Bei linearer Skalierung: Gleichmäßig färbt proportional zur Amplitude; Ausgewogen färbt logarithmisch, sodass kleine Wellen und ihre Spitzen sichtbar werden, während die Höhen maßstabsgetreu bleiben; Detail zeigt auch das Rauschen.',
      spreadEven: 'Gleichmäßig',
      spreadBalanced: 'Ausgewogen',
      spreadDetail: 'Detail',
      colormap: 'Oberflächenfarben',
      colormapHint:
        'Farbschema des Wasserfalldiagramms und der Vorschaubilder in der Liste. Jedes gibt es dunkel und hell: Ruhige Bereiche treten in den Hintergrund, Spitzen heben sich ab.',
    },
    security: {
      title: 'Sicherheit',
      description:
        'Ändern Sie das Passwort, mit dem Sie sich anmelden. Auf Ihren anderen Geräten werden Sie dabei abgemeldet.',
      current: 'Aktuelles Passwort',
      new: 'Neues Passwort',
      confirm: 'Neues Passwort bestätigen',
      submit: 'Passwort ändern',
      submitting: 'Passwort wird geändert…',
      changed: 'Ihr Passwort wurde geändert. Auf Ihren anderen Geräten sind Sie jetzt abgemeldet.',
    },
    sessions: {
      title: 'Sitzungen',
      description:
        'Auf einem gemeinsam genutzten oder verlorenen Gerät angemeldet? Melden Sie sich überall ab, um alle Ihre Sitzungen zu beenden, auch diese.',
      submit: 'Überall abmelden',
      submitting: 'Abmeldung läuft…',
    },
  },
};
