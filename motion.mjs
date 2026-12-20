// Height, width, flow rate, turbulence, exposure, embers, blue fraction, red shift.
export const profiles = {
  idle:     [.97, 1.00, .86, 1.00, 1.00, .45, 0, 0],
  ready:    [1.04, .95, 1.04, .93, 1.12, .60, 0, 0],
  typing:   [1.00, .97, 1.20, 1.20, 1.10, .72, 0, 0],
  thinking: [1.02, .78, 1.18, .75, 1.06, .28, 1, 0],
  acting:   [1.05, 1.06, 1.38, 1.12, 1.32, 1, 1, 0],
  approval: [.82, .94, .54, .72, .94, .06, 0, -.28],
  success:  [1.03, 1.06, 1.12, .95, 1.38, 1, 0, -.48],
  error:    [.67, 1.00, .58, 1.12, .75, .15, 0, .78],
};

const { sin, cos, min, max, floor, exp } = Math;
const clamp = n => min(1, max(0, n));
const depth = 16;
let field;

// Seamless volume of coherent noise. Each octave doubles the spatial frequency.
// The volume is shared by every flame, including the compact one.
function turbulence() {
  if (field) return field;
  field = new Float32Array(128 * 128 * depth);
  let seed = 731;
  for (let n = 4; n <= 64; n *= 2) {
    const nz = min(depth, n / 2);
    const cells = Float32Array.from({length:n*n*nz}, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed / 2147483648 - 1) * (4/n) ** .95;
    });
    const smooth = f => f*f*(3-2*f);
    for (let k = 0; k < depth; k++) {
      const z = k * nz / depth, z0 = floor(z), z1 = (z0+1)%nz, fz = smooth(z-z0);
      for (let j = 0; j < 128; j++) {
        const y = j*n/128, y0 = floor(y), y1 = (y0+1)%n, fy = smooth(y-y0);
        for (let i = 0; i < 128; i++) {
          const x = i*n/128, x0 = floor(x), x1 = (x0+1)%n, fx = smooth(x-x0);
          const a = (z0*n+y0)*n, b = (z0*n+y1)*n;
          const c = (z1*n+y0)*n, d = (z1*n+y1)*n;
          field[(k*128+j)*128+i] +=
            (1-fz)*((1-fy)*(cells[a+x0]*(1-fx)+cells[a+x1]*fx)+fy*(cells[b+x0]*(1-fx)+cells[b+x1]*fx))+
            fz*((1-fy)*(cells[c+x0]*(1-fx)+cells[c+x1]*fx)+fy*(cells[d+x0]*(1-fx)+cells[d+x1]*fx));
        }
      }
    }
  }
  return field;
}

// Fit the brightness of translucent gas to a display. Use separate ramps for
// incandescent fuel and the blue reaction zone. Interpolate in emitted light.
function palette(table, blue, red) {
  for (let i = 0; i < 1024; i++) {
    const v = i / 256;
    const warm = max(0, v - .14*red);
    const r = 1;
    const g = 1-exp(-(warm*warm*1.18+warm*.39)*(1-.84*red));
    const b = 1-exp(-(warm**4)*.085*(1-red)**2);
    table[i*4] = 255 * (r + blue * (1-exp(-v*v*.37)-r));
    table[i*4+1] = 255 * (g + blue * (1-exp(-v*1.55)-g));
    table[i*4+2] = 255 * (b + blue * (1-b));
    table[i*4+3] = 255 * (1-exp(-v*4.3));
  }
}

