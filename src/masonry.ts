import * as THREE from 'three'

export const stone = 0x908878,
  ashlar = 0xb3aa96,
  lime = 0xded5b9,
  brick = 0xa3553b
export const slate = 0x445461,
  slateBlue = 0x536473,
  slateDark = 0x3d474e
export const oak = 0x997049,
  teak = 0x79553c,
  dark = 0x523c2e,
  green = 0x2a594c
export const boards = [0x90765d, 0x90735a, 0x9d856c, 0x846955, 0x94775b]
export const piling = 0x664e3b,
  granite = 0x8d8679
export const glass = 0x5d797e,
  gravel = 0xc1a784,
  soil = 0x715137
export const grain = [0x7a903f, 0x9ba349, 0xd6aa4d, 0xc59443]

// Base paint doubles as a material key, so one draw call can mix surfaces.
const surfaces = [
  [stone, ashlar],
  [brick],
  [lime],
  [slate, slateBlue, slateDark, 0x224566, 0x2c5677, 0x365f83, 0x254765, 0x2b5476],
  [teak, oak, dark, green],
  [glass],
  [gravel],
  [soil],
  grain,
  boards,
  [piling],
  [granite],
  [0xffc64d, 0xc89954],
]
const ids = new Map(surfaces.flatMap((group, i) => group.map((hex) => [hex, i + 1] as const)))
export function surfaceID(paint: number, curved: boolean) {
  return (ids.get(paint) ?? 0) + (curved ? 16 : 0)
}

