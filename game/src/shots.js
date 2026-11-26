// The screenshot scenes behind ?shot=start|play|landing|complete. Each one plays
// the real rules forward from a fresh world, steered by an autopilot that flies
// toward the next ring or runway the way a careful player would, so every frame
// is what a short game really looks like and the same seed always gives the
// same frame. ?probe=1 instead reports a full autopilot sortie as text, so a
// headless run can prove the game is winnable without opening a window.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_CAMPAIGN, SCREEN_MISSION, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { heightAt } from './terrain.js';
import { legRunway } from './world.js';

const SAMPLE = STEP;

/** Wrap an angle to -PI..PI so the pilot turns the short way round. */
function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

/**
 * Steer toward a world point: bank into the heading error, pitch toward the
 * target altitude, and hold the throttle near cruise. On the runway, full
 * throttle and pull up once the speed is there.
 */
export function autopilot(state, target) {
  const plane = state.plane;
  if (plane.onGround) {
    return { bank: 0, pitch: plane.speedKts > 100 ? 1 : 0, throttle: 1, brake: false };
  }
  const desiredHeading = Math.atan2(target.x - plane.x, target.z - plane.z);
  const error = wrapAngle(desiredHeading - plane.heading);
  const bank = Math.max(-1, Math.min(1, error * 1.6));
  // Pitch toward the target altitude, but never dive steeply: a gentle descent
  // keeps the speed up and the landing flare possible. The gain is firm on
  // purpose — a lazy descent arrives over the numbers still high, and a high
  // aeroplane over a short runway goes around instead of landing.
  const climb = Math.max(-0.5, Math.min(1, (target.y - plane.y) / 150));
  // On the approach, with no rings left to chase, ease the throttle back so
  // the final is flown near 105 knots instead of flat out.
  const ringsLeft = state.mission.rings.some((ring) => !ring.passed && !ring.missed);
  const cruise = ringsLeft ? 0.72 : 0.62;
  // A big heading error means a big turn, and a turn is tighter slow: ease
  // the throttle back toward 100 knots for it, or the aeroplane chases its
  // own tail round the target instead of turning onto it. Never so slow the
  // wing stalls in the turn: 0.6 throttle holds just above stall speed.
  if (Math.abs(error) > 0.7) {
    const turnThrottle = plane.throttle < 0.58 ? 1 : plane.throttle > 0.62 ? -1 : 0;
    return { bank, pitch: climb, throttle: turnThrottle, brake: false };
  }
  const throttle = plane.throttle < cruise ? 1 : plane.throttle > cruise + 0.08 ? -1 : 0;
  return { bank, pitch: climb, throttle, brake: false };
}

/** The autopilot's next target: the next ring, or the runway it must land on. */
export function nextTarget(state) {
  const mission = state.mission;
  const nextRing = mission.rings.find((ring) => !ring.passed && !ring.missed);
  if (nextRing) return { x: nextRing.x, y: nextRing.y, z: nextRing.z };
  const runway = legRunway(mission.mission, mission.leg);
  const plane = state.plane;
  // A runway is landed on from either end, and the end is locked for the leg
  // (world.js sets mission.approachSide when the leg starts): the near
  // threshold is whichever end the approach comes from, northbound from the
  // south or southbound from the north, and the aim point always stays ahead
  // of the nose.
  const southSide = mission.approachSide !== 'north';
  const thresholdZ = southSide ? runway.z0 : runway.z1;
  const farZ = southSide ? runway.z1 : runway.z0;
  const distToThreshold = southSide ? thresholdZ - plane.z : plane.z - thresholdZ;
  const lateral = Math.abs(plane.x - runway.x);
  // Go around: past the far end without landing — climb out and come back for
  // another try from 6000 ft out on the same side, instead of chasing the ground.
  if ((southSide && plane.z > farZ + 200) || (!southSide && plane.z < farZ - 200)) {
    return { x: runway.x, y: runway.height + 900, z: southSide ? thresholdZ - 6000 : thresholdZ + 6000 };
  }
  // Stay high until lined up with the centreline, then ride a shallow slope
  // down to the numbers; the aim point stays ahead of the nose, never behind.
  // And never aim below the ground ahead plus a margin: the island's slope is
  // higher than the runway until the approach corridor flattens it.
  // The last eight feet are only for a plane over the strip itself: beside
  // the runway the ground is higher than the runway, and a low aeroplane
  // there meets the hill, not the numbers.
  let targetY = runway.height + 500;
  if (lateral < 800) targetY = runway.height + Math.max(40, distToThreshold * 0.07);
  if (distToThreshold < 400 && lateral < 130) targetY = runway.height + 8;
  const aheadZ = southSide ? plane.z + 1200 : plane.z - 1200;
  const groundAhead = heightAt(plane.x, aheadZ);
  if (distToThreshold > 300) targetY = Math.max(targetY, groundAhead + 130);
  // Off the strip, never aim below the ground right under the nose plus a
  // margin: a steep descent overshoots its target by tens of feet, and beside
  // the runway the ground is higher than the runway. Over the strip itself
  // the margin is off, so the flare can still reach the numbers.
  if (lateral > 130) targetY = Math.max(targetY, heightAt(plane.x, plane.z) + 45);
  // The aim point always stays ahead of the nose: a point that stops moving
  // is overflown in half a second, and the pilot then turns back into it.
  // Far out, aim further ahead still, so the turn onto the centreline is
  // shallow and the aeroplane is lined up long before the numbers.
  const lookAhead = distToThreshold > 3000 ? 4000 : 1400;
  const targetZ = southSide ? plane.z + lookAhead : plane.z - lookAhead;
  return { x: runway.x, y: targetY, z: targetZ };
}

