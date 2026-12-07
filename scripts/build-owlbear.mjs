import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const check=process.argv.includes('--check');
const result=await build({
  absWorkingDir:root,
  entryPoints:{
    'panel.local':'public/owlbear/panel.js',
    'sync.local':'public/owlbear/sync.js'
  },
  outdir:'public/owlbear',
  bundle:true,
  format:'iife',
  platform:'browser',
  write:!check,
  target:'es2020',
  minify:true,
  legalComments:'inline',
  banner:{js:'// Gerado por npm run build:owlbear. Edite os arquivos fonte.'}
});
if(check){
  for(const file of result.outputFiles){
    const saved=await readFile(file.path);
    if(!saved.equals(file.contents))throw Error('Bundle desatualizado: '+file.path);
  }
}
