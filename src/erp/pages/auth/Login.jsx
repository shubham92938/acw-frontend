import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, Info } from 'lucide-react';
import { AuthLayout, PasswordInput } from './AuthLayout';
import { Button } from '@erp/components/ui/button';
import { Field, Input } from '@erp/components/ui/primitives';
import { useAuth } from '@erp/auth/AuthProvider';
import { api } from '@erp/lib/api';

const schema = z.object({ email: z.string().trim().min(1, 'Enter your work email').email('Enter a valid email'), password: z.string().min(1, 'Enter your password') });

function GoogleButton({ clientId, onCredential }) {
  const ref = useRef(null);
  useEffect(() => {
    let cancelled = false;
    const render = () => {
      if (cancelled || !window.google?.accounts?.id || !ref.current) return;
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => onCredential(r.credential) });
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', width: ref.current.offsetWidth || 360, text: 'continue_with' });
    };
    if (window.google?.accounts?.id) render();
    else {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = render;
      document.head.appendChild(s);
    }
    return () => { cancelled = true; };
  }, [clientId, onCredential]);
  return <div ref={ref} className="flex min-h-11 w-full justify-center" />;
}

export default function Login() {
  const { login, loginWithGoogle, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [show, setShow] = useState(false);
  const [error, setError] = useState(null);
  const config = useQuery({ queryKey: ['auth-config'], queryFn: () => api('/auth/config'), staleTime: Infinity });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });
  useEffect(() => { document.title = 'Sign in · ACW ERP'; }, []);
  const dest = location.state?.from?.pathname && !['/login', '/session-expired'].includes(location.state.from.pathname) ? location.state.from.pathname : '/';
  if (isAuthenticated) return <Navigate to={dest} replace />;

  const onSubmit = async (v) => {
    setError(null);
    try { await login(v.email, v.password); navigate(dest, { replace: true }); } catch (e) { setError(e); }
  };
  const onGoogle = async (credential) => {
    setError(null);
    try { await loginWithGoogle(credential); navigate(dest, { replace: true }); } catch (e) { setError(e); }
  };

  return (
    <AuthLayout>
      <span className="inline-flex rounded-full bg-soft px-3 py-1 text-xs font-semibold text-primary">Authorised access only</span>
      <h2 className="mt-4 text-2xl font-extrabold">Welcome back</h2>
      <p className="mt-1 text-sm text-muted">Sign in to the ACW construction management ERP.</p>

      {config.data?.googleEnabled && (
        <>
          <div className="mt-6"><GoogleButton clientId={config.data.googleClientId} onCredential={onGoogle} /></div>
          <p className="mt-1 text-center text-[11px] text-muted">Google sign-in is available to the owner account only.</p>
          <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-muted"><span className="h-px flex-1 bg-line" />or sign in with email<span className="h-px flex-1 bg-line" /></div>
        </>
      )}

      {error && (
        <div role="alert" className="mt-5 flex gap-2.5 rounded-xl border border-danger/20 bg-red-50 p-3 text-sm text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{error.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' : error.message}</span>
        </div>
      )}

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
        <Field label="Work email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="username" className="h-11" aria-invalid={!!errors.email} {...register('email')} />
        </Field>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-[13px] font-semibold">Password</label>
            <Link to="/forgot-password" className="text-xs font-semibold text-primary hover:underline">Forgot password?</Link>
          </div>
          <PasswordInput id="password" autoComplete="current-password" show={show} onToggle={() => setShow((s) => !s)} aria-invalid={!!errors.password} {...register('password')} />
          {errors.password && <p role="alert" className="text-xs font-medium text-danger">{errors.password.message}</p>}
        </div>
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Sign in</Button>
      </form>

      <div className="mt-6 flex gap-2.5 rounded-xl border-l-4 border-primary bg-soft/50 p-3 text-xs text-charcoal/80">
        <Info className="size-4 shrink-0 text-primary" aria-hidden />
        <p><strong>Invite-only ERP.</strong> There is no public sign-up. The owner or an admin invites team members and assigns their role.</p>
      </div>
    </AuthLayout>
  );
}
