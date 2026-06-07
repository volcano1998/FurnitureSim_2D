"use strict";

const canvas = document.querySelector("#simulation-canvas");
const context = canvas.getContext("2d");

const controls = {
  preset: document.querySelector("#preset"),
  customControls: document.querySelector("#custom-controls"),
  roomWidth: document.querySelector("#room-width"),
  roomHeight: document.querySelector("#room-height"),
  cornerCount: document.querySelector("#corner-count"),
  generateCorners: document.querySelector("#generate-corners-button"),
  showMeasurements: document.querySelector("#show-measurements"),
  saveName: document.querySelector("#save-name"),
  saveRoom: document.querySelector("#save-room-button"),
  savedRoomSelect: document.querySelector("#saved-room-select"),
  loadRoom: document.querySelector("#load-room-button"),
  deleteRoom: document.querySelector("#delete-room-button"),
  addCorner: document.querySelector("#add-corner-button"),
  removeCorner: document.querySelector("#remove-corner-button"),
  pickStart: document.querySelector("#pick-start-button"),
  pickGoal: document.querySelector("#pick-goal-button"),
  resetRoom: document.querySelector("#reset-room-button"),
  customHelp: document.querySelector("#custom-help"),
  furnitureSection: document.querySelector("#furniture-section"),
  searchSection: document.querySelector("#search-section"),
  manual: document.querySelector("#manual-button"),
  resetFurniture: document.querySelector("#reset-furniture-button"),
  length: document.querySelector("#length"),
  width: document.querySelector("#width"),
  clearance: document.querySelector("#clearance"),
  clearanceOutput: document.querySelector("#clearance-output"),
  resolution: document.querySelector("#resolution"),
  run: document.querySelector("#run-button"),
  replay: document.querySelector("#replay-button"),
  result: document.querySelector("#result"),
  layoutName: document.querySelector("#layout-name"),
  layoutMeta: document.querySelector("#layout-meta"),
  poseReadout: document.querySelector("#pose-readout"),
  progress: document.querySelector("#progress-bar"),
  stageHelp: document.querySelector("#stage-help"),
};

const SAVED_ROOMS_KEY = "furniture-route-lab.saved-rooms.v1";

const PRESETS = {
  "l-turn": {
    name: "L-shaped turn",
    bounds: { width: 600, height: 450 },
    polygon: [
      { x: 30, y: 90 },
      { x: 450, y: 90 },
      { x: 450, y: 420 },
      { x: 290, y: 420 },
      { x: 290, y: 250 },
      { x: 30, y: 250 },
    ],
    start: { x: 115, y: 170, theta: 0 },
    goal: { x: 370, y: 340, theta: 90 },
    startZone: { minX: 80, maxX: 235, minY: 125, maxY: 215 },
    goalZone: { minX: 330, maxX: 410, minY: 290, maxY: 370 },
  },
  straight: {
    name: "Straight hallway",
    bounds: { width: 700, height: 300 },
    polygon: [
      { x: 25, y: 70 },
      { x: 675, y: 70 },
      { x: 675, y: 230 },
      { x: 25, y: 230 },
    ],
    start: { x: 115, y: 150, theta: 0 },
    goal: { x: 585, y: 150, theta: 0 },
    startZone: { minX: 80, maxX: 230, minY: 110, maxY: 190 },
    goalZone: { minX: 470, maxX: 620, minY: 110, maxY: 190 },
  },
  "u-turn": {
    name: "U-shaped landing",
    bounds: { width: 620, height: 500 },
    polygon: [
      { x: 30, y: 40 },
      { x: 235, y: 40 },
      { x: 235, y: 255 },
      { x: 385, y: 255 },
      { x: 385, y: 40 },
      { x: 590, y: 40 },
      { x: 590, y: 420 },
      { x: 30, y: 420 },
    ],
    start: { x: 130, y: 135, theta: 90 },
    goal: { x: 490, y: 135, theta: 90 },
    startZone: { minX: 85, maxX: 180, minY: 100, maxY: 220 },
    goalZone: { minX: 440, maxX: 535, minY: 100, maxY: 220 },
  },
};

const RESOLUTIONS = {
  coarse: { position: 10, angle: 15, maxVisited: 90000 },
  standard: { position: 5, angle: 10, maxVisited: 220000 },
  fine: { position: 5, angle: 5, maxVisited: 420000 },
  precision: { position: 2.5, angle: 5, maxVisited: 650000 },
};

const FALLBACK_RESOLUTION = {
  coarse: "standard",
  standard: "fine",
  fine: "precision",
};

function cloneLayout(layout, name = layout.name) {
  return {
    name,
    bounds: { ...layout.bounds },
    polygon: layout.polygon.map((point) => ({ ...point })),
    start: { ...layout.start },
    goal: { ...layout.goal },
    startZone: { ...layout.startZone },
    goalZone: { ...layout.goalZone },
  };
}

function readSavedRooms() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_ROOMS_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch {
    return {};
  }
}

function writeSavedRooms(savedRooms) {
  try {
    localStorage.setItem(SAVED_ROOMS_KEY, JSON.stringify(savedRooms));
    return true;
  } catch {
    return false;
  }
}

function isValidSavedRoom(saved) {
  return (
    saved &&
    saved.version === 1 &&
    saved.layout &&
    Number.isFinite(saved.layout.bounds?.width) &&
    Number.isFinite(saved.layout.bounds?.height) &&
    Array.isArray(saved.layout.polygon) &&
    saved.layout.polygon.length >= 3 &&
    saved.layout.polygon.every(
      (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
    )
  );
}

function refreshSavedRoomList(selectedName = "") {
  const savedRooms = readSavedRooms();
  const names = Object.keys(savedRooms).sort((a, b) => a.localeCompare(b));
  controls.savedRoomSelect.innerHTML = "";

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = names.length ? "Choose a saved room" : "No saved rooms";
  controls.savedRoomSelect.append(placeholder);

  names.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    controls.savedRoomSelect.append(option);
  });
  controls.savedRoomSelect.value = names.includes(selectedName) ? selectedName : "";
  const hasSelection = Boolean(controls.savedRoomSelect.value);
  controls.loadRoom.disabled = !hasSelection;
  controls.deleteRoom.disabled = !hasSelection;
}

function saveCustomRoom() {
  const name = controls.saveName.value.trim();
  if (!name) {
    setResult("failure", "Name required", "Enter a name before saving this room.");
    controls.saveName.focus();
    return;
  }

  const savedRooms = readSavedRooms();
  savedRooms[name] = {
    version: 1,
    savedAt: new Date().toISOString(),
    layout: cloneLayout(state.preset, name),
    customStartSet: state.customStartSet,
    customGoalSet: state.customGoalSet,
    furniture: {
      length: Number(controls.length.value),
      width: Number(controls.width.value),
      clearance: Number(controls.clearance.value),
    },
    resolution: controls.resolution.value,
    showMeasurements: state.showMeasurements,
  };

  if (!writeSavedRooms(savedRooms)) {
    setResult("failure", "Could not save room", "Browser storage is unavailable or full.");
    return;
  }
  refreshSavedRoomList(name);
  setResult("success", "Room saved", `${name} is stored in this browser.`);
}

