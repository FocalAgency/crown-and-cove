import * as THREE from 'three'

// One baked geometry per species or landmark. Keep authored normals for smooth
// parts like lantern glazing, and sharp edges on individual stones and eaves.
export const surface = {
  trim: 0,
  bark: 1,
  fir: 2,
  leaf: 3,
  gorse: 4,
  rock: 5,
  wall: 6,
  slate: 7,
  glass: 8,
  tower: 9,
}

export function model() {
  const xyz: number[] = [],
    rgb: number[] = [],
    normals: number[] = [],
    types: number[] = []
  function add(part: THREE.BufferGeometry, paint: number, type = surface.trim, fade = 0) {
    const color = new THREE.Color(paint)
    const p = part.getAttribute('position'),
      n = part.getAttribute('normal')
    for (let i = 0; i < (part.index?.count ?? p.count); i++) {
      const k = part.index ? part.index.getX(i) : i
      const y = p.getY(k)
      const light = 1 - fade * THREE.MathUtils.clamp(1 - y, 0, 1)
      xyz.push(p.getX(k), y, p.getZ(k))
      normals.push(n.getX(k), n.getY(k), n.getZ(k))
      rgb.push(color.r * light, color.g * light, color.b * light)
      types.push(type)
    }
    part.dispose()
  }
  function finish() {
    const shape = new THREE.BufferGeometry()
    shape.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    shape.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3))
    shape.setAttribute('surfaceKind', new THREE.Uint8BufferAttribute(types, 1))
    return shape
  }
  return { add, finish }
}

// The same mipmapped tile supplies salt mottling, mineral grains, and lit
// leaf clusters. A per-instance offset keeps neighbouring trees distinct.
function flecks() {
  const size = 256
  let seed = 78687
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < data.length; i += 4) data[i] = random() * 256
  for (let s = 8; s <= size; s *= 2) {
    const tile = Float32Array.from({ length: s * s }, random)
    const at = (x: number, y: number) => tile[(y % s) * s + (x % s)]
    const mix = THREE.MathUtils.lerp
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = (x * s) / size,
          v = (y * s) / size,
          a = Math.floor(u),
          b = Math.floor(v)
        const n = mix(mix(at(a, b), at(a + 1, b), u - a), mix(at(a, b + 1), at(a + 1, b + 1), u - a), v - b)
        data[(y * size + x) * 4 + 1] += Math.floor(n * 42)
      }
  }
  // Taper each leaf towards both ends. Midtone gaps and bounded highlights
  // keep the canopy free of black pinholes and byte overflow.
  for (let i = 2; i < data.length; i += 4) data[i] = 106
  for (let i = 0; i < 7500; i++) {
    const x = Math.floor(random() * size),
      y = Math.floor(random() * size)
    const angle = random() * Math.PI,
      c = Math.cos(angle),
      s = Math.sin(angle)
    const value = 77 + random() * 129
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const u = dx * c + dy * s,
          v = dy * c - dx * s
        const alpha = Math.min(1, 2 - Math.abs(u) - 0.15 * v * v)
        if (alpha <= 0) continue
        const k = (((x + dx + size) % size) + size * ((y + dy + size) % size)) * 4 + 2
        data[k] += (value + 11 * u - data[k]) * alpha
      }
  }
  const tex = new THREE.DataTexture(data, size, size)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.minFilter = THREE.LinearMipMapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

