// Required public source qualification. No publish, source mutation,
// credential access, or report-only mode. A failed strict audit stops before
// build packaging, preserving the exact diagnostic for repair.
import {mkdirSync,readFileSync} from 'node:fs';
import {CAP_LINKS} from '../src/station-cap-topology.js';
import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
const args=process.argv.slice(2);
if(args.length!==0&&(args.length!==2||args[0]!=='--output'||!args[1]))throw Error('Usage: npm run qualify:site -- [--output FILE]');
const report=resolve(args[1]??'.build/depth-audit-report.json');mkdirSync(dirname(report),{recursive:true});
function run(exe,argv){const r=spawnSync(exe,argv,{stdio:'inherit'});if(r.error)throw r.error;if(r.status!==0)process.exit(r.status??1);}
const npm=process.platform==='win32'?'npm.cmd':'npm';
run(process.execPath,['scripts/check-public-boundary.mjs']);
run(npm,['test']);run(process.execPath,['scripts/audit-depth.mjs','--output',report]);
const result=JSON.parse(readFileSync(report,'utf8')),s=result.summary;
if(result.scope.roomCount!==10||result.scope.routeCount!==2*CAP_LINKS.length||result.scope.exteriorProfiles!==2||result.scope.distantLodProfiles!==4||s.status!=='PASS'||s.unresolved!==0||s.exposed!==0||result.reports.length!==s.cases||result.reports.filter(r=>r.label.startsWith('route:')).length!==18*27+16||result.reports.filter(r=>/^exterior:(desktop|compact)(:core)?$/.test(r.label)).length!==4)throw Error('Incomplete or unresolved actual depth qualification');
run(npm,['run','build']);run(process.execPath,['scripts/validate-worker.mjs']);run(process.execPath,['scripts/check-public-boundary.mjs','--built']);
console.log('OBSERVATORY_SITE_QUALIFICATION=PASS');
