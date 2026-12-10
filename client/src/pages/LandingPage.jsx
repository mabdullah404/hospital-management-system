import { Link } from 'react-router-dom';
import { Activity, ArrowRight, Lock, ShieldCheck, Stethoscope } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getRoleHomePath } from '@/utils/roles';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useLanguage } from '@/context/LanguageContext';

export function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-t-4 border-t-emerald-700 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Activity className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-bold text-slate-900">{t('brand')}</span>
          </Link>

          <div className="flex items-center gap-3">
            {isAuthenticated ? (
              <Link to={getRoleHomePath(user.role)}>
                <Button>
                  {t('dashboard')}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/login">
                  <Button variant="outline">{t('signIn')}</Button>
                </Link>
                <Link to="/register">
                  <Button>{t('register')}</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="bg-gradient-to-b from-emerald-50/80 via-green-50/40 to-white py-16 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
            <Badge tone="blue" className="mb-4">
              {t('landingBadge')}
            </Badge>
            <h1 className="font-display text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              {t('landingTitle')}
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base text-slate-600 sm:text-lg">
              {t('landingDescription')}
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link to={isAuthenticated ? getRoleHomePath(user.role) : '/login'}>
                <Button size="lg">
                  {isAuthenticated ? t('openWorkspace') : t('staffSignIn')}
                </Button>
              </Link>
              <Link to="/doctors">
                <Button size="lg" variant="outline">
                  {t('browseDoctors')}
                </Button>
              </Link>
              {!isAuthenticated && (
                <Link to="/register">
                  <Button size="lg" variant="outline">
                    {t('createPatient')}
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-3">
            <Card>
              <CardHeader>
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Lock className="h-5 w-5" />
                </div>
                <CardTitle>{t('landingSecurityTitle')}</CardTitle>
                <CardDescription>
                  {t('landingSecurity')}
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <CardTitle>{t('landingRoleTitle')}</CardTitle>
                <CardDescription>
                  {t('landingRole')}
                </CardDescription>
              </CardHeader>
            </Card>

            <Card>
              <CardHeader>
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Stethoscope className="h-5 w-5" />
                </div>
                <CardTitle>{t('landingModularTitle')}</CardTitle>
                <CardDescription>
                  {t('landingModular')}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Follows approved architecture in /docs.
              </CardContent>
            </Card>
          </div>
        </section>
      </main>
    </div>
  );
}
