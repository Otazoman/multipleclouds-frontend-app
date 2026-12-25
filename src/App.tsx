import { useCallback, useEffect, useRef, useState } from 'react';
import { currentUser, logout } from './api/auth';
import type { User } from './api/shapes';
import { AppContext, isSessionEnded, type AppContextValue } from './app-context';
import { ConfirmDialog } from './components/ConfirmDialog';
import { Footer } from './components/Footer';
import { Link } from './components/Link';
import { BookMemory } from './lib/memory';
import type { ListCache } from './lib/listcache';
import { LIST_HASH, NEW_HASH, parseRoute, type Route } from './lib/route';
import { BookFormScreen } from './screens/BookFormScreen';
import { BookListScreen } from './screens/BookListScreen';
import { LoginScreen } from './screens/LoginScreen';

/**
 * Everything the screens remember in this browser session. A new workspace
 * is made when the user changes, so nothing of the old user stays open.
 */
type Workspace = {
  id: number;
  user: User | null;
  memory: BookMemory;
  list: { current: ListCache | null };
};

type Session =
  | { status: 'checking' }
  | { status: 'anon'; message: string | null }
  | { status: 'user' };

const newWorkspace = (id: number, user: User | null): Workspace => ({
  id,
  user,
  memory: new BookMemory(),
  list: { current: null },
});

/** Unknown hashes and bad book ids go to the list. */
const normalizeHash = (hash: string): string => (parseRoute(hash).name === 'list' ? LIST_HASH : hash);

const SESSION_ENDED = 'セッションの期限が切れました。ログインし直してください。';
const NOTICE_MS = 8000;

export const App = () => {
  const [workspace, setWorkspace] = useState<Workspace>(() => newWorkspace(0, null));
  const workspaceRef = useRef(workspace);
  const [session, setSession] = useState<Session>({ status: 'checking' });
  const [route, setRoute] = useState<Route>(() => parseRoute(normalizeHash(location.hash)));
  const [loginCount, setLoginCount] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingLeave, setPendingLeave] = useState<{ run: () => void } | null>(null);
  const dirtyRef = useRef(false);
  const currentHashRef = useRef(normalizeHash(location.hash));
  const noticeTimer = useRef<number | undefined>(undefined);

  const replaceWorkspace = useCallback((next: Workspace) => {
    workspaceRef.current = next;
    setWorkspace(next);
  }, []);

  const setDirty = useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
  }, []);

  const showRoute = useCallback((hash: string) => {
    currentHashRef.current = hash;
    if (location.hash !== hash) {
      history.replaceState(null, '', hash);
    }
    setRoute(parseRoute(hash));
  }, []);

  const notify = useCallback((text: string | null) => {
    window.clearTimeout(noticeTimer.current);
    setNotice(text);
    if (text !== null) {
      noticeTimer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
    }
  }, []);

  // Hash routing. A back or forward step away from unsaved changes is undone and asked about.
  useEffect(() => {
    const onHashChange = () => {
      const next = normalizeHash(location.hash);
      if (dirtyRef.current && next !== currentHashRef.current) {
        const target = next;
        history.replaceState(null, '', currentHashRef.current);
        setPendingLeave({
          run: () => {
            dirtyRef.current = false;
            location.hash = target;
          },
        });
        return;
      }
      showRoute(next);
    };
    onHashChange();
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [showRoute]);

  // Closing or reloading the tab with unsaved changes asks the browser first.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  const navigate = useCallback(
    (hash: string) => {
      const target = normalizeHash(hash);
      if (target === location.hash) {
        return;
      }
      if (dirtyRef.current) {
        setPendingLeave({
          run: () => {
            dirtyRef.current = false;
            location.hash = target;
          },
        });
        return;
      }
      location.hash = target;
    },
    [],
  );

  const expire = useCallback(() => {
    setSession((previous) =>
      previous.status === 'user' ? { status: 'anon', message: SESSION_ENDED } : previous,
    );
  }, []);

  /** A user has logged in (or the session was checked on start). Another user resets everything. */
  const acceptUser = useCallback(
    (user: User) => {
      const previous = workspaceRef.current;
      if (previous.user?.id !== user.id) {
        const switched = previous.user !== null;
        replaceWorkspace(newWorkspace(previous.id + 1, user));
        dirtyRef.current = false;
        if (switched) {
          showRoute(LIST_HASH);
        }
      }
      setLoginCount((count) => count + 1);
      setSession({ status: 'user' });
    },
    [replaceWorkspace, showRoute],
  );

  // Start: the session decides between the login and the app.
  useEffect(() => {
    let cancelled = false;
    currentUser()
      .then((user) => {
        if (!cancelled) {
          acceptUser(user);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setSession({
            status: 'anon',
            message: isSessionEnded(error) ? null : 'ログイン状態を確認できませんでした。',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [acceptUser]);

  const doLogout = useCallback(async () => {
    try {
      await logout();
    } catch (error) {
      if (!isSessionEnded(error)) {
        // The cookie is still valid: showing the login would look like a logout.
        notify('ログアウトできませんでした。時間をおいて、もう一度お試しください。');
        return;
      }
    }
    dirtyRef.current = false;
    replaceWorkspace(newWorkspace(workspaceRef.current.id + 1, null));
    showRoute(LIST_HASH);
    notify(null);
    setSession({ status: 'anon', message: null });
  }, [notify, replaceWorkspace, showRoute]);

  const requestLogout = () => {
    if (dirtyRef.current) {
      setPendingLeave({ run: () => void doLogout() });
      return;
    }
    void doLogout();
  };

  const confirmLeave = () => {
    const action = pendingLeave;
    setPendingLeave(null);
    action?.run();
  };

  const context: AppContextValue | null =
    workspace.user === null
      ? null
      : {
          user: workspace.user,
          memory: workspace.memory,
          list: workspace.list,
          loginCount,
          expire,
          navigate,
          setDirty,
          notify,
        };

  const routeKey = route.name === 'edit' ? `edit-${route.id}` : route.name;

  return (
    <>
      <header className="site-header">
        <p className="site-title">書籍管理</p>
        {context !== null && session.status === 'user' && (
          <AppContext.Provider value={context}>
            <nav className="site-nav" aria-label="メニュー">
              <Link hash={LIST_HASH}>一覧</Link>
              <Link hash={NEW_HASH}>新規作成</Link>
              <button type="button" className="secondary" onClick={requestLogout}>
                ログアウト
              </button>
            </nav>
          </AppContext.Provider>
        )}
      </header>
      <main className="app-main">
        {notice !== null && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        {session.status === 'checking' && <p role="status">読み込んでいます…</p>}
        {session.status === 'anon' && (
          <LoginScreen onLoggedIn={acceptUser} message={session.message} />
        )}
        {context !== null && (
          <AppContext.Provider value={context}>
            {/* Kept mounted (hidden) after the session ends, so typed text survives the login. */}
            <div key={workspace.id} hidden={session.status !== 'user'}>
              {route.name === 'list' ? (
                <BookListScreen />
              ) : (
                <BookFormScreen key={routeKey} id={route.name === 'edit' ? route.id : null} />
              )}
            </div>
          </AppContext.Provider>
        )}
      </main>
      <Footer />
      {pendingLeave !== null && (
        <ConfirmDialog
          title="保存していない変更があります"
          message="このまま離れると、入力した内容は保存されません。"
          confirmLabel="離れる"
          cancelLabel="編集を続ける"
          onConfirm={confirmLeave}
          onCancel={() => setPendingLeave(null)}
        />
      )}
    </>
  );
};
