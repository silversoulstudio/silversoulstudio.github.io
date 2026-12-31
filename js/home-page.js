const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const RED=matchMedia('(prefers-reduced-motion:reduce)').matches;
// AutoCAD | SketchUp switch: tap, arrows, dots or swipe
const C=['#5b1e46','#5b1e46'],SH=['rgba(36,26,34,0.14)','rgba(36,26,34,0.14)'];
function go(i){$('#track').style.transform=`translateX(${i?-50:0}%)`;const p=$('#pill');p.style.transform=`translateX(${i?100:0}%)`;p.style.background=C[i];p.style.boxShadow=`0 10px 40px ${SH[i]}`;
 $$('.tab').forEach((t,j)=>{t.style.color=j===i?'#ffffff':'#564c55';t.setAttribute('aria-selected',j===i)});
 $$('.dot').forEach((d,j)=>{d.style.width=j===i?'34px':'8px';d.style.background=j===i?C[j]:'rgba(36,26,34,0.36)'});
 $$('.kcard').forEach((c,j)=>{c.style.opacity=j===i?1:.3;c.style.transform=`scale(${j===i?1:.94})`})}
$$('.tab').forEach((t,j)=>t.addEventListener('click',()=>go(j)));
$('#goA').addEventListener('click',()=>go(0));$('#goS').addEventListener('click',()=>go(1));
let x0=0;const sw=$('#swipe');sw.addEventListener('touchstart',e=>{x0=e.changedTouches[0].clientX},{passive:true});
sw.addEventListener('touchend',e=>{const dx=e.changedTouches[0].clientX-x0;if(dx<-50)go(1);else if(dx>50)go(0)},{passive:true});
// typing prompt: real commands and their results
const L=[['FCM  living 3600 x 3300','6 lights · bright enough ✓'],['CAD to 3D Room','walls + doors + floors ✓'],['False Ceiling  band + cove','fan 1200 mm · cove 37 rft'],['SB  click near the wall','SB-3 · 13-B · +1350'],['EIX  master bedroom','4 walls numbered ✓']];
const pt=$('#ptext'),pr=$('#pres'),cur=pt.querySelector('span').outerHTML,esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const show=t=>{pt.innerHTML='&gt; '+esc(t)+cur};const sleep=ms=>new Promise(f=>setTimeout(f,ms));
(async()=>{for(let i=0;;i++){const [c,r]=L[i%L.length];pr.style.opacity=0;
 if(RED){show(c);pr.textContent=r;pr.style.opacity=1;await sleep(3000);continue}
 for(let k=0;k<=c.length;k++){show(c.slice(0,k));await sleep(50)}
 pr.textContent=r;pr.style.opacity=1;await sleep(2500);
 for(let k=c.length;k>=0;k-=2){show(c.slice(0,k));await sleep(18)}}})();