/** Fly the world forward for up to `seconds`, steering at the next target. */
export function flyForward(world, seconds) {
  const state = world.state;
  let events = 0;
  for (let i = 0; i < seconds / SAMPLE; i += 1) {
    const wind = world.windAt(state.totalTime);
    events = world.step(SAMPLE, autopilot(state, nextTarget(state)), wind);
    if (events & EVENT_OVER) break;
  }
  return events;
}

/**
 * Set the world to the named scene and return the screen to draw over it.
 * start: parked on the runway at dawn. play: mid-course, threading rings.
 * landing: on final approach to Pulau Kencana. complete: a mission debrief.
 */
export function stageShot(name, world) {
  if (name === 'play') {
    world.reset();
    flyForward(world, 46);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'landing') {
    world.reset();
    const state = world.state;
    state.mission = world.buildMission(1);
    const runway = legRunway(state.mission.mission, 0);
    const plane = state.plane;
    plane.x = runway.x + 420;
    plane.y = 620;
    plane.z = runway.z0 - 7500;
    plane.heading = 0;
    plane.pitch = -0.06;
    plane.bank = 0;
    plane.speedKts = 128;
    plane.throttle = 0.55;
    plane.fuel = 82;
    plane.onGround = false;
    flyForward(world, 34);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'complete') {
    world.reset();
    flyForward(world, 300);
    const state = world.state;
    if (state.status === 'campaign') return { screen: SCREEN_CAMPAIGN, best: state.score };
    if (state.lastMission) return { screen: SCREEN_MISSION, best: state.score };
    if (state.status === 'over') return { screen: SCREEN_OVER, best: state.score };
    return { screen: SCREEN_PLAY, best: state.score };
  }
  world.reset();
  for (let i = 0; i < 5 / SAMPLE; i += 1) world.attract(SAMPLE);
  return { screen: SCREEN_TITLE, best: 0 };
}

/**
 * Prove the game is winnable: fly mission 1 with the autopilot and report what
 * happened — rings threaded, score, lives left — as a plain object.
 */
export function probeSortie(world, seconds = 300) {
  world.reset();
  const state = world.state;
  let steps = 0;
  let crashed = 0;
  for (let i = 0; i < seconds / SAMPLE; i += 1) {
    const before = state.lives;
    const events = world.step(SAMPLE, autopilot(state, nextTarget(state)), world.windAt(state.totalTime));
    steps += 1;
    if (state.lives < before) crashed += 1;
    if (state.mission.index > 0 || state.status === 'over' || state.status === 'campaign') break;
  }
  return {
    missionCompleted: state.mission.index > 0,
    ringsPassed: state.mission.index > 0 ? 8 : state.mission.ringsPassed,
    score: state.score,
    livesLeft: state.lives,
    crashes: crashed,
    steps,
    status: state.status,
  };
}
