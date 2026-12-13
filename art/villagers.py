"""Tidelands figures. Y up, +Z forward. Each face stays with one animation joint."""

from math import cos, pi, sin, tau

BODY, HEAD = 0, 1
CREAM, GOLD, LEATHER, SOLE = 0xFFEDCC, 0xF6AF35, 0x743E29, 0x291D26


def _tint(paint, target, amount):
    """Baked colour variation for cloth folds and reflected light."""
    def channel(shift):
        a, b = (paint >> shift) & 255, (target >> shift) & 255
        return round(a + (b - a)*amount) << shift
    return channel(16) | channel(8) | channel(0)


def loft(m, rows, color, kind=BODY, *, sides=12):
    """Stack elliptical profiles from low to high. Paint may vary per band."""
    def profile(row):
        y, rx, rz = row[:3]
        x, z = row[3:] or (0, 0)
        return [(x + rx*sin(i*tau/sides), y, z + rz*cos(i*tau/sides)) for i in range(sides)]

    colors = [color]*(len(rows)-1) if isinstance(color, int) else color
    bottom = profile(rows[0])
    m.face(bottom[::-1], colors[0], kind)
    for row, paint in zip(rows[1:], colors, strict=True):
        top = profile(row)
        for i in range(sides):
            m.face([bottom[i-1], bottom[i], top[i], top[i-1]], paint, kind)
        bottom = top
    m.face(bottom, colors[-1], kind)


def oval(m, center, radii, color, kind=BODY, *, sides=10, rings=6):
    x, y, z = center
    rx, ry, rz = radii
    rows = [(y-ry, 0, 0, x, z)]
    for j in range(1, rings):
        a = pi*j/rings
        rows.append((y-ry*cos(a), rx*sin(a), rz*sin(a), x, z))
    rows.append((y+ry, 0, 0, x, z))
    loft(m, rows, color, kind, sides=sides)


def head(m, skin, hair, *, beard=False, moustache=False):
    """Sculpted cheeks, brow, temples and a swept fringe under a hat seat at .882."""
    warm = _tint(skin, 0xC54834, .31)
    shadow = _tint(skin, 0x712F2C, .23)
    highlights = _tint(hair, 0xDA8A42, .16)
    m.tube((0, .635, 0), (0, .735, 0), .058, shadow, BODY, top=.061, sides=10)
    loft(m, [(.681, .042, .042, 0, .021), (.708, .082, .076, 0, .021),
             (.751, .11, .099, 0, .012), (.783, .122, .108, 0, .008),
             (.839, .12, .111, 0, .002), (.89, .102, .094), (.928, .052, .053)],
         [shadow, skin, skin, skin, skin, shadow], HEAD, sides=16)
    # The back of the hair follows the nape without covering the forehead.
    loft(m, [(.727, .069, .04, 0, -.056), (.762, .103, .061, 0, -.057),
             (.825, .126, .083, 0, -.044), (.875, .124, .106, 0, -.018),
             (.917, .101, .098), (.948, .041, .042)], hair, HEAD)
    oval(m, (-.041, .875, .073), (.056, .024, .03), highlights, HEAD, sides=8, rings=4)
    ink = 0x251822
    for s in (-1, 1):
        oval(m, (.117*s, .774, .001), (.023, .032, .023), warm, HEAD, sides=7, rings=4)
        oval(m, (.105*s, .823, .043), (.019, .054, .036), hair, HEAD, sides=7, rings=4)
        # Two dark oval eyes, with their catchlights on the same side.
        x = .049*s
        oval(m, (x, .798, .107), (.014, .021, .011), ink, HEAD, sides=8, rings=5)
        oval(m, (x-.004, .805, .116), (.005, .006, .004), 0xFFF7DF, HEAD, sides=5, rings=3)
        m.tube((.027*s, .836, .111), (.073*s, .832, .091), .008, hair, HEAD, top=.006, sides=5)
        oval(m, (.073*s, .768, .082), (.023, .012, .012), warm, HEAD, sides=6, rings=3)
        m.tube((0, .738, .112), (.026*s, .744, .108), .0048, 0x702F29, HEAD, top=.003, sides=5)
        if beard or moustache:
            m.tube((0, .755, .119), (.053*s, .747, .113), .014, highlights, HEAD,
                   top=.007 if beard else .004, sides=7)
    oval(m, (0, .774, .119), (.017, .017, .02), _tint(skin, warm, .74), HEAD, sides=8, rings=4)
    if beard:
        loft(m, [(.671, .043, .038, 0, .056), (.691, .076, .058, 0, .059),
                 (.722, .101, .076, 0, .048), (.733, .102, .074, 0, .04)],
             [hair, highlights, hair], HEAD)
        for s in (-1, 1):
            m.tube((.066*s, .717, .075), (.104*s, .783, .041), .033, hair, HEAD, top=.021)


