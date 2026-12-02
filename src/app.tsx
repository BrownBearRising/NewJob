import { useEffect, useState } from 'preact/hooks';
import { hasVault, isUnlocked, lock as lockNow, onChange } from './store';
import { onSyncState, startAutoSync, stopAutoSync, type SyncState } from './autosync';

const lock = () => void stopAutoSync().finally(lockNow);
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
  const [sync, setSync] = useState<SyncState>({ status: 'off' });
  useEffect(() => onSyncState(setSync), []);
  useEffect(() => {
    if (unlocked) void startAutoSync();
  }, [unlocked]);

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
        <span class="row" style="gap:8px">
          {sync.status !== 'off' && (
            <span class={'muted sync-' + sync.status} title={sync.error ?? ''}>
              {sync.status === 'syncing' ? '☁ …' : sync.status === 'error' ? '⚠ Sync' : sync.status === 'ok' ? `☁ ${new Date(sync.at!).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : '☁'}
            </span>
          )}
          <button class="ghost" onClick={lock} aria-label="Sperren">🔒 Sperren</button>
        </span>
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
