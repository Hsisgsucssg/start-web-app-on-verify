import { useEffect, useState } from 'react';
import { resolveDisplayUri } from './fileOps';

const CACHE_PREFIX = 'formfit-cache://';

function isDirect(uri: string | undefined): boolean {
  return !uri || !uri.startsWith(CACHE_PREFIX);
}

/**
 * A uri React Native's <Image> can render right now. Native files and blob URLs
 * pass through unchanged; browser-stored files are resolved to an object URL.
 */
export function useDisplayUri(uri: string | undefined): string {
  const [resolved, setResolved] = useState<{ uri: string; value: string } | null>(null);

  useEffect(() => {
    if (isDirect(uri) || !uri) return;
    let alive = true;
    resolveDisplayUri(uri)
      .then((value) => {
        if (alive) setResolved({ uri, value });
      })
      .catch(() => {
        if (alive) setResolved({ uri, value: '' });
      });
    return () => {
      alive = false;
    };
  }, [uri]);

  if (isDirect(uri)) return uri ?? '';
  return resolved && resolved.uri === uri ? resolved.value : '';
}