function loadCustomRoom() {
  const name = controls.savedRoomSelect.value;
  const saved = readSavedRooms()[name];
  if (!isValidSavedRoom(saved)) {
    setResult("failure", "Saved room is invalid", "This saved entry cannot be loaded.");
    return;
  }

  PRESETS.custom = cloneLayout(saved.layout, "Custom room");
  state.preset = PRESETS.custom;
  state.customStartSet = Boolean(saved.customStartSet);
  state.customGoalSet = Boolean(saved.customGoalSet);
  state.customTool = "room";
  state.showMeasurements = Boolean(saved.showMeasurements);
  controls.roomWidth.value = state.preset.bounds.width;
  controls.roomHeight.value = state.preset.bounds.height;
  controls.cornerCount.value = state.preset.polygon.length;
  controls.saveName.value = name;
  controls.showMeasurements.checked = state.showMeasurements;
  controls.length.value = saved.furniture?.length ?? controls.length.value;
  controls.width.value = saved.furniture?.width ?? controls.width.value;
  controls.clearance.value =
    saved.furniture?.clearance ?? controls.clearance.value;
  controls.clearanceOutput.textContent = `${controls.clearance.value} cm`;
  if (RESOLUTIONS[saved.resolution]) controls.resolution.value = saved.resolution;
  refreshCustomEndpointZones();
  updateCustomWorkflowUI();
  updateLayoutLabels();
  resetForInputChange();
  setResult("success", "Room loaded", `${name} is ready to keep editing.`);
}

function deleteCustomRoom() {
  const name = controls.savedRoomSelect.value;
  if (!name) return;
  const savedRooms = readSavedRooms();
  delete savedRooms[name];
  if (!writeSavedRooms(savedRooms)) {
    setResult("failure", "Could not delete room", "Browser storage is unavailable.");
    return;
  }
  controls.saveName.value = "";
  refreshSavedRoomList();
  setResult("idle", "Saved room deleted", `${name} was removed from this browser.`);
}

const CUSTOM_TEMPLATE = {
  name: "Custom room",
  bounds: { width: 600, height: 450 },
  polygon: [
    { x: 50, y: 50 },
    { x: 550, y: 50 },
    { x: 550, y: 400 },
    { x: 50, y: 400 },
  ],
  start: { x: 140, y: 225, theta: 0 },
  goal: { x: 460, y: 225, theta: 0 },
  startZone: { minX: 85, maxX: 195, minY: 185, maxY: 265 },
  goalZone: { minX: 405, maxX: 515, minY: 185, maxY: 265 },
};
PRESETS.custom = cloneLayout(CUSTOM_TEMPLATE);

const state = {
  preset: PRESETS["l-turn"],
  path: [],
  displayPose: null,
  resolvedStart: null,
  resolvedGoal: null,
  animationFrame: null,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  dragTarget: null,
  manualMode: false,
  manualPose: null,
  customTool: "room",
  customStartSet: false,
  customGoalSet: false,
  showMeasurements: false,
};

function degreesToRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function normalizeAngle(angle) {
  return ((angle % 180) + 180) % 180;
}

function angularDistance(a, b) {
  const difference = Math.abs(normalizeAngle(a) - normalizeAngle(b));
  return Math.min(difference, 180 - difference);
}

function furnitureCorners(pose, length, width, clearance = 0) {
  const halfLength = length / 2 + clearance;
  const halfWidth = width / 2 + clearance;
  const angle = degreesToRadians(pose.theta);
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);

  return [
    { x: -halfLength, y: -halfWidth },
    { x: halfLength, y: -halfWidth },
    { x: halfLength, y: halfWidth },
    { x: -halfLength, y: halfWidth },
  ].map((point) => ({
    x: pose.x + point.x * cosine - point.y * sine,
    y: pose.y + point.x * sine + point.y * cosine,
  }));
}

function orientation(a, b, c) {
  const cross = (b.y - a.y) * (c.x - b.x) - (b.x - a.x) * (c.y - b.y);
  if (Math.abs(cross) < 1e-8) return 0;
  return cross > 0 ? 1 : 2;
}

function pointOnSegment(a, point, b) {
  return (
    point.x <= Math.max(a.x, b.x) + 1e-8 &&
    point.x >= Math.min(a.x, b.x) - 1e-8 &&
    point.y <= Math.max(a.y, b.y) + 1e-8 &&
    point.y >= Math.min(a.y, b.y) - 1e-8
  );
}

function segmentsIntersect(a1, a2, b1, b2) {
  const o1 = orientation(a1, a2, b1);
  const o2 = orientation(a1, a2, b2);
  const o3 = orientation(b1, b2, a1);
  const o4 = orientation(b1, b2, a2);

  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && pointOnSegment(a1, b1, a2)) return true;
  if (o2 === 0 && pointOnSegment(a1, b2, a2)) return true;
  if (o3 === 0 && pointOnSegment(b1, a1, b2)) return true;
  if (o4 === 0 && pointOnSegment(b1, a2, b2)) return true;
  return false;
}

function isSimplePolygon(polygon) {
  if (polygon.length < 3) return false;

  for (let first = 0; first < polygon.length; first += 1) {
    const firstNext = (first + 1) % polygon.length;
    if (
      Math.hypot(
        polygon[firstNext].x - polygon[first].x,
        polygon[firstNext].y - polygon[first].y,
      ) < 1
    ) {
      return false;
    }
    for (let second = first + 1; second < polygon.length; second += 1) {
      const secondNext = (second + 1) % polygon.length;
      const adjacent =
        first === second ||
        firstNext === second ||
        secondNext === first;
      if (adjacent) continue;
      if (
        segmentsIntersect(
          polygon[first],
          polygon[firstNext],
          polygon[second],
          polygon[secondNext],
        )
      ) {
        return false;
      }
    }
  }

  let signedArea = 0;
  for (let index = 0; index < polygon.length; index += 1) {
    const next = (index + 1) % polygon.length;
    signedArea +=
      polygon[index].x * polygon[next].y -
      polygon[next].x * polygon[index].y;
  }
  return Math.abs(signedArea) > 100;
}

function pointInPolygon(point, polygon) {
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (orientation(a, point, b) === 0 && pointOnSegment(a, point, b)) {
      return true;
    }

    const crosses =
      a.y > point.y !== b.y > point.y &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }

  return inside;
}

function polygonsCross(first, second) {
  for (let i = 0; i < first.length; i += 1) {
    const firstNext = (i + 1) % first.length;
    for (let j = 0; j < second.length; j += 1) {
      const secondNext = (j + 1) % second.length;
      if (segmentsIntersect(first[i], first[firstNext], second[j], second[secondNext])) {
        return true;
      }
    }
  }
  return false;
}

function isValidPose(pose, settings) {
  const corners = furnitureCorners(
    pose,
    settings.length,
    settings.width,
    settings.clearance,
  );
  if (!corners.every((corner) => pointInPolygon(corner, state.preset.polygon))) {
    return false;
  }

  // A concave hallway can intrude into the rectangle even when all corners are inside.
  return !polygonsCross(corners, state.preset.polygon);
}

function isValidTransition(from, to, settings) {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const rotation = angularDistance(from.theta, to.theta);
  const samples = Math.max(2, Math.ceil(distance / 2.5), Math.ceil(rotation / 2.5));
  let signedAngle = normalizeAngle(to.theta) - normalizeAngle(from.theta);
  if (signedAngle > 90) signedAngle -= 180;
  if (signedAngle < -90) signedAngle += 180;

  for (let index = 1; index <= samples; index += 1) {
    const ratio = index / samples;
    const pose = {
      x: from.x + (to.x - from.x) * ratio,
      y: from.y + (to.y - from.y) * ratio,
      theta: normalizeAngle(from.theta + signedAngle * ratio),
    };
    if (!isValidPose(pose, settings)) return false;
  }
  return true;
}

