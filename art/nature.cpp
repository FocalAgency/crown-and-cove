// Tidelands coastal vegetation and granite. Emit Y-up triangles for Blender.
// Bark uses absolute sRGB. The other colours modulate the island's seasonal palette.
#include <array>
#include <cmath>
#include <iomanip>
#include <iostream>

namespace {
constexpr double tau = 6.283185307179586;
enum class Surface { bark = 1, needles = 2, leaves = 3, granite = 5 };
using Colour = unsigned;

struct Point {
    double x, y, z;
    Point operator+(Point p) const { return {x + p.x, y + p.y, z + p.z}; }
    Point operator-(Point p) const { return {x - p.x, y - p.y, z - p.z}; }
    Point operator*(double s) const { return {s * x, s * y, s * z}; }
};

Point radial(double a, double r, double y = 0) {
    return {r * std::cos(a), y, r * std::sin(a)};
}

Point unit(Point p) {
    return p * (1 / std::sqrt(p.x * p.x + p.y * p.y + p.z * p.z));
}

void triangle(Surface kind, Colour colour, Point a, Point b, Point c) {
    std::cout << static_cast<int>(kind) << ' ' << std::hex << std::setw(6)
              << std::setfill('0') << colour << std::dec;
    for (Point p : {a, b, c}) std::cout << ' ' << p.x << ' ' << p.y << ' ' << p.z;
    std::cout << '\n';
}

// Rings run from +x towards +z. Stitch successive sections and close their ends.
template <std::size_t N>
using Ring = std::array<Point, N>;

template <std::size_t N>
void join(Surface kind, const Ring<N>& base, const Ring<N>& top, Colour shade, Colour light) {
    for (std::size_t i = 0; i < N; ++i) {
        const auto j = (i + 1) % N;
        triangle(kind, shade, base[i], top[i], base[j]);
        triangle(kind, light, base[j], top[i], top[j]);
    }
}

template <std::size_t N>
void closeEnds(Surface kind, const Ring<N>& base, const Ring<N>& top, Colour shade, Colour light) {
    for (std::size_t i = 1; i + 1 < N; ++i) {
        triangle(kind, shade, base[0], base[i], base[i + 1]);
        triangle(kind, light, top[0], top[i + 1], top[i]);
    }
}

struct Knot {
    Point centre;
    double width;
};

// Sweep the wood around the changing tangent of each bent limb.
template <std::size_t N, std::size_t K>
void limb(const std::array<Knot, K>& path) {
    const Point direction = path.back().centre - path.front().centre;
    const Point u = unit({-direction.z, 0, direction.x});
    std::array<Ring<N>, K> sections{};
    for (std::size_t k = 0; k < K; ++k) {
        const Point d = path[k + (k + 1 < K)].centre - path[k - (k > 0)].centre;
        const Point v = unit({-u.z * d.y, u.z * d.x - u.x * d.z, u.x * d.y});
        for (std::size_t i = 0; i < N; ++i) {
            const double a = tau * i / N + .17 * k;
            sections[k][i] = path[k].centre + (u * std::cos(a) + v * std::sin(a)) * path[k].width;
        }
        if (k) join(Surface::bark, sections[k - 1], sections[k], 0x644531, 0x865d40);
    }
    closeEnds(Surface::bark, sections.front(), sections.back(), 0x50392b, 0x906042);
}

// Each whorl breaks into forked, drooping sprays. A raised spine connects the
// tips to the leader. Short windward boughs leave light between the whorls.
template <std::size_t N>
void whorl(Point axis, double span, double rise, double spin, Colour crown) {
    Ring<3 * N> fringe{};
    Ring<N> spines{};
    for (std::size_t i = 0; i < N; ++i) {
        const double step = tau / N;
        const double a = spin + i * step;
        const double length = span * (1 + .16 * std::cos(a) + .13 * std::sin(3 * a + spin));
        const double lift = .12 * rise * std::sin(5 * a + .8);
        fringe[3 * i] = axis + radial(a, .51 * length, lift + .09 * rise);
        fringe[3 * i + 1] = axis + radial(a + .32 * step, length, lift - .23 * rise);
        fringe[3 * i + 2] = axis + radial(a + .72 * step, .78 * length, lift - .03 * rise);
        spines[i] = axis + radial(a + .42 * step, .52 * length, lift + .47 * rise);
    }
    constexpr auto fir = Surface::needles;
    const Point apex = axis + Point{.18 * span, rise, -.07 * span};
    for (std::size_t i = 0; i < N; ++i) {
        const auto j = (i + 1) % N;
        const Point spine = spines[i];
        const auto k = i * 3;
        for (std::size_t t = 0; t < 3; ++t) {
            const Point next = fringe[(k + t + 1) % fringe.size()];
            triangle(fir, 0x9caeb1, axis, fringe[k + t], next);
            triangle(fir, t == 1 ? 0xe3ecc6 : 0xc5d7be, fringe[k + t], spine, next);
        }
        triangle(fir, 0xb9cdbf, fringe[3 * j], spine, spines[j]);
        triangle(fir, crown, apex, spines[j], spine);
    }
}

void pine() {
    std::cout << "pine\n";
    limb<4, 5>({{{{0, -.12, 0}, .055}, {{.006, .115, .009}, .034},
                 {{-.018, .29, -.004}, .029}, {{.036, .55, .012}, .021},
                 {{.068, .86, -.013}, .008}}});
    whorl<9>({-.012, .262, 0}, .226, .225, .32, 0xc3d6b7);
    whorl<8>({.012, .371, 0}, .216, .252, .79, 0xd1e4b5);
    whorl<7>({.038, .514, .011}, .181, .235, .08, 0xe1ebc1);
    whorl<6>({.048, .643, .002}, .146, .213, .63, 0xf1f3c4);
    whorl<5>({.066, .762, -.013}, .102, .258, .16, 0xfffbd6);
}

// Uneven scalloped skirts, sunlit shoulders and an offset crown. The upper
// growth leans in the same direction as the lateral branches below.
void crown(Point centre, Point radii, double phase, Colour light) {
    constexpr auto leaf = Surface::leaves;
    Ring<6> fringe{}, shoulders{};
    for (std::size_t i = 0; i < fringe.size(); ++i) {
        const double a = phase + tau * i / fringe.size();
        const double r = 1 + .16 * std::sin(3 * a + phase) + .11 * std::cos(2 * a - phase);
        const double b = a + .36;
        fringe[i] = centre + Point{radii.x * r * std::cos(a),
                                   radii.y * (-.37 + .26 * std::cos(2 * a)),
                                   radii.z * r * std::sin(a)};
        shoulders[i] = centre + Point{radii.x * (.12 + .79 * std::cos(b)),
                                      radii.y * (.49 + .21 * std::sin(3 * b)),
                                      radii.z * .81 * std::sin(b)};
    }
    join(leaf, fringe, shoulders, 0xc7d59e, 0xe6f1bc);
    for (std::size_t i = 0; i < fringe.size(); ++i) {
        const auto j = (i + 1) % fringe.size();
        triangle(leaf, 0x94a688, centre + Point{0, -radii.y, 0}, fringe[i], fringe[j]);
        triangle(leaf, light, centre + Point{.23 * radii.x, radii.y, -.14 * radii.z},
                 shoulders[j], shoulders[i]);
    }
}

void oak() {
    std::cout << "oak\n";
    constexpr Point fork{.009, .277, .018};
    constexpr Point bend{.116, .438, -.024};
    limb<5, 4>({{{{0, -.105, 0}, .095}, {{-.036, .099, .016}, .064},
                 {fork, .057}, {bend, .045}}});
    const auto branch = [](Point base, Point elbow, Point tip) {
        limb<4, 3>({{{base, .038}, {elbow, .027}, {tip, .009}}});
    };
    branch(fork, {-.166, .357, .034}, {-.254, .532, .067});
    branch(fork, {.112, .324, .224}, {.261, .504, .282});
    branch(fork, {-.028, .408, -.174}, {-.092, .583, -.244});
    branch(bend, {.323, .458, -.105}, {.438, .624, -.133});
    branch(bend, {.218, .561, .093}, {.163, .807, .082});
    branch(bend, {.172, .555, -.231}, {.263, .709, -.298});

    crown({-.254, .54, .057}, {.178, .128, .161}, .8, 0xecf3ab);
    crown({-.123, .633, .187}, {.185, .152, .172}, .3, 0xe9edc7);
    crown({.232, .555, .291}, {.199, .135, .149}, .02, 0xf2efae);
    crown({-.091, .608, -.236}, {.207, .147, .192}, .71, 0xd6e6b3);
    crown({.433, .64, -.124}, {.174, .117, .154}, .27, 0xf1f8c1);
    crown({.354, .693, .094}, {.186, .134, .171}, .92, 0xffefaa);
    crown({.247, .714, -.289}, {.187, .115, .149}, .16, 0xe0ecb7);
    crown({.069, .672, .067}, {.246, .177, .251}, .58, 0xf3edbf);
    crown({-.073, .785, -.048}, {.22, .145, .207}, 1.29, 0xf5fbbd);
    crown({.217, .8, -.106}, {.238, .15, .183}, .38, 0xfffab4);
    crown({.129, .852, .111}, {.191, .152, .168}, .62, 0xfffed3);
}

// Two fractured blocks sharing a sloping bedding plane. Hand-cut outlines
// preserve broad faces amid small bright chips and a dark seam at the foot.
void granite() {
    std::cout << "rock\n";
    constexpr auto stone = Surface::granite;
    const Ring<8> shoulder{{
        {.74, .45, .04}, {.58, .51, .53}, {.18, .53, .72}, {-.56, .34, .68},
        {-.93, .27, .29}, {-.85, .39, -.58}, {-.67, .52, -.83}, {.53, .61, -.64},
    }};
    const Ring<8> cap{{
        {.51, .76, .03}, {.42, .72, .34}, {.07, .66, .49}, {-.52, .57, .44},
        {-.76, .56, .18}, {-.7, .62, -.46}, {-.55, .67, -.59}, {.36, .83, -.52},
    }};
    Ring<8> foot{}, root{};
    for (std::size_t i = 0; i < shoulder.size(); ++i) {
        const Point p = shoulder[i];
        foot[i] = {p.x * 1.11 - .08, -.19 + .16 * p.x, p.z * 1.15 + .05};
        root[i] = {p.x * .82, -.95, p.z * .93};
    }
    join(stone, root, foot, 0x999baa, 0xa3a4a7);
    join(stone, foot, shoulder, 0xc5c4c4, 0xd6d4d0);
    join(stone, shoulder, cap, 0xeae6d9, 0xf6f0e4);
    closeEnds(stone, root, cap, 0x82838a, 0xfffcf2);

    const Ring<6> shelf{{
        {1.09, .17, .28}, {.84, .076, .76}, {.19, .051, .93},
        {.03, .13, .67}, {.47, .227, -.19}, {.97, .23, -.13},
    }};
    Ring<6> low{}, chipped{};
    for (std::size_t i = 0; i < shelf.size(); ++i) {
        const Point p = shelf[i];
        low[i] = {p.x - .04, -.664, p.z};
        chipped[i] = {.55 + (p.x - .55) * .84, .292 + .137 * p.x - .128 * p.z,
                      .34 + (p.z - .34) * .81};
    }
    join(stone, low, shelf, 0xb0b3bf, 0xc7c6c6);
    join(stone, shelf, chipped, 0xe4ddd1, 0xf8efe4);
    closeEnds(stone, low, chipped, 0x858898, 0xfff6e6);
}
} // namespace

int main() {
    std::cout << std::fixed << std::setprecision(7);
    pine();
    oak();
    granite();
    return std::cout ? 0 : 1;
}
