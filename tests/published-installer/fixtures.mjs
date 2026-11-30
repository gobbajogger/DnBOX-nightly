import {existsSync} from 'node:fs';
import {isAbsolute, relative, resolve, sep} from 'node:path';

// Firmware binaries remain in the separate gh-pages checkout. Resolve only
// when a test actually needs an artifact; absent fixtures are failures, not skips.
export function publishedArtifactPath(pathname) {
  const configuredRoot = process.env.DNBOX_PAGES_ROOT;
  if (!configuredRoot) {
    throw new Error('DNBOX_PAGES_ROOT is required for published firmware fixtures. ' +
      'Run DNBOX_PAGES_ROOT=../nightly node --test tests/published-installer/*.test.mjs ' +
      'with the gh-pages checkout at that path.');
  }
  const root = resolve(configuredRoot);
  const artifact = resolve(root, pathname.replace(/^\/+/, ''));
  const inside = relative(root, artifact);
  if (!inside || inside === '..' || inside.startsWith('..' + sep) || isAbsolute(inside)) {
    throw new Error('Firmware fixture path is outside DNBOX_PAGES_ROOT: ' + pathname);
  }
  if (!existsSync(artifact)) {
    throw new Error('Published firmware fixture is missing: ' + artifact +
      '. DNBOX_PAGES_ROOT must name a gh-pages checkout containing the catalogue artifacts.');
  }
  return artifact;
}
