"""Roe family, Y up and looking along +Z. The paint layer carries the coat
and the integer kind layer selects rigid parts of the in-game grazing rig.
"""
from math import cos, sin, tau

from mathutils import Vector

# Sections are (centre X, Y, Z, transverse radius, second radius). Each
# silhouette is drawn independently, including the line of the underbelly.
_AXIS = Vector((1, 0, 0))
_BACK = Vector((0, 0, -1))
_UP = Vector((0, 1, 0))


def _loft(m, joint, profile, sides, paint, up=_UP, caps=None):
    rings = []
    for x, y, z, w, h in profile:
        center = Vector((x, y, z))
        rings.append([center + _AXIS * (w*sin(i*tau/sides)) + up * (h*cos(i*tau/sides))
                      for i in range(sides)])
    for j, (a, b) in enumerate(zip(rings, rings[1:])):
        for i in range(sides):
            k = (i+1) % sides
            band = min(i, sides-i-1)
            m.face((a[i], b[i], b[k], a[k]), paint(j, band), joint)
    low, high = caps or (paint(0, 0), paint(len(rings)-2, 0))
    m.face(rings[0], low, joint)
    m.face(rings[-1][::-1], high, joint)
    return rings


def _torso(m, stag, young):
    width = 1.06 if stag else (.87 if young else 1)
    tawny = (0x995132, 0xB86638, 0xCC7840, 0xD58D52, 0xB97545, 0xF2CD91, 0xFDE2B2)
    chestnut = (0x79412C, 0xA4502D, 0xB66132, 0xBF703F, 0xA65D37, 0xEEC998, 0xFFDFB7)
    coat = tawny if young or not stag else chestnut

    def shade(j, i):
        if j == 0 or (j == 1 and i >= 2):
            return (0xB76C3F, 0xFBE4B8, 0xFFF1CC, 0xFBE4B8, 0xF5D9AB, 0xD9AF84, 0xA4643E)[i]
        if j == 2 and i in (2, 3):
            return 0xF9DBA6
        if i == 5 and j in (2, 3, 7, 8):
            return 0xC98955
        if i in (2, 3) and j in (3, 6, 8):
            return (0xCE7741 if stag else 0xDD8A4A) if i == 3 else coat[2]
        return coat[i]

    profile = [
        (0, .553, -.395, .052, .060),
        (0, .553, -.368, .091, .108),
        (0, .553, -.310, .122, .143),
        (0, .557, -.234, .148, .151),
        (0, .555, -.139, .147, .143),
        (0, .539, -.033, .136, .148),
        (0, .536, .074, .139, .169),
        (0, .552, .160, .148, .188),
        (0, .550, .236, .140, .174),
        (0, .551, .310, .108, .134),
        (0, .557, .361, .063, .085),
    ]
    rings = _loft(m, 0, [(x, y, z, w*width, h*(.84 if young else 1))
                         for x, y, z, w, h in profile], 14, shade, caps=(0xFFE9BC, 0xE9AF70))

    # Follow each flank facet closely but clear of the coat after glTF
    # quantisation. The spots break into irregular rows below the spine.
    for side in (-1, 1):
        for j in range(2, 9):
            for band in (1, 2, 3):
                if not young and (band != 2 or j in (3, 5, 8)):
                    continue
                if young and band == 3 and j in (2, 4):
                    continue
                a, b = rings[j:j+2]
                i, k = side*band, side*(band + 1)
                t = .43 + .145*sin(3.1*j + 1.72*band + side)
                s = .40 + .11*cos(2.06*j + band)
                across = a[i].lerp(b[i], t)
                below = a[k].lerp(b[k], t)
                u = (b[i] - a[i]).normalized()
                v = (below - across).normalized()
                n = u.cross(v).normalized()*side
                center = across.lerp(below, s) + n*.0022
                size = .014 + .003*cos(j*1.54 + band) if young else .009
                height = .84 if young else .42
                points = [center + (u*cos(d*tau/6) + v*(height*sin(d*tau/6)))*size
                          for d in range(6)]
                m.face(points[::side], 0xFFF1D0 if young else 0xE9A467, 0)


def _neck(m, stag, young):
    # The lower collar overlaps the shoulders through the full grazing arc.
    width = 1.12 if stag else .92 if young else 1
    profile = [
        (0, .526, .206, .098, .107),
        (0, .621, .251, .126, .139),
        (0, .700, .294, .104, .119),
        (0, .797, .337, .083, .094),
        (0, .867, .386, .082, .088),
        (0, .928, .423, .069, .072),
    ]
    palette = (0x804329, 0xA2542C, 0xB86532, 0xC8783E, 0xD28A4B, 0xEDB075)

    def neck_color(j, i):
        if j >= 3 and i >= 4:
            return 0xFFDFAB
        if i == 5 and j < 2:
            return 0xF3CB90
        return palette[i]

    _loft(m, 1, [(x, y, z, w*width, h*width) for x, y, z, w, h in profile],
          12, neck_color, Vector((0, .452, -.892)))


