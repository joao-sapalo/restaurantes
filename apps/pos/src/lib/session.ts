'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { clearSession, getSession, SessionExpired, type Session } from './api';

/** Exige sessão iniciada; sem ela (ou quando expira) volta ao ecrã de PIN. */
export function useSession() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s) router.replace('/login');
    else setSession(s);
  }, [router]);

  const logout = useCallback(() => {
    clearSession();
    router.replace('/login');
  }, [router]);

  /** Usar nos catch: se a sessão expirou, sai; senão devolve a mensagem de erro. */
  const handleError = useCallback(
    (e: unknown): string => {
      if (e instanceof SessionExpired) {
        router.replace('/login');
        return '';
      }
      return e instanceof Error ? e.message : 'Ocorreu um erro.';
    },
    [router],
  );

  return { session, logout, handleError };
}

/** Força re-render periódico (tempos "aberta há"). */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
