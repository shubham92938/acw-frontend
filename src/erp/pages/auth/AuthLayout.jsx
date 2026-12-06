import { LogoMark } from '@erp/components/layout/Logo';

export function AuthLayout({ children }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#13382d] text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 opacity-[0.12]" style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '32px 32px' }} aria-hidden />
        <svg viewBox="0 0 600 360" className="absolute bottom-24 right-[-60px] w-[85%] opacity-25" fill="none" stroke="#DCEBE3" strokeWidth="2" aria-hidden>
          <rect x="80" y="170" width="380" height="160" /><rect x="160" y="70" width="270" height="100" /><line x1="140" y1="70" x2="450" y2="70" strokeWidth="5" /><line x1="60" y1="170" x2="480" y2="170" strokeWidth="5" />
          <rect x="190" y="95" width="80" height="50" /><rect x="320" y="95" width="80" height="50" /><rect x="110" y="200" width="100" height="70" /><rect x="240" y="215" width="54" height="115" /><rect x="330" y="200" width="100" height="70" />
        </svg>
        <div className="relative flex items-center gap-3 p-10">
          <LogoMark className="bg-white/10 ring-1 ring-white/20" />
          <span className="font-display text-xl font-extrabold">ACW</span>
          <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-primary">Private ERP</span>
        </div>
        <div className="relative p-10 pb-12">
          <h1 className="max-w-md font-display text-4xl font-extrabold leading-tight text-white">Manage every project. From one place.</h1>
          <p className="mt-4 max-w-lg text-white/75">House plans, estimates, site material supply, daily site reports and separated billing for ACW — Ajay Construction Works.</p>
          <dl className="mt-8 grid max-w-lg grid-cols-3 gap-6 border-t border-white/15 pt-6 text-sm">
            <div><dt className="font-semibold text-emerald-300">Owner + team</dt><dd className="mt-0.5 text-white/60">Role-based access</dd></div>
            <div><dt className="font-semibold text-emerald-300">5 invoice types</dt><dd className="mt-0.5 text-white/60">Material · Labour · Design · Service · Additional</dd></div>
            <div><dt className="font-semibold text-emerald-300">Private data</dt><dd className="mt-0.5 text-white/60">Invite-only workspace</dd></div>
          </dl>
        </div>
      </aside>
      <main className="flex items-center justify-center bg-canvas px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-2.5 lg:hidden"><LogoMark /><span className="font-display text-lg font-extrabold">ACW ERP</span></div>
          <div className="rounded-2xl border border-line bg-white p-6 shadow-[var(--shadow-card)] sm:p-8">{children}</div>
          <p className="mt-6 text-center text-xs text-muted">© {new Date().getFullYear()} ACW — Ajay Construction Works · Authorised staff only</p>
          <p className="mt-2 text-center text-xs"><a href="/" className="font-semibold text-primary hover:underline">← Back to the website</a></p>
        </div>
      </main>
    </div>
  );
}

export function PasswordInput({ id, show, onToggle, ...props }) {
  return (
    <div className="relative">
      <input id={id} type={show ? 'text' : 'password'} className="h-11 w-full rounded-[10px] border border-line bg-white pl-3 pr-16 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 aria-[invalid=true]:border-danger" {...props} />
      <button type="button" onClick={onToggle} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2 py-1 text-xs font-semibold text-muted hover:bg-canvas" aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
    </div>
  );
}
