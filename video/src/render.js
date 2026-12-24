// 떨림 없는 부드러운 화면: 크게 그린 뒤 곱게 줄이고, 은은한 빛 번짐을 더한다
import * as THREE from 'three';
// 그림자: 화면 점마다 무작위로 흔드는 기본 방식 대신, 고정된 16개 표본으로 고르게 번지게 함
{
  const k = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[k];
  const a = src.indexOf('float phi = interleavedGradientNoise'), b = src.indexOf('* 0.2;', a);
  if (a < 0 || b < 0) throw new Error('three.js 그림자 코드가 바뀌어 수정이 필요합니다');
  THREE.ShaderChunk[k] = src.slice(0, a) + `shadow = 0.0;
				for ( int i = 0; i < 16; i ++ ) shadow += texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( i, 16, 0.6 ) * radius, shadowCoord.z ) );
				shadow *= 0.0625;` + src.slice(b + 6);
}
export function createRenderer2x(renderer) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { t: { value: rt.texture }, px: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D t;uniform vec2 px;varying vec2 u;
      void main(){
        vec3 c=vec3(0.);float w=0.;
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float k=(x==0?1.:.42)*(y==0?1.:.42);c+=textureLod(t,u+vec2(x,y)*px*.55,0.).rgb*k;w+=k;}
        c/=w;
        vec3 g=vec3(0.);float gw=0.;
        for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){float k=exp(-float(x*x+y*y)*.35);g+=textureLod(t,u+vec2(x,y)*px*9.,4.).rgb*k;gw+=k;}
        g/=gw; c=mix(c,max(c,g),.16);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), cam = new THREE.Camera(), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);
  return {
    setSize(w, h, ss) { rt.setSize(Math.round(w * ss), Math.round(h * ss)); mat.uniforms.px.value.set(1 / w, 1 / h); },
    render(scene, camera) { renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(sc, cam); },
  };
}
