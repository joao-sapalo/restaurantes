'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { clearSession, getSession, SESSION_EVENT, SessionExpired, type Session } from './api';

function subscribe(onChange: () => void) {
  window.addEventListener(SESSION_EVENT, onChange);
  window.addEventListener('storage', onChange); // outro separador entrou ou saiu
  return () => {
    window.removeEventListener(SESSION_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * Sessão actual, lida do armazenamento local e partilhada por toda a app.
 * Ao mudar de ecrã já está disponível no primeiro render (sem ecrã em branco nem novo pedido).
 * No servidor e na hidratação é null; depois passa a ser a real.
 */
export function useCurrentSession(): Session | null {
  return useSyncExternalStore(subscribe, getSession, () => null);
}

/** Exige sessão iniciada; sem ela (ou quando expira) volta ao ecrã de entrada. */
export function useSession() {
  const router = useRouter();
  const session = useCurrentSession();

  useEffect(() => {
    if (!getSession()) router.replace('/login');
  }, [router, session]);

  const logout = useCallback(() => {
    clearSession();
    router.replace('/login');
  }, [router]);

  /** Usar nos catch: se a sessão expirou, sai; senão devolve a mensagem de erro. */
  const handleError = useCallback(
    (e: unknown): string => {
      if (e instanceof SessionExpired) {
        clearSession();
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
