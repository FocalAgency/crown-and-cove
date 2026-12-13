// Shared screen-antialiased footprint. Both surfaces render the same world-space circle.
export const shared = `
uniform sampler2D grain;
uniform float seaLevel, night, twilight, drift;
uniform vec3 seasonal, solar;
uniform vec3 cursor;
uniform vec3 ink;
float n(vec2 p){return texture2D(grain,p/256.).r;}
float fbm(vec2 p){return .54*n(p)+.27*n(p*2.12)+.13*n(p*4.25)+.06*n(p*8.6);}
vec3 preview(vec3 color,vec2 p){
 float d=distance(p,cursor.xy)-cursor.z;
 float w=max(.018,fwidth(d));
 color=mix(color,ink,.115*(1.-smoothstep(-w,0.,d)));
 color=mix(color,vec3(.01,.08,.1),.6*(1.-smoothstep(1.,2.5,abs(d)/w)));
 return mix(color,ink,1.-smoothstep(.38,1.45,abs(d)/w));
}
`
export const land = `
 vec2 p=surface.xz;
 float h=surface.y;
 vec3 axis=normalize(up);
 vec3 wt=pow(abs(axis),vec3(5.));
 wt/=dot(wt,vec3(1.));
 float broad=fbm(p*.27);
 float g=fbm(p*1.32);
 float slope=1.-axis.y;
 vec4 grains=texture2D(groundTile,p*.21);
 float flecks=grains.a;
 // Cross-bedded slate follows the headland, even on sheer rock faces.
 float strata=h+.23*p.x-.16*p.y+.33*(broad-.5)+.12*(g-.5);
 vec2 warp=vec2(.025*(g-.5),.019*(broad-.5));
 vec2 u=vec2(p.y+.22*h,strata*1.82)*.05+warp;
 vec2 v=vec2(p.x-.31*h,strata*1.82)*.05+warp;
 vec2 w=p*.069+warp;
 float plates=dot(wt,vec3(texture2D(groundTile,u).r,texture2D(groundTile,w).r,texture2D(groundTile,v).r));
 float chips=dot(wt,vec3(texture2D(groundTile,u*3.78).r,texture2D(groundTile,w*3.78).r,texture2D(groundTile,v*3.78).r));
 float lode=n(vec2(strata*4.,.53*(p.x+p.y)));
 float fine=fbm(vec2(p.x+p.y*.72,strata*1.5)*2.);
 // Dark slate seams follow the dip of the rock. Fade the narrowest bands
 // with distance before they become subpixel lines.
 float bed=strata*1.37+.62*lode+.33*fine;
 float seam=(1.-smoothstep(.01,.115,abs(fract(bed)-.5)))*(1.-smoothstep(.08,.43,fwidth(bed)));
 float split=.52*plates+.26*chips+.22*lode-.073*seam;
 float distanceFade=smoothstep(31.,104.,length(cameraPosition-surface));
 float grassline=.72+.95*(broad-.5)+.6*(g-.5)+.06*(flecks-.5);
 float grass=smoothstep(grassline-.21,grassline+.24,h);
 float stone=smoothstep(.11,.4,slope+(fine-.5)*.38+(broad-.5)*.2+.024*max(0.,h-4.));
 stone=max(stone,smoothstep(6.,10.,h+3.*(g-.5)));
 vec3 meadow=mix(vec3(.218,.412,.18),vec3(.727,.79,.37),clamp(1.35*broad+.62*g-.435,0.,1.));
 vec2 laneUV=(p+vec2(38.4,2.)+vec2(g-.5,fine-.5)*.23)/vec2(76.8,25.6);
 vec2 lanes=texture2D(laneMap,laneUV).rg*enclosed;
 meadow=mix(meadow,meadow*vec3(1.18,1.026,.82),lanes.g);
 meadow=mix(meadow,meadow*vec3(.98,1.1,1.21),seasonal.x);
 meadow=mix(meadow,vec3(.79,.52,.19)*(.73+.37*g),seasonal.y);
 meadow*=.68+.29*g+.375*grains.g+.014*flecks;
 vec3 granite=mix(vec3(.282,.314,.358),vec3(.751,.706,.627),clamp(.83*fine+.47*broad+.27*lode-.33,0.,1.));
 granite*=.42+.96*split+.057*flecks;
 granite*=.78+.22*smoothstep(.05,.59,h-seaLevel);
 float lichen=smoothstep(.56,.79,g+.38*(chips-.5)+.23*(plates-.5))*smoothstep(.27,.81,axis.y);
 granite=mix(granite,vec3(.525,.607,.287)*(.7+.49*plates),.6*lichen);
 // At island scale keep the large planes of the mountain readable.
 float ridge=smoothstep(2.5,8.,h)*distanceFade;
 vec3 distantSlate=mix(vec3(.322,.375,.425),vec3(.68,.645,.574),.52*broad+.25*plates+.23*fine);
 // Cooler hollows and warm, lit ridges break up the two massifs.
 float facing=dot(axis,solar);
 vec3 aspect=mix(vec3(.82,.883,.99),vec3(1.126,1.063,.994),smoothstep(-.18,.59,facing));
 granite=mix(granite,distantSlate,.49*ridge)*mix(vec3(1.),aspect,ridge);

 float shingle=smoothstep(.42,.67,g);
 vec3 beach=mix(vec3(.674,.519,.341),vec3(.995,.894,.691),smoothstep(.02,.53,h-seaLevel));
 beach*=.9+.18*fine+.04*flecks+shingle*(grains.b-.5)*.55;
 float paint=smoothstep(.01,.82,mask);
 vec3 albedo=mix(mix(beach,meadow,grass),granite,stone);
 albedo=mix(albedo,beach,paint);
 float verge=n(p*9.2+2.*grains.g);
 float trail=lanes.r+.52*(grains.g-.5)+.35*(grains.b-.5)+.48*(verge-.5);
 float track=smoothstep(.12,.84,trail)*grass*(1.-paint)*(1.-stone);
 vec3 loam=vec3(.77,.637,.456)*(.68+.35*grains.b+.28*g);
 // Pebbles collect where the grass meets the compacted centre.
 float rim=1.-smoothstep(.05,.45,abs(lanes.r-.5));
 float flint=smoothstep(.58,.825,n(p*28.4+verge))*smoothstep(.37,.8,verge);
 loam=mix(loam,vec3(.46,.413,.325)+.37*grains.b,flint*.83);
 albedo=mix(albedo,loam,track*.83);
 albedo*=1.-.106*rim*(1.-paint)*grass;
 float bank=smoothstep(.19,.85,riverEdge+.28*(grains.b-.5)+.19*(g-.5))*(1.-paint);
 vec3 pebbles=mix(vec3(.30,.30,.231),vec3(.762,.69,.55),grains.b);
 albedo=mix(albedo,mix(pebbles,granite,.56*stone),bank*(.91-.28*stone));
 float powder=smoothstep(.2,1.3,h+.84*g)*(1.-smoothstep(.21,.8,slope+.2*fine));
 albedo=mix(albedo,vec3(.88,.94,.99)*(.95+.09*g),powder*seasonal.z);
 float shade=1.-.145*smoothstep(.5,.84,n(p*.071+vec2(drift*.048,drift*.009)));
 diffuseColor.rgb=pow(albedo,vec3(2.2))*ao*shade;
 float grit=.009*grains.b*shingle;
 float relief=mix(mix(grit,.008*grains.g,grass),.098*plates+.026*chips+.029*lode-.009*seam,stone);
 relief=mix(relief,grit,max(paint,bank))*(1.-.45*ridge)*(1.-.86*powder*seasonal.z);
`

