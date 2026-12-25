// Messages for the backend's error codes ({detail, code, params}); see
// backend/app/errors.py. FormError falls back to the server's English detail
// for a code that is not listed here. `generic` and `network` are the
// client's own (lib/errorMessage.ts, api/client.ts).
export const errors = {
  generic: 'Something went wrong. Please try again.',
  network: 'CentriMinds does not answer. Check your connection, and that it is still running.',
  not_authenticated: 'Your session has ended. Please sign in again.',
  registration_disabled: 'Sign-up is closed. Ask your administrator for an account.',
  not_invited: 'This email address is not on the sign-up list. Ask your administrator to add it.',
  email_taken: 'An account with this email address already exists.',
  invalid_credentials: 'Email or password is incorrect.',
  account_disabled: 'This account is disabled.',
  invalid_ticket: 'This start link was used before, or is too old. Start CentriMinds once more.',
  rate_limited: 'Too many attempts. Please wait {retry_after} seconds and try again.',
  wrong_password: 'The current password is incorrect.',
  project_not_found: 'Measurement not found.',
  analysis_not_found: 'Analysis not found.',
  file_too_large: 'The file is larger than {max_mb} MB.',
  odx_parse_failed: 'This file could not be read as a VIBXPERT .odx export ({reason}).',
  csv_no_table:
    'No table of spectra found. The first row needs the frequencies in Hz, the first column the speeds in rpm.',
  csv_not_a_number: 'Row {row}, column {column} is not a number: “{value}”.',
  csv_row_length: 'Row {row} has {found} cells, but the first row has {expected}.',
  csv_negative:
    'Row {row}, column {column} is negative. The table needs vibration velocity in mm/s RMS, not decibels.',
  csv_speed: 'A speed cannot be negative: {value} rpm.',
  csv_frequencies:
    'The frequencies must rise in even steps, from 0 Hz or above. Look at {value} Hz.',
  profile_not_found: 'Machine profile not found.',
  profile_builtin: 'Built-in profiles cannot be changed; duplicate one to edit it.',
  invalid_profile: 'The machine profile is not valid.',
  import_unreadable: 'This file cannot be imported: it is not a machine profile (.json).',
  profile_formula_error: 'The machine profile cannot be evaluated ({reason}).',
  annotation_not_found: 'Annotation not found.',
  annotation_read_only:
    'The analysis’s own findings cannot be changed; keep one as an annotation instead.',
  invalid_sensor_direction: 'Unknown sensor direction: {value}.',
  odx_missing: 'The measurement file is missing on the server.',
  odx_corrupt: 'The stored measurement file is damaged ({reason}).',
  not_ratable:
    'The spectra have no lines between {band_lo_hz} and {band_hi_hz} Hz, so this measurement cannot be rated against vibration limits.',
  invalid_status: 'Unknown status: {value}.',
  invalid_analysis_type: 'Unknown analysis type: {value}.',
  invalid_annotation_author: 'Unknown annotation author: {value}.',
  invalid_annotation_type: 'Unknown annotation type: {value}.',
};
