"""The headland light and a two-masted Cornish fishing lugger, Y up and bow along +Z."""

from math import cos, pi, sin, tau


def _radial(a, r, y, across=0):
    """Turn a point about the tower, keeping offsets in the local façade plane."""
    return (sin(a) * r + cos(a) * across, y, cos(a) * r - sin(a) * across)


def lighthouse(m):
    wall, slate, lens, tower = 6, 7, 8, 9
    cream, stone, granite = 0xFFF3D9, 0xC4B8A0, 0x857E71
    iron, peacock, brass = 0x1B323B, 0x13636A, 0xDC9A40
    red, rim = 0xD8492B, 0x913724

    def drum(y0, y1, r0, r1, paint, kind=0, sides=32):
        m.tube((0, y0, 0), (0, y1, 0), r0, paint, kind, top=r1, sides=sides)

    # Battered stone apron and limewash. The daymark is part of the taper
    # itself so its edges stay crisp from the full-island view.
    drum(-1.0, 0.15, 1.10, 1.01, granite, tower)
    drum(0.15, 0.23, 1.04, 1.04, stone)
    drum(0.23, 0.33, 0.88, 0.84, granite, tower)
    drum(0.33, 0.405, 0.85, 0.815, stone)
    drum(0.405, 1.63, 0.80, 0.697, cream, tower)
    drum(1.63, 2.54, 0.697, 0.62, red, tower)
    drum(2.54, 3.45, 0.62, 0.543, cream, tower)
    drum(3.45, 3.51, 0.59, 0.59, granite)
    drum(3.51, 3.74, 0.59, 0.785, cream, tower)
    drum(3.74, 3.805, 0.865, 0.865, iron)
    drum(3.805, 3.86, 0.89, 0.89, stone)

    # Each corbel lines up with its upright. Keep the lantern cage clear of
    # the rotating r=0.478 night lens in sky.ts, centred at y=4.35.
    for i in range(12):
        a = i * tau / 12
        m.box(_radial(a, 0.682, 3.60), (0.075, 0.363, 0.109), stone, pitch=0.66, yaw=a)
        m.tube(_radial(a, 0.824, 3.83), _radial(a, 0.824, 4.255), 0.019, iron, sides=6)
        m.box(_radial(a, 0.498, 4.35), (0.035, 0.61, 0.056), iron, yaw=a)
        m.box(_radial(a, 0.535, 3.951), (0.155, 0.085, 0.052), peacock, yaw=a)
    m.ring((0, 4.054, 0), 0.824, 0.012, iron, sides=36)
    m.ring((0, 4.255, 0), 0.824, 0.022, iron, sides=36)
    drum(3.86, 4.028, 0.566, 0.525, iron)
    drum(4.028, 4.06, 0.56, 0.56, brass)
    drum(4.06, 4.64, 0.459, 0.459, 0xFFD591, lens, 24)
    drum(4.336, 4.363, 0.495, 0.495, brass, sides=24)
    drum(4.64, 4.708, 0.542, 0.635, iron)
    drum(4.708, 4.74, 0.655, 0.655, brass)
    drum(4.74, 4.8, 0.683, 0.683, rim)

    # Pressed metal gores step out just before the rolled eave. Highlights
    # follow the ribs of the dome rather than a painted-on specular stripe.
    profile = [(0.67, 4.8), (0.60, 4.855), (0.502, 5.00), (0.35, 5.12), (0.14, 5.19)]
    for i in range(16):
        a = i * tau / 16
        for j, ((r0, y0), (r1, y1)) in enumerate(zip(profile, profile[1:])):
            for start, end, left, right, paint in (
                (0.0, 0.09, 1, 1.047, 0xED6B41),
                (0.09, 0.18, 1.047, 1, rim),
                (0.18, 1.0, 1, 1, (red, 0xDE4E2D, 0xE6542E, 0xEB6030)[j]),
            ):
                a0, a1 = a + start * tau / 16, a + end * tau / 16
                m.face([_radial(a0, r0 * left, y0), _radial(a1, r0 * right, y0),
                        _radial(a1, r1 * right, y1), _radial(a0, r1 * left, y1)], paint)
    drum(5.18, 5.27, 0.166, 0.123, iron, sides=16)
    drum(5.27, 5.31, 0.152, 0.152, brass, sides=16)
    drum(5.31, 5.40, 0.105, 0.045, iron, sides=16)
    drum(5.40, 5.604, 0.024, 0.012, brass, sides=8)

    def sash(a, radius, y, x=0):
        def trim(offset, lift, w, h, d, paint):
            pos = _radial(a, radius + offset, y + lift, x)
            m.box(pos, (w, h, d), paint, yaw=a)

        trim(0, 0, 0.29, 0.431, 0.10, stone)
        trim(0.051, 0, 0.226, 0.36, 0.048, iron)
        trim(0.077, 0, 0.164, 0.303, 0.018, 0x53848A)
        trim(0.09, 0, 0.017, 0.336, 0.022, cream)
        trim(0.09, 0, 0.184, 0.021, 0.022, cream)
        trim(0.023, -0.219, 0.357, 0.055, 0.191, cream)
        trim(0.012, 0.215, 0.344, 0.061, 0.14, cream)

    for i in range(4):
        sash(i * pi / 2, 0.65, 2.065)
        sash(i * pi / 2 + pi / 4, 0.564, 2.966)

    # Arched entry with a brass fanlight, granite jambs and a stepped stoop.
    m.box((0, 0.666, 0.755), (0.537, 0.87, 0.145), granite, wall)
    m.box((0, 0.676, 0.844), (0.404, 0.876, 0.062), iron)
    for j in range(-2, 3):
        m.box((0.072 * j, 0.674, 0.877), (0.067, 0.824, 0.029), peacock)
    for y in (0.377, 0.929):
        m.box((-0.084, y, 0.899), (0.187, 0.036, 0.017), iron)
    m.tube((0.122, 0.654, 0.874), (0.122, 0.654, 0.939), 0.03, brass)
    m.tube((0, 1.086, 0.729), (0, 1.086, 0.837), 0.21, iron, sides=20)
    for i in range(9):
        a = (i - 4) * pi / 9
        m.box((0.246 * sin(a), 1.09 + 0.246 * cos(a), 0.78),
              (0.086, 0.111, 0.173), cream if i == 4 else stone, roll=-a)
        if i % 2 == 0:
            m.tube((0, 1.086, 0.841), (0.196 * sin(a), 1.086 + 0.196 * cos(a), 0.841),
                   0.009, brass, sides=4)
    for i in range(3):
        m.box((0, 0.045 - i * 0.08, 1.004 + i * 0.174),
              (0.597 + i * 0.118, 0.39, 0.225), stone, bevel=0.014)

    # Keeper's quarters. Longitudinal ridge, contrasting open shutters,
    # dressed corners and paired terracotta pots make the scale legible.
    x0, half, eave, peak = -1.43, 0.57, 1.09, 1.536
    m.box((x0, -0.375, 0), (1.674, 1.19, 1.18), granite, wall)
    m.box((x0, 0.65, 0), (1.61, 0.88, 2 * half), 0xF1D9AF, wall)
    for side in (-1, 1):
        x = x0 + 0.805 * side
        m.face([(x, eave, -side * half), (x, peak, 0), (x, eave, side * half)], 0xF1D9AF, wall)
        a = pi if side < 0 else 0
        for cx in (-1.855, -1.212):
            sash(a, half, 0.676, side * cx)
            for dx in (-0.218, 0.218):
                m.box((cx + dx, 0.676, side * 0.586), (0.124, 0.41, 0.042), peacock)
                for y in (0.545, 0.807):
                    m.box((cx + dx, y, side * 0.61), (0.127, 0.03, 0.019), 0x39918C)
        for j in range(4):
            m.box((-2.205, 0.301 + j * 0.212, 0.536 * side), (0.111, 0.162, 0.105), stone)
        for j in range(7):
            z = 0.616 - j * 0.095
            m.box((x0, peak + 0.026 - z * (peak - eave) / half, z * side),
                  (1.76, 0.062, 0.151), (0x354957, 0x435965, 0x445662)[j % 3], slate,
                  pitch=side * 0.738)
        m.box((x0, 1.017, side * 0.649), (1.782, 0.081, 0.064), iron)
        m.box((-2.315, 1.313, side * 0.331), (0.058, 0.088, 0.861), cream, pitch=side * 0.663)
    m.box((x0, peak + 0.058, 0), (1.809, 0.091, 0.126), iron)
    sash(-pi / 2, 2.23, 0.681)
    m.box((-1.951, 1.48, -0.171), (0.289, 0.704, 0.26), 0xAC5F45, wall)
    m.box((-1.951, 1.835, -0.171), (0.354, 0.079, 0.321), granite)
    for x in (-2.028, -1.872):
        m.tube((x, 1.87, -0.171), (x, 2.042, -0.171), 0.063, 0xB85434, top=0.051)
        m.tube((x, 2.015, -0.171), (x, 2.054, -0.171), 0.066, 0x803A2B)
        m.tube((x, 2.051, -0.171), (x, 2.056, -0.171), 0.045, iron)


