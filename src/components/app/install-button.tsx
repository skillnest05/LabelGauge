'use client';

import { useState } from 'react';
import { isInstalledApp } from './installed';

const MESSAGES = {
  started: 'Your device is adding LabelGauge. Look for its icon with your other apps.',
  installed: 'You are already using the installed app.',
  steps: 'This browser has no install button. Follow the steps for your device below.',
};

export function InstallButton() {
  const [message, setMessage] = useState('');

  const install = async () => {
    const { installPrompt } = window;
    if (isInstalledApp()) return setMessage(MESSAGES.installed);
    if (!installPrompt) return setMessage(MESSAGES.steps);
    // A browser lets each prompt be used once.
    window.installPrompt = undefined;
    const { outcome } = await installPrompt.prompt();
    setMessage(outcome === 'accepted' ? MESSAGES.started : '');
  };

  return (
    <div className="stack tight">
      <div className="actions">
        <button type="button" className="button primary" onClick={() => void install()}>
          Install the app
        </button>
      </div>
      <p role="status" className="install-message">
        {message}
      </p>
    </div>
  );
}
