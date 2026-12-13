"""Cornish coast architecture in island units. +Z is the entrance, +Y is up."""

from math import cos, pi, sin, tau

# Surface identifiers match the island's masonry shader.
STONE, BRICK, LIME, SLATE, WOOD, GLASS = range(1, 7)
WASH, CHALK, SANDSTONE, GRANITE = 0xF6E6C3, 0xFFF4D7, 0xCEB99A, 0x938777
BLUE, TEAL, OAK, OCHRE = 0x164556, 0x237278, 0x714532, 0xD98934
LEAD, IRON, BRASS, CLAY = 0x304051, 0x252C36, 0xECB34E, 0xB65936
ROOF = (0x536778, 0x496176, 0x536E7F, 0x476075, 0x5C7180)


def _sash(m, centre, yaw=0, scale=1, shutters=False):
    """A recessed six-light sash with a projecting sill."""
    x, y, z = centre
    c, s = cos(yaw), sin(yaw)

    def part(u, v, w, width, height, depth, paint, kind=0):
        point = (x + scale * (c*u+s*w), y + scale*v, z + scale * (c*w-s*u))
        m.box(point, (scale*width, scale*height, scale*depth), paint, kind, yaw=yaw)

    part(0, 0, 0, .46, .59, .11, BLUE, WOOD)
    part(0, 0, .06, .408, .553, .045, CHALK)
    part(0, 0, .084, .345, .48, .025, 0x456679, GLASS)
    part(0, 0, .098, .025, .50, .023, CHALK)
    for side in (-1, 1):
        part(0, .079*side, .099, .36, .022, .024, CHALK)
        if shutters:
            part(.318*side, 0, .04, .148, .562, .042, TEAL, WOOD)
            for v in (-.17, .17):
                part(.318*side, v, .07, .148, .042, .024, BLUE, WOOD)
    part(0, -.31, .049, .539, .075, .18, SANDSTONE, STONE)
    part(0, .319, .022, .566, .081, .131, SANDSTONE, STONE)


def _slates(m):
    # Stagger the joints and cut the end slates to fit. Only the exposed
    # faces and the lapped lower edges need triangles above the roof deck.
    for side in (-1, 1):
        m.box((0, 1.702, side*.548), (2.546, .094, 1.554), LEAD, SLATE, pitch=side*pi/4)
        for row in range(8):
            left = -1.26
            for col in range(8):
                right = min(1.26, left + (.18 if row % 2 and col == 0 else .36))
                if right-left < .01:
                    break
                key = row*31 + col*17 + side
                z = 1.112 - row*.138 + .005*sin(key)
                y = 2.353 - z + .007*cos(key)
                # Coordinates advance up the roof toward the ridge.
                a = (side*left, y, side*z)
                b = (side*(right-.003), y, side*z)
                c = (side*(right-.003), y+.138, side*(z-.16))
                d = (side*left, y+.138, side*(z-.16))
                m.face([a, b, c, d], ROOF[key % len(ROOF)], SLATE)
                m.face([(a[0], y-.047, a[2]), (b[0], y-.047, b[2]), b, a], LEAD)
                left = right
        for end in (-1, 1):
            m.box((end*1.259, 1.729, side*.551), (.07, .163, 1.602), LEAD, pitch=side*pi/4)
        m.box((0, 1.143, side*1.102), (2.58, .082, .086), IRON)
    for i in range(12):
        x = -1.296 + i*.216
        m.tube((x, 2.337, 0), (x+.216, 2.337, 0), .083, CLAY, top=.066)


def _dormer(m):
    # Set into the slate slope, with the ridge dying back into the main roof.
    m.box((0, 1.622, .59), (.588, .438, .619), WASH, LIME)
    m.face([(-.294, 1.841, .8995), (.294, 1.841, .8995), (0, 2.135, .8995)], WASH, LIME)
    _sash(m, (0, 1.667, .9), scale=.693)
    for side in (-1, 1):
        m.box((side*.186, 1.974, .601), (.549, .075, .827), ROOF[0], SLATE, roll=-side*pi/4)
        m.box((side*.186, 1.966, 1.012), (.569, .083, .052), CHALK, roll=-side*pi/4)
    m.tube((0, 2.181, .13), (0, 2.181, 1.051), .051, CLAY)


