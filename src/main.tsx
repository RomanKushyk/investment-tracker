import './zod-jitless';

// Cyrillic-capable, which is the first thing asked of either face: Ukrainian is
// the default language, so a face without it drops the whole app into a system
// fallback (*Language, numbers, fonts*). Each stylesheet below is the aggregate
// for its weight, every `@font-face` behind its own `unicode-range`, so the
// browser fetches Cyrillic only for the pages that use it. The weights are the
// ones the type roles name (`type.md` § Signed).
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import './index.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { AppToaster } from './app/AppToaster';
import { publishKeyboardInset } from './app/keyboard-inset';
import { listenForSwipes } from './app/route-exit';
import { holdReloadedPlace, keepShellPlaces, keyThisEntry } from './app/scroll-store';
import { timeReads } from './hooks/loading';
import { queryClient } from './lib/api';
import { routes } from './routes';

// Before the router, so a swipe's popstate is read ahead of its commit (`route-exit.ts`).
listenForSwipes();
// Before the router, which keys every entry without one `default`: each fresh load would share it.
keyThisEntry();
const router = createBrowserRouter(routes);
// Before the first render: `RouterProvider` subscribes as it mounts, and a Back's commit can flush
// inside the router's listener, so a later subscriber would read the page it came to.
keepShellPlaces(router);

// Before the first render, and outside it: `--keyboard-inset` is read by CSS on
// three surfaces and written by nothing else (app/keyboard-inset.ts).
publishKeyboardInset();
// Before the first render, as the shell's `ScrollRestoration` reads its places as it mounts, and
// after the entry is keyed, which the reloaded place is held under.
holdReloadedPlace();
// Before the first render, so a screen that comes back to a read knows when it began.
timeReads(queryClient.getQueryCache());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <AppToaster />
    </QueryClientProvider>
  </StrictMode>,
);