def legs(m, pants, boots):
    shade = _tint(pants, SOLE, .28)
    for s, thigh in ((-1, 2), (1, 4)):
        x, shin = s*.068, thigh+1
        loft(m, [(.17, .047, .049, x, .01), (.207, .054, .058, x, .008),
                 (.316, .061, .077, x, 0), (.387, .064, .073, x, 0)],
             [shade, pants, pants], thigh, sides=8)
        loft(m, [(.114, .042, .045, x, 0), (.165, .053, .055, x, .006),
                 (.199, .052, .057, x, .011)], [pants, shade], shin, sides=8)
        loft(m, [(0, .055, .088, x, .028), (.022, .056, .089, x, .028),
                 (.052, .055, .083, x, .024), (.079, .048, .059, x, .004),
                 (.132, .052, .055, x, 0), (.145, .055, .057, x, 0)],
             [SOLE, boots, _tint(boots, CREAM, .09), boots, _tint(boots, SOLE, .32)], shin, sides=10)


def arms(m, sleeve, skin, cuff):
    shadow = _tint(sleeve, SOLE, .19)
    for s, upper in ((-1, 6), (1, 8)):
        x, wrist = .191*s, upper+1
        loft(m, [(.449, .04, .048, x, .006), (.483, .045, .049, x, .004),
                 (.574, .054, .057, .181*s, 0), (.619, .056, .059, .162*s, 0),
                 (.651, .032, .042, .15*s, 0)],
             [shadow, sleeve, sleeve, sleeve], upper, sides=8)
        loft(m, [(.347, .042, .043, x, .031), (.376, .042, .044, x, .026),
                 (.387, .036, .039, x, .022), (.443, .044, .048, x, .008),
                 (.475, .041, .046, x, .005)], [cuff, shadow, sleeve, shadow], wrist, sides=8)
        oval(m, (x, .318, .035), (.036, .047, .039), skin, wrist, sides=8, rings=5)
        oval(m, (.172*s, .321, .064), (.017, .025, .018), skin, wrist, sides=6, rings=3)


def tunic(m, color):
    shade = _tint(color, SOLE, .24)
    loft(m, [(.355, .141, .104), (.379, .143, .105), (.422, .127, .086),
             (.493, .136, .095), (.575, .155, .105), (.628, .152, .09),
             (.653, .128, .08), (.668, .071, .071)],
         [shade, color, shade, color, color, color, _tint(color, CREAM, .09)])


def _button(m, x, y, z, paint=GOLD):
    m.tube((x, y, z-.009), (x, y, z+.009), .011, paint, BODY, sides=7)


def _kerchief(m, color):
    loft(m, [(.625, .094, .093), (.652, .109, .094), (.675, .086, .081)],
         [_tint(color, SOLE, .18), color])
    oval(m, (.033, .636, .097), (.028, .023, .024), color, sides=7, rings=4)
    m.box((.05, .593, .112), (.027, .087, .014), color, roll=.39)
    m.box((.012, .603, .114), (.026, .061, .015), color, roll=-.48)


