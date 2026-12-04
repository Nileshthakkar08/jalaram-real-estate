'use client';

import { RefreshCw } from 'lucide-react';

export function OfflineRetry() {
  return <button type="button" onClick={() => window.location.reload()} className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#07563b] px-5 text-sm font-semibold text-white"><RefreshCw className="h-4 w-4" /> Try again</button>;
}
