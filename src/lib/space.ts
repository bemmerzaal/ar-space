import { BackSide, Mesh, ShaderMaterial, SphereGeometry, type Camera } from 'three'

/**
 * De ruimte: een sterrenhemel die om de kijker heen staat.
 * In AR vult hij alleen het plafond, zodat je de tafel en de kamer blijft zien.
 */
export class Space extends Mesh<SphereGeometry, ShaderMaterial> {
  constructor(whole: boolean) {
    super(new SphereGeometry(1, 48, 32), new ShaderMaterial({
      side: BackSide, transparent: true, depthWrite: false,
      uniforms: { amount: { value: 0 }, whole: { value: whole ? 1 : 0 }, time: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 d;
        void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = vec4(p.xy, p.w * 0.99999, p.w); }`,
      fragmentShader: /* glsl */ `
        uniform float amount, whole, time; varying vec3 d;
        vec3 h3(vec3 p) { p = fract(p * vec3(443.897, 441.423, 437.195)); p += dot(p, p.yzx + 19.19); return fract((p.xxy + p.yxx) * p.zyx); }
        float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float s = 0.0;
          for (int k = 0; k < 8; k++) { vec3 o = vec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); vec3 w = mix(1.0 - f, f, o); s += w.x * w.y * w.z * h3(i + o).x; } return s; }
        vec3 stars(vec3 q, float grid, float share) {
          vec3 p = q * grid, i = floor(p); vec3 r = h3(i + 7.0); if (r.x > share) return vec3(0.0);
          vec3 c = i + 0.3 + 0.4 * h3(i + 31.0); float l = length(p - c), s = 0.05 + 0.13 * r.y * r.y;
          float tw = 0.85 + 0.15 * sin(time * (1.0 + r.z * 3.0) + r.y * 40.0);
          return mix(vec3(0.75, 0.84, 1.0), vec3(1.0, 0.86, 0.7), r.z) * smoothstep(s, 0.0, l) * tw * (0.5 + 1.2 * r.y);
        }
        void main() {
          vec3 q = normalize(d);
          float up = q.y;
          float a = amount * mix(smoothstep(0.02, 0.62, up + 0.25 * (amount - 1.0)), 1.0, whole);
          if (a < 0.004) discard;
          float band = exp(-pow(dot(q, normalize(vec3(0.5, 0.35, 0.8))) * 3.2, 2.0));
          float dust = noise(q * 5.0) * 0.6 + noise(q * 12.0) * 0.4;
          vec3 c = vec3(0.004, 0.006, 0.012) + band * dust * dust * vec3(0.045, 0.05, 0.07);
          // Een dunne blauwe rand waar de lucht ophoudt
          float rim = mix(0.0, -0.2, whole), high = up - rim;
          c += vec3(0.03, 0.11, 0.26) * exp(-abs(high) * mix(9.0, 16.0, amount)) * mix(1.0, 0.8, amount);
          if (high > 0.0) c += (stars(q, 38.0, 0.3) + stars(q.yzx, 80.0, 0.25 + 0.3 * band) * 0.55) * smoothstep(0.0, 0.1, high);
          else {
            // De aarde onder je: zee, land en wolken, vager naar de rand
            vec2 g = q.xz / max(0.12, -q.y) * 1.6; vec3 s = vec3(g, 1.0 + time * 0.012);
            float land = smoothstep(0.52, 0.6, noise(s * 0.55 + 4.0) * 0.7 + noise(s * 1.9) * 0.3);
            float cloud = smoothstep(0.46, 0.78, noise(s * 1.3 + 9.0) * 0.55 + noise(s * 3.4) * 0.3 + noise(s * 8.0) * 0.15);
            vec3 e = mix(vec3(0.012, 0.06, 0.15), vec3(0.09, 0.10, 0.05), land); e = mix(e, vec3(0.62, 0.66, 0.70), cloud * 0.85);
            c = mix(e, vec3(0.10, 0.27, 0.52), exp(high * 6.5) * 0.9);
          }
          gl_FragColor = vec4(c, a * mix(0.93, 1.0, whole));
          #include <colorspace_fragment>
        }`,
    }))
    this.frustumCulled = false
    this.renderOrder = -20
    this.visible = false
  }

  set(amount: number, time: number, _camera?: Camera) {
    this.visible = amount > 0.004
    this.material.uniforms.amount.value = amount
    this.material.uniforms.time.value = time
  }
}
