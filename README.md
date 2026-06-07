# Furniture Route Lab

A zero-install browser MVP for testing whether rectangular furniture can move
through a 2D hallway while translating and rotating.

## Run locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Included

- Straight, L-shaped, and U-shaped hallway presets
- Staged custom-room setup before furniture placement
- Click-on-wall corner insertion and draggable room vertices
- User-selected start and goal positions for custom layouts
- Automatic nearest-valid fitting when an endpoint is too close to a wall
- Corner-count generation with optional wall-by-wall additions
- Optional wall-length and interior-angle labels
- Named local saves that restore room, endpoints, and furniture settings
- Furniture length, width, and safety-clearance controls
- Manual furniture translation and rotation constrained by the walls and safety clearance
- A* search over position and rotation
- Coupled translation-and-rotation moves for smooth cornering
- Automatic finer-resolution retry when the first search misses
- Automatic fitting of start and goal poses within endpoint zones
- Collision checks for concave hallway polygons
- Intermediate collision sampling between search states
- Animated route playback
- Explicit "not found at this resolution" results
- Responsive, dependency-free Canvas UI

## Current scope

This is a 2D floor-plan estimate. Furniture stays flat and rigid. The model does
not account for height, stairs, tilting, soft deformation, or removable parts.

Choose **Custom room** to begin with only a rectangular room. Resize it, drag
corners, or arm **Add corner on wall** and click the exact wall segment to split.
After shaping the room, choose **Pick start**, then place the goal to unlock the
manual and automatic solvers. The editor rejects self-crossing boundaries.

Saved rooms use the browser's local storage. They remain available when you
return on the same browser and device, but they are not synchronized online.

## Project structure

```text
index.html   App structure and controls
styles.css   Responsive visual design
app.js       Geometry, A* planner, Canvas rendering, and animation
```