const varyings = `
  varying vec2 vFace;
  varying float vSurface;
  varying float vSeed;
  varying vec2 vExposure;
`
const vertex = `
  #include <begin_vertex>
  vec3 dims = vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
  vec3 p = position*dims;
  vSurface = mod(surfaceID,16.);
  #ifdef USE_COLOR
    // Village instance tint affects only the limewash, leaving joinery,
    // slate, granite and lighted windows in their authored palette.
    if (vSurface != 3.) vColor.rgb = color.rgb;
  #endif
  // Normalised vertical position and distance along a plank from its end.
  vExposure = vec2(.5+position.y,p.x);
  vSeed = fract(dot(instanceMatrix[3].xz,vec2(.357,.154)));
  vFace = abs(normal.y)>.8 ? p.xz : abs(normal.x)>.8 ? p.zy : p.xy;
  if(surfaceID>15.5 && abs(normal.y)<.8) vFace = uv*vec2(3.14159*dims.x,dims.y);
  if(vSurface==4. && instanceMatrix[1].z<0.) vFace.y*=-1.;
  if(vSurface==5. && ((abs(normal.y)>.8 || abs(normal.x)>.8) ? dims.z>dims.x : dims.y>dims.x))
    vFace=vFace.yx;
  if(vSurface==10.) vExposure.x=.5*dims.x;
  if(vSurface==11.) vFace=vFace.yx;
  if(vSurface==7.) vFace.y = dot(instanceMatrix[3].xz,normalize(instanceMatrix[2].xz)) + p.z;
`
const utilities = `
  float grit(vec2 p) {
    vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
    a += dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float weather(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(grit(i),grit(i+vec2(1,0)),f.x),mix(grit(i+vec2(0,1)),grit(i+1.),f.x),f.y);
  }
  vec3 finish(vec2 p, float id, vec3 base) {
    vec2 q=p+vSeed*11.;
    float footprint=max(length(dFdx(p)),length(dFdy(p)));
    float fine=1.-smoothstep(.005,.04,footprint);
    float detail=1.-smoothstep(.04,.22,footprint);
    float speckle=(grit(floor(q*115.))-.5)*fine;
    float stain=weather(q*4.)-.5;
    if(id==1. || id==2. || id==4. || id==12.) {
      bool roof=id==4., granite=id==1. || id==12.;
      vec2 cell=p/(roof ? vec2(.155,.105) : granite ? vec2(.272,.139) : vec2(.152,.066));
      if(granite) cell+=.125*vec2(weather(q*19.),weather(q*14.))+.034*speckle;
      float row=floor(cell.y);
      cell.x+=.5*mod(row,2.)+vSeed*6.;
      if(granite) cell.x*=.7+.85*grit(vec2(row,vSeed));
      vec2 f=fract(cell);
      vec2 edge=.5-abs(f-.5);
      float softness=min(.19,footprint*(granite?3.6:5.6));
      float mortar=1.-smoothstep(.012-softness,.074+softness,min(edge.x*1.56,edge.y));
      float block=grit(floor(cell))-.5;
      float relief=roof ? (.35*f.y-.18-.28*smoothstep(.91,1.,f.y)) : .21*(1.-smoothstep(.04,.15,f.y));
      base*=1.+.19*stain+.16*speckle+detail*(.39*block+relief);
      base=mix(base,granite?vec3(.076,.066,.051):roof?vec3(.017,.023,.031):vec3(.35,.28,.205),mortar*detail*.77);
      if(granite) base=mix(base,vec3(.27,.272,.107),smoothstep(.23,.48,stain+speckle*.35)*.55);
      if(id==12.) {
        float damp=1.-smoothstep(.11,.48,vExposure.x-.23*stain);
        float runoff=weather(q*vec2(8.,.94));
        float moss=smoothstep(.4, .87, runoff+.36*stain)*(.22+.53*damp);
        base=mix(base,vec3(.106,.134,.046),moss);
        base*=1.-.26*damp-.22*smoothstep(.8,1.,vExposure.x)*runoff;
      }
    } else if(id==3.) {
      base*=.98+.16*stain+.14*speckle+.09*(weather(q*vec2(15.,2.))-.5);
    } else if(id==5. || id==10. || id==11.) {
      float rings=weather(vec2(4.*q.x,113.*q.y+4.*stain))-.5;
      base*=1.+.32*stain+.49*rings*fine+.17*speckle;
      if(id==10.) {
        // Salt bleaching across the grain, with two recessed iron deck pins.
        float end=vExposure.x-abs(vExposure.y);
        float seam=weather(q*vec2(2.,24.));
        base=mix(base,vec3(.46,.401,.325),.34*smoothstep(.22,.88,seam+.2*stain));
        float pin=length(vec2(end-.138,p.y));
        base*=.82+.18*smoothstep(.0,.061,end);
        base*=1.-.79*fine*(1.-smoothstep(.014,.026,pin));
      }
      if(id==11.) {
        float damp=1.-smoothstep(.67,.84,vExposure.x+.023*stain);
        base=mix(base,vec3(.03,.032,.016),.81*damp);
      }
    } else if(id==13.) {
      // Tarnish at the foot of each beaten brass course and raised seams.
      float rim=1.-smoothstep(.04,.17,vExposure.x);
      float seam=1.-smoothstep(.0,.052,abs(fract(p.x*6.)-.5));
      base*=.86+.31*stain+.20*speckle+(.13*seam-.25*rim)*detail;
      base.gb*=.84+.21*vExposure.x;
    } else if(id==7.) {
      float rut=1.-smoothstep(.024,.09,abs(abs(p.x)-.282+.037*stain));
      base*=1.-.26*rut+.39*speckle+.20*stain;
    } else if(id==8. || id==9.) {
      base*=1.+.48*stain+.47*speckle+.46*(weather(q*vec2(64.,3.))-.5)*fine;
    }
    return base;
  }
`

export function masonry(light: { value: number }, vertexColors = false) {
  const material = new THREE.MeshLambertMaterial({ vertexColors })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.windowGlow = light
    shader.vertexShader =
      'attribute float surfaceID;\n' +
      varyings +
      shader.vertexShader.replace('#include <begin_vertex>', vertex)
    shader.fragmentShader =
      'uniform float windowGlow;\n' +
      varyings +
      utilities +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        diffuseColor.rgb=finish(vFace,floor(vSurface+.5),diffuseColor.rgb);
      `,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        if(abs(vSurface-13.)<.5){
          vec3 halfAngle=normalize(normalize(vViewPosition)+vec3(-.51,.71,.48));
          float spec=pow(max(dot(halfAngle,normal),0.),18.);
          totalEmissiveRadiance+=vec3(.74,.47,.18)*spec*(1.-.86*windowGlow);
        }
        if(abs(vSurface-6.)<.5) totalEmissiveRadiance+=vec3(1.25,.56,.105)*windowGlow;
      `,
        )
  }
  return material
}
