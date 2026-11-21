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

// Keep the previous deployment's hashed /static chunks for one more deploy.
// A tab (or an edge node mid-rollout) can still run the old main bundle; without
// its lazy chunks the SPA fallback answers with index.html and the page goes blank.
// deploy-assets.json lists only this build's own chunks, so retained files drop
// out on the following deploy instead of piling up forever.
const ASSET_MANIFEST = 'deploy-assets.json';
const listFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
});
const staticDir = path.join(buildDir, 'static');
const ownAssets = fs.existsSync(staticDir)
    ? listFiles(staticDir).map(file => path.relative(buildDir, file).split(path.sep).join('/')).sort()
    : [];
fs.writeFileSync(path.join(buildDir, ASSET_MANIFEST), `${JSON.stringify(ownAssets)}\n`);

git(['add', '-A', '.']);

if (fetched) {
    const ownAssetSet = new Set(ownAssets);
    const previousEntries = (git(['ls-tree', '-r', '-z', deployedRef, '--', 'static/'], { allowFail: true }) || '')
        .split('\0').filter(Boolean).map(line => {
            const [meta, filePath] = line.split('\t');
            const [mode, type, sha] = meta.split(' ');
            return { mode, type, sha, filePath };
        }).filter(entry => entry.type === 'blob');
    let previousOwnAssets = null;
    try {
        previousOwnAssets = new Set(JSON.parse(git(['show', `${deployedRef}:${ASSET_MANIFEST}`])));
    } catch {
        // Deployments made before the manifest existed: retain all of their chunks once.
    }
    const retained = previousEntries.filter(entry => (
        !ownAssetSet.has(entry.filePath)
        && (!previousOwnAssets || previousOwnAssets.has(entry.filePath))
    ));
    if (retained.length > 0) {
        execFileSync('git', ['--git-dir', gitDir, '--work-tree', buildDir, 'update-index', '--add', '--index-info'], {
            input: retained.map(entry => `${entry.mode} ${entry.sha}\t${entry.filePath}`).join('\n') + '\n',
            encoding: 'utf8',
        });
        console.log(`Keeping ${retained.length} chunks from the previous deployment.`);
    }
}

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
