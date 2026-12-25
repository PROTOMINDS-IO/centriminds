// German. Typed against the English messages: a missing key does not compile.
// The user is addressed formally ("Sie").
import type { Messages } from '../en';
import { app } from './app';
import { common, units } from './common';
import { colormaps, sources, zones } from './domain';
import { errors } from './errors';
import { findings } from './findings';
import { history } from './history';
import { names } from './names';
import { report } from './report';
import { workspace } from './workspace';

export const de: Messages = {
  common,
  units,
  zones,
  sources,
  colormaps,
  errors,
  app,
  findings,
  history,
  names,
  report,
  workspace,
};