class MinHeap {
  constructor() {
    this.items = [];
  }

  get size() {
    return this.items.length;
  }

  push(item) {
    this.items.push(item);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.items[parent].priority <= item.priority) break;
      this.items[index] = this.items[parent];
      index = parent;
    }
    this.items[index] = item;
  }

  pop() {
    if (this.items.length === 1) return this.items.pop();
    const root = this.items[0];
    const last = this.items.pop();
    let index = 0;

    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= this.items.length) break;
      let child = left;
      if (
        right < this.items.length &&
        this.items[right].priority < this.items[left].priority
      ) {
        child = right;
      }
      if (this.items[child].priority >= last.priority) break;
      this.items[index] = this.items[child];
      index = child;
    }
    this.items[index] = last;
    return root;
  }
}

function stateKey(pose, resolution) {
  return [
    Math.round(pose.x / resolution.position),
    Math.round(pose.y / resolution.position),
    Math.round(normalizeAngle(pose.theta) / resolution.angle) %
      Math.round(180 / resolution.angle),
  ].join(",");
}

function snapPose(pose, resolution) {
  return {
    x: Math.round(pose.x / resolution.position) * resolution.position,
    y: Math.round(pose.y / resolution.position) * resolution.position,
    theta:
      (Math.round(normalizeAngle(pose.theta) / resolution.angle) * resolution.angle) %
      180,
  };
}

function heuristic(pose, goal) {
  return Math.hypot(goal.x - pose.x, goal.y - pose.y) + angularDistance(pose.theta, goal.theta) * 0.35;
}

function goalReached(pose, goal, resolution) {
  return (
    Math.hypot(goal.x - pose.x, goal.y - pose.y) <= resolution.position * 1.5 &&
    angularDistance(pose.theta, goal.theta) <= resolution.angle * 1.5
  );
}

function resolveEndpointPose(preferred, zone, settings, resolution) {
  const candidates = [];
  const angleCount = Math.round(180 / resolution.angle);

  for (let x = zone.minX; x <= zone.maxX; x += resolution.position) {
    for (let y = zone.minY; y <= zone.maxY; y += resolution.position) {
      for (let angleIndex = 0; angleIndex < angleCount; angleIndex += 1) {
        const pose = snapPose(
          { x, y, theta: angleIndex * resolution.angle },
          resolution,
        );
        if (!isValidPose(pose, settings)) continue;

        candidates.push({
          pose,
          score:
            Math.hypot(pose.x - preferred.x, pose.y - preferred.y) +
            angularDistance(pose.theta, preferred.theta) * 0.8,
        });
      }
    }
  }

  candidates.sort((a, b) => a.score - b.score);
  return candidates[0]?.pose ?? null;
}

function reconstructPath(cameFrom, poses, currentKey) {
  const path = [poses.get(currentKey)];
  while (cameFrom.has(currentKey)) {
    currentKey = cameFrom.get(currentKey);
    path.push(poses.get(currentKey));
  }
  return path.reverse();
}

function buildMotionPrimitives(resolution) {
  const step = resolution.position;
  const angle = resolution.angle;
  const directions = [
    { dx: step, dy: 0, cost: 1 },
    { dx: -step, dy: 0, cost: 1 },
    { dx: 0, dy: step, cost: 1 },
    { dx: 0, dy: -step, cost: 1 },
    { dx: step, dy: step, cost: Math.SQRT2 },
    { dx: step, dy: -step, cost: Math.SQRT2 },
    { dx: -step, dy: step, cost: Math.SQRT2 },
    { dx: -step, dy: -step, cost: Math.SQRT2 },
  ];
  const moves = directions.map((move) => ({ ...move, da: 0 }));

  // Coupled moves approximate the smooth turn-and-translate motion used manually.
  for (const direction of directions) {
    moves.push(
      { ...direction, da: angle, cost: direction.cost + 0.55 },
      { ...direction, da: -angle, cost: direction.cost + 0.55 },
    );
  }
  moves.push(
    { dx: 0, dy: 0, da: angle, cost: 0.7 },
    { dx: 0, dy: 0, da: -angle, cost: 0.7 },
  );
  return moves;
}

