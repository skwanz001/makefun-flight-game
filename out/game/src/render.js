// Everything the eye sees: the dawn sky, the sea, the islands, the runway, the
// rings, the aeroplane, and every screen around the flying. One job: paint the
// state the world hands it. The instruments themselves live in hud.js.
import { FIELD, MISSIONS, PALETTE } from './config.js';
import { drawPlane } from './aircraft.js';
import { focalLength, heightAt, ISLANDS, makeCamera, project, RUNWAYS } from './terrain.js';
import { drawHud } from './hud.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_BRIEF = 'brief';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_MISSION = 'mission';
export const SCREEN_OVER = 'over';
export const SCREEN_CAMPAIGN = 'campaign';

const SUN_BEARING = 0.9; // Dawn sun sits east of north, low over the strait.

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let time = 0;

  function fitCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
  }

  function frameScale() {
    return Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
  }

  function beginFrame() {
    fitCanvas();
    const scale = frameScale();
    ctx.setTransform(scale, 0, 0, scale, (canvas.width - FIELD.width * scale) / 2, (canvas.height - FIELD.height * scale) / 2);
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  }

  function horizonY(plane) {
    return FIELD.height * 0.42 - plane.pitch * 420;
  }

  function drawSky(plane, horizon) {
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.62, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FIELD.width, horizon + 1);

    // The sun: low, warm, and placed by its bearing against the heading.
    const rel = SUN_BEARING - plane.heading;
    const sunX = FIELD.width / 2 + Math.tan(rel) * focalLength() * 0.9;
    const sunY = horizon - 46 + plane.pitch * 300;
    if (sunX > -120 && sunX < FIELD.width + 120) {
      const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
      glow.addColorStop(0, 'rgba(255, 243, 196, 0.95)');
      glow.addColorStop(0.25, 'rgba(255, 217, 138, 0.55)');
      glow.addColorStop(1, 'rgba(255, 217, 138, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sunX - 150, sunY - 150, 300, 300);
      ctx.fillStyle = PALETTE.sunCore;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
      ctx.fill();
    }

    // A thin haze band where the sky meets the sea.
    ctx.fillStyle = 'rgba(246, 201, 138, 0.35)';
    ctx.fillRect(0, horizon - 6, FIELD.width, 12);
  }

  function drawSea(plane, horizon, camera) {
    const sea = ctx.createLinearGradient(0, horizon, 0, FIELD.height);
    sea.addColorStop(0, PALETTE.seaFar);
    sea.addColorStop(1, PALETTE.seaNear);
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizon, FIELD.width, FIELD.height - horizon);
    // Standing on land, the near ground is grass down to a thin sea band at
    // the horizon: the shore is thousands of feet away in every direction, so
    // the ground fills the frame and the sea is only a line where it meets
    // the sky. The gradient keeps the distant islands sitting on water.
    if (camera && heightAt(camera.x, camera.z) > 0) {
      const ground = ctx.createLinearGradient(0, horizon, 0, FIELD.height);
      ground.addColorStop(0, PALETTE.seaFar);
      ground.addColorStop(0.12, PALETTE.grass);
      ground.addColorStop(1, PALETTE.grassDark);
      ctx.fillStyle = ground;
      ctx.fillRect(0, horizon, FIELD.width, FIELD.height - horizon);
    }
    // Sun glitter: a few short dashes that shimmer with time, under the sun.
    const rel = SUN_BEARING - plane.heading;
    const sunX = FIELD.width / 2 + Math.tan(rel) * focalLength() * 0.9;
    ctx.strokeStyle = 'rgba(159, 212, 232, 0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i += 1) {
      const y = horizon + 26 + i * 30 + ((time * 7 + i * 53) % 30);
      const w = 26 + ((i * 37) % 60);
      const x = sunX + Math.sin(i * 2.7 + time * 0.4) * (30 + i * 14) - w / 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.stroke();
    }
  }

  function drawClouds(state, camera, horizon, focal, near) {
    for (const cloud of state.clouds) {
      const p = project(camera, cloud.x, cloud.y, cloud.z, focal, horizon);
      if (!p || (near && p.forward > 9000) || (!near && p.forward <= 9000)) continue;
      const rx = cloud.size * p.scale * 0.5;
      const ry = rx * 0.32;
      if (rx < 4) continue;
      ctx.fillStyle = 'rgba(244, 237, 224, 0.85)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x - rx * 0.55, p.y + ry * 0.25, rx * 0.55, ry * 0.7, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x + rx * 0.55, p.y + ry * 0.25, rx * 0.55, ry * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawIslands(camera, horizon, focal) {
    const sorted = [...ISLANDS].sort((a, b) => {
      const da = (a.x - camera.x) * camera.sin + (a.z - camera.z) * camera.cos;
      const db = (b.x - camera.x) * camera.sin + (b.z - camera.z) * camera.cos;
      return db - da;
    });
    for (const island of sorted) {
      const dx = island.x - camera.x;
      const dz = island.z - camera.z;
      const dist = Math.hypot(dx, dz);
      // Standing on the island, the ground fill is the island: a disc drawn
      // from inside it would explode across the sky.
      if (dist < island.radius * 0.95) continue;
      const ground = project(camera, island.x, 2, island.z, focal, horizon);
      if (!ground || ground.forward < 10) continue;
      // A flat disc on the ground is not a screen-space circle: its far edge
      // crowds toward the horizon and its near edge drops away, so project
      // the near and far rims and the left and right rims and draw the
      // ellipse those four points describe. The far rim never rises above
      // the horizon, which is what keeps the sky sky.
      const far = project(camera, island.x + camera.sin * island.radius, 2, island.z + camera.cos * island.radius, focal, horizon);
      const near = project(camera, island.x - camera.sin * island.radius, 2, island.z - camera.cos * island.radius, focal, horizon);
      if (!far || !near) continue;
      const rx = island.radius * ground.scale;
      if (rx < 3) continue;
      const cx = ground.x;
      const cy = (far.y + near.y) / 2;
      const ry = Math.max(1.5, (near.y - far.y) / 2);
      const top = project(camera, island.x, island.height, island.z, focal, horizon);
      if (!top) continue;
      // Beach ring, grass, then the darker heart of the island.
      ctx.fillStyle = PALETTE.sand;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.grass;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.88, ry * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.jungle;
      ctx.beginPath();
      ctx.ellipse(top.x, top.y + ry * 0.28, rx * 0.45, ry * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (island.volcano) {
        // A cone rising from the jungle, with a drifting smoke curl.
        ctx.fillStyle = PALETTE.volcano;
        ctx.beginPath();
        ctx.moveTo(top.x - rx * 0.34, top.y + ry * 0.3);
        ctx.lineTo(top.x, top.y - ry * 1.5);
        ctx.lineTo(top.x + rx * 0.34, top.y + ry * 0.3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.volcanoTop;
        ctx.beginPath();
        ctx.moveTo(top.x - rx * 0.1, top.y - ry * 0.95);
        ctx.lineTo(top.x, top.y - ry * 1.5);
        ctx.lineTo(top.x + rx * 0.1, top.y - ry * 0.95);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(207, 214, 221, 0.7)';
        ctx.beginPath();
        ctx.ellipse(top.x + Math.sin(time * 0.5) * rx * 0.05, top.y - ry * 1.7, rx * 0.12, ry * 0.3, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // The island's name, once, when it is close enough to read and on screen.
      if (ground.forward < 14000 && rx > 60 && ground.x > 90 && ground.x < FIELD.width - 90) {
        ctx.fillStyle = 'rgba(246, 241, 227, 0.9)';
        ctx.font = `600 ${Math.max(13, Math.min(20, rx * 0.09))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(island.name, ground.x, ground.y - ry - 10);
      }
    }
  }

  function drawRunwayStrip(runway, camera, horizon, focal) {
    const y = runway.height + 1;
    // The asphalt is drawn as short quads along its length, not one polygon:
    // a quad whose corner falls behind the camera is skipped, so the strip
    // stays visible from the threshold to under the nose instead of vanishing
    // the moment a corner passes behind the viewpoint.
    ctx.fillStyle = PALETTE.runway;
    for (let z = runway.z0; z < runway.z1; z += 200) {
      const a = project(camera, runway.x - 130, y, z, focal, horizon);
      const b = project(camera, runway.x + 130, y, z, focal, horizon);
      const c = project(camera, runway.x + 130, y, z + 200, focal, horizon);
      const d = project(camera, runway.x - 130, y, z + 200, focal, horizon);
      if (!a || !b || !c || !d) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
    // Edge lines, near to far, as one polyline of the projected rim.
    ctx.strokeStyle = PALETTE.runwayEdge;
    ctx.lineWidth = 2;
    for (const side of [-130, 130]) {
      ctx.beginPath();
      let started = false;
      for (let z = runway.z0; z <= runway.z1; z += 200) {
        const p = project(camera, runway.x + side, y, z, focal, horizon);
        if (!p) continue;
        if (!started) {
          ctx.moveTo(p.x, p.y);
          started = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      }
      ctx.stroke();
    }
    // Dashed centreline, drawn as short projected quads.
    ctx.fillStyle = PALETTE.runwayMark;
    for (let z = runway.z0 + 200; z < runway.z1 - 100; z += 400) {
      const a = project(camera, runway.x - 8, y, z, focal, horizon);
      const b = project(camera, runway.x + 8, y, z, focal, horizon);
      const c = project(camera, runway.x + 8, y, z + 180, focal, horizon);
      const d = project(camera, runway.x - 8, y, z + 180, focal, horizon);
      if (!a || !b || !c || !d) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(d.x, d.y);
      ctx.closePath();
      ctx.fill();
    }
    // Threshold bars at the near end.
    const t0 = project(camera, runway.x - 100, y, runway.z0 + 40, focal, horizon);
    const t1 = project(camera, runway.x + 100, y, runway.z0 + 40, focal, horizon);
    if (t0 && t1) {
      ctx.fillStyle = PALETTE.runwayEdge;
      ctx.fillRect(Math.min(t0.x, t1.x), Math.min(t0.y, t1.y) - 2, Math.abs(t1.x - t0.x), 4);
    }
  }

  function drawRings(state, camera, horizon, focal) {
    const rings = [...state.mission.rings].sort((a, b) => b.z - a.z);
    for (const ring of rings) {
      const p = project(camera, ring.x, ring.y, ring.z, focal, horizon);
      if (!p) continue;
      const r = ring.radius * p.scale;
      if (r < 2) continue;
      let colour = PALETTE.ring;
      if (ring.passed) colour = PALETTE.ringPassed;
      else if (ring.missed) colour = PALETTE.ringMissed;
      else if (ring.fuel) colour = PALETTE.ringFuel;
      const next = !ring.passed && !ring.missed && state.mission.rings.find((other) => !other.passed && !other.missed) === ring;
      if (next) colour = PALETTE.ringNext;
      ctx.save();
      if (ring.flash > 0) ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 14);
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.96, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(1, r * 0.03);
      ctx.strokeStyle = 'rgba(246, 241, 227, 0.85)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 0.86, r * 0.82, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (ring.fuel && !ring.passed) {
        ctx.fillStyle = PALETTE.ringFuel;
        ctx.font = `700 ${Math.max(12, r * 0.28)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('FUEL', p.x, p.y - r - 8);
      }
      if (next) {
        ctx.fillStyle = PALETTE.ringNext;
        ctx.font = `700 ${Math.max(12, r * 0.22)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('NEXT RING', p.x, p.y + r + 22);
      }
      ctx.restore();
    }
  }

  function drawPlaneShadow(state, camera, horizon, focal) {
    const plane = state.plane;
    if (plane.onGround) return;
    const groundY = heightAt(plane.x, plane.z);
    const p = project(camera, plane.x, groundY + 2, plane.z, focal, horizon);
    if (!p) return;
    const r = 90 * p.scale;
    if (r < 2) return;
    ctx.fillStyle = 'rgba(10, 20, 30, 0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSpeedLines(state) {
    const speed = state.plane.speedKts;
    if (speed < 120 || state.plane.onGround) return;
    ctx.strokeStyle = 'rgba(246, 241, 227, 0.35)';
    ctx.lineWidth = 2;
    const count = Math.min(10, Math.floor((speed - 120) / 6));
    for (let i = 0; i < count; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const y = 120 + ((i * 97 + time * 900) % 480);
      const x = FIELD.width / 2 + side * (300 + (i % 4) * 90);
      const len = 30 + (speed - 120) * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * len * 0.4, y + len);
      ctx.stroke();
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  function text(str, x, y, size, colour, weight = 600, align = 'left') {
    ctx.fillStyle = colour;
    ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function drawBanner(state) {
    if (state.bannerTimer <= 0 || !state.banner) return;
    const alpha = Math.min(1, state.bannerTimer);
    ctx.save();
    ctx.globalAlpha = alpha;
    text(state.banner, FIELD.width / 2, 168, 44, PALETTE.hudText, 800, 'center');
    ctx.restore();
  }

  function drawMessage(state) {
    if (state.messageTimer <= 0 || !state.message) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.messageTimer);
    text(state.message, FIELD.width / 2, 214, 19, PALETTE.hudDim, 600, 'center');
    ctx.restore();
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(10, 20, 32, 0.35)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('ARUNIKA', FIELD.width / 2, 150, 84, PALETTE.hudText, 800, 'center');
    text('I S L A N D   R I N G   R U N', FIELD.width / 2, 192, 24, PALETTE.hudAmber, 700, 'center');
    text('Three sorties across the strait at dawn. Thread the rings, mind the fuel,', FIELD.width / 2, 246, 19, PALETTE.hudDim, 500, 'center');
    text('and bring her home on the numbers.', FIELD.width / 2, 272, 19, PALETTE.hudDim, 500, 'center');
    panel(FIELD.width / 2 - 330, 310, 660, 196);
    text('HOW TO FLY', FIELD.width / 2 - 306, 342, 15, PALETTE.hudAmber, 800);
    text('← →  or  A / D ............ bank and turn', FIELD.width / 2 - 306, 372, 17, PALETTE.hudText, 600);
    text('↑ ↓  or  W / S ............ climb and descend', FIELD.width / 2 - 306, 398, 17, PALETTE.hudText, 600);
    text('Shift / Ctrl .................. throttle up / down', FIELD.width / 2 - 306, 424, 17, PALETTE.hudText, 600);
    text('Mouse ......................... steer · wheel = throttle', FIELD.width / 2 - 306, 450, 17, PALETTE.hudText, 600);
    text('Space = airbrake · P = pause · M = mute', FIELD.width / 2 - 306, 476, 17, PALETTE.hudText, 600);
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) text('PRESS ENTER OR CLICK TO FLY', FIELD.width / 2, 566, 22, PALETTE.hudText, 800, 'center');
    if (best > 0) text(`Best campaign score: ${best}`, FIELD.width / 2, 606, 16, PALETTE.hudDim, 600, 'center');
    text('Missions:  1 · Ring Run    2 · Island Hop    3 · Storm Courier', FIELD.width / 2, 648, 15, PALETTE.hudDim, 600, 'center');
  }

  function drawBrief(state) {
    const mission = state.mission.mission;
    ctx.fillStyle = 'rgba(10, 20, 32, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text(`MISSION ${state.mission.index + 1} OF ${MISSIONS.length}`, FIELD.width / 2, 210, 20, PALETTE.hudAmber, 800, 'center');
    text(mission.name.toUpperCase(), FIELD.width / 2, 268, 56, PALETTE.hudText, 800, 'center');
    const words = mission.brief.split(' ');
    let line = '';
    let y = 330;
    ctx.textAlign = 'center';
    for (const word of words) {
      if ((line + ' ' + word).trim().length > 62) {
        text(line.trim(), FIELD.width / 2, y, 19, PALETTE.hudDim, 500, 'center');
        line = word;
        y += 28;
      } else {
        line += ' ' + word;
      }
    }
    if (line.trim()) text(line.trim(), FIELD.width / 2, y, 19, PALETTE.hudDim, 500, 'center');
    if (state.mission.index === 0) {
      text('Take off from the home runway: full throttle, pull up past 100 knots.', FIELD.width / 2, y + 52, 17, PALETTE.hudText, 600, 'center');
    }
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) text('PRESS ENTER TO FLY', FIELD.width / 2, 540, 22, PALETTE.hudText, 800, 'center');
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 20, 32, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('PAUSED', FIELD.width / 2, 330, 56, PALETTE.hudText, 800, 'center');
    text('Press P or Enter to keep flying', FIELD.width / 2, 380, 19, PALETTE.hudDim, 600, 'center');
  }

  function drawMissionComplete(state) {
    const last = state.lastMission;
    ctx.fillStyle = 'rgba(10, 20, 32, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('MISSION COMPLETE', FIELD.width / 2, 190, 48, PALETTE.hudText, 800, 'center');
    if (!last) return;
    text(last.name.toUpperCase(), FIELD.width / 2, 236, 22, PALETTE.hudAmber, 700, 'center');
    panel(FIELD.width / 2 - 260, 280, 520, 190);
    let y = 322;
    if (last.ringsTotal > 0) {
      text(`Rings threaded`, FIELD.width / 2 - 236, y, 18, PALETTE.hudText, 600);
      text(`${last.ringsPassed} / ${last.ringsTotal}`, FIELD.width / 2 + 236, y, 18, PALETTE.hudText, 700, 'right');
      y += 34;
    }
    if (last.landingsDone > 0) {
      text(`Landings`, FIELD.width / 2 - 236, y, 18, PALETTE.hudText, 600);
      text(`${last.landingsDone}`, FIELD.width / 2 + 236, y, 18, PALETTE.hudText, 700, 'right');
      y += 34;
    }
    text(`Time bonus`, FIELD.width / 2 - 236, y, 18, PALETTE.hudText, 600);
    text(`+${last.timeBonus}`, FIELD.width / 2 + 236, y, 18, PALETTE.hudText, 700, 'right');
    y += 34;
    text(`Fuel bonus`, FIELD.width / 2 - 236, y, 18, PALETTE.hudText, 600);
    text(`+${last.fuelBonus}`, FIELD.width / 2 + 236, y, 18, PALETTE.hudText, 700, 'right');
    y += 40;
    text(`SCORE`, FIELD.width / 2 - 236, y, 20, PALETTE.hudAmber, 800);
    text(`${last.score}`, FIELD.width / 2 + 236, y, 20, PALETTE.hudAmber, 800, 'right');
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) text('PRESS ENTER FOR THE NEXT MISSION', FIELD.width / 2, 540, 20, PALETTE.hudText, 800, 'center');
  }

  function drawGameOver(state, best) {
    ctx.fillStyle = 'rgba(10, 20, 32, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('OUT OF LIVES', FIELD.width / 2, 280, 56, PALETTE.hudText, 800, 'center');
    text(`The strait keeps its pilots honest. Score ${state.score} · Best ${Math.max(best, state.score)}`, FIELD.width / 2, 332, 19, PALETTE.hudDim, 600, 'center');
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) text('PRESS ENTER TO FLY AGAIN', FIELD.width / 2, 420, 22, PALETTE.hudText, 800, 'center');
  }

  function drawCampaign(state, best) {
    ctx.fillStyle = 'rgba(10, 20, 32, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text('CAMPAIGN COMPLETE', FIELD.width / 2, 240, 52, PALETTE.hudText, 800, 'center');
    text('Three sorties flown, three runways found. The strait is yours.', FIELD.width / 2, 296, 19, PALETTE.hudDim, 600, 'center');
    text(`FINAL SCORE  ${state.score}`, FIELD.width / 2, 360, 30, PALETTE.hudAmber, 800, 'center');
    if (state.score >= best && state.score > 0) text('A new best.', FIELD.width / 2, 400, 18, PALETTE.hudGreen, 700, 'center');
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) text('PRESS ENTER TO FLY AGAIN', FIELD.width / 2, 480, 22, PALETTE.hudText, 800, 'center');
  }

  function drawScene(state, screen) {
    const plane = state.plane;
    const camera = makeCamera(plane);
    const focal = focalLength();
    const horizon = horizonY(plane);
    drawSky(plane, horizon);
    drawClouds(state, camera, horizon, focal, false);
    drawSea(plane, horizon, camera);
    drawIslands(camera, horizon, focal);
    for (const runway of RUNWAYS) drawRunwayStrip(runway, camera, horizon, focal);
    drawRings(state, camera, horizon, focal);
    drawClouds(state, camera, horizon, focal, true);
    drawPlaneShadow(state, camera, horizon, focal);
    drawSpeedLines(state);
    // The aeroplane, low in the frame, banking with the turn.
    drawPlane(ctx, plane, FIELD.width / 2, 566, 1.05);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(ctx, state, time);
    }
    drawBanner(state);
    drawMessage(state);
  }

  return {
    draw(state, screen, best, dt) {
      time += dt;
      beginFrame();
      if (screen === SCREEN_TITLE) {
        // Parked on the runway at dawn, the camera breathing slowly.
        const parked = state.plane;
        parked.heading = Math.sin(time * 0.05) * 0.12;
        drawScene(state, screen);
        drawTitle(state, best);
        return;
      }
      drawScene(state, screen);
      if (screen === SCREEN_BRIEF) drawBrief(state);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_MISSION) drawMissionComplete(state);
      else if (screen === SCREEN_OVER) drawGameOver(state, best);
      else if (screen === SCREEN_CAMPAIGN) drawCampaign(state, best);
    },
    setTime(value) {
      time = value;
    },
  };
}