def _stack(m, x, height):
    m.box((x, height-.433, -.083), (.326, .866, .362), 0xAF5436, BRICK)
    m.box((x, height-.101, -.083), (.385, .137, .408), 0xCA704C, BRICK)
    m.box((x, height, -.083), (.423, .085, .435), SANDSTONE, STONE, bevel=.012)
    for side in (-1, 1):
        u = x + side*.092
        m.tube((u, height+.03, -.083), (u, height+.239, -.083), .083, CLAY, top=.062)
        m.tube((u, height+.23, -.083), (u, height+.278, -.083), .076, 0xD4754C)
        m.tube((u, height+.277, -.083), (u, height+.281, -.083), .052, IRON)


def _flowers(m, x):
    m.box((x, .279, 1.062), (.51, .145, .212), OAK, WOOD, bevel=.018)
    m.box((x, .32, 1.067), (.545, .039, .226), 0xAC633C, WOOD)
    for i in range(7):
        u = x + (i-3)*.074
        y = .364 + .054*sin(i*2.31+x)
        m.box((u, y, 1.134), (.122, .113, .132), 0x648331 if i % 2 else 0x3A612F, roll=i, yaw=i)
        m.box((u, y+.053, 1.173), (.069, .071, .073), (0xE73927, CHALK, 0xFA7429)[i%3], roll=i, pitch=i)


def cottage(m):
    """Fisherman's cottage, also scaled down by the village planner."""
    m.box((0, .665, 0), (2.26, 1.33, 1.84), WASH, LIME)
    m.box((0, .082, 0), (2.35, .179, 1.925), GRANITE, STONE)
    for side in (-1, 1):
        x = side*1.13
        m.face([(x, 1.33, side*.92), (x, 1.33, -side*.92), (x, 2.25, 0)], WASH, LIME)
        _sash(m, (x, .674, 0), side*pi/2, .92)
        _sash(m, (x, 1.56, 0), side*pi/2, .631)
        for end in (-1, 1):
            for i in range(6):
                w, d = (.196, .117) if i % 2 else (.121, .185)
                m.box((side*(1.147-w/2), .251+i*.181, end*(.938-d/2)),
                      (w, .175, d), SANDSTONE, STONE)
        _sash(m, (side*.727, .687, .92), scale=.927, shutters=True)
        _sash(m, (side*.66, .687, -.92), pi)
        _flowers(m, side*.727)
        _stack(m, side*1.017, 2.66+side*.077)
        u = side*1.037
        m.tube((u, .086, -.98), (u, .972, -.98), .032, IRON)
        m.tube((u, .962, -.98), (u, 1.154, -1.096), .032, IRON)
        for y in (.279, .851):
            m.box((u, y, -.962), (.091, .032, .121), LEAD)
    _slates(m)
    _dormer(m)

    # Panelled door below a shallow canopy, a brass knocker and stone steps.
    m.box((0, .514, .95), (.584, 1.044, .11), SANDSTONE, STONE)
    m.box((0, .497, 1.011), (.468, .994, .056), BLUE, WOOD)
    for side in (-1, 1):
        for y in (.264, .732):
            m.box((side*.105, y, 1.045), (.163, .395, .026), TEAL, WOOD, bevel=.01)
        m.tube((side*.268, .839, .976), (side*.268, 1.022, 1.247), .03, OAK, WOOD)
    m.box((0, 1.066, 1.13), (.712, .078, .381), LEAD, SLATE, pitch=.218)
    m.box((0, 1.012, 1.312), (.716, .064, .041), OCHRE, WOOD)
    m.tube((.149, .48, 1.041), (.149, .48, 1.102), .032, BRASS)
    m.box((0, .68, 1.057), (.071, .128, .045), BRASS, bevel=.014)
    m.box((0, -.053, 1.117), (.861, .166, .421), SANDSTONE, STONE, bevel=.021)
    m.box((0, -.169, 1.266), (.948, .152, .389), GRANITE, STONE, bevel=.021)


