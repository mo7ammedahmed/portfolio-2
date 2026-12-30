import type { CSSProperties } from 'react';
import { contrastingText } from '@/hooks/use-dashboard-palette';
import type { PortfolioProfile } from '@/types';
import { getSolidColor } from './color-utils';

export type NavigationAppearance = Pick<
    PortfolioProfile,
    | 'nav_background'
    | 'nav_text'
    | 'nav_muted'
    | 'nav_active_background'
    | 'nav_active_text'
    | 'nav_border'
    | 'nav_glass_enabled'
    | 'nav_opacity'
    | 'nav_blur'
>;

export function navigationStyle(
    profile: Partial<NavigationAppearance>,
): CSSProperties {
    return {
        '--nav-background': profile.nav_background ?? '#0a0a0a',
        '--nav-text': profile.nav_text ?? '#f5f5f2',
        '--nav-muted': profile.nav_muted ?? '#a1a1aa',
        '--nav-active-background': profile.nav_active_background ?? '#006c55',
        '--nav-active-text': profile.nav_active_text ?? '#ffffff',
        '--nav-border': profile.nav_border ?? '#383838',
        '--nav-opacity': `${(profile.nav_opacity ?? 0.72) * 100}%`,
        '--nav-blur': `${profile.nav_blur ?? 20}px`,
    } as CSSProperties;
}

/** On light pages the menu wears the light theme; over the dark hall it takes its own colours back. */
export function navigationDayStyle(profile: PortfolioProfile): CSSProperties {
    const accent = getSolidColor(profile.theme_light_accent);

    return {
        '--nav-day-background': getSolidColor(profile.theme_light_surface),
        '--nav-day-text': profile.theme_light_foreground,
        '--nav-day-muted': profile.theme_light_muted,
        '--nav-day-active-background': accent,
        '--nav-day-active-text': contrastingText(accent),
    } as CSSProperties;
}
