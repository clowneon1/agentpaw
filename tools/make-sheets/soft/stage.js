// Puts one pose of one avatar on the canvas: bends the body, adds props and little marks around it.
const SET={bada:[200,106,1.0,.86,46,30,1,.92],puddle:[190,252,1.2,.72,0,30,-1,1],quilt:[200,112,1.05,.86,44,26,1,.95],pippin:[186,168,1,1,0,30,1,.86],berry:[214,168,1.12,.88,34,24,-1,1],blub:[150,176,1.2,.78,52,28,-1,1],nimbus:[206,136,1.12,.84,60,34,-1,1],socks:[200,104,1,1,0,30,1,.95],genda:[202,92,1,1,0,30,1,.95],pocket:[200,138,1.2,.84,46,28,1,1]};
// Where sleepy marks and hearts go, and where the half eggshell sits: x, y, tilt.
const MARK={bada:[346,66],puddle:[262,226],quilt:[330,104],pippin:[322,226],berry:[312,164],blub:[256,164],nimbus:[52,190],socks:[322,104],genda:[326,96],pocket:[318,140]};
const CROWN={bada:[200,106,0],puddle:[116,268,-16],quilt:[200,112,0],pippin:[186,170,0],berry:[196,166,-6],blub:[142,180,-8],nimbus:[200,146,0],socks:[204,106,5],genda:[202,94,0],pocket:[200,140,0]};
const P0={gap:0},P1={gap:0,taper:0};
const FX={
 spark:(k,col="#ffd873")=>shape("M0,-16 C2,-5 5,-2 15,0 C5,2 2,5 0,16 C-2,5 -5,2 -15,0 C-5,-2 -2,-5 0,-16Z",col,"#b98a3c",2.8,null,P0),
 heart:()=>shape("M0,12 C-20,-2 -12,-18 0,-8 C12,-18 20,-2 0,12Z","#f58d98","#b84e63",3,null,P0),
 z:()=>{line("M-9,-10 h18 l-18,20 h18","#fffaf0",10,P0);line("M-9,-10 h18 l-18,20 h18","#75698f",4.6,P0)},
 ask:()=>{const d="M-9,-10 C-8,-24 14,-22 11,-6 C9,2 0,2 0,12 M0,24 l0,1";line(d,"#fffaf0",11,P0);line(d,"#75698f",5.6,P0)},
 bang:()=>{const d="M0,-20 L0,6 M0,20 l0,1";line(d,"#fffaf0",14,P1);line(d,"#e8705f",8.5,P1)},
 dot:()=>shape(E(0,0,6,6),"#fffaf0","#75698f",3.4,null,P0),
 sweat:()=>shape("M0,-14 C-4,-4 -10,2 -9,9 C-7,18 8,18 9,9 C10,2 4,-4 0,-14Z","#cfeaf7","#6fa9cb",3.4,null,P0),
 puff:()=>shape("M-16,6 C-24,-6 -10,-14 -4,-8 C2,-18 18,-12 14,-2 C22,6 10,14 2,10 C-4,14 -14,12 -16,6Z","#fffdf8","#a99a92",3.2,null,P0),
 drop:()=>shape(E(0,0,5,6),"#cfeaf7","#6fa9cb",2.8,null,P0),
 bit:(k,col)=>shape("M-7,-5 L6,-7 L8,5 L-6,7Z",col,mixInk(col),2.4,null,P0),
 tick:()=>{line("M0,-9 V9","#fffaf0",9,P1);line("M0,-9 V9","#a08a80",4.8,P1)},
};
const mixInk=(h)=>"#"+[1,3,5].map(i=>Math.round(parseInt(h.slice(i,i+2),16)*.6).toString(16).padStart(2,"0")).join("");
const laptop=(s,state)=>{const m0=M;mul(s*1.4,0,0,1.4,s>0?-156:556,-154);shape("M300,376 H372 C378,376 378,386 372,386 H300 C294,386 294,376 300,376Z","#c9ced8","#5d6473",4.6,null,P0);
 if(state==="shut")shape("M300,368 H372 C378,368 378,377 372,377 H300 C294,377 294,368 300,368Z","#dfe3ea","#5d6473",4.6,null,P0);else if(state==="half")shape("M366,378 L322,334 C318,328 326,322 331,327 L376,373Z","#dfe3ea","#5d6473",4.6,null,P0);else shape("M364,378 L382,312 C384,306 392,308 391,314 L374,380Z","#dfe3ea","#5d6473",4.6,null,P0);M=m0};
const mug=(x,y,r=0,steam=true)=>at(x,y,r,()=>{line("M20,-14 C40,-18 40,12 18,10","#8b6a55",8,P0);shape("M-23,-22 H23 C24,2 20,22 14,24 H-14 C-20,22 -24,2 -23,-22Z","#fff3dc","#8b6a55",5,()=>soft(10,8,12,16,"#ecd3ac",.7,5),P0);line("M-18,-16 H18","#b57a4c",5,P0);if(steam)line("M-6,-34 q7,-8 0,-16 M8,-36 q7,-8 0,-16","#b9aeb8",4,P0)});
const ball=(x,y,r)=>at(x,y,r,()=>shape(E(0,0,27,27),"#a9d3e8","#55809a",5,()=>{line("M-28,-6 Q0,-20 28,-6","#fff7e6",9,P0);line("M-26,14 Q0,2 26,14","#f3a9a4",7,P0)},P0));
const SHELL="M-46,14 C-46,-26 -22,-44 0,-44 C22,-44 46,-26 46,14 L30,2 L16,16 L2,3 L-14,16 L-28,3Z";
const egg=(x,y,r,k)=>at(x,y,r,()=>shape(SHELL,"#fff6e0","#a58b6b",5,()=>{for(const[a,b,q]of[[-20,-18,"#f6bcb2"],[8,-28,"#b9d8c8"],[24,-8,"#f3d489"],[-4,-10,"#c9c0e6"]])soft(a,b,6,5,q,1,1.5)},P0),k);

