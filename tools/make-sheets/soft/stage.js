// Puts one pose of one avatar on the canvas: bends the body, adds props and little marks around it.
let XT={}; // how its own small parts are held: ears, trunk, leaf, tongue (scenes.mjs)
// The middle of each face, which slides a little when it looks aside.
const FACE={bada:[200,200],puddle:[200,284],quilt:[200,205],pippin:[200,272],berry:[200,280],blub:[200,270],nimbus:[200,280],socks:[200,196],genda:[202,195],pocket:[200,225]};
const SET={bada:[200,106,1.0,.86,46,30,.92],puddle:[200,214,1.12,.84,40,30,1],quilt:[200,112,1.05,.86,44,26,.95],pippin:[200,172,1.06,.9,30,28,.88],berry:[200,148,1.06,.88,36,26,.95],blub:[200,176,1.12,.84,44,28,1],nimbus:[200,160,1.08,.88,44,30,1],socks:[200,98,1.03,.9,26,28,.92],genda:[202,92,1,1,0,30,.95],pocket:[200,138,1.2,.84,46,28,1]};
// Where sleepy marks go, and where the half eggshell sits: x, y, tilt.
const MARK={bada:[346,66],puddle:[338,190],quilt:[330,104],pippin:[346,150],berry:[318,146],blub:[302,176],nimbus:[326,146],socks:[326,80],genda:[326,96],pocket:[318,140]};
const CROWN={bada:[200,106,0],puddle:[200,222,0],quilt:[200,112,0],pippin:[200,178,0],berry:[200,156,0],blub:[200,182,0],nimbus:[200,168,0],socks:[200,106,0],genda:[202,94,0],pocket:[200,140,0]};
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
 bit:(k,col)=>shape("M-7,-5 L6,-7 L8,5 L-6,7Z",col,mixTo(col,"#000000",.4),2.4,null,P0),
 tick:()=>{line("M0,-9 V9","#fffaf0",9,P1);line("M0,-9 V9","#a08a80",4.8,P1)},
};
const mug=(x,y,r=0,steam=true)=>at(x,y,r,()=>{line("M20,-14 C40,-18 40,12 18,10","#8b6a55",8,P0);shape("M-23,-22 H23 C24,2 20,22 14,24 H-14 C-20,22 -24,2 -23,-22Z","#fff3dc","#8b6a55",5,()=>soft(10,8,12,16,"#ecd3ac",.7,5),P0);line("M-18,-16 H18","#b57a4c",5,P0);if(steam)line("M-6,-34 q7,-8 0,-16 M8,-36 q7,-8 0,-16","#b9aeb8",4,P0)});
const ball=(x,y,r)=>at(x,y,r,()=>shape(E(0,0,27,27),"#a9d3e8","#55809a",5,()=>{line("M-28,-6 Q0,-20 28,-6","#fff7e6",9,P0);line("M-26,14 Q0,2 26,14","#f3a9a4",7,P0)},P0));
const SHELL="M-46,14 C-46,-26 -22,-44 0,-44 C22,-44 46,-26 46,14 L30,2 L16,16 L2,3 L-14,16 L-28,3Z";
const egg=(x,y,r,k)=>at(x,y,r,()=>shape(SHELL,"#fff6e0","#a58b6b",5,()=>{for(const[a,b,q]of[[-20,-18,"#f6bcb2"],[8,-28,"#b9d8c8"],[24,-8,"#f3d489"],[-4,-10,"#c9c0e6"]])soft(a,b,6,5,q,1,1.5)},P0),k);

// How props.mjs draws here: closed shapes in the avatar's own dark line.
const INKS={bada:"#7a6a72",puddle:"#b8544c",quilt:"#4f7468",pippin:"#8a5a2a",berry:"#8e3340",blub:"#6d7a92",nimbus:"#5b5070",socks:"#8a5434",genda:"#5f6d92",pocket:"#9a5b33"};
const pen={ink:"#555555",s:(d,f,w=5)=>w<.1?shape(d,f,null,0):shape(d,f,pen.ink,w),l:(d,col,w=5)=>stroke(d,col,w),at:(x,y,r,k,f)=>at(x,y,r,f,k),flat:(d,col,a)=>{c.save();c.globalAlpha=a;c.fillStyle=col;c.fill(poly(d));c.restore()}};
const PROPS=makeProps(pen);
// Those drawn the same way whatever happens; the others have drawings of their own for a break and for being held.
const STEADY=new Set(["puddle","pippin","berry","blub","nimbus","socks"]);