def _tail(m):
    _loft(m, 6, [(0, .555, -.447, .012, .016), (0, .592, -.422, .046, .038),
                 (0, .615, -.383, .044, .037), (0, .617, -.348, .025, .024)],
          8, lambda j, i: (0x905032, 0xC37241, 0xFCE4B3, 0xFFF1D0)[i])


def _leg(m, side, front, young):
    joint = (7 if front else 11) + (2 if side == 1 else 0)
    x = .084*side
    # Hind legs bow forward at the stifle and back at the hock. Align both
    # chains with the planted pastern and a short, sloping pair of toes.
    if front:
        thigh = [(.228, .232, .023, .027), (.255, .230, .029, .034),
                 (.307, .225, .029, .036), (.366, .204, .043, .054),
                 (.421, .202, .053, .079), (.501, .224, .063, .096),
                 (.581, .230, .055, .075), (.619, .236, .027, .051)]
    else:
        thigh = [(.227, -.276, .023, .030), (.261, -.271, .029, .039),
                 (.311, -.228, .035, .051), (.366, -.193, .043, .068),
                 (.420, -.199, .054, .108), (.497, -.228, .070, .116),
                 (.567, -.239, .071, .106), (.620, -.239, .043, .080)]
    slim = .82 if young else 1

    def thigh_paint(j, i):
        if j < 2:
            return (0x8C4D2E, 0xA95B34, 0xB97A4D, 0xA6582C)[i]
        if j < 4:
            return (0xCE8951, 0xBD6E39, 0xC87A43, 0xAD6033)[i]
        return (0xA7572D, 0xBD6735, 0xCB7740, 0xB76436)[i]

    _loft(m, joint, [(x, y, z, w*slim, d*slim) for y, z, w, d in thigh],
          8, thigh_paint, _BACK)
    knee = .230 if front else -.270
    heel = .22 if front else -.22
    shin = [
        (.031, heel+.003, .018, .022), (.062, heel-.013, .022, .027),
        (.092, heel-.011, .016, .020), (.190, knee, .017, .019),
        (.242, knee, .024, .029), (.270, knee, .021, .024),
    ]

    def shin_paint(j, i):
        if j == 0:
            return (0x764C36, 0xBD8158, 0xDAA871, 0xC89267)[i]
        return (0xEEC48C, 0xC78650, 0x995433, 0x713D29)[i]

    _loft(m, joint+1, [(x, y, z, w*slim, d*slim) for y, z, w, d in shin],
          7, shin_paint, _BACK)
    for toe in (-1, 1):
        split = x + toe*.012
        _loft(m, joint+1, [(split, 0, heel+.015, .011, .038),
                           (split, .018, heel+.013, .012, .037),
                           (x + toe*.009, .046, heel-.004, .011, .022)],
              6, lambda j, i: (0x3F2F29, 0x2D2625, 0x493632)[i], _BACK)


def _eye(m, side, young):
    # Build the orbit, pale crescent, lid and wet iris as a set of nested
    # almond sections. A raised glint keeps the eye readable in shade.
    origin = Vector((side*(.103 if young else .091), .939, .505))
    u = Vector((.51*side, 0, -.86))
    v = Vector((-.145*side, .983, -.086))
    n = u.cross(v).normalized()*side
    scale = 1.15 if young else 1
    sections = []
    for w, h, d, lift in ((.051, .038, -.011, 0), (.043, .033, .004, 0),
                          (.033, .025, .007, -.003), (.027, .020, .009, -.003),
                          (.020, .017, .011, -.003)):
        ring = []
        for i in range(10):
            a = tau*i/10
            ring.append(origin + scale*(u*(w*cos(a)) + v*(h*sin(a) + lift + .004*cos(a))) + n*d)
        sections.append(ring)
    for j, (outer, inner) in enumerate(zip(sections, sections[1:])):
        for i in range(10):
            k = (i+1) % 10
            paint = (0xB3673B, 0xF4D09A if i < 5 else 0xE9A86A, 0x39241B, 0x613722)[j]
            m.face([outer[i], outer[k], inner[k], inner[i]][::side], paint, 2)
    m.face(sections[-1][::side], 0x160F0F, 2)
    gleam = origin + n*.013 + v*.005 - u*.006
    m.face([gleam + (u*cos(i*tau/6) + v*sin(i*tau/6))*.0065
            for i in range(6)][::side], 0xFFFBDE, 2)


def _ear(m, side, young):
    joint = 3 if side < 0 else 4
    base = Vector((side*.066, .982, .407))
    aim = Vector((side*.719, .640, -.311))
    across = Vector((side*.607, -.78, -.18))
    depth = across.cross(aim).normalized()*side
    scale = 1.15 if young else 1
    # The inner ear is a shallow cup with a pale turned edge and a dark tip.
    contour = [(0, -.015), (.034, .032), (.049, .079), (.042, .122),
               (.024, .161), (0, .185), (-.023, .162), (-.042, .133),
               (-.047, .084), (-.034, .036)]
    loops = []
    for width, length, offset in ((.72, .80, -.031), (1, 1, 0), (.88, .92, .016),
                                  (.65, .76, .014), (.45, .58, -.001)):
        loops.append([base + scale*(across*(width*x) + aim*(.083 + (y-.083)*length) +
                      depth*(offset + .013*(y/.185)**2)) for x, y in contour])
    for j, (outer, inner) in enumerate(zip(loops, loops[1:])):
        for i in range(10):
            k = (i+1) % 10
            paint = (0x8C492B, 0xC97842, 0xFFE4A9, 0xD88E70)[j]
            if i in (4, 5) and j <= 1:
                paint = 0x623626
            m.face([outer[i], outer[k], inner[k], inner[i]][::side], paint, joint)
    m.face(loops[0][::-side], 0x9A512C, joint)
    m.face(loops[-1][::side], 0xAC6250, joint)