async function findPath(settings, resolution) {
  const start = resolveEndpointPose(
    state.preset.start,
    state.preset.startZone,
    settings,
    resolution,
  );
  const goal = resolveEndpointPose(
    state.preset.goal,
    state.preset.goalZone,
    settings,
    resolution,
  );
  if (!start || !goal) {
    return { path: null, visited: 0, reason: "endpoint" };
  }

  const open = new MinHeap();
  const startKey = stateKey(start, resolution);
  const cameFrom = new Map();
  const poses = new Map([[startKey, start]]);
  const costs = new Map([[startKey, 0]]);
  const closed = new Set();
  open.push({ key: startKey, pose: start, priority: heuristic(start, goal) });

  const moves = buildMotionPrimitives(resolution);

  let visited = 0;
  while (open.size && visited < resolution.maxVisited) {
    const current = open.pop();
    if (closed.has(current.key)) continue;
    closed.add(current.key);
    visited += 1;

    if (goalReached(current.pose, goal, resolution)) {
      const path = reconstructPath(cameFrom, poses, current.key);
      if (isValidTransition(path[path.length - 1], goal, settings)) path.push(goal);
      return { path, visited, reason: "found", start, goal };
    }

    for (const move of moves) {
      const next = {
        x: current.pose.x + move.dx,
        y: current.pose.y + move.dy,
        theta: normalizeAngle(current.pose.theta + move.da),
      };
      const key = stateKey(next, resolution);
      if (closed.has(key) || !isValidTransition(current.pose, next, settings)) continue;

      const nextCost = costs.get(current.key) + move.cost;
      if (nextCost >= (costs.get(key) ?? Infinity)) continue;
      cameFrom.set(key, current.key);
      poses.set(key, next);
      costs.set(key, nextCost);
      open.push({
        key,
        pose: next,
        priority: nextCost + heuristic(next, goal) / resolution.position,
      });
    }

    if (visited % 3000 === 0) {
      controls.poseReadout.textContent = `${visited.toLocaleString()} poses checked`;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }

  return {
    path: null,
    visited,
    reason: visited >= resolution.maxVisited ? "limit" : "exhausted",
  };
}

function getSettings() {
  return {
    length: Math.max(40, Number(controls.length.value) || 150),
    width: Math.max(30, Number(controls.width.value) || 70),
    clearance: Number(controls.clearance.value),
  };
}

function getManualConstraintSettings() {
  const settings = getSettings();
  return {
    ...settings,
    // Manual movement constrains the expanded dashed envelope, not only the body.
    clearance: Math.max(0, settings.clearance),
  };
}

function endpointZone(pose, bounds) {
  const radiusX = Math.max(35, bounds.width * 0.09);
  const radiusY = Math.max(35, bounds.height * 0.09);
  return {
    minX: Math.max(0, pose.x - radiusX),
    maxX: Math.min(bounds.width, pose.x + radiusX),
    minY: Math.max(0, pose.y - radiusY),
    maxY: Math.min(bounds.height, pose.y + radiusY),
  };
}

function refreshCustomEndpointZones() {
  if (controls.preset.value !== "custom") return;
  state.preset.startZone = endpointZone(state.preset.start, state.preset.bounds);
  state.preset.goalZone = endpointZone(state.preset.goal, state.preset.bounds);
}

function resolveNearestValidPose(preferred, settings, resolution) {
  const local = resolveEndpointPose(
    preferred,
    endpointZone(preferred, state.preset.bounds),
    settings,
    resolution,
  );
  if (local) return local;

  const candidates = [];
  const angleCount = Math.round(180 / resolution.angle);
  for (
    let x = resolution.position;
    x < state.preset.bounds.width;
    x += resolution.position
  ) {
    for (
      let y = resolution.position;
      y < state.preset.bounds.height;
      y += resolution.position
    ) {
      for (let angleIndex = 0; angleIndex < angleCount; angleIndex += 1) {
        const pose = {
          x,
          y,
          theta: angleIndex * resolution.angle,
        };
        if (!isValidPose(pose, settings)) continue;
        candidates.push({
          pose,
          score:
            Math.hypot(x - preferred.x, y - preferred.y) +
            angularDistance(pose.theta, preferred.theta) * 0.8,
        });
      }
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0]?.pose ?? null;
}

function ensureCustomStartFits() {
  if (controls.preset.value !== "custom" || !state.customStartSet) return true;
  const resolution = RESOLUTIONS[controls.resolution.value];
  const fitted = resolveNearestValidPose(
    state.preset.start,
    getSettings(),
    resolution,
  );
  if (!fitted) return false;
  state.preset.start = fitted;
  refreshCustomEndpointZones();
  return true;
}

function ensureCustomGoalFits() {
  if (controls.preset.value !== "custom" || !state.customGoalSet) return true;
  const resolution = RESOLUTIONS[controls.resolution.value];
  const fitted = resolveNearestValidPose(
    state.preset.goal,
    getSettings(),
    resolution,
  );
  if (!fitted) return false;
  state.preset.goal = fitted;
  refreshCustomEndpointZones();
  return true;
}

function updateResolvedEndpoints() {
  const settings = getSettings();
  const resolution = RESOLUTIONS[controls.resolution.value];
  state.resolvedStart = resolveEndpointPose(
    state.preset.start,
    state.preset.startZone,
    settings,
    resolution,
  );
  state.resolvedGoal = resolveEndpointPose(
    state.preset.goal,
    state.preset.goalZone,
    settings,
    resolution,
  );
}

function worldToCanvas(point) {
  return {
    x: state.offsetX + point.x * state.scale,
    y: state.offsetY + point.y * state.scale,
  };
}

function canvasToWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const canvasX = ((clientX - rect.left) / rect.width) * canvas.width;
  const canvasY = ((clientY - rect.top) / rect.height) * canvas.height;
  return {
    x: (canvasX - state.offsetX) / state.scale,
    y: (canvasY - state.offsetY) / state.scale,
  };
}

function clampToWorkspace(point) {
  return {
    x: Math.max(5, Math.min(state.preset.bounds.width - 5, Math.round(point.x / 5) * 5)),
    y: Math.max(5, Math.min(state.preset.bounds.height - 5, Math.round(point.y / 5) * 5)),
  };
}

function tracePolygon(points) {
  const first = worldToCanvas(points[0]);
  context.beginPath();
  context.moveTo(first.x, first.y);
  for (let index = 1; index < points.length; index += 1) {
    const point = worldToCanvas(points[index]);
    context.lineTo(point.x, point.y);
  }
  context.closePath();
}

function drawMarker(pose, color, label) {
  const point = worldToCanvas(pose);
  context.save();
  context.translate(point.x, point.y);
  context.fillStyle = color;
  context.strokeStyle = "rgba(255,255,255,0.85)";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(0, 0, 10, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.fillStyle = "#25312b";
  context.font = "700 13px system-ui";
  context.fillText(label, 15, 5);
  context.restore();
}

function drawEditorHandles() {
  if (controls.preset.value !== "custom" || state.manualMode) return;

  state.preset.polygon.forEach((vertex, index) => {
    const point = worldToCanvas(vertex);
    context.beginPath();
    context.arc(point.x, point.y, 8, 0, Math.PI * 2);
    context.fillStyle = "#fffdf8";
    context.fill();
    context.strokeStyle = index === state.dragTarget?.index ? "#f0a83d" : "#1f6750";
    context.lineWidth = 3;
    context.stroke();
  });
}

function interiorAngle(previous, current, next) {
  const incoming = { x: current.x - previous.x, y: current.y - previous.y };
  const outgoing = { x: next.x - current.x, y: next.y - current.y };
  const turn =
    (Math.atan2(
      incoming.x * outgoing.y - incoming.y * outgoing.x,
      incoming.x * outgoing.x + incoming.y * outgoing.y,
    ) *
      180) /
    Math.PI;
  let signedArea = 0;
  for (let index = 0; index < state.preset.polygon.length; index += 1) {
    const after = (index + 1) % state.preset.polygon.length;
    signedArea +=
      state.preset.polygon[index].x * state.preset.polygon[after].y -
      state.preset.polygon[after].x * state.preset.polygon[index].y;
  }
  const angle = signedArea >= 0 ? 180 - turn : 180 + turn;
  return ((angle % 360) + 360) % 360;
}

function drawMeasurementLabel(text, point, background) {
  const canvasPoint = worldToCanvas(point);
  context.font = "700 12px system-ui";
  const width = context.measureText(text).width + 12;
  context.fillStyle = background;
  context.fillRect(canvasPoint.x - width / 2, canvasPoint.y - 10, width, 20);
  context.fillStyle = "#17211c";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvasPoint.x, canvasPoint.y);
}

function drawRoomMeasurements() {
  if (
    controls.preset.value !== "custom" ||
    !state.showMeasurements
  ) {
    return;
  }

  const polygon = state.preset.polygon;
  polygon.forEach((point, index) => {
    const previous = polygon[(index - 1 + polygon.length) % polygon.length];
    const next = polygon[(index + 1) % polygon.length];
    drawMeasurementLabel(
      `${Math.round(interiorAngle(previous, point, next))}°`,
      {
        x: point.x * 0.82 + ((previous.x + next.x) / 2) * 0.18,
        y: point.y * 0.82 + ((previous.y + next.y) / 2) * 0.18,
      },
      "rgba(240, 183, 101, 0.92)",
    );
    drawMeasurementLabel(
      `${Math.round(Math.hypot(next.x - point.x, next.y - point.y))} cm`,
      { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 },
      "rgba(255, 253, 248, 0.94)",
    );
  });
  context.textAlign = "start";
  context.textBaseline = "alphabetic";
}

function rotationHandlePosition(pose, settings) {
  const distance = settings.length / 2 + 28 / state.scale;
  const angle = degreesToRadians(pose.theta);
  return {
    x: pose.x + Math.cos(angle) * distance,
    y: pose.y + Math.sin(angle) * distance,
  };
}

function drawFurniture(pose, settings) {
  const actual = furnitureCorners(pose, settings.length, settings.width);
  const clearance = furnitureCorners(
    pose,
    settings.length,
    settings.width,
    settings.clearance,
  );

  tracePolygon(clearance);
  context.fillStyle = "rgba(64, 108, 150, 0.13)";
  context.fill();
  context.setLineDash([5, 4]);
  context.strokeStyle = "rgba(64, 108, 150, 0.45)";
  context.lineWidth = 1.5;
  context.stroke();
  context.setLineDash([]);

  tracePolygon(actual);
  context.fillStyle = "#406c96";
  context.fill();
  context.strokeStyle = "#24496c";
  context.lineWidth = 2;
  context.stroke();

  const center = worldToCanvas(pose);
  const heading = degreesToRadians(pose.theta);
  context.beginPath();
  context.moveTo(center.x, center.y);
  context.lineTo(
    center.x + Math.cos(heading) * Math.min(34, settings.length * state.scale * 0.3),
    center.y + Math.sin(heading) * Math.min(34, settings.length * state.scale * 0.3),
  );
  context.strokeStyle = "rgba(255,255,255,0.8)";
  context.lineWidth = 2;
  context.stroke();

  if (state.manualMode) {
    const handle = worldToCanvas(rotationHandlePosition(pose, settings));
    context.beginPath();
    context.moveTo(
      center.x + Math.cos(heading) * (settings.length * state.scale) / 2,
      center.y + Math.sin(heading) * (settings.length * state.scale) / 2,
    );
    context.lineTo(handle.x, handle.y);
    context.strokeStyle = "#1f6750";
    context.lineWidth = 2;
    context.stroke();

    context.beginPath();
    context.arc(handle.x, handle.y, 9, 0, Math.PI * 2);
    context.fillStyle = "#fffdf8";
    context.fill();
    context.strokeStyle = "#1f6750";
    context.lineWidth = 3;
    context.stroke();
  }
}

function drawPath(path) {
  if (path.length < 2) return;
  context.beginPath();
  path.forEach((pose, index) => {
    const point = worldToCanvas(pose);
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  });
  context.strokeStyle = "rgba(31, 103, 80, 0.55)";
  context.lineWidth = 3;
  context.setLineDash([7, 7]);
  context.stroke();
  context.setLineDash([]);

  const interval = Math.max(1, Math.floor(path.length / 7));
  path.forEach((pose, index) => {
    if (index % interval !== 0) return;
    const point = worldToCanvas(pose);
    context.beginPath();
    context.arc(point.x, point.y, 3, 0, Math.PI * 2);
    context.fillStyle = "#1f6750";
    context.fill();
  });
}

function drawScene() {
  const preset = state.preset;
  const padding = 34;
  state.scale = Math.min(
    (canvas.width - padding * 2) / preset.bounds.width,
    (canvas.height - padding * 2) / preset.bounds.height,
  );
  state.offsetX = (canvas.width - preset.bounds.width * state.scale) / 2;
  state.offsetY = (canvas.height - preset.bounds.height * state.scale) / 2;

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#dedbd3";
  context.fillRect(0, 0, canvas.width, canvas.height);

  tracePolygon(preset.polygon);
  context.fillStyle = "#fffdf8";
  context.fill();
  context.strokeStyle = "#38443d";
  context.lineJoin = "round";
  context.lineWidth = 7;
  context.stroke();
  drawRoomMeasurements();

  const editingCustomRoom = controls.preset.value === "custom";
  if (!editingCustomRoom || state.customStartSet) {
    drawMarker(
      editingCustomRoom ? preset.start : state.resolvedStart || preset.start,
      "#1f6750",
      "START",
    );
  }
  if (!editingCustomRoom || state.customGoalSet) {
    drawMarker(
      editingCustomRoom ? preset.goal : state.resolvedGoal || preset.goal,
      "#f0a83d",
      "GOAL",
    );
  }
  if (!editingCustomRoom || state.customGoalSet) drawPath(state.path);
  if (!editingCustomRoom || state.customStartSet) {
    drawFurniture(
      state.manualMode
        ? state.manualPose
        : state.displayPose || state.resolvedStart || preset.start,
      getSettings(),
    );
  }
  drawEditorHandles();
}

function setResult(kind, title, detail) {
  controls.result.className = `result ${kind}`;
  controls.result.innerHTML = `<strong>${title}</strong><span>${detail}</span>`;
}

function stopAnimation() {
  if (state.animationFrame) cancelAnimationFrame(state.animationFrame);
  state.animationFrame = null;
}

function animatePath() {
  stopAnimation();
  if (!state.path.length) return;
  const duration = Math.max(2200, Math.min(9000, state.path.length * 55));
  const startTime = performance.now();

  function frame(now) {
    const progress = Math.min(1, (now - startTime) / duration);
    const preciseIndex = progress * (state.path.length - 1);
    const index = Math.floor(preciseIndex);
    const nextIndex = Math.min(state.path.length - 1, index + 1);
    const localProgress = preciseIndex - index;
    const from = state.path[index];
    const to = state.path[nextIndex];
    let delta = normalizeAngle(to.theta) - normalizeAngle(from.theta);
    if (delta > 90) delta -= 180;
    if (delta < -90) delta += 180;

    state.displayPose = {
      x: from.x + (to.x - from.x) * localProgress,
      y: from.y + (to.y - from.y) * localProgress,
      theta: normalizeAngle(from.theta + delta * localProgress),
    };
    controls.poseReadout.textContent =
      `${Math.round(state.displayPose.x)} cm, ${Math.round(state.displayPose.y)} cm · ` +
      `${Math.round(state.displayPose.theta)}°`;
    controls.progress.style.width = `${progress * 100}%`;
    drawScene();

    if (progress < 1) {
      state.animationFrame = requestAnimationFrame(frame);
    } else {
      state.animationFrame = null;
    }
  }

  state.animationFrame = requestAnimationFrame(frame);
}

async function runSimulation() {
  if (
    controls.preset.value === "custom" &&
    (!state.customStartSet || !state.customGoalSet)
  ) {
    setResult("failure", "Finish custom setup", "Place both START and GOAL before running the solver.");
    return;
  }
  if (state.manualMode) setManualMode(false);
  stopAnimation();
  state.path = [];
  updateResolvedEndpoints();
  state.displayPose = state.resolvedStart || state.preset.start;
  controls.run.disabled = true;
  controls.replay.disabled = true;
  controls.progress.style.width = "0";
  setResult("working", "Searching the pose space", "Checking translation and rotation for collisions.");
  drawScene();

  const settings = getSettings();
  const selectedResolutionName = controls.resolution.value;
  const resolution = RESOLUTIONS[selectedResolutionName];
  await new Promise((resolve) => setTimeout(resolve, 30));
  let result = await findPath(settings, resolution);
  let totalVisited = result.visited;
  let usedFallback = false;

  const fallbackName = FALLBACK_RESOLUTION[selectedResolutionName];
  if (!result.path && fallbackName) {
    usedFallback = true;
    setResult(
      "working",
      "Retrying with finer precision",
      `The first pass checked ${result.visited.toLocaleString()} poses. Refining the position and rotation grid.`,
    );
    controls.poseReadout.textContent = "Starting finer pass";
    await new Promise((resolve) => setTimeout(resolve, 30));
    result = await findPath(settings, RESOLUTIONS[fallbackName]);
    totalVisited += result.visited;
  }

  controls.run.disabled = false;
  if (result.path) {
    state.path = result.path;
    state.resolvedStart = result.start;
    state.resolvedGoal = result.goal;
    state.displayPose = result.path[0];
    controls.replay.disabled = false;
    setResult(
      "success",
      "Route found",
      `${result.path.length} moves after checking ${totalVisited.toLocaleString()} poses` +
        `${usedFallback ? " with the finer fallback" : ""}. ` +
        "The route can translate and rotate simultaneously.",
    );
    animatePath();
    return;
  }

  controls.poseReadout.textContent = `${totalVisited.toLocaleString()} poses checked`;
  const detail =
    result.reason === "endpoint"
      ? "No valid pose fits inside the entrance or exit zone with these dimensions and clearance."
      : `No route was found after checking ${totalVisited.toLocaleString()} poses across ` +
        `${usedFallback ? "two resolutions" : "the selected resolution"}. ` +
        "This is still not proof of physical impossibility.";
  setResult("failure", "No route found at this resolution", detail);
  drawScene();
}

function resetForInputChange() {
  stopAnimation();
  state.path = [];
  const customStartFits = ensureCustomStartFits();
  const customGoalFits = ensureCustomGoalFits();
  updateResolvedEndpoints();
  if (state.manualMode) {
    state.manualPose = { ...(state.resolvedStart || state.preset.start) };
    state.displayPose = state.manualPose;
    controls.replay.disabled = true;
    controls.progress.style.width = "0";
    updateManualFeedback();
    drawScene();
    return;
  }
  state.displayPose = state.resolvedStart || state.preset.start;
  controls.replay.disabled = true;
  controls.progress.style.width = "0";
  controls.poseReadout.textContent = "Ready";
  if (controls.preset.value === "custom" && !state.customStartSet) {
    setResult("idle", "Shape the room first", "Add and drag corners, then choose Pick start.");
  } else if (controls.preset.value === "custom" && !customStartFits) {
    setResult(
      "failure",
      "Furniture does not fit",
      "No valid starting pose exists for the current dimensions and clearance.",
    );
  } else if (controls.preset.value === "custom" && !customGoalFits) {
    setResult(
      "failure",
      "Goal does not fit",
      "No valid goal pose exists for the current dimensions and clearance.",
    );
  } else if (controls.preset.value === "custom" && !state.customGoalSet) {
    setResult("idle", "Choose a goal", "Place the destination to unlock solving.");
  } else {
    setResult("idle", "Ready to simulate", "Adjust the setup, then find a route.");
  }
  drawScene();
}

function updateLayoutLabels() {
  controls.layoutName.textContent = state.preset.name;
  controls.layoutMeta.textContent =
    `${state.preset.bounds.width} × ${state.preset.bounds.height} cm workspace`;
}

function resetCustomRoom() {
  PRESETS.custom = cloneLayout(CUSTOM_TEMPLATE);
  state.preset = PRESETS.custom;
  state.customTool = "room";
  state.customStartSet = false;
  state.customGoalSet = false;
  controls.roomWidth.value = state.preset.bounds.width;
  controls.roomHeight.value = state.preset.bounds.height;
  controls.cornerCount.value = state.preset.polygon.length;
  refreshCustomEndpointZones();
  updateCustomWorkflowUI();
  updateLayoutLabels();
  resetForInputChange();
}

function resizeCustomRoom() {
  if (controls.preset.value !== "custom") return;
  const previous = { ...state.preset.bounds };
  const next = {
    width: Math.max(200, Math.min(1500, Number(controls.roomWidth.value) || previous.width)),
    height: Math.max(200, Math.min(1500, Number(controls.roomHeight.value) || previous.height)),
  };
  const scaleX = next.width / previous.width;
  const scaleY = next.height / previous.height;

  state.preset.polygon = state.preset.polygon.map((point) => ({
    x: Math.round(point.x * scaleX),
    y: Math.round(point.y * scaleY),
  }));
  state.preset.start.x = Math.round(state.preset.start.x * scaleX);
  state.preset.start.y = Math.round(state.preset.start.y * scaleY);
  state.preset.goal.x = Math.round(state.preset.goal.x * scaleX);
  state.preset.goal.y = Math.round(state.preset.goal.y * scaleY);
  state.preset.bounds = next;
  controls.roomWidth.value = next.width;
  controls.roomHeight.value = next.height;
  refreshCustomEndpointZones();
  updateLayoutLabels();
  resetForInputChange();
}

function pointOnInsetRectangle(distance, minX, minY, maxX, maxY) {
  const width = maxX - minX;
  const height = maxY - minY;
  if (distance <= width) return { x: minX + distance, y: minY };
  distance -= width;
  if (distance <= height) return { x: maxX, y: minY + distance };
  distance -= height;
  if (distance <= width) return { x: maxX - distance, y: maxY };
  return { x: minX, y: maxY - (distance - width) };
}

function generateCustomCorners() {
  const count = Math.max(
    3,
    Math.min(20, Math.round(Number(controls.cornerCount.value) || 4)),
  );
  controls.cornerCount.value = count;
  const margin = Math.max(
    20,
    Math.min(state.preset.bounds.width, state.preset.bounds.height) * 0.1,
  );
  const minX = margin;
  const minY = margin;
  const maxX = state.preset.bounds.width - margin;
  const maxY = state.preset.bounds.height - margin;
  const perimeter = 2 * ((maxX - minX) + (maxY - minY));

  state.preset.polygon = Array.from({ length: count }, (_, index) =>
    clampToWorkspace(
      pointOnInsetRectangle(
        (perimeter * index) / count,
        minX,
        minY,
        maxX,
        maxY,
      ),
    ),
  );
  state.customStartSet = false;
  state.customGoalSet = false;
  state.customTool = "room";
  updateCustomWorkflowUI();
  resetForInputChange();
}

function setCustomTool(tool) {
  state.customTool = tool;
  controls.addCorner.classList.toggle("active", tool === "add-corner");
  controls.pickStart.classList.toggle("active", tool === "start");
  controls.pickGoal.classList.toggle("active", tool === "goal");
  updateCustomWorkflowUI();
  updateStageHelp();
  drawScene();
}

function updateCustomWorkflowUI() {
  controls.addCorner.classList.toggle("active", state.customTool === "add-corner");
  controls.pickStart.classList.toggle("active", state.customTool === "start");
  controls.pickGoal.classList.toggle("active", state.customTool === "goal");

  if (controls.preset.value !== "custom") {
    controls.furnitureSection.hidden = false;
    controls.searchSection.hidden = false;
    controls.run.disabled = false;
    controls.manual.disabled = false;
    return;
  }

  controls.furnitureSection.hidden = !state.customStartSet;
  controls.searchSection.hidden = !state.customGoalSet;
  controls.pickGoal.disabled = !state.customStartSet;
  controls.run.disabled = !state.customGoalSet;
  controls.manual.disabled = !state.customGoalSet;

  if (!state.customStartSet) {
    controls.customHelp.textContent =
      state.customTool === "add-corner"
        ? "Click the wall segment where the new corner should be placed."
        : state.customTool === "start"
          ? "Click inside the finished room to place the furniture start."
          : "Shape the room first. Drag corners or add a corner on any wall.";
  } else if (!state.customGoalSet) {
    controls.customHelp.textContent =
      state.customTool === "goal"
        ? "Click inside the room to place the route goal."
        : "Start placed. Pick a goal to unlock manual and automatic solving.";
  } else {
    controls.customHelp.textContent =
      "Setup complete. You can still drag room corners, START, or GOAL.";
  }
}

function closestPointOnSegment(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return { point: { ...start }, distance: Infinity };
  const ratio = Math.max(
    0,
    Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared),
  );
  const closest = {
    x: start.x + dx * ratio,
    y: start.y + dy * ratio,
  };
  return {
    point: closest,
    distance: Math.hypot(point.x - closest.x, point.y - closest.y),
  };
}

