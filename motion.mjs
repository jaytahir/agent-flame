// Silhouette, draft, speed, lateral drift, blue veil, sparks and three color stops.
// Values are art direction for an indicator, not a combustion simulation.
export const profiles = {
  idle:     [0.89, 1.00, 0.85, 0.78, 0.06, 0.30, "#ff4215", "#ff9910", "#ffe442"],
  ready:    [0.98, 0.96, 1.05, 0.64, 0.20, 0.55, "#ff5412", "#ffab13", "#fff16a"],
  typing:   [0.94, 0.93, 1.35, 1.10, 0.32, 0.58, "#ff6412", "#ffbd16", "#fff391"],
  thinking: [0.95, 0.80, 1.38, 0.60, 0.90, 0.22, "#395bff", "#189fff", "#67faff"],
  acting:   [1.00, 1.04, 1.85, 1.26, 1.00, 0.92, "#0664fc", "#00bdff", "#b4ffff"],
  approval: [0.77, 0.94, 0.52, 0.30, 0.11, 0.00, "#ef7112", "#ffb20c", "#ffdc56"],
  success:  [0.97, 1.06, 1.16, 0.78, 0.60, 1.00, "#ff7814", "#ffc81b", "#fffcaf"],
  error:    [0.60, 1.00, 0.53, 0.46, 0.00, 0.02, "#cb2727", "#f44b20", "#ff9635"],
};

const { sin, cos } = Math;

// A wave starts at the shoulders and travels up into the tip. Further from
// the anchored foot, the draft has more leverage and the tip trails behind.
export function frame([height, width, , drift, veil, sparks], t, burst = 0) {
  const wave = y => drift * (sin(t * 4.2 - y) * 2.6 + cos(t * 6.9 - 1.6 * y) * 1.1);
  const lick = y => sin(t * 5.3 - y) + .45 * sin(t * 9.4 - y * 1.7);
  const tip = 22 + wave(3) + 1.8 * sin(t * 2.1);
  const crown = 25 + wave(1.7);
  const low = 24 + wave(.4) * .43;
  const left = 11 + wave(2) * .65;
  const right = 36 + wave(2.7) * .70;
  const rise = Math.max(1.1, 4 + lick(2) * 1.55 - 3 * burst);
  const a = 14 + lick(0) * 2.6 - burst * 4;
  const b = 15 + lick(3.8) * 3.1 - burst * 5;
  const outer = `M24 46 C11 46 5 38 5 29 C5 22 ${left+3} ${a+7} ${left} ${a}
    Q${left+6} ${a+4} 16 24 C16 16 ${crown+4} 14 ${tip} ${rise}
    C${tip+11} ${rise+6} ${crown+9} 16 30 22 Q${right} 20 ${right} ${b}
    C${right+3} ${b+3} 43 23 43 29 C43 38 37 46 24 46Z`;
  const inner = `M24 45 C13 45 8 34 14 25 Q14 29 18 30
    C16 23 ${low+5} 21 ${crown-2} ${14+lick(1.6)*2}
    Q${crown+7} 20 29 29 Q34 27 34 ${24+lick(.1)*2}
    C40 36 34 45 24 45Z`;
  const light = `M24 44 C15 44 17 34 ${low-3} 31 Q${low+1} 27 ${low} ${25+lick(0)*2}
    C${low+10} 36 31 44 24 44Z`;
  const h = Math.min(1, height + burst * .19 + .021 * lick(.4));
  const w = width + burst * .04 - .018 * lick(1);
  return {
    outer, inner, light, veil,
    transform: `translate(24 46) scale(${w} ${h}) translate(-24 -46)`,
    motes: [0, 1, 2].map(i => {
      const p = (t * (.44 + .09 * i) + i * .41) % 1;
      const x = (i === 1 ? 37 : i === 2 ? 17 : 9) + sin(5*p + i*2) * 2;
      return [x, 21 - 19*p, (1.3 - .75*p), sparks * sin(Math.PI*p) ** 2];
    }),
  };
}
