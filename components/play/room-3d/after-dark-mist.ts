// The static city pass supplies the roof and sign colors. Sample the haze
// in skyline coordinates, so it clears in the same place for both lenses.
export const vertexShader = /* glsl */ `
 varying vec2 plane;
 void main() {
   plane = position.xy;
   gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
 }
`;

export const fragmentShader = /* glsl */ `
 varying vec2 plane;
 uniform vec2 projectionScale;
 uniform bool fisheye;
 uniform vec2 measure;
 uniform vec3 hand,wake,spots[3];

 uniform sampler2D paper,town,previousTown;
 uniform vec4 radio;
 uniform vec3 inks[3],visited,message;
 uniform mat3 windows[3];
 uniform sampler2D pattern;
 float noise(vec2 p){return texture2D(paper,(p+.5)/256.).r;}
 float f(vec2 x){
   mat2 m=mat2(1.67,1.29,-1.29,1.67);
   float r=.51*noise(x);
   x=m*x+6.3;r+=.244*noise(x);
   x=m*x+17.;r+=.132*noise(x);
   x=m*x+32.;r+=.072*noise(x);
   x=m*x+3.;r+=.042*noise(x);
   return r;
 }
 float sat(float v){return clamp(v,0.,1.);}
 // A single transmission is sampled in the actual window grid of each
 // building. Repeat the bottom signs on the tall roof when their floors
 // are below the frame. The room depth buffer still occludes all the light.
 vec3 transmit(vec2 p, vec3 color, int roof, float t) {
   vec2 pane=(windows[roof]*vec3(p,1.)).xy;
   vec2 cell=floor(pane+.5);
   if(cell.x<0. || cell.x>=12. || cell.y<0. || cell.y>=6.) return vec3(0.);
   float value=texture2D(pattern,(cell+.5)/vec2(12.,6.)).r;
   if(value==0.) return vec3(0.);
   float strength=smoothstep(.0,.09,t-cell.x*.019-cell.y*.007);
   vec2 edge=abs(pane-cell);
   float glass=1.-smoothstep(.21,.31,max(edge.x,edge.y*.9));
   vec3 lamp=value<.006?vec3(1.,.19,.08):value*color;
   return lamp*strength*(.94*glass+.34*exp(-dot(edge,edge)*6.));
 }
 vec3 train(vec3 sky,vec2 p,float t) {
   float route=spots[0].y-spots[0].z*.45+p.x*.035;
   float y=p.y-route;
   if(abs(y)>17.) return sky;
   float head=t*(measure.x+254.)-26.;
   float x=head-p.x;
   float strength=smoothstep(.0,.09,t)*(1.-smoothstep(.88,1.,t));
   vec3 paint=sky;
   if(abs(y-8.)<1.6) paint=vec3(.12,.10,.21);
   if(x>0. && x<222. && abs(y)<7. && mod(x,74.)>1.5){
     paint=vec3(.21,.11,.24);
     if(abs(y-4.)<1.) paint=vec3(.98,.44,.31);
     if(abs(y+1.5)<3. && abs(mod(x,10.57)-5.3)<3.5) paint=vec3(1.,.8,.45);
   }
   paint+=vec3(1.,.67,.32)*exp(-length(vec2(.14*x,.38*y)));
   return mix(sky,paint,strength);
 }
 void main(){
   // The same projection used in fitRoomCamera. A ray at angle theta
   // reaches radius * sin(theta/2) on the reflection sphere.
   vec2 offset = plane * projectionScale;
   if (fisheye) {
     float len = sqrt(1. + dot(plane, plane));
     offset /= sqrt(2. * len * (len + 1.));
   }
   if (max(abs(offset.x), abs(offset.y)) > .51) discard;
   vec2 st = .5 + offset;
   vec2 uv = vec2(st.x, 1. - st.y);
   vec2 p=uv*measure;
   vec4 built=texture2D(town,st);
   float attention=radio.w;
   vec2 antenna=p-radio.xy;
   float distanceToMast=length(antenna);
   float waveLight=0.;
   if(radio.z>=0.){
     float front=radio.z*length(measure)-distanceToMast;
     built=mix(texture2D(previousTown,st),built,smoothstep(-14.,14.,front));
     waveLight=(1.-smoothstep(1.,4.,abs(front)))+.45*(1.-smoothstep(1.,5.,abs(front-20.)));
     waveLight+=.32*exp(-abs(front)*.028);
   }
   float grain=noise(floor(p*1.55))-.5;
   float air=f(p*vec2(.0064,.013)+1.25);
   vec2 drift=p-hand.xy;
   float wind=hand.z*exp(-dot(drift,drift)*.000060);
   vec2 clouds=p+wind*drift*.24;
   float mist=f(clouds*vec2(.011,.021)+vec2(air,air*1.6)*2.8);
   vec3 night=mix(vec3(.017,.022,.096),vec3(.29,.325,.61),smoothstep(.0,.34,uv.y+.14*air));
   night+=vec3(.63,.31,.22)*.52*exp(-length((uv-vec2(.09,.24))*vec2(3.,9.)));
   // A few gaps of clear sky between the roofs.
   float stars=noise(floor(p*.67));
   night+=smoothstep(.996,1.,stars)*vec3(.58,.66,.90)*(.24+air);
   vec3 tint=vec3(.022,.037,.105);
   vec3 ink=mix(night,built.rgb,built.a);
   vec2 center=(uv-.5)*vec2(1.,.83);
   float deep=1.-smoothstep(.195,.48,length(center));
   float depth=smoothstep(.01,.39,uv.y);
   vec2 diff=(p-hand.xy);
   float cursor=hand.z*(1.-smoothstep(15.,138.+74.*(mist-.5),length(diff)));
   float clearing=0.,shrouded=0.;
   vec3 sparks=vec3(0.),bounce=vec3(0.);
   for(int i=0;i<3;i++){
     vec2 o=spots[i].xy;
     float w=spots[i].z;
     vec2 a=p-o;
     vec2 beam=p-(o+vec2(0.,-w*.235-9.5));
     vec3 amber=inks[i];
     if(dot(amber,amber)==0.) continue;
     float lamp=length(beam);
     float reach=wake[i];
     float v=length(a*vec2(.81,1.09))/w+.29*(mist-.54);
     float presence=max(1.-smoothstep(.48,.83,v),1.-smoothstep(.52,.70,max(abs(a.x),abs(a.y)*1.82)/w));
     float wave=length((a+vec2(0.,w*.24))*vec2(.85,.9))/w+.36*(air-.49)+.15*(mist-.46);
     float reveal=smoothstep(.0,.63,reach)*(1.-smoothstep(-.33+reach*1.02,.14+reach*1.02,wave));
     clearing=max(clearing,reveal);
     shrouded=max(shrouded,presence);
     float bulb=(1.-smoothstep(2.,4.,lamp))+.65*exp(-lamp*.18);
     float glow=exp(-lamp*.036);
     float flare=exp(-length(beam*vec2(.055,1.32)))+exp(-length(beam*vec2(1.,.083)));
     sparks+=(vec3(.9,.85,.59)*bulb+amber*(.55*glow+.64*flare))*(1.-reach*.72);
     if(visited[i]>.5) {
       float twin=length(vec2(abs(beam.x)-9.,beam.y));
       sparks+=amber*(1.-smoothstep(.9,2.6,twin)+.42*exp(-.33*twin));
     }
     bounce+=amber*(exp(-length(a*vec2(.81,1.6))*.016)*.23+.09*presence)*reach;
   }
   float extent=max(clearing,cursor*.90);
   // Blue-black banks curl around the cutaway, leaving each lit roof just visible below.
   float veil=max(shrouded,sat(.24+depth*.33+deep*.56+shrouded*.36+(mist-.48)*.64));
   vec3 fog=mix(tint,vec3(.155,.205,.41),smoothstep(.29,.82,mist)*(.28+.93*air));
   fog+=vec3(.165,.082,.095)*sat(1.-length((uv-vec2(.0,.54))*vec2(3.9,2.4)));
   fog+=vec3(.026,.058,.093)*sat(1.-length((uv-vec2(.96,.43))*vec2(4.,3.)));
   fog*=1.-.53*deep;
   vec3 result=mix(ink,fog,veil*(1.-extent));
   float ring=4.*extent*(1.-extent);
   result+=ring*(.12+air*.34)*fog;
   result+=bounce+sparks;
   if(message.x>=0. && message.y<1.){
     int slot=int(message.x);
     float t=message.y;
     vec3 color=inks[slot];
     float fade=1.-smoothstep(.69,1.,t);
     result+=fade*transmit(p,color,slot,t);
     if(slot==1 || (slot==2 && measure.y-spots[2].y<200.)) result+=fade*transmit(p,color,0,t);
     vec2 origin=spots[slot].xy-vec2(0.,spots[slot].z*.235+9.5);
     float pulse=length(p-origin)-210.*t;
     result+=color*fade*(.45*exp(-abs(pulse)*.16)+.18*exp(-abs(pulse)*.027));
     if(message.z==1.) result=train(result,p,t);
     if(message.z==2.){
       float lane=p.x+p.y*.23;
       float seed=noise(vec2(floor(lane/8.),4.));
       vec2 drop=vec2(mod(lane,8.)-seed*8.,mod(p.y+seed*220.-t*(490.+seed*380.),87.)-42.);
       result+=color*fade*smoothstep(0.,.2,t)*.55*exp(-length(drop*vec2(1.45,.16)));
     }
   }
   vec3 signal=dot(inks[1],inks[1])>0. ? inks[1] : inks[0];
   float core=1.-smoothstep(1.8,3.3,distanceToMast);
   float streak=exp(-length(antenna*vec2(.10,1.6)))+exp(-length(antenna*vec2(1.8,.13)));
   float pulse=exp(-distanceToMast*.074)*(.6+attention)+.65*streak;
   result+=vec3(core)+signal*(.62*waveLight+pulse);
   result+=signal*attention*(1.-smoothstep(.4,1.6,abs(distanceToMast-14.)))*.75;
   result*=1.-.36*smoothstep(.46,.74,length(uv-.5));
   float quiet = max(wake.x, max(wake.y, wake.z));
   result*=1.-quiet*.12*(1.-extent);
   result+=(.025+air*.018)*grain;
   gl_FragColor = sRGBTransferEOTF(vec4(max(vec3(0.), result), 1.));
   #include <colorspace_fragment>
 }
`;