def lugger(m):
    """A double-ended fishing boat. The local waterline is y=0."""
    oak, tar, hemp, brass = 0xA86B34, 0x352C29, 0xE1B46F, 0xEFA440
    teal, cream = 0x0D4248, 0xFFF0CC

    def strip(a, b, c, d, paint):
        # Split the warped hull and sail panels explicitly. Both the ends
        # of the hull and the head of the jib converge to single vertices.
        if a != b and a != c and b != c:
            m.face([a, b, c], paint)
        if a != c and a != d and c != d:
            m.face([a, c, d], paint)

    def stay(a, b, color=tar):
        m.tube(a, b, 0.006, color, sides=4)

    # From the keel up, taper the garboards into the foot of the stem
    # and curl out at the rubbing strake. The gold line tracks the sheer.
    sections = (
        (-0.284, 0.065, 0x593323), (-0.182, 0.53, 0x993D23),
        (-0.084, 0.82, 0xBE5631), (-0.014, 0.935, 0x1A353C),
        (0.063, 0.988, teal), (0.115, 1.000, 0x12565C),
        (0.176, 1.004, 0x16474D), (0.201, 1.022, cream),
        (0.225, 1.024, 0x263836), (0.273, 0.985, 0xD79750),
    )

    def station(t, side, h, beam):
        v = 2 * t - 1
        w = 0.431 * (1 - v * v) * (1 + 0.14 * v)
        sheer = 0.119 * v * v + 0.047 * t
        return side * w * beam, h + sheer, 2.56 * t - 1.22

    def rail(t, side):
        return station(t, side, 0.273, 0.985)

    for i in range(16):
        u, v = i / 16, (i + 1) / 16
        for side in (-1, 1):
            a, b = (u, v) if side == 1 else (v, u)
            for j, (h0, w0, color) in enumerate(sections[:-1]):
                h1, w1, _ = sections[j + 1]
                strip(station(a, side, h0, w0), station(a, side, h1, w1),
                      station(b, side, h1, w1), station(b, side, h0, w0), color)
            m.tube(rail(u, side), rail(v, side), 0.023, oak, sides=5)
            if 2 <= i <= 13:
                m.tube(station(u, side, 0.188, 1.007), station(v, side, 0.188, 1.007),
                       0.013, 0x1E2D2F, sides=4)
        for plank in range(-6, 6):
            x, xn = plank / 6, (plank + 1) / 6
            strip(station(u, x, 0.225, 1.003), station(v, x, 0.225, 1.003),
                  station(v, xn, 0.225, 1.003), station(u, xn, 0.225, 1.003),
                  (0xB17C4E, 0xC08950, 0xBA804C)[plank % 3])

    # A tiller at the stern, cross thwarts and a gloss-painted hatch.
    m.box((0, 0.094, -1.231), (0.062, 0.543, 0.176), teal, pitch=-0.17)
    m.tube((0, 0.306, -1.256), (0.19, 0.443, -0.71), 0.029, oak, top=0.017)
    for i in (3, 6, 10, 13):
        t = i / 16
        w, y, z = rail(t, 1)
        m.box((0, y - 0.014, z), (w * 1.94, 0.048, 0.114), 0x996030, bevel=0.008)
        for side in (-1, 1):
            x = 0.926 * w * side
            m.tube((x, y, z), (x, y + 0.062, z), 0.021, brass, sides=6)
    m.box((0, 0.295, -0.074), (0.439, 0.14, 0.412), 0x165D61, bevel=0.015)
    m.box((0, 0.363, -0.074), (0.468, 0.036, 0.432), cream)
    for i in range(-3, 4):
        m.box((i * 0.056, 0.381, -0.074), (0.047, 0.019, 0.377), oak)
    for z in (-0.461, 0.655):
        m.tube((-0.143, 0.246, z), (-0.143, 0.366, z), 0.106, 0x875331, top=0.098)
        for y in (0.274, 0.329):
            m.ring((-0.143, y, z), 0.102, 0.011, tar, sides=10)
    for r in (0.043, 0.064, 0.085):
        m.ring((0.177, 0.296, 0.646), r, 0.012, hemp, sides=12)

    # Bowsprit, bumpkin and shrouds. Offset the two sails to the same
    # side of the masts, with the wind pressing into the cloth from port.
    m.tube((0, -0.115, 1.325), (0, 0.516, 1.351), 0.04, tar, top=0.029)
    m.tube((0, 0.313, 0.841), (0, 0.536, 1.664), 0.032, oak, top=0.018)
    m.tube((0, 0.342, -0.89), (0, 0.442, -1.575), 0.027, oak, top=0.014)
    stay((0, 0.054, 1.347), (0, 0.536, 1.664))
    for z, h, w, yard in (
        (0.42, 2.217, 0.401, (0.076, 1.787, 0.243)),
        (-0.77, 1.568, 0.21, (0.056, 1.364, -0.915)),
    ):
        tip = (0, h, z - 0.064)
        m.tube((0, 0.202, z), tip, 0.039, oak, top=0.022, sides=9)
        m.tube((0, h - 0.073, z - 0.062), tip, 0.03, cream, sides=8)
        m.tube(tip, (0, h + 0.038, z - 0.064), 0.033, brass)
        stay(tip, (-w, 0.318, z - 0.184))
        stay(tip, (-w * 0.92, 0.321, z + 0.15))
        stay(tip, yard, hemp)
    stay((0, 2.202, 0.356), (0, 0.536, 1.664))
    stay((0, 0.581, 1.596), (0, 0.536, 1.664), hemp)
    stay((0.071, 0.743, 0.824), (0.298, 0.342, 0.86))
    stay((0.055, 0.491, 0.623), (0, 0.313, 0.841), hemp)
    stay((0.041, 0.48, -0.722), (0, 0.342, -0.77), hemp)
    stay((0.128, 0.642, -0.579), (0, 0.329, -0.725))
    stay((0.115, 0.565, -1.484), (0, 0.442, -1.575))

    def sail(heel, clew, throat, peak, palette, panels, depth):
        def sample(u, v):
            if v == 1 and throat == peak:
                return peak
            low = tuple(a * (1 - u) + b * u for a, b in zip(heel, clew))
            high = tuple(a * (1 - u) + b * u for a, b in zip(throat, peak))
            x, y, z = (a * (1 - v) + b * v for a, b in zip(low, high))
            # Fullness below the centre, tapering away into the yard.
            curve = sin(pi * u)
            x += depth * curve * (0.39 + 0.78 * sin(pi * v)) * (1 - 0.81 * v)
            y -= 0.053 * curve * (1 - v)
            return x, y, z

        for i in range(panels):
            a, b = i / panels, (i + 1) / panels
            for j in range(6):
                bottom, top = j / 6, (j + 1) / 6
                fabric = palette[(i * 3 + j // 3) % 4]
                for u, v, color in ((a, a + 0.009, palette[4]), (a + 0.009, b, fabric)):
                    strip(sample(u, bottom), sample(v, bottom), sample(v, top), sample(u, top), color)
            m.tube(sample(a, 0), sample(b, 0), 0.011, hemp, sides=4)
        for u in (0, 1):
            stay(sample(u, 0), sample(u, 1), hemp)
        if throat != peak:
            m.tube(throat, peak, 0.021, oak, top=0.016, sides=6)

    sail((0.055, 0.491, 0.623), (0.128, 0.642, -0.579),
         (0.057, 1.483, 0.749), (0.107, 2.282, -0.583),
         (0xC74C2C, 0xCD5930, 0xD66236, 0xBE4628, 0xEB925A), 9, 0.245)
    sail((0.041, 0.48, -0.722), (0.115, 0.565, -1.484),
         (0.044, 1.192, -0.63), (0.076, 1.645, -1.38),
         (0xA73E23, 0xB44927, 0xBD512D, 0xAF4225, 0xE5814B), 6, 0.172)
    head = (0, 1.754, 0.704)
    sail((0, 0.581, 1.596), (0.071, 0.743, 0.824), head, head,
         (0xF5DFB8, 0xFFF0CC, 0xF8E6C0, 0xFCEBC8, 0xDFBA84), 5, 0.133)

    # A short blue swallowtail pennant on the main truck.
    for sign in (-1, 1):
        root = (0, 2.124, 0.358)
        edge = (0, 2.124 + 0.071 * sign, 0.358)
        middle = (0.082, 2.158, 0.107)
        tail = (0.114, 2.13 + 0.065 * sign, -0.031)
        m.face([root, edge, middle], 0x117477)
        m.face([edge, tail, middle], 0x169A99)
