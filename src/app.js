// build.mjs replaces the placeholders below with the commit SHA and the Node.js version.
const BUILD = {
  commit: '__COMMIT_SHA__',
  node: '__NODE_VERSION__',
};

document.getElementById('commit-short').textContent = BUILD.commit.slice(0, 7);
document.getElementById('commit-full').textContent = BUILD.commit;
document.getElementById('node-version').textContent = BUILD.node;
