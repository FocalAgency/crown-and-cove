"""Atlantic mackerel, nose towards +Z. The caudal peduncle and both
pectoral fins have their own rigid joints for shoal animation.
"""
from math import cos, sin, tau

from mathutils import Vector


# Transverse sections (Z, half beam, half depth, spine offset). The deep
# shoulder narrows into a fine tail stock and a slightly upturned mouth.
_PROFILE = (
    (-.222, .006, .011, .000),
    (-.204, .007, .009, .000),
    (-.176, .011, .014, .001),
    (-.145, .017, .020, .001),
    (-.095, .027, .031, .002),
    (-.037, .037, .042, .003),
    ( .028, .044, .050, .003),
    ( .090, .048, .055, .002),
    ( .138, .047, .054, .002),
    ( .177, .044, .050, .002),
    ( .211, .038, .043, .003),
    ( .241, .031, .034, .004),
    ( .267, .022, .023, .005),
    ( .290, .011, .012, .006),
    ( .300, .006, .005, .007),
)
_BACK = (0x105887, 0x168DA2, 0x49C7BF)
_BARS = (0x0A254F, 0x10366B, 0x185681)
_SILVER = (0x99DFD3, 0xD6ECE6, 0xADC8D5, 0xE0EBEE, 0xF7F3DF)


def _point(z, angle):
    for a, b in zip(_PROFILE, _PROFILE[1:]):
        if z <= b[0]:
            t = (z - a[0])/(b[0] - a[0])
            w, h, y = (v + t*(u-v) for v, u in zip(a[1:], b[1:]))
            return Vector((w*sin(angle), y + h*cos(angle), z))
    raise ValueError('Outside mackerel profile')


def _body(m):
    # Build the dark bars directly into the topology. They bend around the
    # spine like a succession of brushstrokes with narrow, wavering tips.
    cuts = [(z, 0, False) for z in (-.222, -.204, -.176, -.145)]
    for i in range(9):
        z = -.132 + i*.032
        cuts += [(z, i+1, True), (z + .010 + .002*sin(i*1.71), i+1, False)]
    cuts.extend((z, 0, False) for z in (.155, .177, .211, .241, .267, .290, .300))
    loops = []
    for z, number, striped in cuts:
        ring = []
        for k in range(16):
            band = min(k, 16-k)
            bend = 0
            if number and band < 4:
                bend = (0, .010, -.004, .007)[band]*(.87 + .19*cos(number*2.2))
                bend += (.001 if striped else -.001)*band
            ring.append(_point(z + bend, k*tau/16))
        loops.append(ring)
    for i, (a, b) in enumerate(zip(loops, loops[1:])):
        z, number, striped = cuts[i]
        for k in range(16):
            n = (k+1) % 16
            band = min(k, 15-k)
            if band < 3:
                paint = (_BARS if striped else _BACK)[band]
                if z >= .155:
                    paint = (0x184A72, 0x167792, 0x4199AB)[band]
            else:
                paint = _SILVER[band-3]
                if z < -.145:
                    paint = (0x3BB6B6, 0x89B8BE, 0x96BAC5, 0xB6CFD3, 0xCCE0DC)[band-3]
                elif z >= .177:
                    paint = (0x6EB9C4, 0xA2D0D2, 0xCAE0DE, 0xE9EADD, 0xF8EDD3)[band-3]
                elif band == 4 and number:
                    paint = (0xC4DDE5, 0xF1FCF2, 0xB9DEDE, 0xE6F2EB)[(2*number + striped) % 4]
            if band == 4 and number:
                m.face((a[k], b[k], b[n]), paint)
                m.face((a[k], b[n], a[n]), 0xD7E9E4)
            else:
                m.face((a[k], b[k], b[n], a[n]), paint, 1 if z < -.145 else 0)
    m.face(loops[0], 0x184361, 1)
    m.face(loops[-1][::-1], 0x496977)
    # Recessed overlap seals the joint when the tail changes direction.
    m.face(loops[3], 0x589FAB, 0)
    m.face(loops[3][::-1], 0x589FAB, 1)
    m.tube((0, .001, -.155), (0, .001, -.135), .0135, 0x48969E, sides=8)


def _blade(m, joint, outline, ridge, normal, thickness, colors):
    """A thin closed blade with two gently cambered faces and radial rays."""
    for side in (-1, 1):
        n = Vector(normal)*side
        apex = Vector(ridge) + n*thickness
        for i, paint in enumerate(colors):
            a, b = Vector(outline[i]), Vector(outline[(i+1) % len(outline)])
            if (b-a).cross(apex-a).dot(n) < 0:
                a, b = b, a
            m.face([a, b, apex], paint, joint)