export function createRenderer(size) {
  const noise = turbulence();
  const row = new Float32Array(size);
  const exposure = new Float32Array(size*size);
  const table = new Uint8ClampedArray(4096);
  const alpha = new Uint8ClampedArray(1024);
  for (let i=0; i<alpha.length; i++) alpha[i] = 255*(1-exp(-i*4.3/2048));
  let lastBlue, lastRed;

  return function render(pixels, profile, t, burst = 0, persistence = 0) {
    const [height,width,,draft,power,sparks,blue,red] = profile;
    if (blue !== lastBlue || red !== lastRed) {
      palette(table, blue, red);
      lastBlue = blue;
      lastRed = red;
    }
    const scale = min(1.06, height + burst*.07);
    const dx = 1/(size*width);
    const x0 = (.5-size/2)*dx;
    const flow = t * 34;
    const sway = .048*sin(2.7*t) + .027*cos(4.1*t);
    for (let j = 0; j < size; j++) {
      const y = (.956-(j+.5)/size)/scale;
      const flare = clamp(y*4.2);
      const bend = draft*y*(.098*sin(9*y-3*t)+sway);
      const base = clamp(y*5);
      const radius = .352 * Math.sqrt(max(0,base*(2-base))) * (1.08-y*1.19);
      const falloff = clamp((.915-y)*5) * clamp(y*18);
      const amp = draft * (.009+.101*flare)*clamp((1-y)*3.1);
      row.fill(0);
      if (falloff > 0) {
        // Integrate emissive shells along the viewing ray. The flanking
        // plumes start at different depths and curl back toward the axis.
        for (let k = 0; k < depth; k++) {
          const z = (k+.5-depth/2)*.043;
          const center = bend + .026*sin(z*8+6*y-3*t)*flare;
          const u = 72 + 9*sin(t*1.7+y*4+z*3) + t*7;
          const v = y*84-flow+5*sin(y*8-3.2*t+z*5);
          const fy = v-floor(v);
          const ia = k*16384 + (floor(v)&127)*128;
          const ib = k*16384 + ((floor(v)+1)&127)*128;
          const side = .163 + .024*sin(10*y-3.3*t+z*4)+.083*flare-.115*y;
          const swirl = .036*sin(13*y-4*t-2*z)*flare;
          const left = .113 - y*.196 - (z+.09)*(z+.09)*5.3 - .24*(1-base)**2;
          const right = .11 - y*.211 - (z-.09)*(z-.09)*5.3 - .24*(1-base)**2;
          const rr = radius - z*z/(radius+.028)*.72;
          for (let i=0; i<size; i++) {
            const x = x0+i*dx;
            const a = u+x*149;
            const fx = a-floor(a), m = floor(a)&127, n = (m+1)&127;
            const f = (noise[ia+m]*(1-fx)+noise[ia+n]*fx)*(1-fy)
              + (noise[ib+m]*(1-fx)+noise[ib+n]*fx)*fy;
            const off = x-center;
            const flank = max(left-Math.abs(x+side-swirl), right-Math.abs(x-side-swirl));
            const d = max(rr-Math.abs(off)*(1.02+y*.69), flank) + f*amp;
            if (d < -.055) continue;
            const shell = (d-.01)*35;
            const skin = max(0,1-shell*shell);
            const core = clamp((d+.012)*11);
            const emission = .4*skin*skin + core*(.205+d*1.3) + .036*clamp(1+d*18);
            row[i] += emission;
          }
        }
      }
      const factor = falloff * power * (1.05-.51*y) * (.26+.016*sin(5.6*t-9*y)+burst*.055);
      const edge = clamp(min(j,size-1-j)*20/size);
      for (let i=0; i<size; i++) {
        const x = x0+i*dx;
        const halo = .070 * exp(-17*(x*x+(y-.28)**2));
        const value = (row[i]*factor + halo) * edge * clamp(min(i,size-1-i)*16/size);
        // Short exposure softens the movement of fine, fast filaments.
        const pixel = j*size+i;
        const energy = value + (exposure[pixel]-value)*persistence;
        exposure[pixel] = energy;
        const q = min(1023,floor(energy*256))*4;
        const index = pixel*4;
        pixels[index] = table[q];
        pixels[index+1] = table[q+1];
        pixels[index+2] = table[q+2];
        pixels[index+3] = energy < .5 ? alpha[floor(energy*2048)] : table[q+3];
      }
    }
    // Small rising embers, fading before they reach the rim.
    for (let i=0; i<7; i++) {
      const age = (t*(.72+.065*i)+i*.41)%1;
      const cx = (.5 + (i%2 ? -1:1)*(.28+.055*sin(i*8+age*5)-age*.13))*size;
      const cy = (.72-scale*age*.65)*size;
      const r = size*(.013-age*.008);
      for (let v=max(0,floor(cy-3*r));v<min(size,cy+3*r);v++) {
        for (let u=max(0,floor(cx-2*r));u<min(size,cx+2*r);u++) {
          const w = exp(-((cx-u-.5)**2+.38*(cy-v-.5)**2)/(r*r))*sparks*sin(age*Math.PI);
          const idx = (v*size+u)*4;
          if (pixels[idx+3] >= 255*w) continue;
          pixels[idx] = 255-blue*130;
          pixels[idx+1] = 185+blue*45;
          pixels[idx+2] = 70+blue*185;
          pixels[idx+3] = 255*w;
        }
      }
    }
  };
}
