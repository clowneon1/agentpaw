// The small things around the twenty gallery avatars, for either way of drawing (SVG in gallery.mjs,
// canvas in soft/). Everything seen from the front. pen: s(path, fill, w) shape, l(path, colour, w) line, at(x,y,r,k,f), flip(f), glow(x,y,r,c,a), ink.
export function makeProps(pen){
 const {s,l,at,glow}=pen,el=(x,y,a,b=a)=>`M${x-a},${y} C${x-a},${y-b*1.33} ${x+a},${y-b*1.33} ${x+a},${y} C${x+a},${y+b*1.33} ${x-a},${y+b*1.33} ${x-a},${y}Z`;
 const X={el};
 const Q="M-13,-14 C-13,-36 20,-36 17,-12 C15,2 1,2 1,17",B="M0,-32 V8";
 X.glyph=(ch,x,y,k,c)=>at(x,y,0,k,()=>{if(ch==="?"){l(Q,c,9);l("M1,30 v1",c,11)}if(ch==="!"){l(B,c,10);l("M0,26 v1",c,12)}if(ch==="v")l("M-22,2 L-6,20 L24,-20",c,10);if(ch==="x")l("M-18,-18 L18,18 M18,-18 L-18,18",c,10);if(ch==="...")l("M-20,4 h1 M0,4 h1 M20,4 h1",c,11)});
 X.pop=(ch,x,y,k,c)=>at(x,y,0,k,()=>{X.halo(()=>X.glyph(ch,0,0,1,"#fffdf8"),ch);X.glyph(ch,0,0,1,c)});
 X.halo=(f,ch)=>{if(ch==="?"){l(Q,"#fffdf8",18);l("M1,30 v1","#fffdf8",20)}if(ch==="!"){l(B,"#fffdf8",19);l("M0,26 v1","#fffdf8",21)}if(ch==="v")l("M-22,2 L-6,20 L24,-20","#fffdf8",19)};
 X.puff=(x,y,k,c="#f4f1ee")=>at(x,y,0,k,()=>s("M-22,10 C-36,-4 -18,-22 -6,-12 C2,-30 28,-20 22,-4 C36,4 20,22 4,14 C-4,22 -18,20 -22,10Z",c,5));
 X.bubble=(x,y,r,c="#d8f5fb")=>{s(el(x,y,r),c,4);l(`M${x-r*.4},${y-r*.35} q${r*.2},-${r*.25} ${r*.45},-${r*.2}`,"#ffffff",3.5)};
 X.drop=(x,y,k=1,c="#9fd4ee")=>at(x,y,0,k,()=>s("M0,-16 C-4,-5 -11,1 -10,9 C-8,20 8,20 10,9 C11,1 4,-5 0,-16Z",c,4));
 X.moon=(x,y,k)=>at(x,y,-18,k,()=>s("M14,-46 C-34,-44 -50,12 -14,38 C4,50 30,46 42,30 C12,34 -14,-2 14,-46Z","#ffe08a",5));
 X.spark=(x,y,k,c)=>at(x,y,0,k,()=>s("M0,-20 Q3,-4 19,0 Q3,4 0,20 Q-3,4 -19,0 Q-3,-4 0,-20Z",c,4));
 X.heart=(x,y,r,k,c="#f4808f")=>at(x,y,r,k,()=>s("M0,18 C-30,-2 -18,-26 0,-11 C18,-26 30,-2 0,18Z",c,4.5));
 X.zz=(x,y,k,c)=>{at(x,y,6,k,()=>l("M-11,-12 h22 l-22,24 h22",c,6.5));at(x+30,y-34,10,k*.7,()=>l("M-11,-12 h22 l-22,24 h22",c,7))};
 X.water=(x,y,w,c="#a5dff0")=>{s(el(x,y,w,w*.16),c,5);l(`M${x-w*.6},${y} q${w*.12},-6 ${w*.24},0 M${x+w*.2},${y+4} q${w*.12},-6 ${w*.24},0`,"#ffffff",4.5)};
 X.ball=(x,y,k=1)=>at(x,y,12,k,()=>{s(el(0,0,30,30),"#ff9d7a",.01);l("M-23,-6 Q0,-20 23,-6","#fff6e2",9);l("M-22,12 Q0,2 22,12","#7cc4de",7);l(el(0,0,30,30),pen.ink,5.6)});
 X.petal=(x,y,r,k,c)=>at(x,y,r,k,()=>s("M0,-14 C14,-8 12,10 0,14 C-12,10 -14,-8 0,-14Z",c,3.5));
 // ---- front-facing props: the owner sits behind them and looks at you
 /** The laptop, seen from behind its lid. open: how far the lid is up, 0 to 1. */
 X.desk=(y,c,mark,k=1,open=1)=>at(200,y,0,k,()=>{const h=77*open;s(open<.2?"M-90,-12 V-20 Q-90,-26 -80,-26 H80 Q90,-26 90,-20 V-12Z":`M-86,${-h-13} Q-86,${-h-23} -76,${-h-23} H76 Q86,${-h-23} 86,${-h-13} L92,-13 H-92Z`,c,6.5);if(open>.4)at(0,-55*(open+(1-open)*.3),0,open,mark);s("M-108,-14 H108 Q108,1 94,1 H-94 Q-108,1 -108,-14Z",c,6.5)});
 X.idea=(x,y,f,k=1,side=1)=>{s(el(x-44*side,y+50,6),"#fffdf8",4);s(el(x-30*side,y+34,9),"#fffdf8",4);at(x,y,0,k,()=>{s("M-34,14 C-50,0 -38,-22 -22,-20 C-16,-38 12,-40 20,-24 C40,-28 50,-4 36,8 C36,26 10,30 0,22 C-12,32 -32,28 -34,14Z","#fffdf8",5);f&&f()})};
 const m=X.mark={star:(c)=>()=>s("M0,-19 L6,-6 L20,-4 L10,6 L12,20 L0,13 L-12,20 L-10,6 L-20,-4 L-6,-6Z",c,.01),heart:(c)=>()=>s("M0,18 C-32,-3 -19,-25 0,-10 C19,-25 32,-3 0,18Z",c,.01),
 fish:(c)=>()=>s("M-22,0 C-10,-16 10,-14 16,-2 L28,-11 V11 L16,2 C10,14 -10,16 -22,0Z",c,.01),drop:(c)=>()=>s("M0,-20 C-5,-7 -14,2 -13,10 C-11,24 11,24 13,10 C14,2 5,-7 0,-20Z",c,.01),
 leaf:(c)=>()=>{s("M-20,14 C-26,-14 4,-24 22,-18 C24,6 4,24 -20,14Z",c,.01);l("M-22,18 L10,-8","#ffffff",3)},carrot:()=>()=>{s("M-14,-4 L14,-8 L-2,24Z","#ff9b4a",.01);l("M0,-8 l-6,-12 M2,-8 l6,-12","#7fbf6a",5)},
 daisy:(c)=>()=>{for(let i=0;i<5;i++)at(0,0,i*72,1,()=>s(el(0,-11,7,9),c,.01));s(el(0,0,6),"#eeb14f",.01)},berry:()=>()=>{s("M0,20 C-22,6 -20,-14 0,-10 C20,-14 22,6 0,20Z","#f07a78",.01);l("M-9,-14 L0,-9 L9,-14","#7fbf6a",6)},
 cloud:(c)=>()=>s("M-20,12 C-32,2 -20,-12 -10,-8 C-4,-22 16,-20 16,-6 C28,-6 28,12 16,12Z",c,.01),bone:(c)=>()=>{l("M-14,0 H14",c,9);for(const q of[-1,1])for(const w of[-1,1])s(el(q*17,w*6,7),c,.01)},seed:(c)=>()=>{s("M0,-22 C14,-8 14,13 0,20 C-14,13 -14,-8 0,-22Z",c,.01);l("M-4,-8 V10 M4,-8 V10","#5d4a44",2.6)}};
 const star12=[[12,19,9,"#f59b34"],[9,12,8,"#f9b13f"],[5,5,6,"#fcc85c"]];
 X.flower=(x,y,k)=>at(x,y,0,k,()=>{for(const[n,q,z,f]of star12)for(let i=0;i<n;i++)at(0,0,i*360/n+n,1,()=>s(el(0,-q,z*.72,z),f,1.8))});
 X.seed=(x,y,r,k=1)=>at(x,y,r,k,()=>{s("M0,-20 C12,-8 13,12 0,20 C-13,12 -12,-8 0,-20Z","#f5ead2",4);l("M-5,-10 C-7,0 -6,8 -4,14 M5,-10 C7,0 6,8 4,14 M0,-16 V16","#5d4a44",2.6)});
 X.pearl=(x,y,k,how)=>at(x,y,0,k,()=>{s(el(0,0,25,23),"#4a1e14",6);if(how==="asleep")l("M-13,-1 q5,5 9,0 M4,-1 q5,5 9,0","#fff",3.6);else for(const q of[-8,8])s(el(q,-1,3.6,4.6),"#fff",.01)});
 X.club=(x,y,r,k)=>at(x,y,r,k,()=>{l("M0,64 V0","#2c0a24",26);l("M0,64 V0","#8a4a2c",13);s("M-18,8 L-30,-104 Q-28,-128 0,-130 Q28,-128 30,-104 L18,8Z","#5b647c",7);for(const[a,b]of[[-14,-104],[10,-108],[-2,-80],[16,-72],[-14,-56],[6,-42],[-8,-20]])s(`M${a-7},${b+5} L${a},${b-9} L${a+7},${b+5}Z`,"#ffc136",3)});
 X.note=(x,y,c)=>{for(const[col,w]of[[pen.ink,14],[c,5]])l(`M${x},${y} v-36 l22,-7 v35`,col,w);s(el(x-7,y+1,10,8),c,5);s(el(x+15,y-6,10,8),c,5)};
 X.memo=(x,y,r)=>at(x,y,r,.8,()=>{s("M-24,-24 H24 V24 H-24Z","#ffe27a",5);l("M-12,-8 h24 M-12,6 h16","#c9a23a",4)});
 X.towel=(x,y)=>at(x,y,-3,1,()=>{s("M-62,-16 H62 V14 H-62Z","#fffaf0",6);l("M-62,2 H62","#7cc4de",6)});
 X.leaf=(x,y,r)=>at(x,y,r,1,()=>s("M-12,2 C-20,-16 -9,-36 0,-42 C9,-36 20,-16 12,2Z","#9cc77c",4.4));
 X.rain=(x,y)=>l(`M${x},${y} l-6,22`,"#7fb2d3",5.4);
 X.rainbow=(y)=>{for(const[r,c]of[[150,"#f2918c"],[132,"#f8c46a"],[114,"#9ccf94"],[96,"#8bbce6"]])l(`M${200-r},${y} C${200-r},${y-r*1.32} ${200+r},${y-r*1.32} ${200+r},${y}`,c,20)};
 X.shade=(x,y,w)=>pen.flat(el(x,y,w,8),"#8a5a50",.28);
 /** Draws a list of things from scenes.mjs. */
 const about=([what,c])=>what==="?"||what==="..."?()=>X.glyph(what,0,what==="?"?-2:-4,what==="?"?.62:.7,c):what==="seed"?()=>X.seed(0,-4,8,.95):what==="flower"?()=>X.flower(0,0,.62):()=>at(0,-4,0,.8,m[what](c));
 X.put=(list)=>{for(const[kind,...a]of list??[]){if(kind==="desk"){const[y,c,mark,k,open]=a;X.desk(y,c,mark[0]==="flower"?about(mark):m[mark[0]](mark[1]),k,open)}else if(kind==="idea")X.idea(a[0],a[1],about(a[2]));else if(kind==="zz")X.zz(a[0],a[1],1,a[2]);else if(kind==="petal")X.petal(...a,.9,"#f9a93a");else X[kind](...a)}};
 return X;
}
