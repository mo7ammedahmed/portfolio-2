import { useEffect } from 'react';

/**
 * The dashboard and auth screens are English, left-to-right interfaces.
 * Public portfolio pages switch the document to RTL for Arabic visitors, and
 * that setting would otherwise carry over on client-side navigation.
 */
export function useLtrDocument() {
    useEffect(() => {
        document.documentElement.dir = 'ltr';
        document.documentElement.lang = 'en';
    }, []);
}
