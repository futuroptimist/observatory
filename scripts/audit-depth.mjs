// Explicit prepublication audit. Report-only mode is diagnostic and never
// prints PASS while any significant potential depth conflict remains.
import {writeFile} from 'node:fs/promises';
import {auditStation,auditExteriorExposure} from './depth-scene-fixtures.mjs';
const args=process.argv.slice(2),reportOnly=args.includes('--report-only'),outIndex=args.indexOf('--output'),output=outIndex<0?'depth-audit-report.json':args[outIndex+1];
if(!output||args.filter((x,i)=>x!=='--report-only'&&i!==outIndex&&i!==outIndex+1).length)throw Error('Usage: npm run audit:depth -- [--report-only] [--output FILE]');
const start=performance.now();
const result=await auditStation({onCase:r=>console.log('DEPTH_CASE',r.label,r.meshCount,r.triangleCount,r.results.length,r.exposure?.exposed.length??'not-sampled')});
 // Replace static exterior inventories with the same actual geometry plus
 // camera visibility evidence for desktop and compact profiles.
 for(const compact of [false,true]){
  const r=await auditExteriorExposure({compact});const label='exterior:'+(compact?'compact':'desktop'),index=result.reports.findIndex(x=>x.label===label);
  if(index<0||result.reports[index].triangleCount!==r.triangleCount)throw Error('Exterior audit profile identity mismatch '+label);
  result.reports[index]={...r,label};console.log('DEPTH_EXTERIOR_CAMERAS',label,r.cameraCount,r.exposure.exposed.length);
 }
const exposed=result.reports.reduce((n,x)=>n+(x.exposure?.exposed.length??0),0),unresolved=result.reports.reduce((n,x)=>n+x.results.length,0);
const unique=new Set(),uniqueVisible=new Set();
 for(const r of result.reports){const group=r.label.startsWith('route:')?r.label.split(':').slice(0,2).join(':'):r.label.split(':').slice(0,2).join(':');
  for(const x of r.results)unique.add(group+'|'+[x.a,x.b].sort().join('|'));
  for(const x of r.exposure?.exposed??[])uniqueVisible.add(group+'|'+[x.a,x.b].sort().join('|'));
 }
 const summary={cases:result.reports.length,exposed,unresolved,uniqueCandidatePairs:unique.size,uniqueSampledExposedPairs:uniqueVisible.size,elapsedMs:Math.round(performance.now()-start),status:unresolved===0?'PASS':'FINDINGS_OPEN'};
await writeFile(output,JSON.stringify({...result,summary},null,2)+'\n');console.log('OBSERVATORY_DEPTH_SWEEP',JSON.stringify(summary));
if(unresolved&&!reportOnly)process.exitCode=1;
