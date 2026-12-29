#!/usr/bin/env node
'use strict';
// Read-only metadata inspection. No package scripts, imports, installs or network.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cp = require('node:child_process');
const ROOTS = ['src', 'client', 'server', 'shared', 'apps', 'packages', 'tests', 'test', 'migrations', 'drizzle'];
const TOP = ['package.json', 'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'tsconfig.json', 'vite.config.ts', 'vite.config.js', 'drizzle.config.ts'];
const SKIP = /^(?:\..*|node_modules|dist|build|coverage|uploads|assets|data|logs|backups|exports|secrets|credentials|private|journals|fixtures|__pycache__)$/i;
const SOURCE = /\.(?:[cm]?[jt]sx?|sql)$/i;
function plainFile(p) { try { const s=fs.lstatSync(p); return s.isFile() && !s.isSymbolicLink(); } catch { return false; } }
function inspect(root, expectedId, actualId) {
  if (!expectedId || !/^[a-f0-9-]{36}$/i.test(expectedId)) throw new Error('Supply the confirmed Replit ID with --expected-repl-id.');
  if (!actualId || actualId !== expectedId) throw new Error('REPL_ID is missing or does not match. Stop and confirm the app; do not override the guard.');
  if (!plainFile(path.join(root, 'package.json'))) throw new Error('Open the Node project root containing a regular package.json.');
  const files=[]; const packages=[]; const warnings=[]; let visited=0;
  function add(relative) {
    const absolute=path.join(root,relative); if(!plainFile(absolute)) return;
    const stat=fs.statSync(absolute); if(stat.size>2*1024*1024) { warnings.push('Skipped oversized file: '+relative); return; }
    const bytes=fs.readFileSync(absolute);
    files.push({path:relative.split(path.sep).join('/'),bytes:stat.size,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
    if(path.basename(relative)==='package.json') {
      try { const p=JSON.parse(bytes.toString('utf8')); packages.push({path:relative,script_names:Object.keys(p.scripts||{}).sort(),dependency_names:Object.keys(p.dependencies||{}).sort(),dev_dependency_names:Object.keys(p.devDependencies||{}).sort()}); }
      catch { warnings.push('Invalid JSON: '+relative); }
    }
  }
  function walk(relative, depth) {
    if(depth>6) { warnings.push('Depth limit reached: '+relative); return; }
    const abs=path.join(root,relative); let entries;
    try { if(fs.lstatSync(abs).isSymbolicLink()) return; entries=fs.readdirSync(abs,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)); } catch { return; }
    for(const e of entries) {
      if(++visited>5000) { warnings.push('Entry limit reached; inventory is partial.'); return; }
      if(e.isSymbolicLink() || SKIP.test(e.name)) continue;
      const rel=path.join(relative,e.name);
      if(e.isDirectory()) walk(rel,depth+1);
      else if(e.isFile() && (e.name==='package.json'||SOURCE.test(e.name)) && !/(?:secret|credential|token|journal|patient|customer|backup|export)/i.test(e.name)) add(rel);
    }
  }
  TOP.forEach(add); ROOTS.forEach(r=>walk(r,0));
  let commit=null;
  try { commit=cp.execFileSync('git',['rev-parse','--verify','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:3000}).trim(); } catch { warnings.push('Git HEAD unavailable.'); }
  return {schema_version:1,status:'INVENTORY_ONLY_NOT_VERIFICATION',repl_id_matches:true,node:process.version,commit,packages,files:files.sort((a,b)=>a.path.localeCompare(b.path)),warnings,
    tests_executed:false,files_written:0,network_requests:0,database_requests:0,ai_calls:0,social_publications:0,
    limits:'Metadata and selected source hashes only. Not a complete source export, secret scanner, security audit, or proof that features work. Review file names before sharing. No git remotes or environment values included.'};
}
if(require.main===module) {
  try { const args=process.argv.slice(2); if(args.length!==2||args[0]!=='--expected-repl-id') throw new Error('Usage: node pts_preflight.cjs --expected-repl-id CONFIRMED_REPL_ID');
    process.stdout.write(JSON.stringify(inspect(process.cwd(),args[1],process.env.REPL_ID),null,2)+'\n');
  } catch(e) { process.stderr.write('PTS preflight stopped: '+e.message+'\n'); process.exitCode=1; }
}
module.exports={inspect};
