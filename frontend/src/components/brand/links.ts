const REPOSITORY = 'https://github.com/protominds-io/centriminds';

/** Where the product and its vendor are found outside the app. */
export const LINKS = {
  vendor: 'https://www.protominds.io/',
  source: REPOSITORY,
  releases: `${REPOSITORY}/releases`,
  problem: `${REPOSITORY}/issues/new/choose`,
  /** Written into every build (vite.config.ts). */
  licences: '/licences.txt',
};
