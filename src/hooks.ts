import { useEffect, useState } from 'preact/hooks';
import { list, onChange, type Doc } from './store';

/** Lädt alle Dokumente eines Typs und aktualisiert bei Änderungen. */
export function useDocs<T>(type: string): Doc<T>[] {
  const [docs, setDocs] = useState<Doc<T>[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => list<T>(type).then((d) => alive && setDocs(d)).catch(() => {});
    load();
    const off = onChange(load);
    return () => {
      alive = false;
      off();
    };
  }, [type]);
  return docs;
}