// Screen-space height gradients avoid seams between the three cliff projections.
export const bump = `
 vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
 vec3 rx=cross(sy,normal), ry=cross(normal,sx);
 float det=dot(sx,rx);
 vec3 grad=dFdx(relief)*rx+dFdy(relief)*ry;
 normal=normalize(normal-clamp(grad*sign(det)/max(abs(det),.0000001),vec3(-.45),vec3(.45)));
`

export const sea = `
varying vec3 surface;
uniform sampler2D depthMap;
uniform vec3 weatherMix;
uniform vec3 hazeColor;
uniform vec2 hazeRange;
uniform float time;
${shared}
// Two scales of refracted light. The narrower filaments disappear as their
// projection shrinks to a pixel, leaving a quiet tint over the whole bay.
float caustic(vec2 p,vec2 warp){
 vec2 flow=vec2(time*.108,-time*.077);
 vec2 q=p+warp*.38;
 float band=n(q*1.28+flow)-n(q.yx*1.41-flow);
 vec2 small=mat2(.8,.6,-.6,.8)*q*3.17;
 float thread=n(small+flow)-n(small.yx-flow*1.23);
 float lace=1.-smoothstep(.01,.072,abs(thread));
 return .81*(1.-smoothstep(.0,.082,abs(band)))+.43*lace*(1.-smoothstep(.1,.44,fwidth(thread)));
}
void main(){
 vec2 p=surface.xz;
 vec2 uv=(p*.01+0.5)*320./321.+.5/321.;
 float bed=texture2D(depthMap,uv).r;
 float depth=max(0.,seaLevel-bed);
 float gold=max(weatherMix.x,twilight*(1.-weatherMix.y-weatherMix.z)), mist=weatherMix.y, rain=weatherMix.z;
 float overcast=mist+rain;
 float t=time*(.31-.19*mist+.32*rain);
 vec2 q=p*vec2(.77,1.9);
 float swell=n(q*.26+t*.36);
 float wave=n(q+vec2(t,-t)+.8*swell);
 float chop=n(q*2.8+vec2(-t,t)+swell*.54);
 vec2 bend=vec2(wave-.5,chop-.5);
 vec2 shortWave=mat2(.96,.28,-.28,.96)*p;
 float tiny=n(shortWave*vec2(5.2,15.7)+vec2(t,t)+1.28*bend);
 float crossSea=n(p*vec2(9.1,25.6)+vec2(-t,t*.73)+vec2(chop,tiny)*.81);
 float ripples=wave*.49+chop*.31+tiny*.20;
 float shimmer=ripples-.5;
 float remoteness=fbm(p*.09);
 // Optical depth varies under the ripples. Keep the actual coastline and
 // brush hit surface locked to the unwarped elevation map.
 float optical=depth*max(.68,1.+.27*shimmer+.1*(tiny-.5)+.28*(remoteness-.5));
 vec3 deep=mix(vec3(.026,.17,.314),vec3(.069,.366,.522),remoteness+.24*shimmer);
 vec3 water=mix(deep,vec3(.024,.492,.629),1.-smoothstep(1.,7.9,optical+.42*swell));
 vec3 lagoon=mix(vec3(.038,.609,.676),vec3(.115,.779,.718),remoteness+.3*chop);
 water=mix(water,lagoon,1.-smoothstep(.32,3.22,optical));
 water=mix(water,vec3(.584,.825,.727),1.-smoothstep(.0,1.14,optical));
 water=mix(water,water*vec3(1.27,.86,.93)+vec3(.12,-.024,.01),gold);
 water=mix(water,water*vec3(.77,.79,.82)+vec3(.17,.18,.18),mist);
 water=mix(water,water*vec3(.53,.69,.71)+vec3(.057,.068,.11),rain);
 water+=vec3(.066,.118,.15)*(shimmer+.24*(crossSea-.5))*(1.-.62*mist+.34*rain);
 // Contact shade below high banks. The same height map is re-uploaded on edits.
 float cliff=texture2D(depthMap,uv+solar.xz*.015).r-seaLevel;
 water*=1.-.16*smoothstep(.52,2.5,cliff)*(1.-overcast*.5);
 float clear=1.-smoothstep(.6,3.4,depth);
 water+=vec3(.123,.171,.138)*(1.-.84*overcast)*clear*caustic(p*1.16,bend)*(.34+wave);
 // A broken swash line and a second lace of bubbles follow the moving tide.
 float surge=sin(time*1.55+3.1*swell+wave*2.);
 float foamNoise=n(p*28.7+vec2(tiny,crossSea)*1.32+t*.44);
 float foamDepth=depth+.096*(tiny-.5)+.047*(foamNoise-.5);
 float aa=.57*fwidth(depth);
 float advancing=.05+.037*surge+.062*wave;
 float froth=smoothstep(.28,.7,foamNoise+.54*(crossSea-.5));
 float foam=(.38+.48*froth+.17*chop)*(1.-smoothstep(advancing,advancing+.054+aa,foamDepth));
 float breaker=abs(foamDepth-.34-.108*surge-.19*shimmer);
 foam+=.65*(1.-smoothstep(.009,.062+aa,breaker))*smoothstep(.31,.67,chop+.26*(foamNoise-.5));
 foam+=.35*(1.-smoothstep(.0,.36,foamDepth))*smoothstep(.3,.79,chop+shimmer);
 foam+=.55*(1.-smoothstep(.0,.68,foamDepth))*smoothstep(.52,.83,tiny)*froth;
 vec3 view=normalize(cameraPosition-surface);
 // Broken sky reflections flatten in the lee of the shore.
 float fresnel=pow(1.-max(0.,view.y),3.);
 float facet=n(q*vec2(2.4,4.1)+wave*1.7-t*.59);
 float lightCatch=smoothstep(.64,.84,facet*.42+chop*.29+wave*.14+crossSea*.15);
 water=mix(water,hazeColor,clamp(fresnel*(.36+.23*shimmer)+.042*lightCatch,0.,.52));
 float crest=crossSea-.68+.22*shimmer;
 float ribbon=(1.-smoothstep(.012,.11,abs(crest)))*smoothstep(.53,.82,tiny)
              *(1.-smoothstep(.09,.36,fwidth(crest)));
 water+=vec3(.13,.196,.224)*(lightCatch+.48*ribbon)*(1.-overcast)*smoothstep(.12,1.4,depth);
 float glare=pow(max(0.,dot(view,normalize(vec3(.31,.51,.81)))),26.);
 float spark=smoothstep(.737-.13*glare,.889-.1*glare,ripples+.31*(crossSea-.5));
 vec3 reflection=mix(vec3(1.),vec3(1.,.68,.32),gold);
 float sunset=gold*pow(max(0.,dot(view,normalize(vec3(.26,.38,.83)))),13.);
 water=mix(water,vec3(1.,.53,.22),sunset*(.46+.54*shimmer));
 water+=reflection*((.17+glare*.57)*spark+glare*(.028+.059*wave))*(1.-.93*overcast);
 water+=sunset*reflection*(.10+.68*spark);
 water+=.29*(1.-overcast)*smoothstep(.829,.929,ripples+.18*(crossSea-.5));
 // Wind-driven patches of breaking surf leave gaps along sheltered sand.
 float exposed=smoothstep(.095,.46,length(vec2(dFdx(depth),dFdy(depth)))/max(.001,length(fwidth(p))));
 float breakLine=n(p*.93+vec2(.17*t,-.12*t));
 foam*=.22+.72*smoothstep(.23,.72,breakLine*.75+chop*.25+.17*exposed);
 // Opaque whitecaps scatter the sky highlight instead of adding to it.
 water=mix(water,mix(vec3(.92,.978,.953),vec3(1.,.91,.75),gold)*(1.-.25*rain),clamp(foam,0.,1.));
 water*=1.-.073*smoothstep(.5,.84,n(p*.071+vec2(drift*.048,drift*.009)));
 water=mix(water,water*vec3(.24,.35,.58)+vec3(.009,.012,.056),night);
 float reflected=pow(max(0.,dot(view,vec3(-solar.x,solar.y,-solar.z))),45.);
 water+=reflected*(1.-overcast)*mix(vec3(1.,.88,.66),vec3(.66,.85,1.),night)*(.14+.72*spark);
 water=mix(water,hazeColor,smoothstep(120.,400.,length(p)));
 float eyeDepth=-(viewMatrix*vec4(surface,1.)).z;
 float haze=smoothstep(hazeRange.x,hazeRange.y,eyeDepth);
 float veil=mist*smoothstep(.26,.82,fbm(p*.094+time*.028))*.27;
 water=mix(water,hazeColor,haze+(1.-haze)*veil);
 gl_FragColor=vec4(preview(water,p),1.);
}
`