def _head(m, young):
    # Skull, cheeks and the taper from the bridge of the nose to the lips.
    end = .628 if young else .668
    cheeks = 1.12 if young else 1
    skull = [
        (0, .923, .338, .058, .066),
        (0, .933, .393, .096, .094),
        (0, .932, .446, .109, .104),
        (0, .925, .492, .102, .096),
        (0, .908, .529, .077, .076),
        (0, .879, end-.087, .057, .061),
        (0, .860, end-.041, .054, .049),
        (0, .856, end-.015, .046, .036),
    ]

    def shade(j, i):
        if j > 3:
            return (0xA35733, 0xC27A48, 0xEDB97B, 0xFAE0AC, 0xFFE9BE, 0xEAC292)[i]
        return (0x974D2A, 0xB96334, 0xCA7540, 0xD18850, 0xE9AC6E, 0xFFE3AB)[i]

    _loft(m, 2, [(x, y, z, w*cheeks, h*cheeks) for x, y, z, w, h in skull], 12, shade, caps=(0xA9613C, 0xFDE3B0))
    _loft(m, 2, [(0, .868, end-.041, .042, .027), (0, .873, end-.018, .051, .030),
                 (0, .871, end, .040, .019)],
          10, lambda j, i: (0x4D3931, 0x392B28, 0x261D1D, 0x201A1B, 0x241B1C)[i], caps=(0x332522, 0x372B2B))
    for side in (-1, 1):
        _eye(m, side, young)
        _ear(m, side, young)
        # The warm pale cheek gives way to a dark lip and a small nostril.
        m.face([(side*(.030 + .009*cos(i*tau/6)), .874 + .006*sin(i*tau/6), end+.0015)
                for i in range(6)][::side], 0x120E0D, 2)
        a = (side*.054*cheeks, .844, end-.045)
        b = (side*.046*cheeks, .834, end-.016)
        m.face([a, b, (side*.045*cheeks, .827, end-.016)][::-side], 0x5C3529, 2)


def _antlers(m):
    # A roe buck has a compact three-point rack. A continuous bent beam
    # tapers from a dark coronet to sun-bleached ivory ends.
    def beam(profile, palette):
        loops = []
        for i, (x, y, z, radius) in enumerate(profile):
            prev = Vector(profile[max(0, i-1)][:3])
            following = Vector(profile[min(len(profile)-1, i+1)][:3])
            axis = (following-prev).normalized()
            u = axis.cross(_AXIS).normalized()
            v = axis.cross(u)
            center = Vector((x, y, z))
            loops.append([center + radius*(u*cos(j*tau/7) + v*sin(j*tau/7)) for j in range(7)])
        for i, (a, b) in enumerate(zip(loops, loops[1:])):
            for j in range(7):
                k = (j+1) % 7
                m.face([a[j], a[k], b[k], b[j]], palette[i], 5)
        m.face(loops[0][::-1], palette[0], 5)
        m.face(loops[-1], palette[-1], 5)
    for s in (-1, 1):
        beam([(s*.047, 1.000, .443, .023), (s*.056, 1.042, .449, .025),
              (s*.061, 1.057, .448, .031), (s*.067, 1.071, .443, .022),
              (s*.088, 1.128, .424, .018), (s*.111, 1.181, .387, .016),
              (s*.104, 1.230, .391, .014), (s*.087, 1.288, .419, .009),
              (s*.066, 1.316, .451, .003)],
             [0x68452F, 0x93704B, 0x71482F, 0x8D5E36, 0x9D6A3F, 0xB88752, 0xD3A96F, 0xF1D39D])
        beam([(s*.085, 1.119, .426, .015), (s*.101, 1.150, .469, .012),
              (s*.115, 1.203, .501, .003)], [0xAC7644, 0xE8C894])
        beam([(s*.109, 1.175, .393, .015), (s*.133, 1.218, .348, .012),
              (s*.138, 1.262, .322, .003)], [0xB8814D, 0xECCD99])


def _roe(m, stag=False, young=False):
    _torso(m, stag, young)
    _neck(m, stag, young)
    _tail(m)
    _head(m, young)
    for side in (-1, 1):
        _leg(m, side, True, young)
        _leg(m, side, False, young)
    if stag:
        _antlers(m)


def buck(m):
    _roe(m, stag=True)


def doe(m):
    _roe(m)


def fawn(m):
    _roe(m, young=True)
