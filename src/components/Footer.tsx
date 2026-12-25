import { useEffect, useState } from 'react';
import { healthz } from '../api/auth';
import type { Health } from '../api/shapes';
import { loadBuildInfo, type BuildInfo } from '../build-info';

type Loaded<T> = { status: 'loading' } | { status: 'ready'; value: T } | { status: 'failed' };

/** Text for one footer value: a placeholder while loading, 不明 on failure. */
const textOf = <T,>(loaded: Loaded<T>, pick: (value: T) => string): string => {
  if (loaded.status === 'loading') return '確認中';
  if (loaded.status === 'failed') return '不明';
  return pick(loaded.value);
};

/**
 * Shown on every screen. Build information comes from version.json; the cloud
 * and the API version come from GET /api/healthz. A failure shows 不明 and
 * blocks nothing.
 */
export const Footer = () => {
  const [build, setBuild] = useState<Loaded<BuildInfo>>({ status: 'loading' });
  const [api, setApi] = useState<Loaded<Health>>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    loadBuildInfo(controller.signal)
      .then((value) => setBuild({ status: 'ready', value }))
      .catch(() => {
        if (!controller.signal.aborted) setBuild({ status: 'failed' });
      });
    healthz(controller.signal)
      .then((value) => setApi({ status: 'ready', value }))
      .catch(() => {
        if (!controller.signal.aborted) setApi({ status: 'failed' });
      });
    return () => controller.abort();
  }, []);

  return (
    <footer className="site-footer">
      <dl className="build-info">
        <dt>コミット（短縮）</dt>
        <dd id="commit-short">{textOf(build, (v) => v.commit.slice(0, 7))}</dd>
        <dt>コミット（完全）</dt>
        <dd><code id="commit-full">{textOf(build, (v) => v.commit)}</code></dd>
        <dt>Node.js</dt>
        <dd id="node-version">{textOf(build, (v) => v.node)}</dd>
        <dt>クラウド</dt>
        <dd id="cloud-name">{textOf(api, (v) => v.cloud)}</dd>
        <dt>API のバージョン</dt>
        <dd id="api-version">{textOf(api, (v) => v.version)}</dd>
      </dl>
    </footer>
  );
};