function addCustomCornerAt(point) {
  let best = null;
  state.preset.polygon.forEach((start, index) => {
    const end = state.preset.polygon[(index + 1) % state.preset.polygon.length];
    const candidate = closestPointOnSegment(point, start, end);
    if (!best || candidate.distance < best.distance) {
      best = { ...candidate, index };
    }
  });

  if (!best || best.distance > 18 / state.scale) {
    setResult("failure", "Click closer to a wall", "The new corner must be dropped directly on a room boundary.");
    return false;
  }

  const snapped = clampToWorkspace(best.point);
  const candidate = [...state.preset.polygon];
  candidate.splice(best.index + 1, 0, snapped);
  if (!isSimplePolygon(candidate)) return false;
  state.preset.polygon = candidate;
  controls.cornerCount.value = state.preset.polygon.length;
  setCustomTool("room");
  resetForInputChange();
  return true;
}

function removeCustomCorner() {
  if (state.preset.polygon.length <= 3) {
    setResult("failure", "Three corners required", "A room polygon cannot have fewer than three corners.");
    return;
  }

  const candidate = state.preset.polygon.slice(0, -1);
  if (!isSimplePolygon(candidate)) {
    setResult("failure", "Corner cannot be removed", "Removing that corner would create an invalid room boundary.");
    return;
  }
  state.preset.polygon = candidate;
  controls.cornerCount.value = state.preset.polygon.length;
  resetForInputChange();
}

