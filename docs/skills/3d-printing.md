# 3D: printing
When: 3d print, 3d printing, printable, printer, fdm, sla, resin, slicer, cura, prusaslicer, bambu, stl, 3mf, figurine, miniature, enclosure, bracket, mount, печать, напечатать
Summary: Models meant for a 3D printer: solid and closed, walls thick enough, a flat base, overhangs, tolerances, millimetres, STL / 3MF.
Parent: 3D models

## Printing is not the same as showing
A model to LOOK at can be hollow shells, thin planes and floating parts. A model to PRINT must be
a real solid. Ask (or infer) which one it is; for printing follow every rule below.

## Rules for printable models
- **Closed and solid** (watertight, manifold): every part a closed volume. No planes, rings or
  circles (zero thickness), no open tubes. Use box, cylinder, sphere, capsule, lathe (closed
  profile), extrude — not plane/ring/circle.
- **Wall thickness**: at least 1.2–2 mm for FDM (filament), 0.6–1 mm for resin. Pins and thin
  details ≥ 2 mm on FDM.
- **One piece**: parts overlap or touch (slicers merge overlaps); nothing floats in the air.
- **Flat base** on y = 0, the biggest flat face down. Round things get a flattened bottom.
- **Overhangs** ≤ 45° from vertical print without supports; bridges ≤ ~10 mm. Chamfer instead of
  big flat overhangs; split tall awkward models into parts that print flat.
- **Fit between parts**: 0.2–0.4 mm gap for parts that slide or snap together (0.1–0.2 on resin).
- **Holes**: printed holes come out ~0.2 mm smaller — make them that much bigger.
- **Size**: the scene is in metres; slicers read STL as millimetres. A 60 mm figurine is 0.06 in
  the scene — tell the person to scale ×1000 when importing, or build in mm-sized numbers and say
  so. Check it fits the printer (a common bed is 220×220×250 mm).
- **Detail**: below ~0.4 mm (FDM nozzle) it disappears; resin holds ~0.05 mm.

## Handing it over
Export from the entry: **STL** (every slicer) or **3MF** (keeps units and colours: Prusa, Bambu,
Cura). OBJ also works. Say which settings fit: layer 0.2 mm, 15–20 % infill for decor, 40 %+ and
3–4 walls for parts that carry load; PLA for decor, PETG for outdoors and strength.
