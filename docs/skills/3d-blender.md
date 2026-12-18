# 3D: Blender
When: blender, blender mcp, import 3d, import model, glb file, fbx, obj file, sketchfab, game engine, bevy model, unity, godot, export model, usdz, ar
Summary: 3D files brought into the Library, models made in Blender (through its MCP bridge), and models going to game engines and AR.
Parent: 3D models

## Files brought in
People add glb, gltf, obj, stl, ply, fbx, dae or 3mf files to the Library (Import): each becomes a
3D entry with the same viewer and exports. You cannot change a file model, but you can PLACE it in
a scene of yours ({ "type": "model", "entry": id }) and build around it.

## Blender through MCP
Blender is the best tool for detailed, realistic models (sculpting, modifiers, UVs, baking PBR
maps). An agent that drives Blender (Blender's MCP bridge) can send the result here: with a key
that has "Make 3D models in your Library", its MCP tools `list_3d_models`, `read_3d_model` and
`save_3d_model` take a GLB as base64. In Blender: apply modifiers, metres, +Y up on export, embed
textures in the GLB, under ~50 MB.

## Game engines
- **Bevy** (Rust → WebAssembly, in a workspace): glTF/GLB in `assets/`, metres, y up, PBR
  materials as in the glTF — see the Bevy skills.
- **Godot / Unity / Unreal**: GLB or FBX; keep real scale and named meshes.
- **AR on iPhone**: USDZ export.
