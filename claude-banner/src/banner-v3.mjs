// Version 3 (25 mm side margins, more space between sections). Builds the A1 banner: HTML -> vector PDF (exact A1, and a 5 mm bleed version with crop marks).
// Sources: ISO A1 = 594 x 841 mm; poster type sizes https://guides.lib.unc.edu/posters/design/layout and
// https://owl.purdue.edu/owl/general_writing/common_writing_assignments/research_posters/ ; QR quiet zone 4 modules (ISO/IEC 18004).
import fs from 'fs';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(new URL('../../apps/web/package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const root = fileURLToPath(new URL('..', import.meta.url)), A = root + 'assets/';
const read = f => fs.readFileSync(A + f, 'utf8');
const uri = (f, t = 'image/png') => `data:${t};base64,${fs.readFileSync(A + f).toString('base64')}`;
const d = JSON.parse(read('data.json')), T = d.test, cm = T.confusion_matrix;
const n = x => x.toLocaleString('en-US'), p1 = x => (x * 100).toFixed(1) + '%';
const svg = f => read(f).replace(/<title>.*?<\/title>/, '');
const C = { ink: '#13344A', deep: '#0B161A', ground: '#E6F0EE', text: '#0E222E', sub: '#3F5866', rule: '#C3D2D0', accent: '#0A6970', glass: '#42CBD2', para: '#B24008', un: '#155B8A', onSub: '#D5E2E8', rose: '#D9A0AA', violet: '#56167A' };

const font = (fam, w, f) => `@font-face{font-family:${fam};font-weight:${w};src:url(${uri('fonts/' + f, 'font/ttf')})}`;
const mark = `<svg viewBox="104 74 306 364" class="mark"><circle cx="278" cy="206" r="120" fill="#fff"/><circle cx="278" cy="206" r="102" fill="${C.rose}"/><circle cx="290" cy="206" r="46" fill="none" stroke="${C.violet}" stroke-width="18"/><circle cx="323" cy="173" r="24" fill="${C.violet}"/><rect x="116" y="86" width="76" height="340" rx="22" fill="${C.glass}"/><path d="M116 336H192V404A22 22 0 0 1 170 426H138A22 22 0 0 1 116 404Z" fill="#fff"/><rect x="116" y="330" width="76" height="8" fill="${C.ink}"/></svg>`;
const ringSpot = c => `<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="9.5" fill="none" stroke="${c}" stroke-width="2.6"/><circle cx="12" cy="12" r="3.4" fill="${c}"/></svg>`;
const checkRing = c => `<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="9.5" fill="none" stroke="${c}" stroke-width="2.6"/><path d="M7.6 12.4l3 3 5.8-6.2" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const ring = c => `<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="9.5" fill="none" stroke="${c}" stroke-width="2.6"/></svg>`;

// ---- hero: the real cell, one dot per pixel, under a microscope reticle
const HERO_Y = 69, HERO_H = 160, K = 12 / (2328 / HERO_H), cx = 599 - 594 * K + 456 * K, cy = 96 * K, R = 75.5;
const polar = (r, a) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)].map(v => v.toFixed(2)).join(' ');
const ticks = Array.from({ length: 120 }, (_, i) => i * 3).filter(a => a % 60).map(a => `M${polar(R + 1, a)}L${polar(R + (a % 15 ? 2.2 : 3.6), a)}`).join('');
const hero = `<img class="heroart" src="${uri('hero-v2.png')}"><svg class="heroart" viewBox="-5 0 604 ${HERO_H}"><g fill="none" stroke="${C.glass}"><circle cx="${cx}" cy="${cy}" r="${R}" stroke-width=".35" opacity=".75"/><path d="${ticks}" stroke-width=".45" opacity=".85"/></g>${[0, 60, 120, 180, 240, 300].map(a => `<circle cx="${polar(R, a).split(' ')[0]}" cy="${polar(R, a).split(' ')[1]}" r="1" fill="${C.glass}"/>`).join('')}</svg>`;

// ---- pipeline rail
const steps = [['original', 'Original', 'The cell image as uploaded'], ['enhanced', 'Enhanced', 'Gray World balances the stain colour'], ['cell', 'Cell mask', 'Otsu threshold finds the cell'], ['eroded', 'Eroded mask', 'The bright rim is trimmed'], ['purple', 'Purple mask', 'Dark purple in LAB colour'], ['opened', 'Opened mask', 'Opening clears the noise'], ['edges', 'Edges', 'Canny edges give texture'], ['spots', 'Spots', 'Counted, sized and measured']];
const decision = `<figure class="dec"><div><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="none" stroke="#F59449" stroke-width="2.2"/><circle cx="12" cy="12" r="3.6" fill="#F59449"/></svg></div><figcaption><b>Parasitized</b>Decided by the Random Forest</figcaption></figure>`;
const rail = steps.map(([f, t, s]) => `<figure><img src="${uri(`cells/step_${f}.png`)}"><figcaption><b>${t}</b>${s}</figcaption></figure>`).join('') + decision;

// ---- 88 features as 88 dots
const fam = [['colour histograms (LAB)', 'Colour histograms'], ['colour mean/std per channel', 'Colour averages'], ['texture (GLCM, LBP, edges)', 'Texture'], ['darkness & percentiles', 'Darkness'], ['spots (count, size, contrast, shape)', 'Purple spots'], ['cell shape & size', 'Cell shape']].map(([k, l]) => [l, d.families[k], k.startsWith('spots')]);
if (fam.reduce((a, f) => a + f[1], 0) !== 88) throw new Error('features');
const feats = fam.map(([l, k, hi]) => `<div class="frow"><span>${l}</span><svg viewBox="0 0 92 3.8" style="width:92mm;height:3.8mm">${Array.from({ length: k }, (_, i) => `<circle cx="${1.6 + i * 3.82}" cy="1.9" r="1.45" fill="${hi ? C.violet : C.accent}"/>`).join('')}</svg><b>${k}</b></div>`).join('');

// ---- model comparison
const lo = .93, hi = .965, X = v => (v - lo) / (hi - lo) * 78 + 2;
const models = d.models.map(([m, acc]) => { const rf = m === 'Random Forest', name = m.replace(/Stacking.*/, 'Stacking ensemble').replace(/Soft voting.*/, 'Soft voting').replace('SVM (RBF)', 'SVM').replace('Logistic Regression', 'Logistic regression').replace('Decision Tree', 'Decision tree').replace('Naive Bayes', 'Naive Bayes'); return `<div class="mrow${rf ? ' on' : ''}"><span>${name}</span><svg viewBox="0 0 82 6" style="width:82mm;height:6mm"><path d="M0 3H82" stroke="${C.rule}" stroke-width=".35"/><circle cx="${X(acc)}" cy="3" r="${rf ? 2.5 : 1.6}" fill="${rf ? C.accent : '#7E9599'}"/></svg><b>${p1(acc)}</b></div>`; }).join('');

// ---- every test cell as a dot: 5,555
const ROWS = 13, N = T.n_test, cols = Math.ceil(N / ROWS), P = 544 / cols, ok = N - T.n_misclassified;
let g = ['', '', ''];
for (let i = 0; i < N; i++) { const x = (Math.floor(i / ROWS) + .5) * P, y = (i % ROWS + .5) * P, k = i < ok ? 0 : i < ok + cm.fp ? 1 : 2; g[k] += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${k ? .54 : .42}"/>`; }
const field = `<svg class="field" viewBox="0 0 544 ${(ROWS * P).toFixed(2)}" style="height:${(ROWS * P).toFixed(2)}mm"><g fill="#6FA3A6">${g[0]}</g><g fill="${C.un}">${g[1]}</g><g fill="${C.para}">${g[2]}</g></svg>`;

const F = d.failures, cases = [
  ['nospot', F['missed parasite: no purple spot found'], 'No purple spot found', 'The parasite is so faint that the cell looks healthy.', 1],
  ['faint', F['missed parasite: spot too small or faint'], 'Spot too small or faint', 'The spot is weaker than in a typical infection.', 1],
  ['object', F['false spot: purple object on or attached to the cell'], 'Purple object on the cell', 'Stain or debris has the same colour as a parasite.', 0],
  ['edge', F['false spot: on the cell edge'], 'Dark spot on the edge', 'A fold or a neighbouring cell looks like a parasite.', 0],
].map(([f, k, t, s, miss]) => `<article><div class="pair"><img src="${uri(`cells/fail_${f}_original.png`)}"><img src="${uri(`cells/fail_${f}_opened_mask.png`)}"></div><h4 style="color:${miss ? C.para : C.un}">${miss ? ringSpot(C.para) : ring(C.un)}<span>${k}</span><em>${t}</em></h4><p>${s}</p></article>`).join('');

const extras = [['microscope', 'Virtual Microscope', 'Zoom, change focus and light, and compare the cell with any processing layer.'], ['rewind', 'AI Rewind', 'Play the analysis stage by stage, from the original cell to the final decision.'], ['live', 'Live Game', 'Join from your phone, judge the same five cells and race to the top.']]
  .map(([f, t, s]) => `<article><div class="shot"><img src="${uri(`screens/${f}.png`)}"></div><div class="qr"><a href="https://plasmolens.pages.dev${{ microscope: '/studio?tool=microscope', rewind: '/studio?tool=replay', live: '/live' }[f]}">${svg(`qr/${f}.svg`)}</a><span>Scan to try</span></div><h3>${t}</h3><p>${s}</p></article>`).join('');

const css = `
${font('Inter', 400, 'Inter-Regular.ttf')}${font('Inter', 600, 'Inter-SemiBold.ttf')}${font('Inter', 700, 'Inter-Bold.ttf')}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:400 24pt/1.42 Inter;color:${C.text};font-kerning:normal}
.sheet{position:relative;width:594mm;height:841mm;overflow:hidden}
.bleed .sheet{overflow:visible}
section,header{position:absolute;left:0;width:594mm}
.bg{position:absolute;left:-5mm;right:-5mm}
h1,h2,h3,h4,h5{font-weight:700;letter-spacing:-.018em;line-height:1.1}
h2{font-size:46pt}h3{font-size:29pt;letter-spacing:-.012em}
b{font-weight:600}.sub{color:${C.sub}}
.ic{width:1em;height:1em;vertical-align:-.12em}
/* frosted label */
header{top:0;height:69mm}
header .bg{top:-5mm;height:74mm;background:#fff}
header .logo{position:absolute;top:8mm;height:53mm}
header .logo svg{height:53mm;width:auto;display:block}
.who{position:absolute;left:97mm;width:400mm;top:10mm;text-align:center}
.who .org{font-size:18.5pt;line-height:1.32;color:${C.sub}}
.who .names{font-size:32pt;font-weight:700;letter-spacing:-.015em;line-height:1.2;margin-top:4.2mm;white-space:nowrap}
.who .names i{font-style:normal;color:${C.accent};padding:0 .42em;font-weight:400}
.who .lect{font-size:22pt;line-height:1.3;margin-top:4.4mm;white-space:nowrap}.who .lect i{font-style:normal;color:${C.rule};padding:0 .7em}
/* hero */
.hero{top:69mm;height:${HERO_H}mm;color:#fff}
.hero .bg{top:0;bottom:0;background:${C.ink}}
.heroart{position:absolute;top:0;left:-5mm;width:604mm;height:${HERO_H}mm;display:block}
.lock{position:absolute;left:25mm;top:17mm;display:flex;align-items:center;gap:8mm}
.mark{height:43mm}
h1 em{font-style:normal;color:${C.glass}}\nh1{font-size:134pt;letter-spacing:-.035em;line-height:1}
.claim{position:absolute;left:25mm;top:68mm;width:300mm;font-size:39pt;font-weight:600;line-height:1.2;letter-spacing:-.016em}
.big{position:absolute;left:25mm;bottom:14.5mm;display:flex;align-items:center;gap:9mm}
.big strong{font-size:122pt;line-height:.8;letter-spacing:-.045em;color:${C.glass};font-weight:700}
.big p{font-size:24pt;line-height:1.35;width:112mm;color:#fff}
.call{position:absolute;right:14mm;bottom:7mm;font-size:14pt;line-height:1.25;font-weight:600;color:#fff;white-space:nowrap}
/* intro */
.intro{top:${HERO_Y + HERO_H + 13}mm;display:grid;grid-template-columns:266mm 226mm;gap:52mm;padding:0 25mm}
.intro h2,.concl h2{margin-bottom:4.5mm}
.intro ul{list-style:none}.intro li{display:flex;gap:4.5mm;align-items:flex-start;margin-bottom:1mm}
.intro li svg{flex:none;width:8.4mm;height:8.4mm;margin-top:1.4mm}
/* proposed work */
.work{top:328mm;padding:0 25mm}
.headline{display:flex;align-items:baseline;gap:12mm;margin-bottom:5mm}
.headline p{font-size:24pt;color:${C.sub}}
.rail{background:#000;border-radius:7mm;padding:6.5mm 6mm 6mm 10mm;display:grid;grid-template-columns:repeat(9,1fr);gap:4.5mm;color:#B5C8CB}
.rail img,.dec div{width:47mm}.rail img{aspect-ratio:1;display:block;image-rendering:pixelated}
.rail figcaption{font-size:15.5pt;line-height:1.27;margin-top:3mm}.dec div{aspect-ratio:1;display:grid;place-items:center}.dec svg{width:31mm}.dec b{color:#F59449!important}
.rail b{display:block;color:#fff;font-size:20pt;margin-bottom:.8mm}
.tri{top:447mm;padding:0 25mm;display:grid;grid-template-columns:158mm 164mm 162mm;gap:30mm}
.tri h3{margin-bottom:2.4mm}.tri p{font-size:19pt;line-height:1.36;color:${C.sub};margin-bottom:4.2mm}
.frow,.mrow{font-variant-numeric:tabular-nums;display:flex;align-items:center;font-size:18pt;line-height:1}
.frow{height:7.6mm}.frow span{width:54mm;white-space:nowrap;font-size:16.5pt}.frow b{margin-left:auto}
.mrow{height:6.5mm;font-size:17pt;color:${C.sub}}.mrow span{width:58mm}.mrow b{margin-left:auto;font-weight:400}
.mrow.on,.mrow.on b{color:${C.accent};font-weight:700}
.cm{display:grid;grid-template-columns:32mm 1fr 1fr;grid-template-rows:6mm 20.5mm 20.5mm;gap:1.6mm;font-size:16pt;align-items:center}
.cm .c{height:100%;border-radius:3mm;display:flex;align-items:center;justify-content:center;font-size:33pt;font-weight:700;letter-spacing:-.02em}
.cm .h{text-align:center;color:${C.sub}}.cm .r{color:${C.sub};line-height:1.15}
/* failures */
.fail{top:538mm;padding:0 25mm}
.fail .headline{margin-bottom:4.5mm;justify-content:space-between}.fail h3{font-size:38pt}
.fail .headline p{font-size:20pt;display:flex;gap:9mm}
.field{width:544mm;display:block}
.cases{display:grid;grid-template-columns:repeat(4,1fr) 92mm;gap:20mm;margin-top:5mm}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:1.6mm}.pair img{width:100%;display:block;image-rendering:pixelated;border-radius:2.5mm;background:#000}
.cases h4{font-size:29pt;display:flex;align-items:center;gap:2.2mm;margin-top:2.6mm}.cases em{font:600 17pt/1.1 Inter;letter-spacing:-.012em;color:${C.text};white-space:nowrap}.cases h4 .ic{width:7.4mm;height:7.4mm;flex:none}
.cases h5{font-size:20pt;font-weight:600;letter-spacing:-.01em;margin:1mm 0 1mm}
.cases p{font-size:16.5pt;line-height:1.32;margin-top:.8mm;color:${C.sub}}
.report{position:relative}
.report img{position:absolute;height:50mm;border-radius:1mm;box-shadow:0 1.5mm 5mm rgb(19 52 74/.28)}
.report p{position:absolute;top:54mm}
/* extras */
.extra{top:664mm;height:97mm;color:#fff}
.extra .bg{top:0;bottom:0;background:${C.ink}}.extra .bg img{width:604mm;height:97mm;display:block}
.ex{position:absolute;inset:8.5mm 25mm 0;display:grid;grid-template-columns:repeat(3,1fr);gap:24mm}
.ex article{display:grid;grid-template-columns:1fr 40mm;column-gap:9mm;align-content:start}
.qr a,.site a{display:block}.shot{border-radius:4mm;overflow:hidden;background:${C.ground}}.shot img{width:100%;display:block}
.qr svg{width:40mm;height:40mm;border-radius:3mm;display:block}.qr span{display:block;text-align:center;font-size:16pt;line-height:1;color:${C.onSub};margin-top:3mm}
.ex h3{grid-column:1/3;margin-top:3mm;font-size:30pt}.ex p{grid-column:1/3;font-size:19pt;line-height:1.36;color:${C.onSub};margin-top:1.6mm}
/* conclusion */
.credit{font-size:14pt;line-height:1.3;color:${C.sub};margin-top:3mm}
.concl{top:761mm;height:80mm}
.concl .txt{position:absolute;left:25mm;top:12mm;width:352mm}
.concl .site{position:absolute;right:25mm;top:12mm;display:flex;align-items:center;gap:7mm;text-align:right}
.site svg{width:54mm;height:54mm;border-radius:4mm;display:block}
.site b{display:block;font-size:27pt;font-weight:700;letter-spacing:-.015em;line-height:1.15}.site span{font-size:18pt;color:${C.accent};font-weight:600}
`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>PlasmoLens A1 banner</title><style>${css}</style></head><body><div class="page"><div class="sheet">
<div class="bg" style="top:-5mm;bottom:-5mm;background:${C.ground}"></div>
<header><div class="bg"></div>
 <div class="logo" style="left:25mm">${svg('logos/aastmt.svg')}</div><div class="logo" style="right:25mm">${svg('logos/ccit.svg')}</div>
 <div class="who"><p class="org">Arab Academy for Science, Technology &amp; Maritime Transport<br>College of Computing &amp; Information Technology</p>
 <p class="names">Ali Omar<i>/</i>Engy Aly<i>/</i>Jaidaa Magdy<i>/</i>Yassin Rabie<i>/</i>Youssef Ibrahim</p><p class="lect">Lecturer: <b>Dr. Ahmed Hamza</b><i>|</i>Teaching Assistant: <b>Eng. Hagar Loay</b></p></div></header>
<section class="hero"><div class="bg"></div>${hero}
 <div class="lock">${mark}<h1>Plasmo<em>Lens</em></h1></div>
 <p class="claim">Finds malaria in a single red blood cell and shows every step of the decision.</p>
 <div class="big"><strong>${p1(T.accuracy)}</strong><p>correct on ${n(T.n_test)} cells from ${T.n_test_patients} patients the model had never seen</p></div>
 <p class="call">Cell illustration</p></section>
<section class="intro"><div><h2>Introduction</h2><p>Malaria is confirmed by finding parasites inside stained red blood cells. Neural networks can learn this, but they rarely show why. PlasmoLens uses classical image processing, so every decision can be checked.</p></div>
 <div><h2>Objectives</h2><ul>${['Classify one cell with over 95% accuracy', 'Use features we designed, never raw pixels', 'Show the image after every step', 'Explain every cell the model gets wrong'].map(t => `<li>${checkRing(C.accent)}<span>${t}</span></li>`).join('')}</ul></div></section>
<section class="work"><div class="headline"><h2>Proposed work</h2><p>27,558 NIH cell images, 200 patients, no neural network and no pretrained model</p></div><div class="rail">${rail}</div></section>
<section class="tri"><div><h3>88 measurements per cell</h3><p>Each has a meaning and a reason to exist.</p>${feats}</div>
 <div><h3>Random Forest, chosen fairly</h3><p>Tied for first in patient-grouped validation.</p>${models}</div>
 <div><h3>Tested once, on new patients</h3><p>95% confidence interval ${(T.accuracy_95ci_patient_bootstrap[0] * 100).toFixed(1)} to ${p1(T.accuracy_95ci_patient_bootstrap[1])}.</p>
 <div class="cm"><span></span><span class="h">Predicted parasitized</span><span class="h">Predicted uninfected</span><span class="r">Parasitized</span><span class="c" style="background:${C.accent};color:#fff">${n(cm.tp)}</span><span class="c" style="background:#F3DDD1;color:${C.para}">${cm.fn}</span><span class="r">Uninfected</span><span class="c" style="background:#D3E3EE;color:${C.un}">${cm.fp}</span><span class="c" style="background:${C.accent};color:#fff">${n(cm.tn)}</span></div></div></section>
<section class="fail"><div class="headline"><h3>${T.n_misclassified} mistakes, and a reason for every one</h3><p><span>One dot is one test cell</span><span style="color:${C.un}">${ring(C.un)} ${cm.fp} false alarms</span><span style="color:${C.para}">${ringSpot(C.para)} ${cm.fn} missed infections</span></p></div>${field}
 <div class="cases">${cases}<div class="report"><img src="${uri('screens/rep-14.png')}" style="left:46mm;top:0"><img src="${uri('screens/rep-13.png')}" style="left:23mm;top:0"><img src="${uri('screens/rep-01.png')}" style="left:0;top:0"><p>Our 38-page report explains all ${T.n_misclassified} of them.</p></div></div></section>
<section class="extra"><div class="bg"><img src="${uri('band-v2.png')}"></div><div class="ex">${extras}</div></section>
<section class="concl"><div class="txt"><h2>Conclusion</h2><p>Classical image processing with a Random Forest passed our 95% goal on unseen patients, and every result can be inspected, even the wrong ones. Next, we will target fainter parasites, debris on the cell edge and new stains.</p></div>
 <div class="site"><div><b>Try PlasmoLens<br>on your phone</b><span>plasmolens.pages.dev</span><p class="credit">A university project,<br>not a medical diagnosis</p></div><a href="https://plasmolens.pages.dev">${svg('qr/site.svg')}</a></div></section>
</div></div></body></html>`;
fs.mkdirSync(root + 'output/v3', { recursive: true });
fs.writeFileSync(root + 'output/v3/PlasmoLens-A1-banner-v3.html', html);

const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 2245, height: 3179 } });
page.on('console', m => console.log(m.text()));
await page.setContent(html, { waitUntil: 'load' }); await page.evaluate(() => document.fonts.ready);
// layout audit: anything that spills out of its box, the sheet or into the next section
console.log(await page.evaluate(() => { const mm = v => +(v / 96 * 25.4).toFixed(1), q = s => document.querySelector(s).getBoundingClientRect(), bottom = s => Math.max(...[...document.querySelectorAll(s + ' *')].filter(e => !e.closest('.bg') && !e.closest('.heroart')).map(e => e.getBoundingClientRect().bottom));
  return ['header', '.hero', '.intro', '.work', '.tri', '.fail', '.extra', '.concl'].map(s => `${s} ${mm(q(s).top)} -> ${mm(bottom(s))}`).join('\n') + '\nwords ' + document.body.innerText.split(/\s+/).length; }));
await page.pdf({ path: root + 'output/v3/PlasmoLens-A1-banner-v3.pdf', width: '594mm', height: '841mm', printBackground: true, pageRanges: '1' });
const M = 10, crop = [[0, 1], [594, 1], [0, -1], [594, -1]].map(([x, s]) => { const y = s > 0 ? 0 : 841, dx = x ? 1 : -1; return `M${x + M + dx * 6} ${y + M}h${dx * 4}M${x + M} ${y + M - s * 6}v${-s * 4}`; }).join('');
await page.evaluate(([M, crop]) => { document.body.classList.add('bleed'); const p = document.querySelector('.page'); p.style.cssText = `position:relative;width:614mm;height:861mm;overflow:hidden`; const s = document.querySelector('.sheet'); s.style.cssText = `position:absolute;left:${M}mm;top:${M}mm`;
  p.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 614 861" style="position:absolute;inset:0;width:614mm;height:861mm"><path d="M0 0H614V861H0ZM5 5V856H609V5Z" fill="#fff" fill-rule="evenodd"/><path d="${crop}" stroke="#000" stroke-width=".25"/></svg>`); }, [M, crop]);
await page.pdf({ path: root + 'output/v3/PlasmoLens-A1-banner-v3-print-bleed.pdf', width: '614mm', height: '861mm', printBackground: true, pageRanges: '1' });
await b.close();
