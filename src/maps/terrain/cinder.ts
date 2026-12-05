function unit(v: number): number { return Math.max(0, Math.min(1, v)); }
function centered(v: number): number { return v - 6144 * Math.floor((v + 3072) / 6144); }

// Positive inside the shoreline. Skewing the long axis gives each skerry a lee tail.
function island(x: number, z: number, cx: number, cz: number, w: number, l: number, skew: number): number {
    const dz = centered(z - cz);
    const dx = centered(x - cx) - skew * dz;
    return (1 - Math.sqrt(dx * dx / (w * w) + dz * dz / (l * l))) * Math.min(w, l);
}

export function sample(x: number, z: number, macro: number, detail: number, grain: number, out: Float32Array): void {
    x = centered(x);
    z = centered(z);
    const rough = 82 * (macro - 0.5) + 64 * (detail - 0.5) + 22 * (grain - 0.5);
    const dx = x / 1.24;
    const dz = z + 590;
    const radius = Math.sqrt(dx * dx + dz * dz);
    const angle = Math.atan2(dx, dz);
    const west = unit((-dx + 240) / 1150);
    const spine = 1240 + 83 * Math.sin(3 * angle + 0.2) + 52 * Math.cos(5 * angle) + rough;
    const ribs = Math.abs(Math.sin(13 * angle + 0.0024 * radius + 2.4 * detail));
    const crest = 315 + 265 * west + 87 * Math.sin(4 * angle - 1.1) + 65 * ribs + 75 * macro;
    const offset = radius - spine;
    const rim = crest - Math.max(0, -offset) * 1.85 - Math.max(0, offset) * (0.71 + 0.29 * ribs);
    // The cut slopes down to a submerged sill and opens out towards the sea.
    const cut = Math.abs(x - 52 * Math.sin(dz * 0.003)) - 175 - Math.max(0, dz - 1100) * 0.12;
    const rock = dz > 0 ? Math.min(rim, cut * 1.24 + rough * 0.55) : rim;
    const lagoon = -12 - 14 * unit((spine - radius) / 800) + rough * 0.06;
    const bed = lagoon - 139 * unit((offset + 80) / 840);
    let h = Math.max(bed, rock);

    let banks = island(x, z, -780, 1540, 171, 496, -0.66);
    banks = Math.max(banks, island(x, z, 545, 1090, 113, 341, 0.92));
    banks = Math.max(banks, island(x, z, -2370, 2280, 382, 541, 0.51));
    banks = Math.max(banks, island(x, z, 1650, -2490, 362, 458, -0.72));
    banks = Math.max(banks, island(x, z, -1160, -2660, 350, 198, 0.28));
    h = Math.max(h, (banks + rough) * (0.65 + 0.46 * detail));
    // Wave-cut benches support the runway and the beacon at known elevations.
    const airfield = island(x, z, 960, 1930, 263, 532, 0.19);
    const runwayGround = Math.min(32, (airfield + rough * 0.52) * 0.86);
    const stack = island(x, z, 2370, -495, 152, 183, -0.21);
    const stackGround = Math.min(124, (stack + rough * 0.30) * 1.55);
    h = Math.max(h, runwayGround, stackGround);
    const onField = airfield > 55 && Math.abs(x - 960) < 120;
    const groves = unit((macro * 0.7 + detail * 0.3 - 0.29) * 5);
    out[0] = h;
    out[1] = onField || stack > 0 ? 0 : groves * unit((h - 10) / 25) * unit((245 - h) / 95) * unit((offset - 15) / 100);
    const volcanic = unit((rim + 20) / 85) * unit((h + 12) / 35);
    out[2] = unit(detail * 0.56 + grain * 0.22 + (macro + volcanic * (ribs - macro)) * 0.22);
}
