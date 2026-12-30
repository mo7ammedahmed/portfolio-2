import { usePage } from '@inertiajs/react';
import { useDashboardPalette } from '@/hooks/use-dashboard-palette';
import { useLtrDocument } from '@/hooks/use-ltr-document';
import AuthLayoutTemplate from '@/layouts/auth/auth-simple-layout';

export default function AuthLayout({
    title = '',
    description = '',
    children,
}: {
    title?: string;
    description?: string;
    children: React.ReactNode;
}) {
    useLtrDocument();
    useDashboardPalette(usePage().props.portfolioTheme);

    return (
        <AuthLayoutTemplate title={title} description={description}>
            {children}
        </AuthLayoutTemplate>
    );
}
