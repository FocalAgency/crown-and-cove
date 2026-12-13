import * as THREE from 'three'

// Render only the sky pixels left uncovered by the island and ocean.
export function createSky(scene: THREE.Scene) {
  const uniforms = {
    clock: { value: 0 },
    light: { value: new THREE.Vector3() },
    night: { value: 0 },
    cloud: { value: 0 },
    twilight: { value: 0 },
    horizon: { value: new THREE.Color() },
    snow: { value: 0 },
  }
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 36, 18),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader: `
   varying vec3 dir;
   void main(){
    dir=position;
    vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
    gl_Position=p.xyww;
   }`,
      fragmentShader: `
   varying vec3 dir;
   uniform vec3 light,horizon;
   uniform float clock,night,cloud,twilight,snow;
   float hash(vec2 st){
     vec3 p=fract(st.xyx*vec3(.1031,.103,.099));
     p+=dot(p,p.yzx+33.33);
     return fract((p.x+p.y)*p.z);
   }
   float noise(vec2 p){
     vec2 c=floor(p),f=fract(p);
     f=f*f*(3.-2.*f);
     return mix(mix(hash(c),hash(c+vec2(1,0)),f.x),mix(hash(c+vec2(0,1)), hash(c+1.),f.x),f.y);
   }
   float field(vec2 p){return .59*noise(p)+.24*noise(p*2.2)+.12*noise(p*4.7)+.05*noise(p*9.8);}
   void main(){
    vec3 d=normalize(dir);
    vec3 sky=mix(vec3(.17,.49,.87),vec3(.49,.37,.69),twilight);
    sky=mix(sky,vec3(.025,.051,.16),night);
    sky=mix(sky,vec3(.39,.53,.65)*(1.-.73*night),cloud);
    vec3 color=mix(horizon,sky,smoothstep(-.02,.62,d.y));
    float elevation=smoothstep(-.02,.12,d.y);
    if(night>.001){
      vec2 st=d.xz/(1.+max(0.,d.y))*210.;
      float seed=hash(floor(st));
      float star=(1.-smoothstep(.02,.19,length(fract(st)-.5)))*step(.96,seed);
      color+=vec3(.93,.95,1.)*star*night*elevation*(.8+.2*sin(clock*1.6+seed*345.));
      float a=d.x*3.+d.z+sin(d.z*6.+clock*.13)*.34;
      float ribbon=.29+.083*sin(a*3.+.12*clock)+.024*sin(a*8.);
      float ray=d.y-ribbon;
      float curtain=smoothstep(-.09,.03,ray)*(1.-smoothstep(.01,.31,ray));
      color+=mix(vec3(.08,.69,.47),vec3(.29,.12,.53),smoothstep(0.,.21,ray))*
        curtain*night*(.19+.65*snow)*(.3+.7*noise(vec2(a*24.,clock*.27)));
    }
    float r=distance(d,light);
    vec3 disc=mix(vec3(1.,.84,.55),vec3(.73,.86,1.),night);
    color+=disc*exp(-r*7.)*.41;
    color=mix(color,disc*1.2,1.-smoothstep(.035,.039,r));
    vec2 p=d.xz/(max(.0,d.y)+.08)*1.5+vec2(clock*.022,clock*.008);
    float density=field(p)+.31*cloud;
    float haze=elevation*smoothstep(.54,.7,density);
    vec3 puff=mix(vec3(.75,.83,.93),vec3(1.),smoothstep(.54,.79,density));
    puff=mix(puff,vec3(.46,.6,.74),cloud*.72);
    puff=mix(puff,vec3(1.,.64,.46),twilight*.65);
    color=mix(color,puff*(1.-.82*night),haze*.91);
    gl_FragColor=vec4(color,1.);
   }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = 990
  dome.name = 'Atmosphere'
  scene.add(dome)
  return uniforms
}

// A soft, additive volume and an illuminated Fresnel lens share the lantern's origin.
export function createBeacon(scene: THREE.Scene) {
  const pivot = new THREE.Group()
  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.478, 0.478, 0.57, 16),
    new THREE.MeshBasicMaterial({ color: 0xffeda0 }),
  )
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 5.2),
    new THREE.ShaderMaterial({
      uniforms: { brightness: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 offset;
   void main(){offset=uv-.5;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
     p.xy+=position.xy;p.z+=.63;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec2 offset;uniform float brightness;void main(){
    float radius=length(offset);
    gl_FragColor=vec4(1.,.69,.25,brightness*.8*exp(-radius*7.)*(1.-smoothstep(.3,.5,radius)));
  }`,
    }),
  )
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.35, 0.17, 19, 20, 1, true).translate(0, 9.5, 0).rotateX(Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { brightness: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `varying float along; void main(){along=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float along;uniform float brightness;void main(){
   gl_FragColor=vec4(1.,.85,.48,brightness*.39*pow(1.-along,2.2));}`,
    }),
  )
  pivot.add(lens, beam, glow)
  pivot.name = 'Lighthouse sweep'
  scene.add(pivot)
  let tower: THREE.Object3D | undefined
  return (t: number, night: number) => {
    tower ??= scene.getObjectByName('Lighthouse')
    pivot.visible = !!tower?.visible && night > 0.11
    if (!pivot.visible || !tower) return
    pivot.position.copy(tower.position)
    pivot.position.y += 4.35
    pivot.rotation.y = t * 0.59 + 1
    beam.material.uniforms.brightness.value = night
    glow.material.uniforms.brightness.value = night
  }
}
