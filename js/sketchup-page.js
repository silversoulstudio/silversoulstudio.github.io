const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const RED=matchMedia('(prefers-reduced-motion:reduce)').matches;
// count-up numbers when they scroll into view
const cio=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;cio.unobserve(e.target);const el=e.target,to=+el.dataset.to,t0=performance.now();
  if(RED){el.textContent=to;return}(function f(t){const k=Math.min(1,(t-t0)/1600);el.textContent=Math.round(to*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(f)})(t0)}),{threshold:.4});


// live ceiling picker (same maths as the design)
const T=[['band','Band + recess'],['step2','2-step'],['step3','3-step'],['flat','Flat'],['island','Island']];
const R=[['living','Living 3.6×3.3'],['bedroom','Bedroom 3.3×3.0'],['kitchen','Kitchen 3.0×2.4']];
const L6=[[50,70],[50,250],[350,70],[350,250],[200,48],[200,272]],L8=[[90,80],[160,80],[240,80],[310,80],[90,240],[160,240],[240,240],[310,240]];
let ty='band',rm='living';
const chip=(on,txt,font)=>`<button class="chip" type="button" style="font:${font};padding:${font.includes('Mono')?'8px 14px':'10px 16px'};border-radius:100px;border:1px solid ${on?'#5b1e46':'rgba(36,26,34,0.252)'};background:${on?'rgba(36,26,34,0.063)':'transparent'};color:#241a22">${txt}</button>`;
function draw(){
 const g={band:60,step2:50,step3:44,flat:20,island:70}[ty],isl=ty==='island',flat=ty==='flat';
 const rx=20+g,ry=20+g,rw=360-2*g,rh=280-2*g,rr=flat?0:18;
 const cn={living:[6,242,1200],bedroom:[4,182,1200],kitchen:[8,339,900]}[rm];
 const pts=(rm==='kitchen'?L8:L6).slice(0,cn[0]).map(([x,y])=>isl?[Math.min(290,Math.max(110,200+(x-200)*.8)),y===160?160:y<160?110:210]:[x,y]);
 const step=ty==='step2'||ty==='step3';
 $('#picker').innerHTML=
 `<div style="display:flex;flex-wrap:wrap;gap:8px">${T.map(([k,n])=>chip(k===ty,n,"500 14px Inter,sans-serif").replace('<button','<button data-t="'+k+'"')).join('')}</div>`+
 `<div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">${R.map(([k,n])=>chip(k===rm,n,"500 13px 'JetBrains Mono',monospace").replace('<button','<button data-r="'+k+'"')).join('')}</div>`+
 `<svg viewBox="0 0 400 320" role="img" aria-label="Top view of the chosen ceiling with its lights and fan" style="width:100%;height:auto;margin-top:22px">
 <rect x="20" y="20" width="360" height="280" fill="rgba(91,30,70,${flat?'.06':(isl?'0':'.16')})" stroke="#564c55" stroke-width="2"/>
 <rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="${rr}" fill="#d3d5da" stroke="#5b1e46" stroke-width="2"/>
 ${step?`<rect x="${rx-22}" y="${ry-22}" width="${rw+44}" height="${rh+44}" rx="${rr}" fill="none" stroke="#5b1e46" stroke-dasharray="4 4"/>`:''}
 <rect x="${rx+8}" y="${ry+8}" width="${rw-16}" height="${rh-16}" rx="${rr}" fill="none" stroke="#b07a1c" stroke-width="1.5" stroke-dasharray="6 5" style="animation:dash 2s linear infinite"/>
 <g style="transform-origin:200px 160px;transform-box:view-box;animation:spin 4s linear infinite"><circle cx="200" cy="160" r="${isl||cn[2]===900?34:46}" fill="rgba(36,26,34,0.036)" stroke="#564c55" stroke-dasharray="4 4"/><path d="M200 160 V125 M200 160 L230 178 M200 160 L170 178" stroke="#241a22" stroke-width="3" stroke-linecap="round"/></g>
 ${pts.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="7" fill="#b07a1c" stroke="#241a22" stroke-width="2" style="transform-box:fill-box;transform-origin:center;animation:pop .4s ${i*.12}s both,glow 2.4s ${i*.12}s infinite"/>`).join('')}
 </svg>`+
 `<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-family:'JetBrains Mono',monospace;font-size:13px;margin-top:14px"><span style="color:#5b1e46">${cn[0]+(rm==='kitchen'?' panels':' downlights')} · ${cn[1]} lux ✓ · fan ${cn[2]} mm</span><span style="color:#564c55">${flat?'LVL -150':(isl?'ISLAND LVL -150':'BAND -200 · RECESS -150')}</span></div>`;
 $$('#picker [data-t]').forEach(b=>b.addEventListener('click',()=>{ty=b.dataset.t;draw()}));
 $$('#picker [data-r]').forEach(b=>b.addEventListener('click',()=>{rm=b.dataset.r;draw()}));
}
draw();
