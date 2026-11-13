import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url)),source=path.resolve(root,'../sekai-statics');
const builder=path.join(source,'scripts/build-calculator-recognition.mjs');
if(fs.existsSync(builder)&&fs.existsSync(path.join(source,'node_modules/vite/package.json'))){
    const result=spawnSync(process.execPath,[builder,path.join(root,'public')],{cwd:source,stdio:'inherit',env:{...process.env,NODE_OPTIONS:process.env.NODE_OPTIONS||'--max-old-space-size=2048'}});
    if(result.error)throw result.error;
    if(result.status!==0)process.exit(result.status||1);
}else if(!fs.existsSync(path.join(root,'public/recognition/import-manifest.json'))){
    throw Error('Missing recognition build. Build it from sekai-statics with npm run build:calculator-recognition.');
}