def _fish(m):
    # The catch hangs from the right fist. A forked tail and copper gills
    # distinguish the silhouette from the sleeve from either side.
    x, y, z = .223, .209, .073
    m.tube((.197, .318, .054), (x, .282, z), .007, LEATHER, 9, sides=5)
    loft(m, [(y-.086, .013, .021, x, z), (y-.037, .027, .04, x, z),
             (y+.021, .034, .047, x, z), (y+.036, .034, .043, x, z),
             (y+.061, .022, .032, x, z), (y+.08, .013, .015, x, z)],
         [0x276B78, 0x95CDC6, 0xE8C175, 0x479097, 0x366277], 9, sides=8)
    for s in (-1, 1):
        m.tube((x, .133, z), (x+s*.039, .082, z+s*.015), .017, 0x28556B, 9, top=.006, sides=4)
        m.tube((x+.019*s, .259, z+.009), (x+.032*s, .259, z+.009), .008, SOLE, 9, sides=6)


def fisher(m):
    skin, hair, navy = 0xE2A177, 0x72422E, 0x163758
    saffron, wax = 0xFFB31D, 0xD97C0C
    legs(m, navy, 0x342D30)
    tunic(m, navy)
    arms(m, saffron, skin, navy)
    head(m, skin, hair, beard=True)
    # Jersey under a flared oilskin, cut away at the front.
    rows = [(.436, .135, .093), (.461, .138, .097), (.482, .142, .1),
            (.51, .146, .103), (.533, .151, .106), (.563, .158, .108),
            (.588, .161, .109), (.611, .159, .103), (.631, .155, .096)]
    loft(m, rows, [CREAM, navy]*4)
    levels = [(.336, .16, .12), (.369, .157, .118), (.449, .152, .106),
              (.544, .163, .126), (.615, .165, .118), (.652, .141, .099)]
    def coat(row, i):
        y, rx, rz = row
        a = .325 + (tau-.65)*i/16
        return (rx*sin(a), y, rz*cos(a))
    for j, (lo, hi) in enumerate(zip(levels, levels[1:])):
        for i in range(16):
            m.face([coat(lo, i), coat(lo, i+1), coat(hi, i+1), coat(hi, i)],
                   wax if j == 0 else saffron)
    for s in (-1, 1):
        m.box((.051*s, .49, .106), (.014, .302, .028), wax)
        m.box((.096*s, .647, 0), (.089, .028, .167), saffron, bevel=.013)
        m.box((.103*s, .424, .109), (.072, .064, .021), wax, yaw=.325*s)
        m.box((.103*s, .455, .114), (.079, .017, .027), saffron, yaw=.325*s)
        _button(m, .097*s, .451, .13, navy)
    _kerchief(m, 0xB54431)
    # Brim drops over the nape and turns up above the brows.
    loft(m, [(.827, .157, .11, 0, -.097), (.858, .171, .188, 0, -.028),
             (.875, .171, .188, 0, -.026), (.897, .131, .124),
             (.943, .128, .121), (.978, .103, .092), (.999, .048, .047)],
         [wax, saffron, saffron, wax, saffron, 0xFFC44B], HEAD, sides=16)
    _fish(m)


def _wheat(m):
    # The band holding the sheaf sits between the knuckles and the thumb.
    for j in range(5):
        x, z = .211 + .018*cos(j*2.4), .079 + .02*sin(j*2.4)
        tip = (x+.023 + j*.009, .447+.034*sin(j*2.2), z+.049)
        m.tube((x-.018, .173, z-.012), tip, .009, 0xDB983A, 9, sides=5)
        m.tube(tip, (tip[0]+.021, tip[1]+.065, tip[2]+.026),
               .019, (0xFFE299, 0xFABA41, 0xD99522)[j%3], 9, top=.005, sides=5)
    m.tube((.208, .256, .078), (.214, .284, .082), .039, 0xB6472D, 9)


