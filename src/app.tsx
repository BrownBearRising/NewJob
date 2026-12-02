import { useEffect, useState } from 'preact/hooks';
import { hasVault, isUnlocked, lock, onChange } from './store';
import { useRoute } from './router';
import { LockScreen } from './pages/LockScreen';
import { Dashboard } from './pages/Dashboard';
import { Jobs } from './pages/Jobs';
import { Inbox } from './pages/Inbox';
import { Cv } from './pages/Cv';
import { Analyse } from './pages/Analyse';
import { RadarSettings } from './pages/RadarSettings';
import { Settings } from './pages/Settings';

const AUTO_LOCK_MS = 10 * 60 * 1000;

export function App() {
  const [unlocked, setUnlocked] = useState(isUnlocked());
  const [vault, setVault] = useState<boolean | null>(null);
  const route = useRoute();

  useEffect(() => {
    const sync = () => setUnlocked(isUnlocked());
    hasVault().then(setVault);
    return onChange(() => {
      sync();
      hasVault().then(setVault);
    });
  }, []);

  // Auto-Sperre bei Inaktivität
  useEffect(() => {
    if (!unlocked) return;
    let t = setTimeout(lock, AUTO_LOCK_MS);
    const reset = () => {
      clearTimeout(t);
      t = setTimeout(lock, AUTO_LOCK_MS);
    };
    const evs = ['pointerdown', 'keydown', 'scroll'] as const;
    evs.forEach((e) => addEventListener(e, reset, { passive: true }));
    return () => {
      clearTimeout(t);
      evs.forEach((e) => removeEventListener(e, reset));
    };
  }, [unlocked]);

  if (vault === null) return null;
  if (!unlocked) return <LockScreen hasVault={vault} />;

  const nav = [
    ['/', 'Übersicht'],
    ['/inbox', 'Inbox'],
    ['/jobs', 'Bewerbungen'],
    ['/cv', 'Lebenslauf'],
    ['/settings', 'Einstellungen'],
  ] as const;

  return (
    <div class="shell">
      <header class="top no-print">
        <strong>Bewerbungs-Manager</strong>
        <button class="ghost" onClick={lock} aria-label="Sperren">🔒 Sperren</button>
      </header>
      <main>
        {route === '/' && <Dashboard />}
        {route === '/inbox' && <Inbox />}
        {route === '/radar' && <RadarSettings />}
        {route === '/jobs' && <Jobs />}
        {route === '/cv' && <Cv />}
        {route === '/analyse' && <Analyse />}
        {route === '/settings' && <Settings />}
      </main>
      <nav class="tabs no-print" aria-label="Hauptnavigation">
        {nav.map(([href, label]) => (
          <a href={`#${href}`} class={route === href ? 'active' : ''}>{label}</a>
        ))}
      </nav>
    </div>
  );
}
