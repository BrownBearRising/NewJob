import { useEffect, useState } from 'preact/hooks';

/** „#/cv?job=abc“ → { path: '/cv', params: { job: 'abc' } } */
export function parseHash(hash: string): { path: string; params: Record<string, string> } {
  const [p, q = ''] = hash.replace(/^#/, '').split('?');
  return { path: p || '/', params: Object.fromEntries(new URLSearchParams(q)) };
}

/** Parameter der aktuellen Seite, z. B. routeParams().job */
export const routeParams = () => parseHash(location.hash).params;

export const useRoute = (): string => {
  const get = () => parseHash(location.hash).path;
  const [r, setR] = useState(get);
  useEffect(() => {
    const f = () => setR(get());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return r;
};
