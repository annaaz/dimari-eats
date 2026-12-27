'use client';
import { useActionState } from 'react';
import { loginAction } from '@/app/auth-actions';
import { ErrorText, inputCls } from './ui';

export default function LoginForm({ configured, next }: { configured: boolean; next: string }) {
  const [state, action, pending] = useActionState(loginAction, { error: '' });

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      {!configured && (
        <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          Login belum dikonfigurasi. Hubungi Owner untuk mengatur akses aplikasi.
        </p>
      )}
      <fieldset disabled={!configured || pending}>
        <legend className="text-sm font-semibold text-neutral-700">Masuk sebagai</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {([
            { value: 'owner', label: 'Owner' },
            { value: 'employee', label: 'Employee' },
          ] as const).map(({ value, label }) => (
            <label key={value} className="cursor-pointer">
              <input className="peer sr-only" type="radio" name="username" value={value} defaultChecked={value === 'owner'} />
              <span className="flex min-h-12 items-center justify-center gap-2 border border-neutral-200 bg-white px-3 text-sm font-semibold text-neutral-600 transition-colors peer-checked:border-red-700 peer-checked:bg-red-50 peer-checked:text-red-800 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-red-700">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  {value === 'owner'
                    ? <><path d="m12 3 7 3v5c0 4.5-2.9 7.8-7 10-4.1-2.2-7-5.5-7-10V6l7-3Z" /><path d="m9 11 2 2 4-4" /></>
                    : <><circle cx="12" cy="8" r="3" /><path d="M5 20a7 7 0 0 1 14 0" /></>}
                </svg>
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="login-password" className="block text-sm font-semibold text-neutral-700">
        Kata sandi
        <span className="relative mt-2 block">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <rect x="5" y="10" width="14" height="11" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3" />
          </svg>
          <input id="login-password" className={`${inputCls} mt-0 py-3 pl-10`} type="password" name="password" autoComplete="current-password" required disabled={!configured || pending} />
        </span>
      </label>
      {state.error && configured && <ErrorText>{state.error}</ErrorText>}
      <button className="flex w-full items-center justify-center gap-2 bg-red-700 px-4 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40" type="submit" disabled={!configured || pending}>
        {pending ? 'Memeriksa…' : 'Masuk ke aplikasi'}
        {!pending && (
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12h14m-6-6 6 6-6 6" />
          </svg>
        )}
      </button>
    </form>
  );
}
