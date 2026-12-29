import { router } from '@inertiajs/react';

type AnalyticsEvent = 'start' | 'pageview' | 'heartbeat' | 'end';

const SESSION_KEY = 'portfolio.analytics.session';
const SECONDS_KEY = 'portfolio.analytics.seconds';
const heartbeatInterval = 15_000;

const uuid = (): string =>
    typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (value) =>
              (
                  Number(value) ^
                  (crypto.getRandomValues(new Uint8Array(1))[0] &
                      (15 >> (Number(value) / 4)))
              ).toString(16),
          );

/** The home page and the case studies; sign-in and studio pages are not traffic. */
const isPublic = (path: string): boolean =>
    path === '/' || path.startsWith('/work/');

export function initializeVisitorAnalytics(): void {
    if (typeof window === 'undefined' || navigator.doNotTrack === '1') {
        return;
    }

    const csrfToken =
        document
            .querySelector<HTMLMetaElement>('meta[name="csrf-token"]')
            ?.getAttribute('content') ?? '';
    const sessionId = sessionStorage.getItem(SESSION_KEY) ?? uuid();
    const initialUrl = new URL(window.location.href);
    const referrer =
        document.referrer &&
        new URL(document.referrer).origin !== initialUrl.origin
            ? document.referrer
            : null;

    sessionStorage.setItem(SESSION_KEY, sessionId);

    let page: { id: string; path: string; since: number } | null = null;
    // Seconds with a public page actually on screen, not in a background tab.
    let seconds = Number(sessionStorage.getItem(SECONDS_KEY)) || 0;
    let last = performance.now();
    let watching = false;

    const count = (): void => {
        const now = performance.now();

        if (watching) {
            seconds += (now - last) / 1000;
            sessionStorage.setItem(SECONDS_KEY, String(seconds));
        }

        last = now;
        watching = page !== null && document.visibilityState === 'visible';
    };

    const send = (event: AnalyticsEvent, beacon = false): void => {
        count();

        if (!page) {
            return;
        }

        const data = {
            event,
            session_id: sessionId,
            page_id: page.id,
            path: page.path,
            title: document.title,
            referrer,
            duration_seconds: Math.min(Math.round(seconds), 86_400),
            page_duration_seconds: Math.min(
                Math.round(seconds - page.since),
                86_400,
            ),
            language: navigator.language,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            screen_width: window.screen.width,
            screen_height: window.screen.height,
            utm_source: initialUrl.searchParams.get('utm_source'),
            utm_medium: initialUrl.searchParams.get('utm_medium'),
            utm_campaign: initialUrl.searchParams.get('utm_campaign'),
        };

        if (beacon && navigator.sendBeacon) {
            const formData = new FormData();
            formData.set('_token', csrfToken);

            Object.entries(data).forEach(([key, value]) => {
                if (value !== null) {
                    formData.set(key, String(value));
                }
            });

            navigator.sendBeacon('/analytics/collect', formData);

            return;
        }

        void fetch('/analytics/collect', {
            method: 'POST',
            credentials: 'same-origin',
            keepalive: event === 'end',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': csrfToken,
            },
            body: JSON.stringify(data),
        }).catch(() => undefined);
    };

    // Inertia also reports the first page and reloads of the same one:
    // only another address is another view.
    const enter = (event: AnalyticsEvent): void => {
        const path = window.location.pathname;

        if (page?.path === path) {
            return;
        }

        send('end');
        page = isPublic(path) ? { id: uuid(), path, since: seconds } : null;
        send(event);
    };

    enter('start');
    router.on('navigate', () => enter('pageview'));

    window.setInterval(() => {
        if (document.visibilityState === 'visible') {
            send('heartbeat');
        }
    }, heartbeatInterval);
    // Phones often close a tab without another word, so report on hiding too.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            send('heartbeat', true);
        } else {
            count();
        }
    });
    window.addEventListener('pagehide', () => send('end', true));
}