export function coastalMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true })
  const coastTile = { value: flecks() }
  const season = new THREE.Vector3()
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { coastTile, foliageSeason: { value: season } })
    const vary = 'varying vec3 localP, localN; varying float kind; varying vec2 offsetUV;\n'
    shader.vertexShader =
      vary +
      'attribute float surfaceKind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      kind=surfaceKind;
      localP=position;
      localN=normal;
      offsetUV=vec2(0.);
      #ifdef USE_INSTANCING
        offsetUV=instanceMatrix[3].xz*.43;
        if(kind<1.5) vColor.rgb=color.rgb;
      #endif
    `,
      )
    shader.fragmentShader =
      vary +
      'uniform sampler2D coastTile; uniform vec3 foliageSeason;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 tileUV=localP.xy+localP.z*vec2(.74,.63)+offsetUV;
      // Project each facet along its strongest normal so leaf brush marks
      // stay compact even on horizontal crowns and steep granite faces.
      if(kind>1.5 && kind<5.5) {
        vec3 n=abs(localN);
        tileUV=(n.y>max(n.x,n.z) ? localP.xz : n.x>n.z ? localP.zy : localP.xy)+offsetUV;
      }
      vec3 detail=texture2D(coastTile,tileUV*(kind<3.5?.64:.46)).rgb;
      vec3 base=diffuseColor.rgb;
      float top=normalize(localN).y;
      if(kind>1.5 && kind<4.5) {
        vec3 leafDetail=texture2D(coastTile,(mat2(.8,.6,-.6,.8)*tileUV)*(kind<3.5?.42:.21)).rgb;
        float leaves=clamp(1.05+.68*(detail.b-.53)+.43*(leafDetail.b-.53)+1.13*(leafDetail.g-.49),.63,1.44);
        leaves*=.94+.19*top;
        base*=mix(vec3(.95,1.,1.085),vec3(1.1,1.02,.88),smoothstep(.34,.72,leafDetail.g));
        if(kind>2.5 && kind<3.5) {
          float autumnTint=clamp(base.r*3.5+.5*detail.g,0.,1.);
          vec3 fall=mix(vec3(.54,.094,.022),vec3(.86,.48,.056),autumnTint);
          base=mix(base,fall*(.36+2.*base.g),foliageSeason.y);
          base=mix(base,vec3(.13,.115,.09),foliageSeason.z);
          base*=1.+vec3(.31,.22,-.04)*foliageSeason.x;
        } else if(kind>3.5) {
          float blossom=smoothstep(.52,.66,leafDetail.g)*smoothstep(.48,.7,detail.b);
          base=mix(base,vec3(1.,.61,.035),blossom*(.72+.28*foliageSeason.x)*(1.-foliageSeason.y));
        }
        base*=leaves;
      } else if(kind>4.5 && kind<5.5) {
        float vein=texture2D(coastTile,tileUV*vec2(.27,.96)).g;
        base*=clamp(1.02+1.1*(detail.g-.5)+.27*(detail.r-.5)+1.14*(vein-.5),.55,1.44);
        float moss=smoothstep(.545,.735,detail.g+.18*(detail.b-.5))*smoothstep(.24,.84,top);
        base=mix(base,vec3(.24,.275,.093)*(.56+.84*vein),moss*.64);
      } else if((kind>5.5 && kind<6.5) || kind>8.5) {
        // Horizontal courses are continuous around the taper. Fade mortar
        // below pixel scale so it doesn't shimmer as the camera retreats.
        float row=localP.y*10.+detail.g*.12;
        float course=min(1.,fwidth(row)*1.5);
        float x=(abs(localN.z)>abs(localN.x)?localP.x:localP.z)*4.4;
        if(kind>8.5) x=atan(localP.x,localP.z)*3.1831;
        x+=floor(row)*.5;
        float block=texture2D(coastTile,(floor(vec2(x,row))+.5)/256.).r;
        vec2 edge=abs(fract(vec2(x,row))-.5);
        float mortar=smoothstep(.43,.485,max(edge.x,edge.y))*(1.-course);
        base*=.39+.32*detail.r+.76*detail.g+.14*block-.27*mortar;
      } else if (kind>7.5) {
        base*=.4*localP.y-.5;
      } else if(kind>6.5) {
        float x=localP.x*7.+floor(localP.y*16.)*.5;
        base*=.81+.34*detail.g-.2*smoothstep(.45,.5,abs(fract(x)-.5))*(1.-min(1.,fwidth(x)));
      } else {
        base*=.79+.19*detail.r+.23*detail.g;
      }
      if(kind>1.5 && kind<7.5) {
        float snow=foliageSeason.z*smoothstep(.35,.9,top+.85*(detail.g-.5));
        base=mix(base,vec3(.79,.86,.89),snow);
      }
      diffuseColor.rgb=base;
    `,
      )
  }
  return {
    material,
    season: (name: string) => {
      season.set(+(name === 'spring'), +(name === 'autumn'), +(name === 'winter'))
    },
  }
}
