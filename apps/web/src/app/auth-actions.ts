'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  AUTH_COOKIE_NAME,
  createSessionToken,
  isAuthConfigured,
  passwordMatches,
  safeRedirectPath,
  SESSION_MAX_AGE_SECONDS,
} from '@/lib/auth';

export async function loginAction(_previousState: { error: string }, formData: FormData): Promise<{ error: string }> {
  if (!isAuthConfigured()) {
    return { error: 'Login belum dikonfigurasi. Atur OWNER_PASSWORD, EMPLOYEE_PASSWORD, dan AUTH_SECRET di environment.' };
  }

  const role = formData.get('username');
  const password = formData.get('password');
  if (role !== 'owner' && role !== 'employee') return { error: 'Akun atau kata sandi salah.' };
  if (typeof password !== 'string' || password.length === 0 || password.length > 512) {
    return { error: 'Akun atau kata sandi salah.' };
  }
  if (!passwordMatches(role, password)) {
    return { error: 'Akun atau kata sandi salah.' };
  }

  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, createSessionToken(role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_SECONDS,
  });

  redirect(safeRedirectPath(formData.get('next')?.toString() ?? null));
}

export async function logoutAction() {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  redirect('/login');
}
