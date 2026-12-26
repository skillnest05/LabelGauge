'use client';

import { useEffect, useState } from 'react';
import { isInstalledApp } from './installed';

/**
 * Starts the offline copy in an installed app, and says when a new version is ready. On the website
 * it does nothing, so visitors do not download files that they may never need.
 */
export function AppUpdates() {
  const [next, setNext] = useState<ServiceWorker>();

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const { serviceWorker } = navigator;
    const follow = (registration: ServiceWorkerRegistration) => {
      const offer = (worker: ServiceWorker | null) => {
        // Without a controller this is the first version, which has nothing to replace.
        if (worker?.state === 'installed' && serviceWorker.controller) setNext(worker);
      };
      offer(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const { installing } = registration;
        installing?.addEventListener('statechange', () => offer(installing));
      });
    };
    // Without the offline copy, everything still works as a website.
    const start = () =>
      void serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(follow, () => {});

    if (isInstalledApp()) start();
    else void serviceWorker.getRegistration().then((found) => found && follow(found));
    window.addEventListener('appinstalled', start);
    return () => window.removeEventListener('appinstalled', start);
  }, []);

  const update = () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
      once: true,
    });
    next?.postMessage('update');
  };

  return (
    <div role="status" className="no-print">
      {next && (
        <div className="wrap update-notice">
          <p>
            <strong>A new version is ready.</strong> Updating closes the label you have open.
          </p>
          <button type="button" className="button small" onClick={update}>
            Update now
          </button>
        </div>
      )}
    </div>
  );
}
