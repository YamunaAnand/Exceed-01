import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from './api/client';
import { AdminView } from './components/AdminView';
import { LoginView } from './components/LoginView';
import { StudentView } from './components/StudentView';
import { TeacherView } from './components/TeacherView';
import type { AuthUser } from './types';

interface SessionResponse {
  needsAdminSetup: boolean;
  envAdminConfigured: boolean;
  token: string | null;
  user: AuthUser | null;
}

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [envAdminConfigured, setEnvAdminConfigured] = useState(false);
  const [hydratingSession, setHydratingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const authEpochRef = useRef(0);

  const hydrateSession = useCallback(async () => {
    const requestEpoch = authEpochRef.current;
    try {
      setSessionError(null);
      const session = await apiRequest<SessionResponse>('/api/auth/session');
      if (authEpochRef.current !== requestEpoch) {
        return;
      }
      setNeedsAdminSetup(session.needsAdminSetup);
      setEnvAdminConfigured(Boolean(session.envAdminConfigured));
      if (session.token && session.user) {
        setToken(session.token);
        setUser(session.user);
      } else {
        setToken(null);
        setUser(null);
      }
    } catch (err) {
      if (authEpochRef.current === requestEpoch) {
        setNeedsAdminSetup(false);
        setSessionError(
          err instanceof Error
            ? err.message
            : 'Unable to reach the server or database.'
        );
      }
    } finally {
      setHydratingSession(false);
    }
  }, []);

  useEffect(() => {
    void hydrateSession();
  }, [hydrateSession]);

  const handleAuthenticated = (nextToken: string, nextUser: AuthUser) => {
    authEpochRef.current += 1;
    setSessionError(null);
    setToken(nextToken);
    setUser(nextUser);
    setNeedsAdminSetup(false);
  };

  const handleSignOut = () => {
    authEpochRef.current += 1;
    setToken(null);
    setUser(null);
    void apiRequest('/api/auth/logout', { method: 'POST' })
      .catch(() => undefined)
      .then(() => hydrateSession());
  };

  return (
    <div className="dark galaxy-canvas text-slate-100">
      <div className="galaxy-stars" aria-hidden="true" />
      {hydratingSession ? (
        <div className="relative z-10 mx-auto flex min-h-screen max-w-[1280px] items-center justify-center px-6">
          <div className="cosmic-panel rounded-xl px-6 py-4 text-sm text-slate-300">
            Restoring Exceed session...
          </div>
        </div>
      ) : sessionError ? (
        <div className="relative z-10 mx-auto flex min-h-screen max-w-[640px] items-center justify-center px-6">
          <div
            role="alert"
            className="cosmic-panel w-full rounded-2xl border border-rose-500/40 p-7 space-y-4"
          >
            <h1 className="font-display text-xl font-semibold text-rose-200">
              Database or Server Connection Error
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              {sessionError}
            </p>
            <p className="text-xs leading-relaxed text-slate-400">
              If running locally, make sure PostgreSQL is running,{' '}
              <span className="font-mono text-slate-200">
                SQL_HOST / SQL_USER / SQL_PASSWORD / SQL_DB_NAME
              </span>{' '}
              are set in <span className="font-mono text-slate-200">.env</span>, and
              the database schema has been pushed.
            </p>
            <button
              type="button"
              onClick={() => {
                setHydratingSession(true);
                void hydrateSession();
              }}
              className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-400"
            >
              Retry Connection
            </button>
          </div>
        </div>
      ) : !token || !user ? (
        <LoginView
          needsAdminSetup={needsAdminSetup}
          envAdminConfigured={envAdminConfigured}
          onAuthenticated={handleAuthenticated}
        />
      ) : user.role === 'student' ? (
        <StudentView
          token={token}
          user={user}
          onUserUpdated={setUser}
          onSignOut={handleSignOut}
        />
      ) : user.role === 'teacher' ? (
        <TeacherView token={token} user={user} onSignOut={handleSignOut} />
      ) : (
        <AdminView
          token={token}
          user={user}
          envAdminConfigured={envAdminConfigured}
          onSessionRefreshed={handleAuthenticated}
          onSignOut={handleSignOut}
        />
      )}
    </div>
  );
}
