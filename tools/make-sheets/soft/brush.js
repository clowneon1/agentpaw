// The hand the gallery's second ten are drawn with, on a 2D canvas: one bold dark closed line, flat colour,
// crisp patches and small inked details, like Mochi. Runs in the browser page that soft.mjs opens.
let c,R,M=[1,0,0,1,0,0],BEND=null,MOOD=null,MOUTH=null,LOOK=0,V=null,GLASS=0,MAG=null,BAND=0,SWAY=0,PEEK=0,STEP=0,SPOT=[200,250],LATER=[];const later=(f)=>LATER.push([M,f]);const P=(x,y)=>{const a=M[0]*x+M[2]*y+M[4],b=M[1]*x+M[3]*y+M[5];return BEND?BEND(a,b):[a,b]};const mul=(a,b,d,e,x,y)=>{M=[M[0]*a+M[2]*b,M[1]*a+M[3]*b,M[0]*d+M[2]*e,M[1]*d+M[3]*e,M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]]};const sc=()=>Math.sqrt(Math.abs(M[0]*M[3]-M[1]*M[2])); const rng=(s)=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const NS="http://www.w3.org/2000/svg", cache={};
const pts=(d)=>{if(cache[d])return cache[d];return cache[d]=d.split(/(?=M)/).filter(x=>x.trim()).map(s=>{const p=document.createElementNS(NS,"path");p.setAttribute("d",s);const L=p.getTotalLength(),n=Math.max(2,Math.round(L/1.1));return {L,p:Array.from({length:n+1},(_,i)=>{const q=p.getPointAtLength(L*i/n);return[q.x,q.y]})}})};
const hash=(s)=>{let h=7;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h};
const poly=(d)=>{const g=new Path2D();for(const {p} of pts(d)){p.forEach((q,i)=>{const[a,b]=P(q[0],q[1]);i?g.lineTo(a,b):g.moveTo(a,b)});g.closePath()}return g};
const clip=(d,f)=>{c.save();c.clip(poly(d));f();c.restore()};
const E=(x,y,rx,ry=rx)=>`M${x-rx},${y} C${x-rx},${y-ry*1.33} ${x+rx},${y-ry*1.33} ${x+rx},${y} C${x+rx},${y+ry*1.33} ${x-rx},${y+ry*1.33} ${x-rx},${y}Z`;
const blob=(x,y,rx,ry,col)=>{c.fillStyle=col;c.fill(poly(E(x,y,rx,ry)));line(E(x,y,rx*.8,ry*.8),col,rx*.45,{gap:0,taper:0})};
const hl=(x,y,r,a=1)=>{const[X,Y]=P(x,y);c.fillStyle="#fff";c.globalAlpha=a;c.beginPath();c.arc(X,Y,r*sc(),0,7);c.fill();c.globalAlpha=1};
const opath=(d)=>{const g=new Path2D();for(const{p}of pts(d))p.forEach((q,i)=>{const[a,b]=P(q[0],q[1]);i?g.lineTo(a,b):g.moveTo(a,b)});return g};
/** Colour h, moved towards t by k. */
const mixTo=(h,t,k)=>"#"+[1,3,5].map(i=>Math.round(parseInt(h.slice(i,i+2),16)*(1-k)+parseInt(t.slice(i,i+2),16)*k).toString(16).padStart(2,"0")).join("");
/** The outline colours: these are drawn darker and a little thicker. */
const KS=new Set(["#7a6a72","#b8544c","#7d4a35","#4f7468","#b9772a","#8e3340","#6d7a92","#75698f","#8a5434","#5f6d92","#9a5b33","#4e7a45","#5f8a4e","#46699a","#4a4060","#8a5a2a","#5b5070","#7d3230"]);
const dk=(col)=>KS.has(col)?mixTo(col,"#17101a",.68):col;
const stroke=(d,col,w,a=1)=>{c.save();c.lineCap="round";c.lineJoin="round";c.strokeStyle=col;c.globalAlpha=a;c.lineWidth=w*Math.max(.6,sc());c.stroke(opath(d));c.restore()};
const line=(d,col,w=6)=>stroke(d,dk(col),KS.has(col)?w*1.12:w);
const soft=(x,y,rx,ry,col,a=.6,b=9,rot=0)=>{c.save();c.globalAlpha=Math.min(1,a*(b>=9?.62:1.15));c.fillStyle=col;const[X0,Y0]=P(x,y),[a1,b1]=P(x+rx,y),[a2,b2]=P(x,y+ry);c.beginPath();c.ellipse(X0,Y0,Math.hypot(a1-X0,b1-Y0),Math.hypot(a2-X0,b2-Y0),rot+Math.atan2(M[1],M[0]),0,7);c.fill();c.restore()};
const shape=(d,fill,ink,w=6,on)=>{c.fillStyle=fill;c.fill(poly(d));if(on)clip(d,on);if(ink&&w)stroke(d,mixTo(ink,"#17101a",KS.has(ink)?.68:.45),w*(w>=5.5?1.3:1.12))};
const cheeks=(x,y,g,r,col,a)=>{for(const s of[-1,1])soft(x+g*s,y,r*1.05,r*.62,col,.72,2)};
const furr=(d,col,w,len=9,step=17,out=1)=>{for(const{p}of pts(d))for(let i=10;i<p.length-10;i+=Math.round(step*1.25)){const u=p[i],v=p[i+4],dx=v[0]-u[0],dy=v[1]-u[1],m=Math.hypot(dx,dy)||1,nx=dy/m*out,ny=-dx/m*out,l=len*1.15;line(`M${u[0]},${u[1]} L${u[0]+nx*l+dx/m*l*.6},${u[1]+ny*l+dy/m*l*.6}`,col,w+1.6)}};
/** Eyes for a mood. Returns false when the character should draw its own. */
const moodEyes=(x,y,g,r,col)=>{if(!MOOD)return false;if(r<10)r*=1.34;if(col!=="#fff6fb")col=mixTo(col,"#17101a",.5);const w=Math.max(9,r*1.35);for(const s of[-1,1]){const X=x+g*s,kind=MOOD==="wink"?(s<0?"open":"happy"):MOOD==="lift"?"open":MOOD;if(MOOD==="lift")later(()=>line(`M${X-r*1.1},${y-Math.min(g*.82,34)-8} Q${X},${y-Math.min(g*.82,34)-17} ${X+r*1.1},${y-Math.min(g*.82,34)-8}`,col,5,{gap:0}));if(MOOD==="peer"&&s>0)line(`M${X-r*1.1},${y-r*2} Q${X},${y-r*2.9} ${X+r*1.2},${y-r*1.9}`,col,5,{gap:0});
 if(kind==="happy")line(`M${X-w},${y+3} Q${X},${y-w*1.25} ${X+w},${y+3}`,col,5,{gap:0});
 if(kind==="closed")line(`M${X-w},${y-1} Q${X},${y+w*.95} ${X+w},${y-1}`,col,5,{gap:0});
 if(kind==="tight")line(`M${X+s*w},${y-w*.75} L${X-s*w*.7},${y} L${X+s*w},${y+w*.75}`,col,5,{gap:0});
 if(kind==="half"){blob(X+LOOK,y+r*.35,r,r*.62,col);line(`M${X-w},${y-r*.25} Q${X},${y-r*.7} ${X+w},${y-r*.25}`,col,4.4,{gap:0});hl(X+LOOK-r*.3,y+r*.2,r*.22)}
 if(kind==="open"||kind==="wide"||kind==="keen"){const q=kind==="wide"?r*1.25:r;blob(X+LOOK,y,q,q*1.15,col);hl(X+LOOK-q*.3,y-q*.42,q*.32);if(kind==="keen")line(`M${X+s*w},${y-r*2.3} L${X-s*w*.8},${y-r*1.45}`,col,4,{gap:0})}
 if(kind==="sad"){blob(X+LOOK,y,r,r*1.15,col);hl(X+LOOK-r*.3,y-r*.42,r*.32);line(`M${X+s*r*1.7},${y-r*1.7} L${X-s*r*.5},${y-r*2.5}`,col,3.6,{gap:0})}}
 if(GLASS)later(()=>{const q=Math.min(g*.82,34);for(const s of[-1,1]){c.globalAlpha=.25;c.fillStyle="#fff";c.fill(poly(E(x+g*s,y,q,q)));c.globalAlpha=1;line(E(x+g*s,y,q,q),(col==="#fff6fb"?"#f0c25a":"#3a2c44"),6.6,{gap:0,taper:0})}line(`M${x-g+q},${y-2} Q${x},${y-8} ${x+g-q},${y-2}`,(col==="#fff6fb"?"#f0c25a":"#3a2c44"),6.2,{gap:0})});
 if(MAG)later(()=>{const q=Math.max(27,r*2.5),X=x+g+MAG[0],Y=y+MAG[1];line(`M${X+q*.7},${Y+q*.7} L${X+q*1.75},${Y+q*1.8}`,"#8a5a34",12,{gap:0});c.fillStyle="#e3f2f8";c.fill(poly(E(X,Y,q,q)));const w=Math.min(r*1.6,q*.6);blob(X+LOOK*.7,Y,w,w*1.12,"#33262b");hl(X+LOOK*.7-w*.35,Y-w*.45,w*.36);line(E(X,Y,q,q),"#9a6a24",9,{gap:0,taper:0});line(E(X,Y,q,q),"#f0c25a",4.6,{gap:0,taper:0})});
 return true};