/** Draws a pose. The canvas is one frame, 192 x 208, already scaled. */
function stage(ctx,id,p,seed){
 c=ctx;R=rng(seed);M=[1,0,0,1,0,0];BEND=null;LATER=[];
 MOOD=p.mood??null;MOUTH=p.mouth??null;LOOK=p.look??0;V=p.v==="own"||p.broke?null:p.v??"x";GLASS=p.glass??0;MAG=p.mag??null;BAND=p.band??0;SWAY=p.sway??0;PEEK=p.peek??0;STEP=p.step??0;
 XT=p.xt??{};pen.ink=mixTo(INKS[id],"#17101a",.68);const go=CAST.find(x=>x[0]===id)[4],[cx,top,k,nar,bump,sig,ps]=SET[id],b=p.broke?1:0;
 c.save();c.translate(96,199);c.scale(.46,.46);c.translate(-200,-386);
 PROPS.put(p.behind);
 const settle=()=>{for(const[m,f]of LATER){M=m;f()}LATER=[]};
 c.save();
 if(p.pull){// lifted by the pointer: the body hangs from one point and stretches
  const u=p.pull,tips={bada:[200,86],puddle:[200,214],quilt:[200,76],pippin:[200,82],berry:[200,112],blub:[200,170],nimbus:[200,156],socks:[200,96],genda:[204,4],pocket:[200,34]}[id];
  c.translate(...tips);c.rotate((p.rot??0)*Math.PI/180);c.translate(-tips[0],-tips[1]);
  mul(ps,0,0,ps,200*(1-ps),386*(1-ps));
  const lift=id==="quilt"?30:22;
  BEND=(x,y)=>{const c0=200+(cx-200)*ps,t0=386-(386-top)*ps,T=Math.max(0,Math.min(1.1,(386-y)/(386-t0)));const w=nar*(1+(nar<1?.1*Math.cos(T*6.283):0))*(2-u);return[c0+(x-c0)*w+(200-c0)*.7,386-lift-(386-y)*k*u-bump*u*Math.exp(-(((x-c0)/sig)**2))*T**3]};
  go(0);if(STEADY.has(id))EXTRA[id]();settle();
 }else{
  const h=p.h??1,wide=1+(1-h)*(h<1?.42:.5),lean=p.lean??0,press=p.press??0,size=(p.k??1)*({bada:.96,blub:.94,genda:.95}[id]??1);
  const dx=(p.dx??0)-(p.prop?.[0]==="ball"?14:0);
  const tip=Math.abs(Math.sin((p.rot??0)*Math.PI/180))*({puddle:120,quilt:100,blub:110}[id]??60)*size; // a tilted body stays above the ground
  c.translate(200+dx,386-(p.up??0)-tip);c.scale(size,size);
  c.rotate((p.rot??0)*Math.PI/180);c.translate(-200,-386);
  const[fx,fy]=FACE[id],[tx,ty]=p.turn??[0,0];BEND=(x,y)=>{const e=Math.exp(-(((x-fx)/80)**2+((y-fy)/62)**2)),m=[x+tx*e,y+ty*e];x=m[0];y=m[1];const T=(386-y)/(386-top);return[200+(x-200)*wide+lean*Math.max(0,T)**1.4,386-(386-y)*h+press*Math.exp(-(((x-cx)/78)**2))*Math.max(0,Math.min(1.2,T))**2]};
  if(p.shell!==undefined)later(()=>{M=[1,0,0,1,0,0];const[x,y,r]=CROWN[id];egg(x,y,r+p.shell,.92)});
  SPOT=[FACE[id][0],FACE[id][1]+40];go(b);if(!b||STEADY.has(id))EXTRA[id]();PROPS.put(p.on);settle();
  if(p.sip){const[x,y]=SPOT;BEND=null;M=[1,0,0,1,0,0];mug(x,y+14,-14,false)}
 }
 c.restore();BEND=null;M=[1,0,0,1,0,0];
 if(p.prop){const[kind,x,y,r=0]=p.prop;(kind==="ball"?ball:mug)(x,y,r)}
 if(p.shells){egg(40,372,-24,.62);egg(362,374,30,.56);egg(92,382,168,.4)}
 PROPS.put(p.front);
 for(const[kind,x,y,q=1,extra]of p.fx??[]){let X=x,Y=y;if(x==="mark"){X=MARK[id][0]+y[0];Y=MARK[id][1]+y[1]}else if(x==="face"){[X,Y]=SPOT;X+=y[0];Y+=y[1]}else if(x==="desk"){const k=p.front.find(([kind])=>kind==="desk")[4];X=200+y[0]*(108*k+18);Y=390-y[1]*k}
  at(Math.max(18,Math.min(382,X)),Math.max(-18,Y),kind==="tick"?extra??0:0,()=>FX[kind](q,extra),q)}
 c.restore();
}