def farmer(m):
    skin, hair, denim, shirt = 0x9B5839, 0x2A1B22, 0x27577A, 0xA74D32
    legs(m, denim, LEATHER)
    tunic(m, shirt)
    arms(m, shirt, skin, 0xE2B986)
    head(m, skin, hair, moustache=True)
    loft(m, [(.341, .147, .113), (.395, .144, .105), (.445, .139, .098)],
         [0x234667, denim])
    m.box((0, .495, .097), (.181, .146, .031), denim, pitch=.115, bevel=.01)
    m.box((0, .496, .118), (.106, .067, .015), 0x386F91, pitch=.12)
    m.box((0, .528, .123), (.113, .01, .016), 0xE6B769)
    m.box((0, .475, -.088), (.19, .114, .037), denim, pitch=-.075, bevel=.01)
    for side in (-1, 1):
        x = .089*side
        m.box((x, .596, .092), (.044, .129, .019), denim, pitch=-.362, roll=-.243*side)
        m.box((.054*side, .572, -.091), (.041, .181, .024), denim,
              pitch=.25, roll=-.587*side)
        m.box((.103*side, .647, 0), (.045, .025, .153), denim)
        _button(m, .072*side, .551, .117)
    _kerchief(m, 0x306945)
    straw, trim = 0xE4AC55, 0x86432B
    loft(m, [(.862, .194, .173), (.881, .198, .176), (.893, .132, .126),
             (.919, .13, .122), (.959, .121, .112), (.985, .091, .091)],
         [0xAD7125, 0xFACB71, trim, straw, 0xF1C674], HEAD, sides=16)
    for y in (.928, .949):
        r = .131 - (y-.928)*.2
        loft(m, [(y, r, r-.008), (y+.006, r, r-.008)], 0xC4873D, HEAD, sides=16)
    _wheat(m)


def _apron(m, color):
    # Pleated linen, hem and side ties.
    for side in (-1, 1):
        m.box((.074*side, .563, .093), (.04, .177, .019), color,
              pitch=-.185, roll=-.253*side)
        m.box((.092*side, .647, 0), (.04, .019, .165), color)
        m.box((.053*side, .542, -.088), (.04, .238, .018), color,
              pitch=.056, roll=-.39*side)
        oval(m, (.029*side, .434, -.107), (.034, .025, .017), color, sides=6, rings=4)
        m.box((.027*side, .373, -.115), (.029, .126, .015), color, roll=.339*side)
    m.box((0, .521, .099), (.149, .174, .023), color, pitch=.091)
    loft(m, [(.417, .145, .103), (.447, .144, .102)], color)
    for i in range(6):
        def panel(j, y, r, z):
            a = (j-3)*.347
            return (r*sin(a), y, z*cos(a))
        tone = _tint(color, 0x723C31, .065*(i%2))
        for y, h, a, b, paint in [(.237, .253, .176, .174, 0xBD5433),
                                  (.253, .435, .174, .152, tone)]:
            lo = .152 if y < .26 else .12
            hi = .151 if h < .26 else .116
            m.face([panel(i, y, a, lo), panel(i+1, y, a, lo),
                    panel(i+1, h, b, hi), panel(i, h, b, hi)], paint)
    m.box((.041, .37, .127), (.086, .079, .017), 0xE2CEAA, pitch=-.171, yaw=.228)


def baker(m):
    skin, hair, coat = 0xEABA8E, 0xA3512B, 0x397477
    legs(m, 0x534444, 0x593129)
    tunic(m, coat)
    arms(m, coat, skin, CREAM)
    head(m, skin, hair)
    _apron(m, CREAM)
    _kerchief(m, 0xBA3A2F)
    # Broad pleated toque with scalloped folds over a straight cotton band.
    loft(m, [(.857, .136, .134), (.879, .139, .132), (.921, .135, .131),
             (.958, .168, .153), (1.017, .145, .141), (1.056, .084, .08)],
         [0xDAC5A5, CREAM, 0xEBD8B6, 0xFFF6E1, 0xFFFCED], HEAD, sides=14)
    for i in range(9):
        a = i*tau/9
        oval(m, (.109*sin(a), .984+.01*cos(3*a), .103*cos(a)),
             (.066, .073, .065), 0xFFF9DF, HEAD, sides=7, rings=4)
    # A scored country loaf at the baker's hip.
    oval(m, (.217, .319, .108), (.064, .154, .064), 0xCC7325, 9, sides=10, rings=7)
    for y in (.253, .315, .377):
        z = .172 - abs(.315-y)*.13
        m.box((.213, y, z), (.077, .015, .014), 0xFFE69B, 9, roll=.439)