def _fins(m):
    for side in (-1, 1):
        # The caudal blades are drawn separately to keep the fork sharply cut.
        _blade(m, 1, [(0, side*y, z) for y, z in (
            (-.004, -.211), (.009, -.208), (.027, -.229), (.050, -.268),
            (.061, -.300), (.039, -.276), (.016, -.257), (.003, -.248), (-.004, -.247))],
            (0, side*.023, -.246), (1, 0, 0), .0065,
            [0x235874, 0x134974, 0x103861, 0x133151, 0x327796,
             0x5B95A2, 0x357F99, 0x41798A, 0x1F5878])
        # Pectorals sweep aft from behind the curved gill cover.
        _blade(m, 2 if side < 0 else 3, [(side*x, y, z) for x, y, z in (
            (.041, -.001, .138), (.048, -.003, .131), (.055, -.012, .101),
            (.057, -.030, .060), (.054, -.029, .084), (.049, -.021, .119),
            (.041, -.015, .137))], (side*.052, -.014, .108), (side, 0, 0), .003,
            [0x0F3656, 0x194565, 0x19546F, 0x5D95A0, 0x3D758C, 0x367184, 0x5599A2])
        # Small pelvic fins peek out below the pearl-white belly.
        _blade(m, 0, [(side*x, y, z) for x, y, z in (
            (.009, -.039, .079), (.014, -.048, .070), (.024, -.064, .026),
            (.017, -.048, .039), (.012, -.038, .055))], (side*.015, -.053, .052),
            (side, 0, 0), .002, [0x9FB0B4, 0x718D99, 0x4C7885, 0x668A92, 0xBED0CA])

    def median(joint, coords, base, colors):
        _blade(m, joint, [(0, y, z) for y, z in coords], (0, *base), (1, 0, 0), .0028, colors)

    median(0, [(.050, .123), (.080, .085), (.071, .080), (.069, .065), (.061, .047),
               (.052, .015), (.047, .045), (.049, .097)], (.059, .082),
           [0x153D5C, 0x1F5471, 0x6E9FA9, 0x3F8293, 0x497E94, 0x226079, 0x13577B, 0x19496E])
    for side in (-1, 1):
        median(0, [(side*y, z) for y, z in ((.029, -.063), (.049, -.089),
                (.039, -.104), (.022, -.134), (.018, -.100))], (side*.035, -.096),
               [0x23506A, 0x537F8D, 0x396985, 0x74A3A9, 0x437D8D])
        for i in range(4):
            z = -.139 - .016*i
            y = _point(z, 0 if side > 0 else tau/2).y
            median(0 if i == 0 else 1,
                   [(y - side*.003, z), (y + side*.007, z-.009), (y - side*.004, z-.013)],
                   (y, z-.007), [0x276481, 0x447F91, 0xA6C3C4])


def _face(m, side):
    origin = Vector((.031*side, .013, .235))
    u = Vector((.35*side, 0, -.937))
    v = Vector((-.208*side, .975, -.078))
    n = u.cross(v).normalized()*side
    rims = []
    for radius, height in ((.021, -.003), (.018, .001), (.0145, .003), (.010, .004)):
        rims.append([origin + n*height + radius*(u*cos(tau*i/10) + v*sin(tau*i/10))
                     for i in range(10)])
    for j, (a, b) in enumerate(zip(rims, rims[1:])):
        for i in range(10):
            k = (i+1) % 10
            m.face([a[i], a[k], b[k], b[i]][::side],
                   (0x163853, 0xFFE2A2 if i < 5 else 0xD5A350, 0x70442B)[j])
    m.face(rims[-1][::side], 0x071A29)
    glint = origin + n*.005 + v*.004 - u*.003
    m.face([glint + (u*cos(i*tau/5) + v*sin(i*tau/5))*.0037
            for i in range(5)][::side], 0xFAFFFE)
    # Fine dark operculum with an iridescent return and an upturned lip.
    for path, width, shade, mouth in [
        ([(.0355, .032, .183), (.044, .018, .168), (.0465, .002, .162),
          (.0435, -.017, .164), (.032, -.034, .180)], .004, 0x184967, False),
        ([(.0448, .016, .161), (.0475, 0, .155), (.0445, -.015, .158)], .003, 0xE7FCDF, False),
        ([(.011, .005, .295), (.023, .001, .268), (.029, .002, .253)], .0027, 0x19384B, True),
    ]:
        def edge(p, offset):
            x, y, z = p
            return (side*x, y-offset if mouth else y, z if mouth else z+offset)

        for a, b in zip(path, path[1:]):
            m.face([edge(a, 0), edge(a, width), edge(b, width), edge(b, 0)][::side], shade)


def mackerel(m):
    _body(m)
    _fins(m)
    for side in (-1, 1):
        _face(m, side)