/** Mouth for a mood. Returns false when the character should draw its own. */
const mo=(x,y,col,k=1)=>{SPOT=P(x,y);if(!MOUTH)return false;const o={gap:0},sz={open:[13,12],big:[19,17],o:[8,10],yawn:[17,21]}[MOUTH];at(x,y,0,()=>{
 if(sz)shape(E(0,2,sz[0],sz[1]),"#a8434b",col,4/k,()=>soft(0,2+sz[1]*.7,sz[0]*.7,sz[1]*.5,"#f59a98",.95,2),o);
 if(MOUTH==="wob")line("M-17,2 q6,-8 12,0 q5,7 11,0 q5,-8 12,0",col,4/k,o);if(MOUTH==="flat")line("M-10,0 h20",col,4.4/k,o);if(MOUTH==="sad")line("M-13,5 Q0,-9 13,5",col,4.4/k,o);if(MOUTH==="smirk")line("M-13,1 Q3,10 15,-5",col,4.4/k,o)},k);return true};
const band=(d,l)=>{if(BAND)clip(d,()=>{line(l,"#7c2f3a",25,{gap:0,taper:0,a:1});line(l,"#ee6f63",17,{gap:0,taper:0,a:1})})};
const dots=(x,y,g,r,col)=>{if(moodEyes(x,y,g,r,col))return;for(const s of[-1,1]){blob(x+g*s,y,r,r*1.15,col);hl(x+g*s-r*.3,y-r*.42,r*.3,.95)}};
const at=(x,y,r,f,k=1)=>{const m0=M,q=r*Math.PI/180;mul(Math.cos(q)*k,Math.sin(q)*k,-Math.sin(q)*k,Math.cos(q)*k,x,y);f();M=m0};

const tear=(x,y,k=1)=>at(x,y,0,()=>shape("M0,-14 C-4,-4 -10,2 -9,9 C-7,18 8,18 9,9 C10,2 4,-4 0,-14Z","#cfeaf7","#6fa9cb",3.2),k);
