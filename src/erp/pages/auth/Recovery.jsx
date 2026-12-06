import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, CheckCircle2, Clock, MailCheck, XCircle } from 'lucide-react';
import { AuthLayout, PasswordInput } from './AuthLayout';
import { Button } from '@erp/components/ui/button';
import { Field, Input, Skeleton } from '@erp/components/ui/primitives';
import { api } from '@erp/lib/api';
import { useAuth } from '@erp/auth/AuthProvider';

export const passwordRule = z.string().min(10, 'Use at least 10 characters').max(128).refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'Include letters and numbers');

function strength(pw = '') {
  let s = 0;
  if (pw.length >= 10) s++; if (pw.length >= 14) s++; if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++; if (/\d/.test(pw)) s++; if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
}
export function StrengthMeter({ value }) {
  const s = strength(value);
  const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const colors = ['bg-danger', 'bg-danger', 'bg-warning', 'bg-success', 'bg-success'];
  return (
    <div className="mt-1.5" aria-live="polite">
      <div className="flex gap-1">{[0, 1, 2, 3].map((i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < s ? colors[s] : 'bg-line'}`} />)}</div>
      {value && <p className="mt-1 text-[11px] text-muted">{labels[s]}</p>}
    </div>
  );
}

export function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(z.object({ email: z.string().trim().email('Enter a valid email') })) });
  useEffect(() => { document.title = 'Forgot password · ACW ERP'; }, []);
  const submit = async (v) => {
    try { await api('/auth/forgot-password', { method: 'POST', body: v }); setSent(true); } catch (e) { toast.error(e.status === 429 ? 'Too many requests. Try again later.' : e.message); }
  };
  return (
    <AuthLayout>
      <Link to="/login" className="inline-flex items-center gap-1 text-sm font-semibold text-muted hover:text-charcoal"><ArrowLeft className="size-4" />Back to sign in</Link>
      {sent ? (
        <div className="mt-6 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-soft text-primary"><MailCheck className="size-6" /></span>
          <h2 className="mt-4 text-xl font-extrabold">Check your email</h2>
          <p className="mt-2 text-sm text-muted">If an account exists for that address, a reset link valid for 30 minutes has been sent. If email isn’t configured yet, ask the owner to reset your password from Team settings.</p>
        </div>
      ) : (
        <>
          <h2 className="mt-5 text-2xl font-extrabold">Forgot your password?</h2>
          <p className="mt-1 text-sm text-muted">Enter your work email and we’ll send you a link to choose a new password.</p>
          <form noValidate onSubmit={handleSubmit(submit)} className="mt-6 space-y-4">
            <Field label="Work email" htmlFor="email" error={errors.email?.message}><Input id="email" type="email" autoComplete="email" className="h-11" {...register('email')} /></Field>
            <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Send reset link</Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}

const resetSchema = z.object({ password: passwordRule, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export function ResetPassword() {
  const [sp] = useSearchParams();
  const token = sp.get('token') || '';
  const navigate = useNavigate();
  const [show, setShow] = useState(false);
  const [done, setDone] = useState(false);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(resetSchema) });
  useEffect(() => { document.title = 'Reset password · ACW ERP'; }, []);
  const submit = async (v) => {
    try { await api('/auth/reset-password', { method: 'POST', body: { token, password: v.password } }); setDone(true); } catch (e) { toast.error(e.message); }
  };
  if (!token) return <AuthLayout><InvalidLink title="Reset link missing" /></AuthLayout>;
  return (
    <AuthLayout>
      {done ? (
        <div className="text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-soft text-success"><CheckCircle2 className="size-6" /></span>
          <h2 className="mt-4 text-xl font-extrabold">Password updated</h2>
          <p className="mt-2 text-sm text-muted">All other sessions were signed out. You can now sign in with your new password.</p>
          <Button className="mt-6 w-full" size="lg" onClick={() => navigate('/login')}>Go to sign in</Button>
        </div>
      ) : (
        <>
          <h2 className="text-2xl font-extrabold">Choose a new password</h2>
          <p className="mt-1 text-sm text-muted">At least 10 characters, including letters and numbers.</p>
          <form noValidate onSubmit={handleSubmit(submit)} className="mt-6 space-y-4">
            <Field label="New password" htmlFor="pw" error={errors.password?.message}>
              <PasswordInput id="pw" autoComplete="new-password" show={show} onToggle={() => setShow((s) => !s)} aria-invalid={!!errors.password} {...register('password')} />
              <StrengthMeter value={watch('password')} />
            </Field>
            <Field label="Confirm password" htmlFor="pw2" error={errors.confirm?.message}>
              <PasswordInput id="pw2" autoComplete="new-password" show={show} onToggle={() => setShow((s) => !s)} aria-invalid={!!errors.confirm} {...register('confirm')} />
            </Field>
            <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Update password</Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}

function InvalidLink({ title = 'Link invalid or expired', message = 'Ask the owner or an admin for a new link.' }) {
  return (
    <div className="text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-red-50 text-danger"><XCircle className="size-6" /></span>
      <h2 className="mt-4 text-xl font-extrabold">{title}</h2>
      <p className="mt-2 text-sm text-muted">{message}</p>
      <Button asChild variant="outline" className="mt-6 w-full"><Link to="/login">Back to sign in</Link></Button>
    </div>
  );
}

const inviteSchema = z.object({ name: z.string().trim().min(2, 'Enter your full name').max(120), phone: z.string().trim().max(20).optional(), password: passwordRule, confirm: z.string() }).refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords do not match' });

export function AcceptInvite() {
  const [sp] = useSearchParams();
  const token = sp.get('token') || '';
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [show, setShow] = useState(false);
  const inv = useQuery({ queryKey: ['invite', token], queryFn: () => api(`/auth/invitations/${encodeURIComponent(token)}`), enabled: Boolean(token), retry: false });
  const { register, handleSubmit, watch, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(inviteSchema) });
  useEffect(() => { document.title = 'Accept invitation · ACW ERP'; }, []);
  useEffect(() => { if (inv.data?.name) reset({ name: inv.data.name }); }, [inv.data, reset]);
  const submit = async (v) => {
    try {
      await api('/auth/invitations/accept', { method: 'POST', body: { token, name: v.name, phone: v.phone || undefined, password: v.password } });
      await refresh();
      toast.success('Welcome to ACW ERP');
      navigate('/', { replace: true });
    } catch (e) { toast.error(e.message); }
  };
  return (
    <AuthLayout>
      {!token || inv.isError ? <InvalidLink message={inv.error?.message} /> : inv.isPending ? <div className="space-y-3"><Skeleton className="h-7 w-2/3" /><Skeleton className="h-24" /></div> : (
        <>
          <span className="inline-flex rounded-full bg-soft px-3 py-1 text-xs font-semibold text-primary">Team invitation</span>
          <h2 className="mt-4 text-2xl font-extrabold">Join ACW ERP</h2>
          <p className="mt-1 text-sm text-muted">{inv.data.invitedBy ? `${inv.data.invitedBy} invited` : 'You were invited'} <strong>{inv.data.email}</strong> as <strong>{inv.data.role}</strong>.</p>
          <p className="mt-2 inline-flex items-center gap-1 text-xs text-muted"><Clock className="size-3.5" />Invitation valid until {new Date(inv.data.expiresAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
          <form noValidate onSubmit={handleSubmit(submit)} className="mt-6 space-y-4">
            <Field label="Full name" htmlFor="name" error={errors.name?.message}><Input id="name" autoComplete="name" className="h-11" {...register('name')} /></Field>
            <Field label="Mobile number" htmlFor="phone" hint="Optional"><Input id="phone" type="tel" autoComplete="tel" className="h-11" {...register('phone')} /></Field>
            <Field label="Create password" htmlFor="pw" error={errors.password?.message}>
              <PasswordInput id="pw" autoComplete="new-password" show={show} onToggle={() => setShow((s) => !s)} {...register('password')} />
              <StrengthMeter value={watch('password')} />
            </Field>
            <Field label="Confirm password" htmlFor="pw2" error={errors.confirm?.message}><PasswordInput id="pw2" autoComplete="new-password" show={show} onToggle={() => setShow((s) => !s)} {...register('confirm')} /></Field>
            <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>Create account & sign in</Button>
          </form>
        </>
      )}
    </AuthLayout>
  );
}

export function SessionExpired() {
  const { clearExpired } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { document.title = 'Session expired · ACW ERP'; }, []);
  return (
    <AuthLayout>
      <div className="text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-amber-50 text-warning"><Clock className="size-6" /></span>
        <h2 className="mt-4 text-xl font-extrabold">Your session has expired</h2>
        <p className="mt-2 text-sm text-muted">For security, you were signed out after a period of inactivity or because the session was revoked from another device. Unsaved changes may be lost.</p>
        <Button size="lg" className="mt-6 w-full" onClick={() => { clearExpired(); navigate('/login', { replace: true }); }}>Sign in again</Button>
      </div>
    </AuthLayout>
  );
}