function updateStageHelp() {
  if (state.manualMode) {
    controls.stageHelp.textContent =
      "Drag the furniture to move it. Drag the round handle to rotate; walls block invalid movement.";
  } else if (controls.preset.value === "custom") {
    const instructions = {
      "add-corner": "Click directly on a wall segment to insert a draggable corner.",
      start: "Click inside the room to place the furniture start.",
      goal: "Click inside the room to place the route goal.",
      room: "Drag white wall handles to shape the room. Changes snap to a 5 cm grid.",
    };
    controls.stageHelp.textContent = instructions[state.customTool];
  } else {
    controls.stageHelp.textContent =
      "The line tracks the furniture center. Highlighted poses mark key changes in direction or rotation.";
  }
}

function updateManualFeedback() {
  if (!state.manualMode || !state.manualPose) return;
  const settings = getManualConstraintSettings();
  const goal = state.resolvedGoal || state.preset.goal;
  const nearGoal =
    Math.hypot(state.manualPose.x - goal.x, state.manualPose.y - goal.y) <=
    Math.max(25, RESOLUTIONS[controls.resolution.value].position * 3);

  controls.poseReadout.textContent =
    `${Math.round(state.manualPose.x)} cm, ${Math.round(state.manualPose.y)} cm · ` +
    `${Math.round(state.manualPose.theta)}°`;
  if (nearGoal) {
    setResult("success", "Manual route complete", "The furniture reached the goal in a valid pose.");
  } else {
    setResult(
      "success",
      "Manual solve active",
      `Walls constrain the furniture plus its ${settings.clearance} cm safety clearance.`,
    );
  }
}

