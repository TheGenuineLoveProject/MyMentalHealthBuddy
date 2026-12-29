import paths from '../spaPaths.generated.mjs';

const fixed = new Set(paths.filter(path => !path.includes(':')).map(path => path.toLowerCase()));
const dynamic = paths.filter(path => path.includes(':')).map(path => path.toLowerCase().split('/'));

export function isClientPath(path) {
  const key = path.toLowerCase().replace(/\/$/, '') || '/';
  if (fixed.has(key) || key.startsWith('/blog/')) return true;
  const parts = key.split('/');
  return dynamic.some(pattern => parts.length === pattern.length &&
    pattern.every((part, i) => part.startsWith(':') ? !!parts[i] : parts[i] === part));
}
