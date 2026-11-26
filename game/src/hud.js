// The instruments: altitude, speed and heading on the HUD, the fuel and
// throttle gauges, the artificial horizon, and the warnings a pilot actually
// reads. Drawn in the same dawn palette as the world, nothing flashing neon.
import { FIELD, PALETTE } from './config.js';
import { headingDegrees } from './aircraft.js';
import { legRunway } from './world.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, str, x, y, size = 11) {
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(str, x, y);
}

function value(ctx, str, x, y, size = 26, colour = PALETTE.hudText) {
  ctx.fillStyle = colour;
  ctx.font = `700 ${size}px ui-monospace, "SF Mono", Menlo, monospace`;
  ctx.textAlign = 'left';
  ctx.fillText(str, x, y);
}

function bar(ctx, x, y, w, h, fraction, colour, track = 'rgba(246, 241, 227, 0.18)') {
  ctx.fillStyle = track;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
}

/** The compass tape across the top: ticks, cardinal letters, and the heading bug. */
function compassTape(ctx, heading) {
  const cx = FIELD.width / 2;
  const y = 26;
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - 190, 6, 380, 34);
  ctx.clip();
  const letters = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };
  for (let deg = Math.floor((heading - 60) / 10) * 10; deg <= heading + 60; deg += 10) {
    const norm = ((deg % 360) + 360) % 360;
    const dx = (deg - heading) * 3.1;
    const x = cx + dx;
    const major = norm % 30 === 0;
    ctx.strokeStyle = major ? PALETTE.hudText : PALETTE.hudDim;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.lineTo(x, y + (major ? 22 : 18));
    ctx.stroke();
    if (major) {
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(letters[norm] ?? String(norm / 10), x, y + 10);
    }
  }
  ctx.restore();
  ctx.fillStyle = PALETTE.hudAmber;
  ctx.beginPath();
  ctx.moveTo(cx - 6, y + 24);
  ctx.lineTo(cx + 6, y + 24);
  ctx.lineTo(cx, y + 31);
  ctx.closePath();
  ctx.fill();
}

/** A small artificial horizon: sky, ground, and the wings staying level. */
function artificialHorizon(ctx, plane, x, y, r) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.bank);
  ctx.translate(0, plane.pitch * r * 1.6);
  ctx.fillStyle = '#7fa8c9';
  ctx.fillRect(-r, -r, r * 2, r);
  ctx.fillStyle = '#4d8a4f';
  ctx.fillRect(-r, 0, r * 2, r);
  ctx.strokeStyle = PALETTE.hudText;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = PALETTE.hudAmber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r - 4, 0);
  ctx.lineTo(-r * 0.35, 0);
  ctx.moveTo(r * 0.35, 0);
  ctx.lineTo(r + 4, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** The whole HUD for one frame of play. `time` drives the warning blink. */
export function drawHud(ctx, state, time) {
  const plane = state.plane;
  const mission = state.mission;
  const heading = headingDegrees(plane);

  compassTape(ctx, heading);

  // Altitude, speed, heading: the three numbers the bounty asks to be lit.
  panel(ctx, 18, 52, 168, 66);
  label(ctx, 'ALTITUDE', 30, 70);
  value(ctx, `${Math.round(plane.y)}`, 30, 102, 26, plane.y < 120 && !plane.onGround ? PALETTE.hudRed : PALETTE.hudText);
  const altWidth = ctx.measureText(`${Math.round(plane.y)}`).width;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('FT', 30 + altWidth + 10, 102);

  panel(ctx, 18, 128, 168, 66);
  label(ctx, 'AIRSPEED', 30, 146);
  value(ctx, `${Math.round(plane.speedKts)}`, 30, 178, 26, plane.stalled ? PALETTE.hudRed : PALETTE.hudText);
  const speedWidth = ctx.measureText(`${Math.round(plane.speedKts)}`).width;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('KT', 30 + speedWidth + 10, 178);

  panel(ctx, 18, 204, 168, 66);
  label(ctx, 'HEADING', 30, 222);
  value(ctx, `${String(Math.round(heading)).padStart(3, '0')}°`, 30, 254, 26);

  // Vertical speed under the three dials.
  const vsi = plane.verticalSpeedFps;
  panel(ctx, 18, 280, 168, 44);
  label(ctx, 'VERT SPEED', 30, 298);
  value(ctx, `${vsi >= 0 ? '+' : ''}${Math.round(vsi)}`, 30, 322, 20, vsi < -12 ? PALETTE.hudRed : PALETTE.hudText);

  // Mission, score, rings and lives, top right.
  panel(ctx, FIELD.width - 268, 52, 250, 104);
  label(ctx, `MISSION ${mission.index + 1} · ${mission.mission.name.toUpperCase()}`, FIELD.width - 256, 74, 11);
  value(ctx, `${state.score}`, FIELD.width - 256, 106, 26, PALETTE.hudAmber);
  const scoreWidth = ctx.measureText(`${state.score}`).width;
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText('PTS', FIELD.width - 256 + scoreWidth + 10, 106);
  let objective = '';
  if (mission.rings.length > 0) {
    objective = mission.mission.id === 'storm-courier' && mission.courseClear
      ? 'Land on the home runway'
      : `Rings ${mission.ringsPassed} / ${mission.rings.length}`;
  } else {
    const runway = legRunway(mission.mission, mission.leg);
    objective = `Land: ${runway.island === 'home' ? 'home runway' : 'Pulau ' + runway.island}`;
  }
  label(ctx, objective, FIELD.width - 256, 134, 12);
  const lives = '●'.repeat(state.lives) + '○'.repeat(Math.max(0, 3 - state.lives));
  ctx.fillStyle = PALETTE.hudRed;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(lives, FIELD.width - 256, 152);

  // Fuel and throttle, bottom left.
  panel(ctx, 18, FIELD.height - 118, 240, 100);
  label(ctx, 'FUEL', 30, FIELD.height - 96);
  bar(ctx, 30, FIELD.height - 88, 216, 12, plane.fuel / 100, plane.fuel < 25 ? PALETTE.hudRed : PALETTE.hudGreen);
  value(ctx, `${Math.round(plane.fuel)}%`, 30, FIELD.height - 58, 18, plane.fuel < 25 ? PALETTE.hudRed : PALETTE.hudText);
  label(ctx, 'THROTTLE', 30, FIELD.height - 40);
  bar(ctx, 30, FIELD.height - 34, 216, 10, plane.throttle, PALETTE.hudAmber);

  // Artificial horizon, bottom right.
  panel(ctx, FIELD.width - 128, FIELD.height - 118, 110, 100);
  artificialHorizon(ctx, plane, FIELD.width - 73, FIELD.height - 68, 34);

  // Warnings, centre-top under the banner line: blink, but only the true ones.
  const warnings = [];
  if (plane.stalled) warnings.push('STALL');
  if (!plane.onGround && plane.y < 120) warnings.push('PULL UP');
  if (plane.fuel < 25) warnings.push('LOW FUEL');
  if (warnings.length > 0 && Math.sin(time * 8) > -0.3) {
    ctx.fillStyle = PALETTE.hudRed;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(warnings.join('  ·  '), FIELD.width / 2, 258);
  }

  // Next-ring distance, a small line under the compass when rings remain.
  const next = mission.rings.find((ring) => !ring.passed && !ring.missed);
  if (next) {
    const dist = Math.hypot(next.x - plane.x, next.y - plane.y, next.z - plane.z);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`NEXT RING ${Math.round(dist / 100) / 10} NM`, FIELD.width / 2, 58);
  }
}
