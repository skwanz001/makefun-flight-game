// The aeroplane: what it looks like from the chase camera, and how it flies.
// Physics lives here; rules about rings, landings and crashes live in world.js.
import { KNOT_FPS, PLANE } from './config.js';

/** A fresh plane sitting on the home runway, engine idling, facing north. */
export function createPlane() {
  return {
    x: 0,
    y: 26,
    z: -200,
    heading: 0,
    pitch: 0,
    bank: 0,
    speedKts: 0,
    throttle: 0,
    fuel: 100,
    verticalSpeedFps: 0,
    propAngle: 0,
    stalled: false,
    onGround: true,
  };
}

/**
 * One fixed step of flight. `stick` is { bank: -1..1, pitch: -1..1, throttle: -1..1,
 * brake: boolean } and `wind` is the sideways gust in feet per second this step.
 * Speed chases the throttle, the bank turns the heading, the pitch trades speed
 * for altitude, and below stall speed the wing gives up and the nose drops.
 */
export function stepPlane(plane, stick, wind, dt) {
  plane.throttle = Math.max(0, Math.min(1, plane.throttle + stick.throttle * PLANE.throttleRate * dt));
  if (stick.brake) plane.throttle = Math.max(0, plane.throttle - 1.4 * dt);

  const speedTarget = plane.throttle * PLANE.maxSpeedKts;
  const accel = plane.onGround ? 55 : 26;
  plane.speedKts += Math.max(-34 * dt, Math.min(accel * dt, speedTarget - plane.speedKts));
  if (plane.speedKts < 0) plane.speedKts = 0;

  plane.stalled = !plane.onGround && plane.speedKts < PLANE.stallKts;
  const authority = plane.stalled ? 0.35 : 1;
  const targetBank = stick.bank * PLANE.maxBank * authority;
  plane.bank += Math.max(-PLANE.rollRate * dt, Math.min(PLANE.rollRate * dt, targetBank - plane.bank));
  const targetPitch = stick.pitch * PLANE.maxPitch * authority;
  plane.pitch += Math.max(-PLANE.pitchRate * dt, Math.min(PLANE.pitchRate * dt, targetPitch - plane.pitch));

  // A banked wing turns: turn rate grows with bank and falls with speed.
  const speedFps = plane.speedKts * KNOT_FPS;
  const turnRate = plane.onGround ? 0 : (9.81 * 3.28084 * Math.tan(plane.bank)) / Math.max(speedFps, 60);
  plane.heading += turnRate * dt;

  // Climb comes from pitch and speed; a stalled wing sinks instead of climbing.
  // Rolling on the runway neither climbs nor sinks: the ground holds the plane.
  const climb = plane.onGround
    ? 0
    : plane.stalled
      ? -26
      : Math.sin(plane.pitch) * speedFps * 0.92 - (plane.speedKts < 105 ? (105 - plane.speedKts) * 0.55 : 0);
  plane.verticalSpeedFps = climb;
  plane.y += climb * dt;
  if (plane.y < 0) plane.y = 0;

  const sin = Math.sin(plane.heading);
  const cos = Math.cos(plane.heading);
  plane.x += sin * speedFps * dt + wind * dt;
  plane.z += cos * speedFps * dt;
  plane.propAngle += (4 + plane.throttle * 26) * dt;

  // Fuel burns with the throttle; idling on the ground sips almost nothing.
  const burn = plane.onGround ? 0.05 : PLANE.fuelBurn * (0.35 + 0.65 * plane.throttle);
  plane.fuel = Math.max(0, plane.fuel - burn * dt);
  if (plane.fuel <= 0 && plane.throttle > 0.12) plane.throttle = 0.12;
  return plane;
}

/** Where the plane's nose points on the compass, 0-360, north up. */
export function headingDegrees(plane) {
  const degrees = ((plane.heading * 180) / Math.PI) % 360;
  return (degrees + 360) % 360;
}

/** Draw the plane from behind, banking with `plane.bank`, at screen position (cx, cy). */
export function drawPlane(ctx, plane, cx, cy, scale) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.bank * 0.9);
  ctx.scale(scale, scale);
  const body = '#e8543f';
  const wing = '#c9402e';
  const trim = '#f6f1e3';
  const glass = '#bfe3f2';

  // Shadow on the ground is drawn by the renderer; here is the machine itself.
  // Tailplane first, so the fuselage overlaps it.
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-58, 6);
  ctx.lineTo(58, 6);
  ctx.lineTo(44, 16);
  ctx.lineTo(-44, 16);
  ctx.closePath();
  ctx.fill();

  // Main wing, swept slightly back, with white tips.
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-118, -6);
  ctx.lineTo(118, -6);
  ctx.lineTo(104, 10);
  ctx.lineTo(-104, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-118, -6, 12, 16);
  ctx.fillRect(106, -6, 12, 16);

  // Fuselage: a tapered body with a cream cheatline.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.quadraticCurveTo(20, -30, 16, 6);
  ctx.lineTo(12, 34);
  ctx.quadraticCurveTo(0, 42, -12, 34);
  ctx.lineTo(-16, 6);
  ctx.quadraticCurveTo(-20, -30, 0, -58);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(-16, -2, 32, 5);

  // Cockpit glass and the pilot's helmet.
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.ellipse(0, -34, 11, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c3e50';
  ctx.beginPath();
  ctx.arc(0, -30, 5, 0, Math.PI * 2);
  ctx.fill();

  // Spinner and the blurred prop disc.
  ctx.fillStyle = '#f6f1e3';
  ctx.beginPath();
  ctx.arc(0, -58, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.22 + plane.throttle * 0.2;
  ctx.strokeStyle = '#d8d2c2';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, -58, 34, 7, plane.propAngle % Math.PI, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Navigation lights: red left, green right, white tail.
  ctx.fillStyle = '#ff5b4d';
  ctx.beginPath();
  ctx.arc(-116, -2, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7ddc7d';
  ctx.beginPath();
  ctx.arc(116, -2, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 40, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
