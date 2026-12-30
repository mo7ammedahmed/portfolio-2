import type { PortfolioProfile } from '@/types';

export type AnimationSettings = Pick<
    PortfolioProfile,
    'animation_enabled' | 'animation_mobile' | 'animation_pointer'
>;

let webgl: boolean | undefined;

/** The studio can switch 3D off, for everyone or for phones; some browsers have none. */
export function canWalk(settings: AnimationSettings) {
    if (
        settings.animation_enabled === false ||
        (settings.animation_mobile === false &&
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
