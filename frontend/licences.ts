// Vite plugin: writes licences.txt next to index.html, with the licence of
// every package whose code is in the build. Most of them ask for that
// wherever a copy of their code goes: into the Docker image, the downloads and
// the browser. The About dialog links to it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Plugin } from 'vite';

/** In the build without being imported as a module: the base styles in the
 *  stylesheet. */
const PACKAGES = ['node_modules/tailwindcss'];

const LICENCE_FILE = /^(licen[cs]e|copying|notice)/i;

interface Package {
  name: string;
  version: string;
  license?: string;
  repository?: string | { url: string };
}

function licenceOf(folder: string): { name: string; text: string } {
  const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as Package;
  const texts = readdirSync(folder)
    .filter((file) => LICENCE_FILE.test(file))
    .map((file) => readFileSync(join(folder, file), 'utf8').trim());
  if (texts.length === 0) {
    // A few packages name their licence without including its text.
    if (!pkg.license) throw new Error(`${folder}: no licence found`);
    const { repository } = pkg;
    const source = typeof repository === 'string' ? repository : repository?.url;
    texts.push(`Licence: ${pkg.license}. Source: ${source ?? `npm package ${pkg.name}`}`);
  }
  return { name: `${pkg.name} ${pkg.version} (${pkg.license})`, text: texts.join('\n\n') };
}

export function licences(): Plugin {
  let root = '';
  return {
    name: 'licences',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    generateBundle(_options, bundle) {
      const folders = new Set(PACKAGES.map((p) => join(root, p)));
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const [id, { renderedLength }] of Object.entries(chunk.modules)) {
          const folder = /^\0?(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(id)?.[1];
          if (folder && renderedLength > 0) folders.add(folder);
        }
      }
      const rule = '─'.repeat(72);
      this.emitFile({
        type: 'asset',
        fileName: 'licences.txt',
        source: [
          'CentriMinds is under the MIT licence. Its web app contains the following\nsoftware by others, each under its own licence.\n',
          ...[...folders]
            .map(licenceOf)
            .sort((a, b) => a.name.localeCompare(b.name))
            .map(({ name, text }) => `${rule}\n${name}\n${rule}\n\n${text}\n`),
        ].join('\n'),
      });
    },
  };
}
