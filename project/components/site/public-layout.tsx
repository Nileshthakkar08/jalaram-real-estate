import { Navbar } from '@/components/site/navbar';
import { Footer } from '@/components/site/footer';
import { FloatingActions } from '@/components/site/floating-actions';
import { PushPrompt } from '@/components/site/push-prompt';
import { SettingsProvider } from '@/lib/settings-context';
import { serverApi } from '@/lib/server-api';
import type { Locality } from '@/lib/types';

export async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [settings, localities] = await Promise.all([
    serverApi.settings(),
    serverApi.maybe(serverApi.localities()).then((data) => data ?? [] as Locality[]),
  ]);

  return (
    <SettingsProvider value={settings}>
      <Navbar />
      <main id="main" className="min-h-screen">{children}</main>
      <Footer settings={settings} localities={localities} />
      <FloatingActions />
      <PushPrompt />
    </SettingsProvider>
  );
}