function setManualMode(enabled) {
  if (
    enabled &&
    controls.preset.value === "custom" &&
    (!state.customStartSet || !state.customGoalSet)
  ) {
    setResult("failure", "Finish custom setup", "Place both START and GOAL before manual solving.");
    return;
  }
  stopAnimation();
  state.manualMode = enabled;
  controls.manual.classList.toggle("active", enabled);
  controls.manual.textContent = enabled ? "Exit manual solve" : "Manual solve";
  controls.resetFurniture.disabled = !enabled;
  controls.replay.disabled = enabled || !state.path.length;

  if (enabled) {
    updateResolvedEndpoints();
    state.path = [];
    state.manualPose = {
      ...(state.resolvedStart || state.preset.start),
    };
    state.displayPose = state.manualPose;
    controls.progress.style.width = "0";
    updateManualFeedback();
  } else {
    state.manualPose = null;
    state.displayPose = state.resolvedStart || state.preset.start;
    setResult("idle", "Ready to simulate", "Adjust the setup, then find a route.");
    controls.poseReadout.textContent = "Ready";
  }

  updateStageHelp();
  drawScene();
}

function resetManualFurniture() {
  updateResolvedEndpoints();
  state.manualPose = { ...(state.resolvedStart || state.preset.start) };
  updateManualFeedback();
  drawScene();
}

function hitTestFurniture(point) {
  if (!state.manualMode || !state.manualPose) return null;
  const settings = getSettings();
  const handle = rotationHandlePosition(state.manualPose, settings);
  if (Math.hypot(point.x - handle.x, point.y - handle.y) <= 16 / state.scale) {
    return { type: "furniture-rotate" };
  }
  if (pointInPolygon(point, furnitureCorners(state.manualPose, settings.length, settings.width))) {
    return {
      type: "furniture-move",
      offsetX: state.manualPose.x - point.x,
      offsetY: state.manualPose.y - point.y,
    };
  }
  return null;
}

function hitTestEditorTarget(point) {
  const threshold = 15 / state.scale;
  const targets = [
    ...(state.customStartSet ? [{ type: "start", point: state.preset.start }] : []),
    ...(state.customGoalSet ? [{ type: "goal", point: state.preset.goal }] : []),
    ...state.preset.polygon.map((vertex, index) => ({
      type: "vertex",
      index,
      point: vertex,
    })),
  ];
  return (
    targets.find(
      (target) =>
        Math.hypot(point.x - target.point.x, point.y - target.point.y) <= threshold,
    ) || null
  );
}

function moveEditorTarget(target, point) {
  const snapped = clampToWorkspace(point);
  if (target.type === "vertex") {
    const candidate = state.preset.polygon.map((vertex, index) =>
      index === target.index ? snapped : vertex,
    );
    if (!isSimplePolygon(candidate)) return;
    state.preset.polygon = candidate;
  } else if (pointInPolygon(snapped, state.preset.polygon)) {
    const fitted = resolveNearestValidPose(
      { ...snapped, theta: state.preset[target.type].theta },
      getSettings(),
      RESOLUTIONS[controls.resolution.value],
    );
    if (!fitted) return;
    state.preset[target.type] = fitted;
    refreshCustomEndpointZones();
  }

  state.path = [];
  state.resolvedStart = null;
  state.resolvedGoal = null;
  state.displayPose = state.preset.start;
  controls.replay.disabled = true;
  controls.progress.style.width = "0";
  drawScene();
}

function interpolatePose(from, to, ratio) {
  let angleDelta = normalizeAngle(to.theta) - normalizeAngle(from.theta);
  if (angleDelta > 90) angleDelta -= 180;
  if (angleDelta < -90) angleDelta += 180;
  return {
    x: from.x + (to.x - from.x) * ratio,
    y: from.y + (to.y - from.y) * ratio,
    theta: normalizeAngle(from.theta + angleDelta * ratio),
  };
}