def _gallery(m):
    # Offset the wooden walk toward the lee to leave the sails free to turn.
    m.tube((0, 1.246, -.102), (0, 1.339, -.102), 1.152, OAK, WOOD, sides=16)
    m.tube((0, 1.332, -.102), (0, 1.369, -.102), 1.164, 0xC38A5A, WOOD, sides=16)
    for i in range(16):
        a = tau*i/16
        x, z = sin(a), cos(a)
        post = (x*1.116, 1.349, z*1.116-.102)
        m.box(post, (.067, .155, .094), BLUE, WOOD, yaw=a)
        m.box((post[0], 1.575, post[2]), (.049, .51, .049), CHALK, WOOD, yaw=a)
        # Timber braces skip the entrance.
        if i:
            m.tube((x*.863, .815, z*.863), (x*1.09, 1.267, z*1.09-.102), .049, OAK, WOOD, sides=4)
        angle = a + pi/16
        for y, size, paint in ((1.566, .031, CHALK), (1.823, .058, BLUE)):
            m.box((1.094*sin(angle), y, 1.094*cos(angle)-.102), (.452, size, size),
                  paint, WOOD, yaw=angle)


def _cap(m):
    # A bell-shaped, ribbed cap with overlapping slate courses and copper trim.
    profile = [(3.245, .808), (3.37, .706), (3.585, .667), (3.76, .541),
               (3.917, .312), (4.008, .113)]
    for i, ((y, r), (h, top)) in enumerate(zip(profile, profile[1:])):
        m.tube((0, y, 0), (0, h, 0), r+.022, ROOF[i], SLATE, top=top, sides=24)
        for j in range(8):
            a = tau*j/8
            x, z = sin(a), cos(a)
            m.tube((x*(r+.022), y, z*(r+.022)), (x*(top+.021), h, z*(top+.021)),
                   .019, 0x619188, sides=5)
    m.tube((0, 4, 0), (0, 4.063, 0), .151, TEAL, top=.079, sides=12)
    m.tube((0, 4.058, 0), (0, 4.347, 0), .022, IRON)
    m.tube((0, 4.073, 0), (0, 4.155, 0), .057, BRASS)
    m.box((.069, 4.265, 0), (.456, .018, .024), BRASS)
    m.box((.25, 4.272, 0), (.155, .106, .017), OCHRE, roll=.23)
    m.box((-.147, 4.265, 0), (.078, .078, .016), BRASS, roll=pi/4)


def _hoist(m):
    # A pair of loading doors opens onto the back of the gallery.
    m.box((0, 1.874, -.762), (.63, 1.042, .169), SANDSTONE, STONE)
    m.box((0, 2.382, -.818), (.72, .091, .143), OAK, WOOD)
    for side in (-1, 1):
        u = side*.131
        m.box((u, 1.863, -.851), (.251, .95, .067), TEAL, WOOD)
        for y in (1.476, 2.241):
            m.box((u, y, -.891), (.251, .049, .031), BLUE, WOOD)
        m.box((u, 1.855, -.893), (.043, .791, .029), BLUE, WOOD, roll=-side*.251)
    m.box((0, 2.841, -1.022), (.105, .123, .853), OAK, WOOD)
    m.tube((0, 2.432, -.695), (0, 2.815, -1.19), .054, OAK, WOOD, sides=4)
    m.tube((-.072, 2.797, -1.354), (.072, 2.797, -1.354), .092, IRON)
    m.tube((0, 2.257, -1.354), (0, 2.789, -1.354), .014, 0xB69358)
    m.tube((0, 2.077, -1.354), (0, 2.254, -1.354), .132, 0xCFA771, top=.056)
    m.tube((0, 1.935, -1.354), (0, 2.077, -1.354), .105, 0xCFA771, top=.133)
    m.tube((0, 2.251, -1.354), (0, 2.309, -1.354), .033, OAK, top=.058)


