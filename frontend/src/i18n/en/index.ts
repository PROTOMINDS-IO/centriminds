// English: the source language. Every key the app uses is defined here.
import { app } from './app';
import { common, units } from './common';
import { colormaps, sources, zones } from './domain';
import { errors } from './errors';
import { findings } from './findings';
import { history } from './history';
import { names } from './names';
import { report } from './report';
import { workspace } from './workspace';

export const en = {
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

export type Messages = typeof en;