function constrainManualPose(previous, desired, settings) {
  if (isValidTransition(previous, desired, settings)) return desired;

  let validRatio = 0;
  let invalidRatio = 1;
  for (let iteration = 0; iteration < 12; iteration += 1) {
    const ratio = (validRatio + invalidRatio) / 2;
    const candidate = interpolatePose(previous, desired, ratio);
    if (isValidTransition(previous, candidate, settings)) {
      validRatio = ratio;
    } else {
      invalidRatio = ratio;
    }
  }
  return interpolatePose(previous, desired, validRatio);
}

function moveFurnitureTarget(target, point) {
  const previous = { ...state.manualPose };
  let next;
  if (target.type === "furniture-move") {
    next = {
      ...state.manualPose,
      ...clampToWorkspace({
        x: point.x + target.offsetX,
        y: point.y + target.offsetY,
      }),
    };
  } else {
    next = {
      ...state.manualPose,
      theta: normalizeAngle(
        Math.round(
          (Math.atan2(point.y - state.manualPose.y, point.x - state.manualPose.x) * 180) /
            Math.PI,
        ),
      ),
    };
  }
  state.manualPose = constrainManualPose(
    previous,
    next,
    getManualConstraintSettings(),
  );
  updateManualFeedback();
  drawScene();
}

canvas.addEventListener("pointerdown", (event) => {
  const point = canvasToWorld(event.clientX, event.clientY);
  if (controls.preset.value === "custom" && !state.manualMode) {
    if (state.customTool === "add-corner") {
      addCustomCornerAt(point);
      event.preventDefault();
      return;
    }
    if (state.customTool === "start" || state.customTool === "goal") {
      const snapped = clampToWorkspace(point);
      if (!pointInPolygon(snapped, state.preset.polygon)) {
        setResult("failure", "Pick inside the room", "START and GOAL must be placed within the room boundary.");
        return;
      }
      if (state.customTool === "start") {
        const fitted = resolveNearestValidPose(
          { ...snapped, theta: 0 },
          getSettings(),
          RESOLUTIONS[controls.resolution.value],
        );
        if (!fitted) {
          setResult(
            "failure",
            "Furniture cannot fit",
            "No valid furniture pose exists in this room with the current dimensions and clearance.",
          );
          return;
        }
        state.preset.start = fitted;
        state.customStartSet = true;
        refreshCustomEndpointZones();
        setCustomTool("goal");
      } else {
        const fitted = resolveNearestValidPose(
          { ...snapped, theta: 0 },
          getSettings(),
          RESOLUTIONS[controls.resolution.value],
        );
        if (!fitted) {
          setResult(
            "failure",
            "Furniture cannot fit",
            "No valid furniture pose exists near the selected goal.",
          );
          return;
        }
        state.preset.goal = fitted;
        state.customGoalSet = true;
        refreshCustomEndpointZones();
        setCustomTool("room");
      }
      updateResolvedEndpoints();
      state.displayPose = state.resolvedStart || state.preset.start;
      updateCustomWorkflowUI();
      resetForInputChange();
      event.preventDefault();
      return;
    }
  }
  const target =
    hitTestFurniture(point) ||
    (controls.preset.value === "custom" && !state.manualMode
      ? hitTestEditorTarget(point)
      : null);
  if (!target) return;
  stopAnimation();
  state.dragTarget = target;
  canvas.setPointerCapture(event.pointerId);
  canvas.style.cursor = "grabbing";
  controls.run.disabled = true;
  event.preventDefault();
});

canvas.addEventListener("pointermove", (event) => {
  if (state.dragTarget) {
    const point = canvasToWorld(event.clientX, event.clientY);
    if (state.dragTarget.type.startsWith("furniture-")) {
      moveFurnitureTarget(state.dragTarget, point);
    } else {
      moveEditorTarget(state.dragTarget, point);
    }
    return;
  }
  const point = canvasToWorld(event.clientX, event.clientY);
  if (
    controls.preset.value === "custom" &&
    !state.manualMode &&
    state.customTool !== "room"
  ) {
    canvas.style.cursor = "crosshair";
    return;
  }
  const target =
    hitTestFurniture(point) ||
    (controls.preset.value === "custom" ? hitTestEditorTarget(point) : null);
  canvas.style.cursor = target ? "grab" : "default";
});

function finishEditorDrag(event) {
  if (!state.dragTarget) return;
  state.dragTarget = null;
  if (canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
  canvas.style.cursor = "default";
  updateCustomWorkflowUI();
  if (state.manualMode) {
    updateManualFeedback();
    drawScene();
  } else {
    resetForInputChange();
  }
}

canvas.addEventListener("pointerup", finishEditorDrag);
canvas.addEventListener("pointercancel", finishEditorDrag);

controls.preset.addEventListener("change", () => {
  state.preset = PRESETS[controls.preset.value];
  if (state.manualMode) setManualMode(false);
  const isCustom = controls.preset.value === "custom";
  controls.customControls.hidden = !isCustom;
  if (isCustom) {
    state.customTool = "room";
    state.customStartSet = false;
    state.customGoalSet = false;
    controls.roomWidth.value = state.preset.bounds.width;
    controls.roomHeight.value = state.preset.bounds.height;
    controls.cornerCount.value = state.preset.polygon.length;
    refreshCustomEndpointZones();
  }
  updateCustomWorkflowUI();
  updateStageHelp();
  updateLayoutLabels();
  resetForInputChange();
});

controls.clearance.addEventListener("input", () => {
  controls.clearanceOutput.textContent = `${controls.clearance.value} cm`;
  resetForInputChange();
});

[controls.length, controls.width, controls.resolution].forEach((control) => {
  control.addEventListener("change", resetForInputChange);
});

controls.run.addEventListener("click", runSimulation);
controls.replay.addEventListener("click", animatePath);
controls.manual.addEventListener("click", () => setManualMode(!state.manualMode));
controls.resetFurniture.addEventListener("click", resetManualFurniture);
controls.roomWidth.addEventListener("change", resizeCustomRoom);
controls.roomHeight.addEventListener("change", resizeCustomRoom);
controls.generateCorners.addEventListener("click", generateCustomCorners);
controls.showMeasurements.addEventListener("change", () => {
  state.showMeasurements = controls.showMeasurements.checked;
  drawScene();
});
controls.saveRoom.addEventListener("click", saveCustomRoom);
controls.loadRoom.addEventListener("click", loadCustomRoom);
controls.deleteRoom.addEventListener("click", deleteCustomRoom);
controls.savedRoomSelect.addEventListener("change", () => {
  const hasSelection = Boolean(controls.savedRoomSelect.value);
  controls.loadRoom.disabled = !hasSelection;
  controls.deleteRoom.disabled = !hasSelection;
  if (hasSelection) controls.saveName.value = controls.savedRoomSelect.value;
});
controls.saveName.addEventListener("keydown", (event) => {
  if (event.key === "Enter") saveCustomRoom();
});
controls.addCorner.addEventListener("click", () =>
  setCustomTool(state.customTool === "add-corner" ? "room" : "add-corner"),
);
controls.removeCorner.addEventListener("click", removeCustomCorner);
controls.pickStart.addEventListener("click", () => setCustomTool("start"));
controls.pickGoal.addEventListener("click", () => setCustomTool("goal"));
controls.resetRoom.addEventListener("click", resetCustomRoom);
window.addEventListener("resize", drawScene);

updateResolvedEndpoints();
state.displayPose = state.resolvedStart || state.preset.start;
updateCustomWorkflowUI();
refreshSavedRoomList();
drawScene();