def mill(m):
    """Limewashed tower. The existing rotor pivots at (0, 2.98, 1.18)."""
    m.tube((0, .064, 0), (0, 3.134, 0), .989, WASH, LIME, top=.614, sides=24)
    m.tube((0, .053, 0), (0, .351, 0), 1.004, GRANITE, STONE, top=.966, sides=24)
    m.tube((0, .338, 0), (0, .388, 0), .991, SANDSTONE, STONE, sides=24)
    for yaw in (-pi/2, pi/2):
        for y in (.748, 2.117, 2.732):
            r = 1.009-.122*y
            _sash(m, (sin(yaw)*r, y, cos(yaw)*r), yaw, .714)
    _sash(m, (0, .748, -.917), pi, .714)
    m.box((0, .531, .94), (.595, 1.04, .18), SANDSTONE, STONE)
    m.box((0, .502, 1.031), (.487, .957, .057), BLUE, WOOD)
    m.box((0, 1.035, .986), (.672, .116, .229), GRANITE, STONE)
    for i in range(5):
        m.box((.093*(i-2), .501, 1.065), (.083, .906, .024), TEAL, WOOD)
    for y in (.232, .786):
        m.box((-.117, y, 1.082), (.257, .043, .026), IRON)
    m.box((.154, .515, 1.091), (.049, .049, .046), BRASS)
    _gallery(m)
    _hoist(m)
    m.tube((0, 3.041, 0), (0, 3.185, 0), .696, BLUE, WOOD, sides=24)
    m.tube((0, 3.172, 0), (0, 3.218, 0), .782, OCHRE, WOOD, sides=24)
    m.tube((0, 3.214, 0), (0, 3.273, 0), .843, LEAD, sides=24)
    _cap(m)
    for z, end, r, paint in ((.523, .861, .228, OAK), (.827, .935, .244, IRON),
                             (.931, 1.179, .129, OAK), (1.008, 1.082, .164, BRASS)):
        m.tube((0, 2.98, z), (0, 2.98, end), r, paint, sides=12)


def sails(m):
    """One rigid, balanced rotor. Its local origin is the windshaft."""
    for arm in range(4):
        a = arm*pi/2

        def at(x, y, z):
            return (x*cos(a)-y*sin(a), x*sin(a)+y*cos(a), z)

        def spar(x, y, z, w, h, d, color):
            m.box(at(x, y, z), (w, h, d), color, roll=a)

        spar(0, 1.1, 0, .086, 2.21, .105, OAK)
        spar(0, 2.135, .055, .09, .12, .012, OCHRE)
        for x in (.208, .408):
            spar(x, 1.346, .006, .025, 1.615, .035, OAK)
        for i in range(10):
            spar(.17, .561 + .175*i, .034, .531, .027, .026, OAK)
        # A little camber between the battens of each stretched linen panel.
        for i in range(2, 9):
            for j in range(4):
                x = j*.102
                z0, z1 = (.045-.009*(k-2)**2 for k in (j, j+1))
                y = .561+i*.175
                m.face([at(x, y, z0), at(x+.102, y, z1), at(x+.102, y+.175, z1),
                        at(x, y+.175, z0)], (0xFFEBC1, 0xE9D3AF)[i % 2])
        spar(.067, .384, .07, .05, .39, .027, BRASS)
    for z, end, r, paint in ((-.1, .074, .207, IRON), (.074, .136, .174, TEAL),
                             (.136, .179, .138, OCHRE), (.179, .216, .082, BRASS)):
        m.tube((0, 0, z), (0, 0, end), r, paint, sides=12)
