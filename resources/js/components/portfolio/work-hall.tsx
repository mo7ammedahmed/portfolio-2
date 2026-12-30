import { Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { projectRepositories } from '@/lib/project-repositories';
import type { PortfolioProfile, PortfolioProject } from '@/types';
import type { Hall, Stop } from './hall-scene';
import { ProjectImage } from './project-details';
import { ProjectQuickView } from './project-quick-view';
import { localized } from './public-layout';
import type { Locale } from './public-layout';

/** The projects as screens in a hall that wears the page's theme; the door at the end leads to contact. */
export function WorkHall({
    projects,
    profile,
    day,
    locale,
    heading,
    hint,
    door,
}: {
    projects: PortfolioProject[];
    profile: PortfolioProfile;
    day: boolean;
    locale: Locale;
    heading: ReactNode;
    hint: string;
    door: ReactNode;
}) {
    const ar = locale === 'ar';
    const section = useRef<HTMLElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const [failed, setFailed] = useState(false);
    // On the server there is nothing to walk with: it renders the pictures.
    const walkable =
        useSyncExternalStore(
            () => () => {},
            () => canWalk(profile),
            () => false,
        ) && !failed;
    const [live, setLive] = useState(false);
    const pointer = profile.animation_pointer !== false;

    useEffect(() => {
        const area = section.current;
        const element = canvas.current;

        if (!walkable || !area || !element) {
            return;
        }

        let gone = false;
        let clean = () => {};
        const flatten = () => !gone && setFailed(true);
        element.addEventListener('webglcontextlost', flatten);
        // The hall is far below the first screen: build it when it gets close.
        const near = new IntersectionObserver(
            ([entry]) => {
                if (!entry.isIntersecting) {
                    return;
                }

                near.disconnect();
                import('./hall-scene')
                    .then(({ createHall }) => {
                        if (gone) {
                            return;
                        }

                        const style = getComputedStyle(area);
                        const color = (name: string) =>
                            style.getPropertyValue(name).trim();
                        const hall = createHall(element, {
                            colors: {
                                room: color('--portfolio-background'),
                                text: color('--portfolio-foreground'),
                                lamp: color('--portfolio-accent'),
                                door: color('--hall-door'),
                            },
                            day,
                            pictures: projects.map((project) => ({
                                src: project.image_url,
                                name: localized(project, 'name', locale),
                            })),
                            side: ar ? -1 : 1,
                            still: matchMedia(
                                '(prefers-reduced-motion: reduce)',
                            ).matches,
                            pointer,
                            onEnter: (index) =>
                                router.visit(`/work/${projects[index].slug}`),
                            onDoor: () =>
                                document
                                    .getElementById('contact')
                                    ?.scrollIntoView(),
                        });
                        clean = follow(area, element, hall);
                        setLive(true);
                    })
                    // No 3D after all: the ordinary pictures take over.
                    .catch(flatten);
            },
            { rootMargin: '120% 0px' },
        );
        near.observe(area);

        return () => {
            gone = true;
            element.removeEventListener('webglcontextlost', flatten);
            near.disconnect();
            clean();
            setLive(false);
        };
    }, [walkable, projects, ar, locale, day, pointer]);

    // A glass menu would let the door shine through its words.
    useEffect(() => {
        const root = document.documentElement;
        const behind = new IntersectionObserver(
            ([entry]) =>
                root.toggleAttribute('data-hall-behind', entry.isIntersecting),
            { rootMargin: '-6% 0px -93% 0px' },
        );
        behind.observe(section.current!);

        return () => {
            behind.disconnect();
            root.removeAttribute('data-hall-behind');
        };
    }, []);

    return (
        <section
            id="work"
            ref={section}
            className="work-hall"
            data-walk={walkable ? '' : undefined}
            data-live={live ? '' : undefined}
        >
            {walkable && (
                <div className="work-hall-stage">
                    {/* A used WebGL canvas cannot start again: new language or theme, new canvas. */}
                    <canvas
                        key={`${locale}-${day}`}
                        ref={canvas}
                        aria-hidden="true"
                    />
                </div>
            )}
            <div className="work-hall-stops">
                <div className="work-hall-entrance" data-stop="entrance">
                    {heading}
                    {live && <p className="work-hall-hint">{hint}</p>}
                </div>
                {projects.map((project, index) => (
                    <HallProject
                        key={project.id}
                        project={project}
                        index={index}
                        locale={locale}
                    />
                ))}
                <div className="work-hall-door" data-stop="door">
                    <div>{door}</div>
                </div>
            </div>
        </section>
    );
}

function HallProject({
    project,
    index,
    locale,
}: {
    project: PortfolioProject;
    index: number;
    locale: Locale;
}) {
    const ar = locale === 'ar';
    const name = localized(project, 'name', locale);
    const role = localized(project, 'role', locale);
    const category = project.category
        ? localized(project.category, 'name', locale)
        : '';
    const links = [
        ...(project.url
            ? [
                  {
                      label: ar ? 'زيارة الموقع' : 'Live project',
                      url: project.url,
                  },
              ]
            : []),
        ...projectRepositories(project),
    ];

    return (
        <article
            className="work-hall-project"
            data-stop={index}
            data-turned={index % 2 ? '' : undefined}
        >
            <div className="work-hall-text">
                {category && <p className="work-hall-quiet">{category}</p>}
                <h3>
                    <Link href={`/work/${project.slug}`}>{name}</Link>
                </h3>
                <p>{localized(project, 'description', locale)}</p>
                {role && <p className="work-hall-quiet">{role}</p>}
                <p className="work-hall-quiet">
                    {project.status === 'completed'
                        ? ar
                            ? 'مكتمل'
                            : 'Completed'
                        : ar
                          ? 'قيد التطوير'
                          : 'In development'}
                </p>
                <ProjectQuickView project={project} locale={locale} />
                {links.length > 0 && (
                    <div className="work-hall-links">
                        {links.map((link) => (
                            <a
                                key={link.url}
                                href={link.url}
                                target="_blank"
                                rel="noreferrer"
                            >
                                {link.label}
                                <span className="sr-only"> {name}</span>
                            </a>
                        ))}
                    </div>
                )}
            </div>
            <div className="work-hall-picture">
                {project.image_url && (
                    <ProjectImage src={project.image_url} alt={name} />
                )}
            </div>
        </article>
    );
}

let webgl: boolean | undefined;

/** The studio can switch 3D off, for everyone or for phones; some browsers have none. */
function canWalk(profile: PortfolioProfile) {
    if (
        profile.animation_enabled === false ||
        (profile.animation_mobile === false &&
            matchMedia('(max-width: 767px)').matches)
    ) {
        return false;
    }

    if (webgl === undefined) {
        const context = document.createElement('canvas').getContext('webgl2');
        context?.getExtension('WEBGL_lose_context')?.loseContext();
        webgl = context !== null;
    }

    return webgl;
}

/**
 * Where the middle of the window is among the stops: 2 at the third,
 * 2.5 halfway to the next. A stop taller than the window holds its number.
 */
function measure(parts: HTMLElement[]) {
    const half = innerHeight / 2;
    let before = 0;

    for (const [index, part] of parts.entries()) {
        const { top, bottom } = part.getBoundingClientRect();
        const center = (top + bottom) / 2;
        const from = Math.min(top + half, center);
        const to = Math.max(bottom - half, center);

        if (half < from) {
            return index && index - 1 + (half - before) / (from - before);
        }

        if (half <= to) {
            return index;
        }

        before = to;
    }

    return parts.length - 1;
}

/** Ties the hall to the page: scroll walks, and it rests while out of sight. */
function follow(area: HTMLElement, canvas: HTMLCanvasElement, hall: Hall) {
    const parts = [...area.querySelectorAll<HTMLElement>('[data-stop]')];
    const names = parts.map(({ dataset: { stop = '' } }) =>
        /^\d+$/.test(stop) ? Number(stop) : (stop as Stop),
    );
    const root = document.documentElement;
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    let onScreen = false;
    const walk = () => {
        const place = measure(parts);
        hall.walk(names, place);
        parts.forEach((part, index) =>
            part.toggleAttribute('data-here', Math.abs(place - index) < 0.36),
        );
        // The page's own background animation rests while the hall covers it.
        const { top, bottom } = area.getBoundingClientRect();
        root.toggleAttribute(
            'data-hall-covers',
            top <= 0 && bottom >= innerHeight,
        );
    };
    const run = () => hall.run(onScreen && !document.hidden);
    const calmer = () => hall.setStill(calm.matches);
    const seen = new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        run();
    });
    const size = new ResizeObserver(() => {
        hall.resize();
        walk();
    });
    hall.resize();
    walk();
    seen.observe(canvas);
    size.observe(canvas);
    addEventListener('scroll', walk, { passive: true });
    document.addEventListener('visibilitychange', run);
    calm.addEventListener('change', calmer);

    return () => {
        seen.disconnect();
        size.disconnect();
        removeEventListener('scroll', walk);
        document.removeEventListener('visibilitychange', run);
        calm.removeEventListener('change', calmer);
        root.removeAttribute('data-hall-covers');
        hall.dispose();
    };
}
