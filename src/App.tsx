import { useEffect, useState } from 'react';
import { loadBuildInfo, type BuildInfo } from './build-info';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; info: BuildInfo }
  | { status: 'error' };

export const App = () => {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    loadBuildInfo(controller.signal)
      .then((info) => setState({ status: 'ready', info }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: 'error' });
        }
      });
    return () => controller.abort();
  }, []);

  const info = state.status === 'ready' ? state.info : undefined;

  return (
    <main className="card">
      <h1>multiple clouds frontend</h1>
      <p className="lead">複数のクラウドのパイプラインで同じサイトがビルドできることを確認するための最小サンプルです。</p>
      {state.status === 'error' && (
        <p className="error" role="alert">ビルド情報を読み込めませんでした。</p>
      )}
      <dl className="build-info">
        <dt>コミット (短縮)</dt>
        <dd id="commit-short">{info ? info.commit.slice(0, 7) : '-'}</dd>
        <dt>コミット (完全)</dt>
        <dd><code id="commit-full">{info ? info.commit : '-'}</code></dd>
        <dt>Node.js</dt>
        <dd id="node-version">{info ? info.node : '-'}</dd>
      </dl>
    </main>
  );
};
