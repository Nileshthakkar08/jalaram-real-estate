import { Navbar } from '@/components/site/navbar';
import { Footer } from '@/components/site/footer';
import { FloatingActions } from '@/components/site/floating-actions';
import { PushPrompt } from '@/components/site/push-prompt';
import { SettingsProvider } from '@/lib/settings-context';
import { serverApi } from '@/lib/server-api';
import type { Locality } from '@/lib/types';
import { MobileAppNavigation } from '@/components/site/mobile-app-navigation';
import { PwaBootstrap } from '@/components/site/pwa-bootstrap';
import { PwaInstallPrompt } from '@/components/site/pwa-install-prompt';
import { CompareTray } from '@/components/home-quest/compare-tray';

export async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [settings, localities] = await Promise.all([
    serverApi.settings(),
    serverApi.maybe(serverApi.localities()).then((data) => data ?? [] as Locality[]),
  ]);

  return (
    <SettingsProvider value={settings}>
      <div className="public-site-shell">
        <Navbar />
        <PwaBootstrap />
        <main id="main" className="min-h-screen">{children}</main>
        <Footer settings={settings} localities={localities} />
        <FloatingActions />
        <PushPrompt />
        <CompareTray className="site-compare-tray" />
        <MobileAppNavigation />
        <PwaInstallPrompt />
      </div>
    </SettingsProvider>
  );
}
