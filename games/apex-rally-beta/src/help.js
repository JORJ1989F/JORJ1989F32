// Driving help. The physics (physics.js, realism.js) are not touched: this only changes what the driver's hands and feet ask
// for, and steadies a car that is turning faster than the front wheels point. "Off" is the original driving, bit for bit.
//   steer  adds opposite lock in a slide, towards the way the car is really travelling
//   yaw    calms rotation the driver did not ask for (never with the handbrake on: a handbrake turn stays a handbrake turn)
//   power  eases the throttle while the driven wheels only spin
//   brake  eases the brakes while the wheels are locked
//   keys   how much slower the wheel goes over at speed when steering with keys, which can only say "all" or "nothing"
// Produced by Jack Orville Rose Jr
export const HELP = {
  off: { name: 'Off', steer: 0, yaw: 0, power: 0, brake: 0, keys: 0 },
  some: { name: 'Some', steer: 0.55, yaw: 1.6, power: 0.45, brake: 0.4, keys: 0.45 },
  full: { name: 'A lot', steer: 0.9, yaw: 3.4, power: 0.75, brake: 0.65, keys: 0.6 },
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
let cut = 0, ease = 0;
export function help(veh, inp, dt, level) {
  const H = HELP[level] || HELP.some; if (!H.steer || inp.hold) { cut = ease = 0; return; }
  const f = veh.fwdFlat, v = veh.vel, along = v.x * f.x + v.z * f.z, left = v.x * f.z - v.z * f.x, sp = Math.hypot(v.x, v.z);
  let on = 0, spin = 0, lock = 0; for (const w of veh.wheels) { if (w.contact) on++; spin = Math.max(spin, w.spinSlip || 0); lock = Math.max(lock, w.lock || 0); }
  if (along > 5 && on >= 2) {
    const slide = Math.atan2(left, along), k = clamp((along - 5) / 8, 0, 1);
    // a few degrees of slide is how a rally car turns: help starts past that
    const past = Math.sign(slide) * Math.max(0, Math.abs(slide) - 0.09);
    if (!inp.hb) {
      inp.steer = clamp(inp.steer + past * 2.6 * H.steer * k, -1, 1);
      const grip = 9.81 * (veh.wheels[2].mu || 0.8) * veh.grip * 1.15, want = clamp(sp * Math.tan(veh.steerAngle) / veh.dims.wb, -grip / sp, grip / sp), extra = veh.ang.y - want;
      if (Math.abs(extra) > 0.12 && (Math.sign(extra) === Math.sign(veh.ang.y) || Math.abs(want) < 0.05)) veh.ang.y -= (extra - Math.sign(extra) * 0.12) * Math.min(0.5, H.yaw * k * dt);
    }
  }
  cut += (clamp((spin - 0.3) * 1.7, 0, 1) - cut) * Math.min(1, dt * 9); ease += (clamp((lock - 0.25) * 1.8, 0, 1) - ease) * Math.min(1, dt * 14);
  if (veh.gear !== -1) { if (along > 3) inp.throttle *= 1 - cut * H.power; if (along > 4 && !inp.hb) inp.brake *= 1 - ease * H.brake; }
}
