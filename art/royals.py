"""Ceremonial figures. All clothing is attached to the joint it moves with."""

from math import cos, pi, sin, tau

from villagers import arms, head, legs, loft, oval, tunic

GOLD, SUN, OCHRE = 0xE8A337, 0xFFDC74, 0x975223
CREAM, NAVY, BOOTS = 0xFFF3D6, 0x1F3859, 0x251F23
VELVET, CRIMSON, RUBY = 0x811932, 0xB61F32, 0xEA3742
JADE, SILK = 0x17A692, 0xFDF6E7
HEAD, MANTLE = 1, 10


def _point(a, radius, y):
    return (sin(a) * radius, y, cos(a) * radius)


def _brooch(m, center, radius, gem, kind=0):
    """Faceted stone held proud of its gold setting, facing forward."""
    x, y, z = center
    for offset, size, paint in ((0, 1, OCHRE), (.17, .93, SUN), (.32, .67, gem)):
        back = z + offset * radius
        m.tube((x, y, back), (x, y, back + .21 * radius),
               radius * size, paint, kind, top=radius * size * .88, sides=8)


def _crown(m):
    # Red velvet bulges between open gold arches.
    loft(m, [(.874, .137, .133), (.904, .144, .142), (.927, .145, .143)],
         GOLD, HEAD, sides=16)
    loft(m, [(.925, .14, .14), (.966, .143, .143), (.995, .121, .121),
             (1.019, .082, .082), (1.03, .032, .032)], CRIMSON, HEAD, sides=16)
    for y, r in ((.88, .141), (.924, .149)):
        m.tube((0, y - .005, 0), (0, y + .005, 0), r, SUN, HEAD, sides=16)
    for i in range(8):
        a = i * tau / 8
        m.box(_point(a, .144, .902), (.024, .024, .011),
              JADE if i % 2 else RUBY, HEAD, yaw=a, roll=pi / 4)
        m.box(_point(a, .151, .95), (.035, .035, .016), GOLD, HEAD, yaw=a, roll=pi / 4)
        m.tube(_point(a, .143, .921), _point(a, .161, .965),
               .016, GOLD, HEAD, top=.009, sides=6)
        oval(m, _point(a, .161, .973), (.013, .014, .013), SUN, HEAD, sides=6, rings=3)
        if i % 2:
            continue
        points = [_point(a, r, y) for r, y in
                  ((.143, .928), (.152, .989), (.11, 1.028), (.008, 1.048))]
        for p, q in zip(points, points[1:]):
            m.tube(p, q, .009, GOLD, HEAD, sides=5)
    oval(m, (0, 1.056, 0), (.031, .027, .031), SUN, HEAD, sides=8, rings=4)
    m.box((0, 1.097, 0), (.015, .061, .015), GOLD, HEAD)
    m.box((0, 1.104, 0), (.049, .013, .018), GOLD, HEAD)


def _mantle(m):
    # A double-sided fan with a wine-red lining. It falls behind the elbows
    # so the arms can swing clear. The ivory hem follows each pleat.
    rows = (
        (.638, .169, .079, -.002), (.546, .211, .119, -.036),
        (.258, .252, .128, -.124), (.142, .277, .135, -.132),
        (.131, .28, .135, -.133), (.087, .286, .137, -.136),
    )
    count = 20

    def point(i, j, inside):
        y, width, depth, offset = rows[j]
        a = (i / count - .5) * pi
        fold = (.008 + .016 * j / 5) * cos(12 * a)
        r = fold - (.011 if inside else 0)
        return ((width + r) * sin(a), y + .011 * cos(6 * a) * j / 5,
                offset - (depth + r) * cos(a))

    def panel(i, j, inner, paint):
        a, b, c, d = (point(col, row, inner) for col, row in
                      ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)))
        m.face([a, c, b] if inner else [a, b, c], paint, MANTLE)
        m.face([a, d, c] if inner else [a, c, d], paint, MANTLE)

    end = len(rows) - 1
    for i in range(count):
        for j in range(end):
            paint = (CRIMSON, 0xAB1C30, 0x97172C, 0xC52A3A)[i % 4]
            if j == end - 2:
                paint = GOLD
            if i in (0, count - 1) or j == end - 1:
                paint = CREAM
            panel(i, j, False, paint)
            panel(i, j, True, VELVET if j != end - 1 else CREAM)
        for j in (0, end):
            edge = [point(i, j, False), point(i + 1, j, False),
                    point(i + 1, j, True), point(i, j, True)]
            m.face(edge if j == end else edge[::-1], CREAM, MANTLE)
    for i in (0, count):
        for j in range(end):
            edge = [point(i, j, False), point(i, j + 1, False),
                    point(i, j + 1, True), point(i, j, True)]
            m.face(edge if i == 0 else edge[::-1], CREAM, MANTLE)