/** Draws a pose. The canvas is one frame, 192 x 208, already scaled. */
function stage(ctx,id,p,seed){
 c=ctx;R=rng(seed);M=[1,0,0,1,0,0];BEND=null;LATER=[];
 MOOD=p.mood??null;MOUTH=p.mouth??null;LOOK=p.look??0;V=p.v==="own"||p.broke?null:p.v??"x";GLASS=p.glass??0;MAG=p.mag??null;BAND=p.band??0;SWAY=p.sway??0;RAIN=p.rain??0;ROLL=p.roll===undefined?0:1;PEEK=p.peek??0;STEP=p.step??0;
 const go=CAST.find(x=>x[0]===id)[4],[cx,top,k,nar,bump,sig,side,ps]=SET[id],b=p.broke?1:0;
 c.save();c.translate(96,199);c.scale(.46,.46);c.translate(-200,-386);
 const settle=()=>{for(const[m,f]of LATER){M=m;f()}LATER=[]};
 c.save();
 if(p.pull){// lifted by the pointer: the body hangs from one point and stretches
  const u=p.pull,tips={bada:[200,86],puddle:[176,130],quilt:[200,76],pippin:[250,70],berry:[214,112],blub:[150,70],nimbus:[206,66],socks:[348,96],genda:[204,4],pocket:[200,34]}[id];
  c.translate(...tips);c.rotate((p.rot??0)*Math.PI/180);c.translate(-tips[0],-tips[1]);
  mul(ps,0,0,ps,200*(1-ps),386*(1-ps));if(id==="pippin")mul(Math.cos(.16),Math.sin(.16),-Math.sin(.16),Math.cos(.16),44,-46);
  const lift=id==="quilt"?30:id==="pippin"?46:22;
  BEND=(x,y)=>{const c0=200+(cx-200)*ps,t0=386-(386-top)*ps,T=Math.max(0,Math.min(1.1,(386-y)/(386-t0)));const w=nar*(1+(nar<1?.1*Math.cos(T*6.283):0))*(2-u);return[c0+(x-c0)*w+(200-c0)*.7,386-lift-(386-y)*k*u-bump*u*Math.exp(-(((x-c0)/sig)**2))*T**3]};
  go(0);settle();
 }else{
  const h=p.h??1,wide=1+(1-h)*(h<1?.42:.5),lean=p.lean??0,press=p.press??0,size=(p.k??1)*({blub:.94,genda:.95}[id]??1)*(p.laptop?.8:p.prop?.84:1);
  const dx=(p.dx??0)+(p.laptop?-side*52:p.prop?-side*34:0);
  const tip=Math.abs(Math.sin((p.rot??0)*Math.PI/180))*({puddle:120,quilt:100,blub:110}[id]??60)*size; // a tilted body stays above the ground
  c.translate(200+dx,386-(p.up??0)-tip);c.scale((p.flip??1)*size,size);
  if(p.roll!==undefined){c.translate(0,-120);c.rotate(p.roll);c.translate(0,120)}
  c.rotate((p.rot??0)*Math.PI/180);c.translate(-200,-386);
  BEND=(x,y)=>{const T=(386-y)/(386-top);return[200+(x-200)*wide+lean*Math.max(0,T)**1.4,386-(386-y)*h+press*Math.exp(-(((x-cx)/78)**2))*Math.max(0,Math.min(1.2,T))**2]};
  if(p.shell!==undefined)later(()=>{M=[1,0,0,1,0,0];const[x,y,r]=CROWN[id];egg(x,y,r+p.shell,.92)});
  go(b);settle();
  if(p.sip){const[x,y]=SPOT;BEND=null;M=[1,0,0,1,0,0];mug(x,y+14,-14,false)}
 }
 c.restore();BEND=null;M=[1,0,0,1,0,0];
 if(p.laptop)laptop(side,p.laptop);
 if(p.prop){const[kind,x,y,r=0]=p.prop;(kind==="ball"?ball:mug)(200+side*x,y,r)}
 if(p.shells){egg(40,372,-24,.62);egg(362,374,30,.56);egg(92,382,168,.4)}
 for(const[kind,x,y,q=1,extra]of p.fx??[]){let X=x,Y=y;if(x==="mark"){X=MARK[id][0]+y[0]*(id==="nimbus"?-1:1);Y=MARK[id][1]+y[1]}else if(x==="face"){[X,Y]=SPOT;X+=y[0]*side;Y+=y[1]}else if(x==="desk"){X=200+side*y[0];Y=y[1]}
  at(Math.max(18,Math.min(382,X)),Math.max(-18,Y),kind==="tick"?extra??0:0,()=>FX[kind](q,extra),q)}
 c.restore();
}
