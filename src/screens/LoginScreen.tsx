import { useEffect, useRef, useState, type FormEvent } from 'react';
import { login } from '../api/auth';
import { ApiError } from '../api/client';
import type { User } from '../api/shapes';

type Props = {
  onLoggedIn: (user: User) => void;
  /** Shown above the form, e.g. when the session has ended. */
  message: string | null;
};

/** The message for a failed login. Never says which part (email or password) was wrong. */
export const loginErrorText = (error: unknown): string => {
  if (error instanceof ApiError) {
    if (error.code === 'INVALID_CREDENTIALS') {
      return 'メールアドレスかパスワードが正しくありません。';
    }
    if (error.code === 'LOCKED') {
      const seconds = error.retryAfterSeconds;
      const wait = seconds === undefined ? 'しばらく' : `約 ${Math.ceil(seconds / 60)} 分`;
      return `ログインの失敗が続いたため、一時的に止めています。${wait}待ってから、もう一度お試しください。`;
    }
  }
  return 'ログインできませんでした。時間をおいて、もう一度お試しください。';
};

export const LoginScreen = ({ onLoggedIn, message }: Props) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    if (error !== null) {
      errorRef.current?.focus();
    }
  }, [error]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail === '' || password === '') {
      setError('メールアドレスとパスワードを入力してください。');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const user = await login(trimmedEmail, password);
      setPassword('');
      onLoggedIn(user);
    } catch (caught) {
      setError(loginErrorText(caught));
    } finally {
      // The password is not kept after an answer, success or not.
      setPassword('');
      setBusy(false);
    }
  };

  return (
    <section className="card" aria-labelledby="login-title">
      <h2 id="login-title" tabIndex={-1} ref={headingRef}>ログイン</h2>
      {message !== null && <p className="notice" role="status">{message}</p>}
      {error !== null && (
        <p className="error" role="alert" tabIndex={-1} ref={errorRef}>{error}</p>
      )}
      <form className="stack" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="login-email">メールアドレス</label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            disabled={busy}
          />
        </div>
        <div className="field">
          <label htmlFor="login-password">パスワード</label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
          />
        </div>
        <div className="button-row">
          <button type="submit" disabled={busy}>
            {busy ? 'ログイン中…' : 'ログイン'}
          </button>
        </div>
      </form>
    </section>
  );
};