def _ermine(m):
    loft(m, [(.57, .203, .119), (.594, .226, .141), (.639, .207, .134),
             (.679, .133, .106), (.687, .08, .079)], CREAM, sides=16)
    for i in range(16):
        a = (i + .45) * tau / 16
        y = .598 if i % 2 else .626
        x, z = (.22 if i % 2 else .209) * sin(a), .135 * cos(a)
        m.tube((x, y + .012, z), (x, y - .014, z),
               .004, BOOTS, top=.009, sides=5)
    # Linked collar with a cabochon and a small drop pearl.
    for sign in (-1, 1):
        links = [(sign * x, y, z) for x, y, z in
                 ((.145, .612, .105), (.123, .574, .119),
                  (.077, .536, .119), (.028, .513, .128))]
        for p, q in zip(links, links[1:]):
            m.tube(p, q, .008, GOLD, sides=5)
            m.box(q, (.021, .021, .014), SUN, roll=pi / 4)
    _brooch(m, (0, .501, .121), .043, JADE)
    oval(m, (0, .452, .132), (.009, .014, .009), SILK, sides=6, rings=3)


def _uniform_details(m, cuffs):
    # Numbered skin groups are shared by both uniforms, including the cuffs,
    # shin-high boot tops and straps, so hardware follows the full stride.
    for side, leg, arm in ((-1, 3, 7), (1, 5, 9)):
        x = .191 * side
        for y in (.349, .389):
            m.tube((x, y, .023), (x, y + .009, .021), .052, GOLD, arm)
        m.box((x, .373, .074), (.018, .018, .01), cuffs, arm, roll=pi / 4)
        boot = .071 * side
        m.tube((boot, .116, 0), (boot, .169, 0), .054, BOOTS, leg, top=.061)
        m.tube((boot, .154, 0), (boot, .17, 0), .065, 0x4D3431, leg)
        m.box((boot, .162, .066), (.03, .02, .008), GOLD, leg)


def king(m):
    head(m, 0xE6A171, 0x653C2A, beard=True, moustache=True)
    for j in range(-2, 3):
        base = .684 + .008 * abs(j)
        oval(m, (j * .031, base, .11 - .009 * abs(j)), (.023, .033, .018),
             0x6F412A if j % 2 else 0x603725, HEAD, sides=6, rings=4)
    legs(m, 0x313150, BOOTS)
    arms(m, VELVET, 0xE6A171, CREAM)
    tunic(m, NAVY)
    _crown(m)
    _mantle(m)
    _ermine(m)
    _uniform_details(m, RUBY)
    loft(m, [(.306, .172, .124), (.322, .169, .121), (.429, .141, .102)], NAVY)
    loft(m, [(.301, .175, .128), (.319, .175, .128)], GOLD)
    loft(m, [(.401, .147, .109), (.43, .146, .108)], VELVET)
    m.box((0, .418, .111), (.061, .043, .013), SUN)
    m.box((0, .418, .12), (.04, .024, .009), RUBY)


