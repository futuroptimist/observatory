// Source-backed release history; never derived from a live CI feed.
export const CURRENT_VERSION=33;
export const RELEASES=Object.freeze([
 {version:33,title:'Two inhabited caps and an axial shuttle',category:'GEOMETRY · CONTINUOUS TRAVEL',notes:[
  'All ten existing rooms and 28 discovery IDs inhabit one shared station: five actual tangent rooms on each opposing cap, connected by four local routes per cap and one guided sealed tether shuttle. No mirrored duplicate or non-navigable visual decoy remains.',
  'Board the shuttle from Crew Habitat or Water and Resource Lab, close both pressure hatches, cross the spin axis with the original crab gripping its measured handrail and all six feet lifting, rotate into the opposite floor orientation, dock and walk into the destination. Continuous natural-scale camera views show both actual caps; Travel settings and Reduced Motion remain available.',
  'Actual original furniture and equipment are visible in remote rooms through their real canopies. Source-derived distant meshes preserve original positions and material families, with detail visibility selected by projected size. Entering a room switches to its original complete interactive model and lighting without rendering duplicate furniture.'
 ]},
 {version:32,title:'Depth-safe geometry and independent camera keys',category:'GEOMETRY · CONTROLS',notes:[
  'Real dock recesses now accept the pressure car at a flush threshold with a small physical gasket seam instead of drawing the car floor over the room floor. The arrival camera remains on the room side of the closing hatch. Exterior reinforcement uses continuous welded surfaces, single physical flanges and separate cap joints; duplicate room, fixture, folded screen and seasonal geometry is physically repaired rather than depth-biased.',
  'WASD now controls movement while arrow keys independently orbit or aim the camera, including Skylight; Q/E and Page Up/Page Down remain camera aliases. Existing camera inversion, native text/shortcut behavior, touch and gamepad input remain intact. The prepublication depth audit checks actual rendered triangles, transforms, representative camera poses and positive controls, not a quiet screenshot alone.'
 ]},
 {version:31,title:'Real pressure hatches and tangent station shells',category:'GEOMETRY · CONTINUOUS TRAVEL',notes:[
  'The ten inhabited modules now sit on two radial layers of a genuinely curved shell with individually tangent floors, orientations and uneven placement. The opposite nontraversable counterweight shell mirrors the structure around the midpoint of the separate 400 m tether. Actual curved pressure conduits join the same portal coordinates used by the room collision maps; the 5 m deck separation is radial, not the length of a route.',
  'Kepler walks through the aligned room and stationary transit-car hatches as the same visible animated avatar, grips the handrail, closes the hatches before departure, crosses the reinforced glass tube, opens the destination hatches, stows the handrail and walks naturally into the destination. One continuous camera follows the movement. Skipping and instant Travel settings remain available; Reduced Motion bypasses cinematics and the 28-stop discovery ledger is unchanged.'
 ]},
 {version:30,title:"The Promenade sample board",category:"FURNISHINGS \u00b7 DEMO UI",notes:["A retractable five-hinge display unfolds from the Promenade deck with physical supports and measured joints.", "The standalone edition displays fictional sample tasks only; no live data, private identifiers or board links are included."]},
 {version:29,title:'Kepler rides the transit system',category:'TRAVEL · CRAB ANIMATION',notes:[
  'The original Kepler crab boards the pressurized transit cabin, reaches and closes its free left claw around a real handrail, braces through the transit, releases the rail and scuttles out. Its right claw keeps the familiar smartphone. One continuous camera leaves the actual room, follows the cabin through the reinforced glass pressure conduit, and returns to the destination view.',
  'An irregular shared inhabited half-shell and a matching nonnavigable far counterweight shell are visible from roaming and skylight views. Reinforced transparent domes and pressure conduits share the same schematic registry; local lifts still change decks by exactly five meters. Escape, Skip, instant travel and Reduced Motion work as before; visits and canonical arrival do not change.'
 ]},
 {version:28,title:'Cinematic travel and scalable graphics',category:'TRAVEL · GRAPHICS',notes:[
  'Every connected hatch and lift can now play a short, skippable exterior cinematic along the canonical module graph. Each reciprocal connection uses the same schematic route; cross-deck lifts move 5 m radially, never along the separate 400 m counterweight tether. Skip by Escape, button or gamepad, or turn off Travel cinematics in Settings. Reduced Motion bypasses them.',
  'Graphics settings let you choose Off, Low, Medium (default), High or Ultra shadow quality. Hardware-limited maps preserve the synchronized Sun and Saturn shadows on each gameplay frame. Optional stats.js FPS shows measured rendered frames, not an estimated counter.'
 ]},
 {version:27,title:'Five larger stations to explore',category:'WORLD · EXPLORATION',notes:[
  'The original five modules and thirteen station stops remain intact. Five independently authored and furnished Blender modules join the station: Atrium orchard, Fabrication hall, Water and resource lab, Science gallery and Recreation promenade. Each new 32 × 28 m deck has 896 m² of gross floor area, four times the original 16 × 14 m rectangular standard.',
  'Fifteen new discoverables, reciprocal hatches and a cross-deck lift extend the actual interconnected station graph to ten modules and twenty-eight stops. The Guide, walk routes, visit ledger and local map follow the larger geometry; original discovery progress is preserved. Both celestial shadow maps cover the expanded decks while keeping their existing per-frame refresh.'
 ]},
 {version:26,title:'A cleaner, configurable HUD',category:'CONTROLS · MOBILE',notes:[
  'Settings now includes persistent optional HUD panels: Explore stations, physical Saturn orbit, local map, station title/status, input mode, and control tips. Each of the three large cards has a quick dismiss button; Hide HUD and Show HUD temporarily hide and restore your preferred selections.',
  'Fresh narrow-screen layouts show a compact station toolbar and bounded Explore card, with the large orbit and map cards off until enabled. Movement, Jump, Visit, Reset view, Chat, Skylight and Settings remain available. Existing scene, orbital model, guide and lighting are unchanged.'
 ]},
 {version:25,title:'Sharper floors and clear deck signage',category:'SURFACES',notes:[
  'The shared floor color and roughness/height maps now use a 512-pixel tile with finer mineral flecks, trilinear mipmaps and device-capped anisotropic filtering; the physical UV repeat is unchanged and other surfaces keep their existing resolution.',
  'The original Blender welcome lettering is relocated to the open deck between the central compass and the travel pads, outside their footprints. It remains real floor geometry with ordinary depth occlusion. The frame-synchronized celestial shadows remain unchanged.'
 ]},
 {version:24,title:'Frame-synchronized celestial shadows',category:'LIGHTING',notes:[
  'Both the direct Sun and Saturn-reflected shadows now refresh on every rendered 3D frame with the current orbital directions and animated mesh pose. Smaller filtered maps preserve responsiveness rather than decimating shadow updates.',
  'Broad overhead fill no longer casts an extra directional shadow. Sun and Saturn cast independently away from their own lights; a strong Sun shadow can legitimately point toward Saturn when the two sources oppose one another.'
 ]},
 {version:23,title:'Orbital sunlight and planetary reflections',category:'LIGHTING · SKY',notes:[
  'Sunlight and warm Saturn-reflected illumination follow the same local orbital and spin directions as the physical sky, with approximate planetary phase, distance and eclipse/ring attenuation. The existing Sun keeps its actual angular diameter; labels remain separate.',
  'Crab, room structure, equipment and physical props now cast geometry shadows with soft filtered penumbrae and a practical station fill. Selective dielectric PBR refinement preserves the original art; bounded shadow updates and existing adaptive render scale limit cost. Static environment lighting and contact shading approximate bounce, not real-time global illumination or photometric simulation.',
  'Shift + Plus / Minus zooms the roaming and skylight camera using the same bounded step as the wheel; browser zoom shortcuts and text entry remain untouched. The Settings menu has a dedicated Controls section with keyboard, mouse, touch, gamepad and persistent camera inversion.'
 ]},
 {version:22,title:'Guide to the next discovery',category:'EXPLORATION',notes:[
  'Guide to next paints a luminous floor trail along a collision-aware route and highlights the next station, hatch or lift in the Explore list. The guide prefers a reachable undiscovered station in this room, then routes through the actual connected modules.',
  'Follow the trail or click the highlighted row to walk. Interact explicitly when you arrive; the guide never logs visits or travels through portals. It updates after real visits and transitions, and reports completion when all thirteen stops are logged. Explicit visits now persist locally for future reloads.'
 ]},
 {version:21,title:'Responsive Controls panel',category:'CONTROLS',notes:[
  'Controls opens in a centered, viewport-bounded dialog with a fixed Close header and internally scrolling instructions, camera settings and snapshot controls. It no longer collides with the toolbar.',
  'Close, Escape, or clicking/tapping outside dismisses and returns focus to Controls without passing a click or movement to the game behind it.'
 ]},
 {version:20,title:'Click to walk to a station',category:'EXPLORATION',notes:[
  'The Explore list now lets you walk to a station, hatch or lift using the current module’s collision-aware A* route to a legal interaction approach.',
  'Manual movement, camera control, Escape or Stop walking cancels; arriving never automatically interacts, opens a webview or crosses a portal. Keyboard, touch and gamepad exploration remain available.'
 ]},
 {version:19,title:'Solar System is the observatory sky',category:'SKY / SCIENCE',notes:[
  'The physical Saturn orbit is now the only and default sky, visible immediately upon launch. The former cinematic backdrop and toggle are retired.',
  'Optional Labels identify visible Saturn, Sun and eight moon centers with occlusion and overlap suppression; labels start off. Existing orbit controls, scaled geometry and independent tether spin are unchanged.'
 ]},
 {version:18,title:'Physical Saturn orbit',category:'SKY / SCIENCE',notes:[
  'Toggle Solar System to replace cinematic scenery with a J2000 two-body Saturn model, including eight moons, physical ring radii and solar illumination. Body angular sizes are not enlarged.',
  'The fictional 155,000 km inclined station orbit and independent 400 m habitat spin retain existing exploration. Pause, accelerate or reset the bounded orbital time; reduced motion pauses the sky. This is an educational approximation, not a live ephemeris.'
 ]},
 {version:17,title:'F to close station information',category:'CONTROLS',notes:[
  'After opening a station information panel with F, press F again to Keep exploring. The dialog also shows the F and Escape shortcut hint.',
  'Repeated/held F does not accidentally close and reopen the panel; Escape and native Space/Enter/click on Keep exploring remain available. Chat and changelog dialogs keep their own input behavior.'
 ]},
 {version:16,title:'Kepler’s pixel-crab favicon',category:'IDENTITY',notes:[
  'The Observatory tab now has a transparent pixel-art crab icon with coral claws, white eyes, a pale cyan shell spot and a miniature cyan smartphone.',
  'Crisp SVG plus true 16×16 and 32×32 PNG fallbacks preserve the same recognizable silhouette at browser-tab sizes.'
 ]},
 {version:15,title:'Synchronized skylight camera flight',category:'CAMERA',notes:[
  'Rounded the equipment-clearance corners and synchronized position, attitude and optical field of view with one eased distance fraction.',
  'Both directions use a 1.6-second flight with gentle starts and stops, without pauses at intermediate corners. Reverse from the current pose, continue aiming, or use Reduced Motion to skip the flight.'
 ]},
 {version:14,title:"Communications interface boundaries",category:"COMMUNICATIONS \u00b7 UI",notes:["The communications console separates visible local state from external service authorization.", "This standalone release has an inert transport and no account actions."]},
 {version:13,title:"Persistent local conversation state",category:"COMMUNICATIONS \u00b7 UI",notes:["Conversation controls and local state handle pending receipts without duplicate sends in mocked transport tests.", "The public demo does not load real conversation history or connect to an external service."]},
 {version:12,title:"Station webview monitors",category:"INTERACTION \u00b7 UI",notes:["Two physical monitors provide an accessible release archive and a communications interface.", "The smartphone and communications monitor open the same interface; the public demo is offline."]},
 {version:11,title:"Shared camera settings and communications pilot",category:"CONTROLS \u00b7 UI",notes:["Independent shared X and Y camera axes preserve locomotion and zoom.", "An early communications pilot shaped the interface; its private service integration is not included in this public edition."]},
 {version:10,title:"Removed temporary diagnostic route",category:"RUNTIME \u00b7 SAFETY",notes:["Removed a temporary diagnostic route and retained only intended asset and interface routes.", "Standalone source contains no runtime binding inspector or credential endpoint."]},
 {version:9,title:"Runtime route verification",category:"RUNTIME \u00b7 SAFETY",notes:["The Worker’s route boundary gained explicit method and error handling.", "Public source does not contain private environment configuration or test receipts."]},
 {version:8,title:"Server-backed packaging",category:"RUNTIME \u00b7 BUILD",notes:["Bundled assets are served through one Worker entry point.", "The local public build requires no hosted identity or runtime database."]},
 {version:7,title:'Seamless skylight camera',category:'CAMERA',notes:[
  'Replaced the abrupt cut with a reversible 1.1-second camera flight and quaternion interpolation.',
  'Aim and zoom with mouse, keyboard, touch or gamepad while looking through the fixed viewport.',
  'Return restores the prior roaming camera; Reduced Motion skips the transition.'
 ]},
 {version:6,title:'Hydroponics, commons and annual holidays',category:'MODULES · SEASONS',notes:[
  'Added the Deck B Hydroponics Laboratory and Deck A Celebration Commons, making five rooms and eleven stops.',
  'Added evergreen Christmas decorations for December 1–29 and New Year decorations for December 30–January 2; normal station returns January 3.',
  'The annual schedule uses verified UTC server time, not the device wall clock. Labelled documentation previews show both packs.'
 ]},
 {version:5,title:'Artificial gravity and tether inspection',category:'PHYSICS · SKY',notes:[
  '400 m equal-mass separation, 200 m nominal radial datum and nominal 1g at approximately 2.115 rpm.',
  'The distant sky counterrotates while the pressure-glass skylight, tether and opposite mass remain fixed in the station frame.',
  'Added ballistic jumping and a physical-scale counterweight inspection with a magnified view.'
 ]},
 {version:4,title:'Modular orbital station',category:'MODULES',notes:[
  'Added Crew Habitat on Deck A and Engineering Bay on Deck B, five meters outward.',
  'Explicit hatches and lifts connect rooms, each with its own collisions, entry coordinates, map and stations.',
  'Expanded to seven visitor stamps across three rooms.'
 ]},
 {version:3,title:'Material character and interactive consoles',category:'RENDERING · INTERACTION',notes:[
  'Added generated local PBR surface maps and a shared specular environment to the original Blender scene.',
  'Added telescope target selection, simulated desk CI states and a local PNG snapshot control.',
  'The fictional CI display never performs real project operations.'
 ]},
 {version:2,title:'Animated crab and holograms',category:'CHARACTER · TOUCH',notes:[
  'Animated the six articulated crab legs, breathing, blinking and greeting claws.',
  'Added four floating holograms, pinch zoom and an optional touch-Y inversion setting.',
  'Decorative motion respects Reduced Motion.'
 ]},
 {version:1,title:'First playable observatory',category:'LAUNCH',notes:[
  'Introduced a low-poly crab avatar, Blender-built orbital observatory and three explorable stations: telescope, nightshift desk and Tycho’s lounge.',
  'Mouse and keyboard, touchscreen and standard gamepad controls with collision-aware movement, minimap and station visits.'
 ]}
]);
export const releaseAnchor=version=>'observatory-v'+version;
export function setupChangelogUI({onOpen=()=>{},onClose=()=>{},root=document,reducedMotion=()=>false}={}){
 const $=id=>root.getElementById(id),dialog=$('changelog-dialog'),nav=$('release-chips'),body=$('release-list');
 const chips=new Map(),articles=new Map();
 function select(version){for(const [v,chip] of chips)if(v===version)chip.setAttribute('aria-current','true');else chip.removeAttribute('aria-current');}
 function jump(version){
  const section=articles.get(version);if(!section)return false;
  const top=Math.max(0,body.scrollTop+section.getBoundingClientRect().top-body.getBoundingClientRect().top);
  body.scrollTo({top,behavior:reducedMotion()?'instant':'smooth'});
  section.focus({preventScroll:true});select(version);return true;
 }
 nav.replaceChildren();body.replaceChildren();
 for(const release of RELEASES){
  const id=releaseAnchor(release.version);
  const chip=root.createElement('button');chip.type='button';chip.className='release-chip';chip.textContent='v'+release.version;
  chip.setAttribute('aria-controls',id);chip.setAttribute('aria-label','Jump to version '+release.version);
  chip.addEventListener('click',()=>jump(release.version));nav.append(chip);chips.set(release.version,chip);
  const article=root.createElement('article');article.className='release-entry';article.id=id;article.tabIndex=-1;
  const category=root.createElement('p');category.className='release-category';category.textContent=release.category;
  const h=root.createElement('h3');h.textContent='v'+release.version+' · '+release.title;h.id=id+'-title';article.setAttribute('aria-labelledby',h.id);
  const ul=root.createElement('ul');for(const note of release.notes){const li=root.createElement('li');li.textContent=note;ul.append(li);}
  article.append(category,h,ul);body.append(article);articles.set(release.version,article);
 }
 $('changelog-close').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',onClose);
 return {open(){
  if(dialog.open)return;
  onOpen();dialog.showModal();body.scrollTop=0;select(CURRENT_VERSION);$('changelog-close').focus();
 },close(){if(dialog.open)dialog.close();},jump};
}
