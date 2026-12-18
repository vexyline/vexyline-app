# Bevy: 3D
When: bevy 3d, mesh, material, pbr, light, camera3d, gltf, 3d model, shadows, bevy physics, rotate, orbit camera, tap a mesh
Summary: 3D in Bevy 0.20 — camera, lights, meshes and materials, rotation, glTF models (embedded), tapping objects, physics, and keeping it fast on phones.
Parent: Bevy games

## A scene (0.20)
```rust
fn setup(mut commands: Commands, mut meshes: ResMut<Assets<Mesh>>, mut mats: ResMut<Assets<StandardMaterial>>) {
    commands.spawn((Camera3d::default(), Transform::from_xyz(0.0, 6.0, 10.0).looking_at(Vec3::ZERO, Vec3::Y), Msaa::Off));
    commands.spawn((DirectionalLight { illuminance: 8000.0, shadow_maps_enabled: false, ..default() },
        Transform::from_xyz(4.0, 8.0, 4.0).looking_at(Vec3::ZERO, Vec3::Y)));
    commands.spawn((Mesh3d(meshes.add(Plane3d::default().mesh().size(20.0, 20.0))), MeshMaterial3d(mats.add(Color::srgb(0.3, 0.5, 0.3)))));
    commands.spawn((Mesh3d(meshes.add(Sphere::new(0.5))),
        MeshMaterial3d(mats.add(StandardMaterial { base_color: Color::srgb(1.0, 0.4, 0.2), perceptual_roughness: 0.6, ..default() })),
        Transform::from_xyz(0.0, 0.5, 0.0)));
}
// The scene-wide light (0.20: GlobalAmbientLight; AmbientLight is now per camera):
// app.insert_resource(GlobalAmbientLight { brightness: 400.0, ..default() })
```
Shapes: `Cuboid::new(w,h,d)`, `Sphere::new(r)`, `Cylinder::new(r,h)`, `Capsule3d::new(r,len)`, `Torus`, `Plane3d`.
Rotation: `t.rotate_y(a)`, `Quat::from_rotation_y(a)`, `t.look_at(target, Vec3::Y)`.

## Models (glTF)
Feature `scene`. Embed the .glb ("Bevy: 2D" → Images), then (0.20: WorldAssetRoot, was SceneRoot):
`commands.spawn(WorldAssetRoot(assets.load(GltfAssetLabel::Scene(0).from_asset("embedded://my_game/assets/ship.glb"))));`

## Tap an object
Feature `mesh_picking`; `app.add_plugins(MeshPickingPlugin)`; then
```rust
commands.spawn((Mesh3d(meshes.add(Cuboid::default())), MeshMaterial3d(mat)))
    .observe(|click: On<PointerClick>, mut commands: Commands| { commands.entity(click.entity).despawn(); });
```
(0.20 names: `PointerClick`, `PointerPress`, `PointerDrag`…; the hit entity is `.entity`.)

## Physics
Simple games: your own (velocity + gravity in `FixedUpdate`, overlap tests). Real physics: avian3d — use the version made for Bevy 0.20 (its README table); it grows the .wasm.

## Fast on phones
- `shadow_maps_enabled: false` unless it matters; 1 directional light + ambient.
- Low-poly meshes; add mesh/material handles once and clone them.
- `Msaa::Off` on the camera; despawn what leaves the view.

Reference: `https://docs.rs/bevy/0.20.0/bevy/pbr/index.html`, `…/bevy/picking/index.html`, examples `https://github.com/bevyengine/bevy/tree/v0.20.0/examples/3d`.