def _shako(m):
    # The blue-black crown flares above the brow. Its visor projects
    # forward independently, keeping the guard's eyes visible below.
    loft(m, [(.865, .14, .136), (.89, .141, .134), (.9, .142, .135),
             (1.038, .158, .147), (1.052, .16, .149), (1.069, .162, .15)],
         [BOOTS, GOLD, 0x1B2436, GOLD, 0x273451], HEAD, sides=16)
    loft(m, [(.852, .114, .069, 0, .085), (.861, .121, .075, 0, .085),
             (.876, .108, .074, 0, .068)], [GOLD, BOOTS], HEAD, sides=14)
    # Brass star, enamel centre and twin cords looped over the temples.
    for j in range(4):
        m.box((0, .962, .148 - j * .002), (.019, .121, .017),
              SUN if j % 2 else GOLD, HEAD, roll=j * pi / 4)
    _brooch(m, (0, .962, .158), .033, RUBY, HEAD)
    for side in (-1, 1):
        for dy in (0, .017):
            last = None
            for i in range(7):
                u = i / 6
                y = .971 + .049 * u - .044 * sin(u * pi) + dy
                p = _point((.21 + 1.56 * u) * side, .153, y)
                if last is not None:
                    m.tube(last, p, .005, GOLD, HEAD, sides=5)
                last = p
        m.tube((.13 * side, .919, .011), (.155 * side, .919, .011), .019, GOLD, HEAD)
    # A curled two-tone plume rises from a gilt socket beside the crest.
    x, z = -.087, .103
    m.tube((x, 1.029, z), (x, 1.094, z), .021, GOLD, HEAD, top=.028)
    loft(m, [(1.086, .021, .018, x, z), (1.108, .041, .037, x, z),
             (1.131, .038, .035, x - .009, z - .003),
             (1.151, .046, .041, x - .012, z - .009),
             (1.181, .041, .039, x - .024, z - .031),
             (1.202, .031, .024, x - .029, z - .06),
             (1.21, .013, .011, x - .03, z - .073)],
         [0xE4CFA6, CREAM, CRIMSON, RUBY, 0xF74A3D, 0xFC6146], HEAD, sides=10)


def _crossbelts(m):
    # Each strap hugs the contours of the jacket on both sides. The second
    # belt lies above the first where they cross.
    path = [(.434, -.094, .067), (.473, -.063, .089), (.531, 0, .108),
            (.585, .058, .105), (.634, .105, .073), (.659, .116, .034)]
    for sign in (-1, 1):
        for face in (-1, 1):
            previous = None
            for y, x, depth in path:
                z = face * (depth + (.01 if sign > 0 else 0))
                left = (x * sign - .019, y, z + face * x * sign * .12)
                right = (x * sign + .019, y, z - face * x * sign * .12)
                if previous:
                    a, b = previous
                    f = [a, b, right, left]
                    m.face(f if face == 1 else f[::-1], CREAM)
                    for p, q in ((a, left), (b, right)):
                        m.tube(p, q, .003, 0xD4B981, sides=4)
                previous = left, right
    for side in (-1, 1):
        m.box((side * .115, .657, 0), (.039, .013, .078), CREAM)
    _brooch(m, (0, .531, .118), .024, NAVY)
    loft(m, [(.402, .142, .102), (.444, .142, .101)], CREAM)
    m.box((0, .424, .106), (.059, .042, .014), OCHRE)
    m.box((0, .424, .114), (.047, .031, .008), SUN)


def guard(m):
    head(m, 0xC88359, 0x36252B, moustache=True)
    legs(m, NAVY, BOOTS)
    arms(m, 0xDE3033, SILK, NAVY)
    tunic(m, 0xDE3033)
    _shako(m)
    _uniform_details(m, SUN)
    _crossbelts(m)
    loft(m, [(.636, .102, .088), (.668, .087, .079), (.675, .089, .082)], [NAVY, GOLD])
    for y, z in ((.471, .097), (.59, .107), (.618, .098)):
        m.tube((0, y, z - .01), (0, y, z + .005), .008, GOLD)
    for side, arm in ((-1, 6), (1, 8)):
        x = side * .174
        # Gold bullion fringe, with darker tips below the shoulder boards.
        loft(m, [(.608, .074, .068, x, 0), (.625, .075, .069, x, 0),
                 (.646, .072, .065, x, 0), (.657, .057, .05, x, 0)],
             [OCHRE, GOLD, SUN], arm, sides=10)
        for j in range(8):
            a = j * pi / 7
            x1, z = side * (.174 + .07 * sin(a)), .064 * cos(a)
            m.tube((x1, .622, z), (x1 + side * .006, .581, z),
                   .008, GOLD, arm, top=.011, sides=5)
        m.box((side * .058, .382, .096), (.027, .009, .009), GOLD)
        # Red trouser seam above each boot.
        m.tube((side * .119, .183, .011), (side * .133, .37, .006),
               .006, RUBY, 2 if side < 0 else 4, sides=5)
