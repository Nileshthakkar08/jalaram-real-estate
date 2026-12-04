'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function PwaInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(localStorage.getItem('aapnu-install-dismissed') === '1');
    const onPrompt = (event: Event) => { event.preventDefault(); setPromptEvent(event as InstallPromptEvent); };
    const onInstalled = () => { setPromptEvent(null); setDismissed(true); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled); };
  }, []);

  if (!promptEvent || dismissed) return null;
  const install = async () => {
    await promptEvent.prompt();
    const result = await promptEvent.userChoice;
    if (result.outcome === 'accepted') setPromptEvent(null);
  };
  const dismiss = () => { localStorage.setItem('aapnu-install-dismissed', '1'); setDismissed(true); };

  return <aside className="pwa-install-card" aria-label="Install AAPNU HOMES"><div><strong>Take AAPNU HOMES with you</strong><span>Add the app for quicker access.</span></div><button type="button" className="pwa-install-action" onClick={install}><Download className="h-4 w-4" /> Install</button><button type="button" onClick={dismiss} className="pwa-install-dismiss" aria-label="Dismiss install prompt"><X className="h-4 w-4" /></button></aside>;
}
