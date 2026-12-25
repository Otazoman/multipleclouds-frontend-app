/** Content of dist/version.json (written by plugins/version-json.ts). */
export type BuildInfo = {
  commit: string;
  node: string;
};

const COMMIT_PATTERN = /^[0-9a-f]{40,64}$/;
const NODE_PATTERN = /^v\d+\.\d+\.\d+$/;

/** Checks the shape of the parsed JSON; anything unexpected is an error. */
export const parseBuildInfo = (value: unknown): BuildInfo => {
  if (typeof value !== 'object' || value === null) {
    throw new Error('version.json is not an object');
  }
  const { commit, node } = value as Record<string, unknown>;
  if (typeof commit !== 'string' || !COMMIT_PATTERN.test(commit)) {
    throw new Error('version.json has no valid commit');
  }
  if (typeof node !== 'string' || !NODE_PATTERN.test(node)) {
    throw new Error('version.json has no valid node version');
  }
  return { commit, node };
};

/** Reads version.json next to the page. `no-store`: a stale copy would show a wrong commit. */
export const loadBuildInfo = async (signal?: AbortSignal): Promise<BuildInfo> => {
  const response = await fetch(`${import.meta.env.BASE_URL}version.json`, {
    cache: 'no-store',
    signal,
  });
  if (!response.ok) {
    throw new Error(`version.json: HTTP ${response.status}`);
  }
  return parseBuildInfo(await response.json());
};
