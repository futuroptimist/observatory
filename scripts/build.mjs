import {mkdir,copyFile,rm,readFile,stat,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'dist');
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
async function copy(src,dst){const d=resolve(out,dst);await mkdir(dirname(d),{recursive:true});await copyFile(resolve(root,src),d);}
for(const f of ['index.html','favicon.svg','favicon-16.png','favicon-32.png','styles.css','app.js','controls.js','controls-help.js','hud-preferences.js','graphics-preferences.js','crab-animation.js','crab-rig.js','holograms.js','surfaces.js','station-actions.js','station-modules.js','station-cap-topology.js','distant-furnishings.js','expansion-modules.js','auto-walk.js','discovery-guide.js','discovery-visits.js','module-geometry.js','rotation-physics.js','orbital-mechanics.js','physical-sky.js','orbital-lighting.js','tether-view.js','travel-cinematics.js','crab-transit.js','crab-transit-scene.js','skylight-camera.js','season-clock.js','seasonal-decor.js','server-clock.txt','relay-ui.js','relay-store.js','changelog.js','monitor-geometry.js','board-tv.js','board-tv-state.js','board-tv-data.js','station-physical-layout.js','station-physical-exterior.js','physical-transit-cabin.js','physical-hatch.js','physical-passenger-sequence.js','dock-pocket.js','dock-floor.js','floor-overlays.js'])await copy('src/'+f,f);
import {EXPANSION_MODULES} from '../src/expansion-modules.js';
const expansionAssets=Object.values(EXPANSION_MODULES).map(m=>m.asset.slice(2));
import {DISTANT_AUTHORED_IDS,distantAssetPath} from '../src/distant-furnishings.js';
const distantAssets=DISTANT_AUTHORED_IDS.map(id=>distantAssetPath(id).slice(1));
for(const f of ['assets/observatory.glb','assets/crab.glb','assets/promenade-board-tv.glb',...expansionAssets,...distantAssets])await copy(f,f);
const list=['build/three.module.min.js','build/three.core.min.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js','LICENSE'];
const three=JSON.parse(await readFile(resolve(root,'node_modules/three/package.json'),'utf8'));
if(three.version!=='0.180.0')throw Error('Unpinned Three.js version');
for(const f of list)await copy('node_modules/three/'+f,'vendor/'+f);
const stats=JSON.parse(await readFile(resolve(root,'node_modules/stats.js/package.json'),'utf8'));
const statsFiles=[['src/Stats.js','vendor/stats.js/Stats.js','9b9e06b9de815c42e92ba1fc614dc7f7177bcb94b9aad082517eb6dc41b3a199'],['LICENSE','vendor/stats.js/LICENSE','9d23ed2d037cc4b97860dc61dc3787ca2c1faac8b11402064a6fa90e91360adc']];
if(stats.version!=='0.17.0'||stats.license!=='MIT')throw Error('Unpinned stats.js dependency');
for(const [src,dst,sha256] of statsFiles){const bytes=await readFile(resolve(root,'node_modules/stats.js',src));if(createHash('sha256').update(bytes).digest('hex')!==sha256)throw Error('stats.js exact source mismatch');await copy('node_modules/stats.js/'+src,dst);}
console.log('Built scene assets with pinned Three.js '+three.version+'.');
for(const name of ['observatory','crab'])console.log(name+' '+(await stat(resolve(out,'assets/'+name+'.glb'))).size+' bytes');

// The hosted Worker uses a single ESM file with the exact existing assets
// embedded at build time. The runtime binding is never read by this build.
const files=['index.html','favicon.svg','favicon-16.png','favicon-32.png','styles.css','app.js','controls.js','controls-help.js','hud-preferences.js','graphics-preferences.js','crab-animation.js','crab-rig.js','holograms.js','surfaces.js','station-actions.js','station-modules.js','station-cap-topology.js','distant-furnishings.js','expansion-modules.js','auto-walk.js','discovery-guide.js','discovery-visits.js','module-geometry.js','rotation-physics.js','orbital-mechanics.js','physical-sky.js','orbital-lighting.js','tether-view.js','travel-cinematics.js','crab-transit.js','crab-transit-scene.js','skylight-camera.js','season-clock.js','seasonal-decor.js','server-clock.txt','relay-ui.js','relay-store.js','changelog.js','monitor-geometry.js','board-tv.js','board-tv-state.js','board-tv-data.js','station-physical-layout.js','station-physical-exterior.js','physical-transit-cabin.js','physical-hatch.js','physical-passenger-sequence.js','dock-pocket.js','dock-floor.js','floor-overlays.js','assets/observatory.glb','assets/crab.glb','assets/promenade-board-tv.glb',...expansionAssets,...distantAssets,...list.map(f=>'vendor/'+f),...statsFiles.map(([,dst])=>dst)];
const assets={};
for(const f of files){
 const bytes=await readFile(resolve(out,f));
 const type=f.endsWith('.glb')?'model/gltf-binary':f.endsWith('.svg')?'image/svg+xml':f.endsWith('.png')?'image/png':f.endsWith('.js')?'text/javascript; charset=utf-8':f.endsWith('.css')?'text/css; charset=utf-8':f.endsWith('.html')?'text/html; charset=utf-8':'text/plain; charset=utf-8';
 assets['/'+f]=(f.endsWith('.glb')||f.endsWith('.png'))?{type,base64:bytes.toString('base64')}:{type,text:bytes.toString('utf8')};
}
const relay=await readFile(resolve(root,'worker/offline-relay.js'),'utf8');
const source=relay+'\n'+(await readFile(resolve(root,'worker/index.js'),'utf8')).replace(/^import .*?;\n/gm,'');
await mkdir(resolve(out,'server'),{recursive:true});
await writeFile(resolve(out,'server/index.js'),source+'\nconst assets='+JSON.stringify(assets)+';\nexport default createWorker(assets);\n');
console.log('Built server-backed ESM Worker with '+files.length+' exact asset routes.');
// Obsolete static build copies are not deployed or required once embedded.
for(const f of files)await rm(resolve(out,f));
for(const d of ['assets','vendor'])await rm(resolve(out,d),{recursive:true,force:true});
