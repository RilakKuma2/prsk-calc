// Publish build/ to the gh-pages branch (Cloudflare Pages deploys from it) as a
// single fresh commit, like the previous `git init && git push -f` script.
// The git directory is kept under node_modules/.cache and knows the deployed
// tip, so a push only uploads files that changed instead of the whole build.
// `--dry-run` stops before pushing and reports what would be uploaded.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const buildDir = path.join(root, 'build');
const gitDir = path.join(root, 'node_modules/.cache/gh-pages-deploy.git');
const remoteUrl = 'https://github.com/RilakKuma2/prsk-calc.git';
const branch = 'gh-pages';
const deployedRef = `refs/remotes/origin/${branch}`;
const dryRun = process.argv.includes('--dry-run');

function git(args, { inherit = false, allowFail = false } = {}) {
    try {
        return execFileSync('git', ['--git-dir', gitDir, '--work-tree', buildDir, ...args], {
            encoding: 'utf8',
            stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
            maxBuffer: 64 * 1024 * 1024,
        })?.trim() ?? '';
    } catch (error) {
        if (allowFail) return null;
        throw error;
    }
}

if (!fs.existsSync(path.join(buildDir, 'index.html'))) throw Error('build/index.html is missing. Run npm run build first.');

if (!fs.existsSync(path.join(gitDir, 'HEAD'))) {
    fs.mkdirSync(gitDir, { recursive: true });
    git(['init', '-q']);
}
if (git(['remote', 'get-url', 'origin'], { allowFail: true }) !== remoteUrl) {
    git(['remote', 'remove', 'origin'], { allowFail: true });
    git(['remote', 'add', 'origin', remoteUrl]);
}

// Learn the currently deployed tree. After our own pushes this downloads nothing.
const fetched = git(['fetch', '-q', '--depth=1', 'origin', `+refs/heads/${branch}:${deployedRef}`], { allowFail: true }) !== null;
if (!fetched) console.warn(`Could not fetch ${branch}; uploading the full build.`);

git(['add', '-A', '.']);
const tree = git(['write-tree']);
const commit = git(['commit-tree', tree, '-m', 'Deploy to GitHub Pages']);

const deployed = git(['rev-parse', '-q', '--verify', `${deployedRef}^{tree}`], { allowFail: true });
if (deployed === tree) {
    console.log('build/ is identical to the deployed gh-pages tree; nothing to push.');
    process.exit(0);
}
// The shallow fetch makes push build a thin pack with --objects-edge-aggressive,
// which skips everything the deployed tip already has; estimate the same way.
const newObjects = git(['rev-list', '--objects-edge-aggressive', commit, ...(deployed ? ['--not', deployedRef] : [])])
    .split('\n').filter(line => line && !line.startsWith('-')).map(line => line.split(' ')[0]);
const sizes = execFileSync('git', ['--git-dir', gitDir, 'cat-file', '--batch-check=%(objectsize:disk)'], {
    input: newObjects.join('\n'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024,
}).split('\n').map(Number).filter(Number.isFinite);
const megabytes = sizes.reduce((sum, size) => sum + size, 0) / 1048576;
console.log(`Uploading ${newObjects.length} new objects (~${megabytes.toFixed(1)} MiB compressed) to ${branch}.`);

if (dryRun) {
    console.log(`Dry run: would push ${commit.slice(0, 7)} to ${remoteUrl} ${branch}.`);
    process.exit(0);
}

git(['push', '-f', 'origin', `${commit}:refs/heads/${branch}`], { inherit: true });
git(['update-ref', deployedRef, commit]);
git(['gc', '--auto', '--quiet'], { allowFail: true });
console.log(`Deployed ${commit.slice(0, 7)} to ${branch}.`);
