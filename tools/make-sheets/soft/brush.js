// The soft hand the crayon avatars are drawn with, on a 2D canvas: textured line with uneven pressure, flat
// paint that misses the line a little, blurred blush. Runs in the browser page that soft.mjs opens.
let BLUR=1;
let c,R,M=[1,0,0,1,0,0],BEND=null,MOOD=null,MOUTH=null,LOOK=0,V=null,GLASS=0,MAG=null,BAND=0,SWAY=0,RAIN=0,ROLL=0,PEEK=0,STEP=0,SPOT=[200,250],LATER=[];const later=(f)=>LATER.push([M,f]);const P=(x,y)=>{const a=M[0]*x+M[2]*y+M[4],b=M[1]*x+M[3]*y+M[5];return BEND?BEND(a,b):[a,b]};const mul=(a,b,d,e,x,y)=>{M=[M[0]*a+M[2]*b,M[1]*a+M[3]*b,M[0]*d+M[2]*e,M[1]*d+M[3]*e,M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]]};const sc=()=>Math.sqrt(Math.abs(M[0]*M[3]-M[1]*M[2])); const rng=(s)=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const NS="http://www.w3.org/2000/svg", cache={};
const pts=(d)=>{if(cache[d])return cache[d];return cache[d]=d.split(/(?=M)/).filter(x=>x.trim()).map(s=>{const p=document.createElementNS(NS,"path");p.setAttribute("d",s);const L=p.getTotalLength(),n=Math.max(2,Math.round(L/1.1));return {L,p:Array.from({length:n+1},(_,i)=>{const q=p.getPointAtLength(L*i/n);return[q.x,q.y]})}})};
const hash=(s)=>{let h=7;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h};
/** Crayon line. Its texture depends only on the line itself, so it stays put from frame to frame. gap = chance of the pencil lifting. */
const line=(d,col,w=6,{gap=.5,a=.9,taper=1}={})=>{const R=rng(hash(d));for(const {L,p:p0} of pts(d)){const p=p0.map(q=>P(q[0],q[1])),k0=Math.max(.6,sc());const f1=R()*9,f2=R()*9,n=p.length;const lifts=[];if(L>150)for(let i=0;i<L/170;i++)if(R()<gap){const s=R()*n;lifts.push([s,s+3+R()*7])}
 for(let i=0;i<n;i++){if(lifts.some(([x,y])=>i>x&&i<y))continue;const t=i/n,ln=i*1.1;const e=taper?Math.min(1,.35+Math.min(ln,L-ln)/16):1;const pr=(.8+.2*Math.sin(ln/37+f1)+.12*Math.sin(ln/13+f2))*e,r=w/2*pr*k0;const wx=Math.sin(ln/23+f2)*.7,wy=Math.cos(ln/29+f1)*.7;
  c.fillStyle=col;c.globalAlpha=a*.5;c.beginPath();c.arc(p[i][0]+wx,p[i][1]+wy,r*.78,0,7);c.fill();
  for(let k=0;k<5;k++){const an=R()*6.283,rr=r*Math.sqrt(R())*1.12;c.globalAlpha=a*(.35+R()*.5);c.beginPath();c.arc(p[i][0]+wx+Math.cos(an)*rr,p[i][1]+wy+Math.sin(an)*rr,.45+R()*.75,0,7);c.fill()}}}c.globalAlpha=1};