def _basket(m):
    x, z, wicker = .235, .079, 0xC97F36
    for side in (-1, 1):
        m.tube((.204, .326, .055), (x+.069*side, .204, z), .009, 0x744124, 9, sides=6)
    rows = [(.104+i*.02, .061+.006*i, .059+.005*i, x, z) for i in range(6)]
    loft(m, rows, [wicker, 0x915022, 0xDB9F47, 0x9B5D28, wicker], 9)
    for i in range(4):
        a = i*pi/2
        oval(m, (x+.043*sin(a), .209, z+.034*cos(a)), (.033, .034, .033),
             (0xA53223, 0x97A231, 0xE8582C, 0xEDA02E)[i], 9, sides=7, rings=4)


def merchant(m):
    skin, hair, cobalt = 0xC78256, 0x422322, 0x285477
    legs(m, 0x673D3B, 0x48282B)
    tunic(m, cobalt)
    arms(m, cobalt, skin, CREAM)
    head(m, skin, hair)
    # Bell skirt with repeated embroidered diamonds just above the hem.
    loft(m, [(.162, .18, .166), (.181, .186, .172), (.195, .183, .17),
             (.27, .17, .155), (.376, .153, .121), (.449, .14, .102)],
         [0x17354E, GOLD, 0x1D4761, cobalt, 0x2F6385], BODY, sides=16)
    for i in range(16):
        a = i*tau/16
        m.box((.18*sin(a), .231, .167*cos(a)), (.031, .031, .011), 0xF4BC56,
              yaw=a, roll=pi/4)
    loft(m, [(.414, .152, .119), (.458, .146, .109)], 0xBB4331)
    m.box((0, .437, .115), (.058, .033, .018), GOLD, bevel=.007)
    for y in (.485, .535, .585):
        _button(m, 0, y, .103)
    for side in (-1, 1):
        m.box((.062*side, .615, .089), (.127, .052, .018), CREAM, roll=.55*side)
        m.box((.062*side, .623, -.079), (.131, .058, .018), CREAM, roll=.445*side)
        m.box((.105*side, .646, 0), (.052, .025, .17), CREAM)
        oval(m, (.109*side, .804, .054), (.02, .049, .035), hair, HEAD, sides=7, rings=4)
        for j in range(4):
            oval(m, ((.093-.008*j)*side, .745-.039*j, -.069-.013*j),
                 (.034, .042, .036), _tint(hair, 0xAB652B, .11*(j%2)), HEAD, sides=7, rings=4)
        oval(m, (.119*side, .746, .021), (.011, .018, .013), GOLD, HEAD, sides=6, rings=4)
    # Gathered russet bonnet, double ribbon, and hair tied at the nape.
    oval(m, (0, .805, -.111), (.09, .083, .064), hair, HEAD)
    loft(m, [(.844, .133, .109, 0, -.026), (.868, .146, .154),
             (.884, .152, .159), (.913, .138, .134), (.96, .119, .124, 0, -.026),
             (.987, .068, .079, 0, -.044)], [0xBC442D, CREAM, 0xD75637, 0xB53531, 0xD45533], HEAD)
    for i in (-1, 1):
        oval(m, (.125+i*.019, .909+i*.013, .084), (.028, .031, .023),
             0xFFE39C if i == 1 else GOLD, HEAD, sides=7, rings=4)
    _basket(m)
