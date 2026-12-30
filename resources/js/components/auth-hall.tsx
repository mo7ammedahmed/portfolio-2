import { router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { useAppearance } from '@/hooks/use-appearance';
import { canWalk } from '@/lib/can-walk';
import type { AnimationSettings } from '@/lib/can-walk';
import { getSolidColor } from '@/lib/color-utils';

type HallProps = AnimationSettings & {
    works: { name_ar: string; name_en: string; image_url: string | null }[];
};

/** The site's 3D works hall behind the form: typing steps closer, signing in walks to the door. */
export default function AuthHall({
    form,
    ar,
}: {
    form: RefObject<HTMLElement | null>;
    ar: boolean;
}) {
    const {
        hall: settings,
        portfolioTheme: theme,
        profileImageUrl: portrait,
    } = usePage().props as {
        hall?: HallProps | null;
        profileImageUrl: string | null;
        portfolioTheme: ReturnType<typeof usePage>['props']['portfolioTheme'];
    };
    const day = useAppearance().resolvedAppearance === 'light';
    const canvas = useRef<HTMLCanvasElement>(null);
    // The scene is built once; a visit that fails brings new props, not a new hall.
    const scene = JSON.stringify([settings, theme, portrait, ar, day]);
    const [live, setLive] = useState('');

    useEffect(() => {
        const element = canvas.current;
        const card = form.current;
        const [hall, colors, photo, mirrored, light] = JSON.parse(scene) as [
            typeof settings,
            typeof theme,
            typeof portrait,
            boolean,
            boolean,
        ];

        if (!element || !card || !hall || !colors || !canWalk(hall)) {
            return;
        }

        const stop = new AbortController();
        const { signal } = stop;
        const flatten = () => setLive('');
        element.addEventListener('webglcontextlost', flatten, { signal });

        import('./portfolio/hall-scene')
            .then(({ createHall }) => {
                if (signal.aborted) {
                    return;
                }

                const calm = matchMedia('(prefers-reduced-motion: reduce)');
                const accent = getSolidColor(
                    light
                        ? colors.theme_light_accent
                        : colors.theme_dark_accent,
                );
                const view = createHall(element, {
                    colors: {
                        room: getSolidColor(
                            light
                                ? colors.theme_light_background
                                : colors.theme_dark_background,
                        ),
                        text: getSolidColor(
                            light
                                ? colors.theme_light_foreground
                                : colors.theme_dark_foreground,
                        ),
                        lamp: accent,
                        door: light
                            ? accent
                            : getSolidColor(colors.theme_light_surface),
                    },
                    day: light,
                    pictures: hall.works.map((work) => ({
                        src: work.image_url,
                        name: mirrored ? work.name_ar : work.name_en,
                    })),
                    portrait: photo,
                    side: mirrored ? -1 : 1,
                    // The form stands beside the hall, so its middle moves over.
                    aside: mirrored ? 0.18 : -0.18,
                    still: calm.matches,
                    pointer: hall.animation_pointer !== false,
                });
                let leaving = false;
                const walk = () =>
                    view.walk(
                        ['entrance', 'door'],
                        // Reduced motion keeps to whole stops: it stays at the entrance.
                        calm.matches
                            ? 0
                            : leaving
                              ? 1
                              : card.contains(document.activeElement)
                                ? 0.36
                                : 0,
                    );
                const run = () => view.run(!document.hidden);
                const size = new ResizeObserver(() => view.resize());
                const visits = [
                    router.on('start', () => {
                        leaving = true;
                        walk();
                    }),
                    router.on('finish', () => {
                        leaving = false;
                        walk();
                    }),
                ];
                size.observe(element);
                view.resize();
                walk();
                run();
                card.addEventListener('focusin', walk, { signal });
                card.addEventListener('focusout', () => setTimeout(walk), {
                    signal,
                });
                document.addEventListener('visibilitychange', run, { signal });
                calm.addEventListener(
                    'change',
                    () => {
                        view.setStill(calm.matches);
                        walk();
                    },
                    { signal },
                );
                signal.addEventListener('abort', () => {
                    visits.forEach((off) => off());
                    size.disconnect();
                    view.dispose();
                });
                setLive(scene);
            })
            // No 3D after all: the studio's soft light stays behind the form.
            .catch(flatten);

        return () => stop.abort();
    }, [scene, form]);

    return (
        <canvas
            // A used WebGL canvas cannot start again.
            key={scene}
            ref={canvas}
            className="studio-auth-hall"
            data-live={live === scene ? '' : undefined}
            aria-hidden="true"
        />
    );
}