const poly=(d)=>{const g=new Path2D();for(const {p} of pts(d)){p.forEach((q,i)=>{const[a,b]=P(q[0],q[1]);i?g.lineTo(a,b):g.moveTo(a,b)});g.closePath()}return g};
const clip=(d,f)=>{c.save();c.clip(poly(d));f();c.restore()};
const soft=(x,y,rx,ry,col,a=.6,b=9,rot=0)=>{c.save();c.filter=`blur(${b*BLUR}px)`;c.globalAlpha=a;c.fillStyle=col;c.beginPath();{const[a,b]=P(x,y),[a1,b1]=P(x+rx,y),[a2,b2]=P(x,y+ry);c.ellipse(a,b,Math.hypot(a1-a,b1-b),Math.hypot(a2-a,b2-b),rot+Math.atan2(M[1],M[0]),0,7)};c.fill();c.restore()};
/** Side-of-the-crayon shading. */
const hatch=(x,y,w,h,col,a=.3,ang=-.9,st=7)=>{{const m0=M;mul(Math.cos(ang),Math.sin(ang),-Math.sin(ang),Math.cos(ang),x,y);for(let i=-h/2;i<h/2;i+=st*(.7+R()*.6)){const l=w*Math.sqrt(Math.max(0,1-(2*i/h)**2))*(.8+R()*.25);for(let q=-l/2;q<l/2;q+=1.4){if(R()<.3)continue;c.globalAlpha=a*(.35+R()*.65);c.fillStyle=col;const[hx,hy]=P(q,i+Math.sin(q/15+i)*1.2+(R()-.5)*2.6);c.beginPath();c.arc(hx,hy,.6+R()*1,0,7);c.fill()}}M=m0;c.globalAlpha=1}};
/** Paint, then paper grain, then whatever goes on it, then the line. */
const shape=(d,fill,ink,w=6,on,o={})=>{c.save();c.translate(1.5,1);c.fillStyle=fill;c.fill(poly(d));c.restore();clip(d,()=>{const b=pts(d)[0].p.map(q=>P(q[0],q[1])),xs=b.map(q=>q[0]),ys=b.map(q=>q[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);const u=pts(d)[0].p,ux=u.map(q=>q[0]),uy=u.map(q=>q[1]),R=rng(hash(d)+1),n=(Math.max(...ux)-Math.min(...ux))*(Math.max(...uy)-Math.min(...uy))/26;for(let i=0;i<n;i++){c.globalAlpha=.05+R()*.1;c.fillStyle=R()<.5?"#fff":ink;c.beginPath();c.arc(x0+R()*(x1-x0),y0+R()*(y1-y0),.5+R()*.9,0,7);c.fill()}c.globalAlpha=1;on&&on()});if(ink&&w)line(d,ink,w,o)};
const E=(x,y,rx,ry=rx)=>`M${x-rx},${y} C${x-rx},${y-ry*1.33} ${x+rx},${y-ry*1.33} ${x+rx},${y} C${x+rx},${y+ry*1.33} ${x-rx},${y+ry*1.33} ${x-rx},${y}Z`;
const blob=(x,y,rx,ry,col)=>{c.fillStyle=col;c.fill(poly(E(x,y,rx,ry)));line(E(x,y,rx*.8,ry*.8),col,rx*.45,{gap:0,taper:0})};
const hl=(x,y,r,a=1)=>{const[X,Y]=P(x,y);c.fillStyle="#fff";c.globalAlpha=a;c.beginPath();c.arc(X,Y,r*sc(),0,7);c.fill();c.globalAlpha=1};
/** Eyes for a mood. Returns false when the character should draw its own. */
const moodEyes=(x,y,g,r,col)=>{if(!MOOD)return false;const w=Math.max(9,r*1.35);for(const s of[-1,1]){const X=x+g*s,kind=MOOD==="wink"?(s<0?"open":"happy"):MOOD;
 if(kind==="happy")line(`M${X-w},${y+3} Q${X},${y-w*1.25} ${X+w},${y+3}`,col,5,{gap:0});
 if(kind==="closed")line(`M${X-w},${y-1} Q${X},${y+w*.95} ${X+w},${y-1}`,col,5,{gap:0});
 if(kind==="tight")line(`M${X+s*w},${y-w*.75} L${X-s*w*.7},${y} L${X+s*w},${y+w*.75}`,col,5,{gap:0});
 if(kind==="half"){blob(X+LOOK,y+r*.35,r,r*.62,col);line(`M${X-w},${y-r*.25} Q${X},${y-r*.7} ${X+w},${y-r*.25}`,col,4.4,{gap:0});hl(X+LOOK-r*.3,y+r*.2,r*.22)}
 if(kind==="open"||kind==="wide"||kind==="keen"){const q=kind==="wide"?r*1.25:r;blob(X+LOOK,y,q,q*1.15,col);hl(X+LOOK-q*.3,y-q*.42,q*.32);if(kind==="keen")line(`M${X+s*w},${y-r*2.3} L${X-s*w*.8},${y-r*1.45}`,col,4,{gap:0})}
 if(kind==="sad"){blob(X+LOOK,y,r,r*1.15,col);hl(X+LOOK-r*.3,y-r*.42,r*.32);line(`M${X+s*r*1.7},${y-r*1.7} L${X-s*r*.5},${y-r*2.5}`,col,3.6,{gap:0})}}
 if(GLASS)later(()=>{const q=Math.min(g*.82,34);for(const s of[-1,1]){c.globalAlpha=.25;c.fillStyle="#fff";c.fill(poly(E(x+g*s,y,q,q)));c.globalAlpha=1;line(E(x+g*s,y,q,q),(col==="#fff6fb"?"#f0c25a":"#5a4a63"),4.6,{gap:0,taper:0})}line(`M${x-g+q},${y-2} Q${x},${y-8} ${x+g-q},${y-2}`,(col==="#fff6fb"?"#f0c25a":"#5a4a63"),4.2,{gap:0})});
 if(MAG)later(()=>{const q=Math.max(27,r*2.5),X=x+g+MAG[0],Y=y+MAG[1];line(`M${X+q*.7},${Y+q*.7} L${X+q*1.75},${Y+q*1.8}`,"#8a5a34",12,{gap:0});c.fillStyle="#e3f2f8";c.fill(poly(E(X,Y,q,q)));blob(X+LOOK,Y,r*1.75,r*2,"#33262b");hl(X+LOOK-r*.6,Y-r*.8,r*.6);line(E(X,Y,q,q),"#9a6a24",9,{gap:0,taper:0});line(E(X,Y,q,q),"#f0c25a",4.6,{gap:0,taper:0})});
 return true};
/** Mouth for a mood. Returns false when the character should draw its own. */
const mo=(x,y,col,k=1)=>{SPOT=P(x,y);if(!MOUTH)return false;const o={gap:0},sz={open:[13,12],big:[19,17],o:[8,10],yawn:[17,21]}[MOUTH];at(x,y,0,()=>{
 if(sz)shape(E(0,2,sz[0],sz[1]),"#a8434b",col,4/k,()=>soft(0,2+sz[1]*.7,sz[0]*.7,sz[1]*.5,"#f59a98",.95,2),o);
 if(MOUTH==="wob")line("M-17,2 q6,-8 12,0 q5,7 11,0 q5,-8 12,0",col,4/k,o);if(MOUTH==="flat")line("M-10,0 h20",col,4.4/k,o);if(MOUTH==="sad")line("M-13,5 Q0,-9 13,5",col,4.4/k,o);if(MOUTH==="smirk")line("M-13,1 Q3,10 15,-5",col,4.4/k,o)},k);return true};
const band=(d,l)=>{if(BAND)clip(d,()=>{line(l,"#7c2f3a",25,{gap:0,taper:0,a:1});line(l,"#ee6f63",17,{gap:0,taper:0,a:1})})};
const dots=(x,y,g,r,col)=>{if(moodEyes(x,y,g,r,col))return;for(const s of[-1,1]){blob(x+g*s,y,r,r*1.15,col);hl(x+g*s-r*.3,y-r*.42,r*.3,.95)}};
const cheeks=(x,y,g,r,col,a=.55)=>{for(const s of[-1,1])soft(x+g*s,y,r,r*.62,col,a,6)};
const at=(x,y,r,f,k=1)=>{const m0=M,q=r*Math.PI/180;mul(Math.cos(q)*k,Math.sin(q)*k,-Math.sin(q)*k,Math.cos(q)*k,x,y);f();M=m0};
const furr=(d,col,w,len=9,step=17,out=1)=>{for(const {p} of pts(d))for(let i=6;i<p.length-6;i+=step*(.6+R()*.8)|0){const a=p[i],b=p[i+4]||a,dx=b[0]-a[0],dy=b[1]-a[1],m=Math.hypot(dx,dy)||1;const nx=dy/m*out,ny=-dx/m*out,l=len*(.6+R()*.7);line(`M${a[0]-dx/m*3},${a[1]-dy/m*3} Q${a[0]+nx*l*.6},${a[1]+ny*l*.6} ${a[0]+nx*l+dx/m*l*.8},${a[1]+ny*l+dy/m*l*.8}`,col,w,{gap:0})}};

const tear=(x,y,k=1)=>at(x,y,0,()=>shape("M0,-14 C-4,-4 -10,2 -9,9 C-7,18 8,18 9,9 C10,2 4,-4 0,-14Z","#cfeaf7","#6fa9cb",3.2),k);
