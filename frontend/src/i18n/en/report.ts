// The printable report of a measurement (pages/Report.tsx). What it shares
// with the workspace keeps the workspace's texts.
export const report = {
  title: 'Vibration report',
  back: 'Back to the measurement',
  print: 'Print or save as PDF',
  preparing: 'Preparing the report…',
  rating: 'Rating',
  spectrum: 'Spectrum at {rpm}',
  map: 'Spectra over speed',
  mapNote: 'Lines that rise with the speed come from the machine’s parts, upright ones do not.',
  mapZones: 'Dashed: likely resonances.',
  highestAt: 'Each at its highest, over all speeds.',
  annotations: 'Annotations',
  /** Under the rating: what is rated, and where the limits apply. */
  basis:
    'Overall vibration velocity from {band}. The limits apply to measurements on the housings of the main bearings.',
};
