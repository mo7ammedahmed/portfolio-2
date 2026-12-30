import { Link, usePage } from '@inertiajs/react';
import { ArrowUpRight } from 'lucide-react';
import { useRef } from 'react';
import { tiltHandlers } from '@/components/admin/motion';
import AppLogoImage from '@/components/app-logo-image';
import AuthHall from '@/components/auth-hall';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    const page = usePage();
    const card = useRef<HTMLElement>(null);
    const ar = page.props.locale === 'ar';
    const identity = page.props.siteIdentity as
        | {
              name_en?: string;
              name_ar?: string;
              role_en?: string;
              role_ar?: string;
          }
        | undefined;
    const name =
        (ar ? identity?.name_ar : identity?.name_en) ||
        String(page.props.name || 'Portfolio');
    const role = ar ? identity?.role_ar : identity?.role_en;
    const login = page.component === 'auth/login';

    return (
        <main
            className="studio-auth"
            dir={ar ? 'rtl' : 'ltr'}
            lang={ar ? 'ar' : 'en'}
        >
            <AuthHall form={card} ar={ar} />
            <header className="studio-auth-top">
                <Link href={home()} className="studio-auth-brand">
                    <AppLogoImage
                        className="studio-chip object-cover"
                        alt={name}
                    />
                    <span>
                        {name}
                        {role && <small>{role}</small>}
                    </span>
                </Link>
                <Link href={home()} className="studio-auth-back">
                    {ar ? 'العودة إلى الموقع' : 'Back to portfolio'}
                    <ArrowUpRight size={16} />
                </Link>
            </header>
            <section
                ref={card}
                className="studio-auth-card studio-tilt"
                {...tiltHandlers}
            >
                <div className="studio-auth-heading">
                    <h1 className="font-editorial">
                        {login
                            ? ar
                                ? 'الدخول إلى الاستوديو'
                                : 'Log in to the studio'
                            : title}
                    </h1>
                    <p>
                        {login
                            ? ar
                                ? 'الدخول متاح لأعضاء الفريق المدعوين فقط.'
                                : 'Access is available by invitation only.'
                            : description}
                    </p>
                </div>
                {children}
            </section>
        </main>
    );
}
