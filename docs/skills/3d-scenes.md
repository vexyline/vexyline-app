# 3D: scenes
When: scene, compose, composition, room scene, place models, several models, combine models, diorama, level, environment, workspace 3d, big 3d project
Summary: Put other 3D entries into one scene (by entry), dress it with lights and a ground, and keep big 3D work in a workspace.
Parent: 3D models

## Placing other models
Any 3D entry of the Library — one you made or a file brought in (glb, obj, stl…) — goes into a
scene as an object:
```json
{ "type": "model", "entry": "<3D entry id>", "name": "chair 1", "position": [0.8, 0, 0], "rotation": [0, 90, 0], "scale": 1 }
```
- Find the ids with list_entries / search (type 3D model). A model can be placed many times.
- A placed scene model brings its own objects and named materials; a file model comes as it is.
- Models inside models work up to 4 levels; a scene never contains itself.
- Someone without those entries sees the parts that are missing named; a shared link carries the
  whole scene put together.

## Dressing a scene
- `ground: true` and a `background` colour; lights: one `hemisphere` (0.4–0.7) and one
  `directional` (1–2) at a high angle; add point lights for lamps.
- Keep scale real (metres) so models placed from different sources fit together; fix a wrong one
  with `scale` on its object, not by changing the source.
- `camera: { position, target }` for a chosen view.

## Bigger work: a workspace
For many models, generated assets, scripts that write scenes, or a game: make a workspace
(create_workspace) and keep the files there — `scenes/*.json`, `scripts/*.js`, textures. Write a
scene with a script (run_script), then save it as a 3D entry with create_3d_model. A Bevy game
reads glTF files from its workspace (see the Bevy skills).
