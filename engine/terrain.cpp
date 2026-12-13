// Freestanding WebAssembly. Shared typed arrays are the single source of truth.
#define API extern "C" __attribute__((visibility("default")))
extern "C" __attribute__((import_module("env"), import_name("sin"))) double
wave(double);
using byte = unsigned char;
using uint = unsigned;
constexpr int N = 321, Count = N * N;
constexpr float step = 100.f / (N - 1);
static float H[Count], P[Count];
static byte T[Count];
static float reference[Count];
static bool editing, hasLevel;
static float level;
static float sea;
API void setSea(float level) { sea = level; }
static uint seed;
static float lx, lz;
API float *height() { return H; }
API float *paint() { return P; }
API byte *forest() { return T; }
API float lightX() { return lx; }
API float lightZ() { return lz; }
static float sq(float a) { return a * a; }
static float absf(float a) { return __builtin_fabsf(a); }
static float root(float a) { return __builtin_sqrtf(a); }
static float minf(float a, float b) { return a < b ? a : b; }
static float maxf(float a, float b) { return a > b ? a : b; }
static float mix(float a, float b, float t) { return a + (b - a) * t; }
static float clamp(float a, float l = 0, float h = 1) {
  return minf(h, maxf(l, a));
}
static float curve(float f) { return f * f * (3 - 2 * f); }
static float smooth(float a, float b, float x) {
  return curve(clamp((x - a) / (b - a)));
}
static float merge(float a, float b, float amount = 3) {
  return maxf(a, b) + .25f * amount * sq(maxf(0, 1 - absf(a - b) / amount));
}
static float hash(uint i) {
  i += seed * 1597334677u;
  i ^= i >> 16;
  i *= 0x7feb352du;
  i ^= i >> 15;
  i *= 0x846ca68bu;
  i ^= i >> 16;
  return float(i >> 8) / 16777216.f;
}
static float noise(float x, float z, float scale) {
  x /= scale;
  z /= scale;
  int a = __builtin_floorf(x), b = __builtin_floorf(z);
  uint id = uint(a) + uint(b) * 12347;
  float u = curve(x - a), v = curve(z - b);
  return mix(mix(hash(id), hash(id + 1), u),
             mix(hash(id + 12347), hash(id + 12348), u), v) *
             2 -
         1;
}
static float oval(float x, float z, float w, float d) {
  return (1 - root(sq(x / w) + sq(z / d))) * minf(w, d);
}
static float ridge(float x, float z, float w, float d, float height) {
  return height * clamp(1 - root(sq(x / w) + sq(z / d)) * .91f);
}
static float grade(int i) {
  return root(sq(H[i + 1] - H[i - 1]) + sq(H[i - N] - H[i + N])) / (2 * step);
}
static bool plant(int i, float x, float z) {
  if (H[i] < .48f || grade(i) > .93f || sq(x - lx) + sq(z - lz) < 9)
    return false;
  for (int j = -2; j <= 2; j++)
    for (int k = -2; k <= 2; k++)
      if (j * j + k * k <= 6 && T[i + j * N + k])
        return false;
  T[i] = 1 + int(254 * hash(i * 17));
  return true;
}
// Freeze the picking surface and the original heights for the Smooth brush.
API void beginStroke() {
  for (int i = 0; i < Count; i++)
    reference[i] = H[i];
  hasLevel = false;
  editing = true;
}
API void endStroke() { editing = false; }
API void generate(uint s) {
  seed = s;
  const bool initial = s == 2471;
  float shift = initial ? 0 : hash(70) * 7 - 3.5f;
  float spread = initial ? 0 : hash(60) * 8 - 4;
  float reach = initial ? 0 : hash(61) * 9 - 4.5f;
  float altitude = initial ? 0 : hash(63) * 9 - 5;
  float phase = initial ? 0 : hash(77) * 4 - 2;
  float delta = initial ? 0 : hash(81) * 8 - 4;
  lx = 30 + shift * .5f;
  lz = 4 + delta;
  for (int row = 0; row < N; row++)
    for (int col = 0; col < N; col++) {
      int i = row * N + col;
      P[i] = 0;
      T[i] = 0;
      float x = col * step - 50, z = row * step - 50;
      // Distort the coastline at headland, cove and pebble scales.
      float u = x + noise(x, z, 8) * 2.5f + noise(z, x, 3) * .9f;
      float v = z + noise(z + 23, x, 9) * 2.8f + noise(x, z, 2) * .6f;
      float edge = oval(u + 12, v + 5, 23, 18);
      edge = merge(edge, oval(u + 17, v - 10, 17 + spread, 12 + reach));
      edge = merge(edge, oval(u + 6, v - 17 - reach, 7, 9));
      edge = merge(edge, oval(u + 31, v - 3, 8, 7));
      edge = merge(edge, oval(u - 12, v + 7, 17, 17));
      edge = merge(edge, oval(u - 19, v - 8, 13 - spread, 12 - reach));
      edge = merge(edge, oval(u - 28, v + 6, 7, 8));
      edge = merge(edge, oval(u - lx, v - lz, 8, 6));
      edge = merge(edge, oval(x - lx, z - lz, 6, 5));
      float channel = 1 + shift + 5.0f * wave((z + 2) * .198f + phase) +
                      1.15f * noise(x, z, 5);
      float bank = absf(x - channel) - 3.4f - 1.4f * smooth(6, 21, z) -
                   .7f * noise(x, z, 6);
      edge = -merge(-edge, -bank, 2.2f);
      edge += .42f * noise(x, z, 1) + .19f * noise(x, z, .46f);
      float rough = noise(x + 31, z, 5);
      float slope =
          clamp(.38f + .23f * rough + .22f * noise(z, x, 13), .19f, .78f);
      // Broader sandy shelves at the mouths of the two sheltered coves.
      float cove = maxf(smooth(10, 2, root(sq(x + 26) + sq(z - 15))),
                        smooth(9, 1, root(sq(x - 13) + sq(z - 17))));
      slope = mix(slope, .155f, cove);
      float base = edge < 0 ? edge * .43f
                            : minf(edge * slope, 2.3f + rough * .7f) +
                                  maxf(0, edge - 6) * .17f;
      float a = x + 1.9f * noise(x, z, 4) + .56f * noise(z, x, 1.8f);
      float b = z + 1.5f * noise(z, x, 5) + .5f * noise(x, z, 2);
      // Separate massifs. Intersecting spurs create saddles and sharp aretes.
      float m = ridge(a + 17 + shift, b + 9 - delta, 11, 13, 15 + altitude);
      m = merge(m, ridge(a + 24 + shift, b + 4 - delta, 7, 10, 10), 1);
      m = merge(m, ridge(a + 10 + shift, b + 13 - delta, 8, 8, 10), 1);
      m = merge(
          m,
          ridge(a - 14 + shift * .5f, b + 10 + delta, 10, 12, 12.7f - altitude),
          1);
      m = merge(m, ridge(a - 20, b + 6 + delta, 8, 9, 7.4f), 1);
      m = merge(m, ridge(a + 10, b - 12, 10, 8, 3.5f), 1);
      float crags = 1.65f * noise(x, z, 2.6f) + .81f * noise(z, x, 1.32f) +
                    .48f * noise(x, z, .62f);
      float y = base + (m + smooth(0, 4, m) * crags) * smooth(0, 4, edge);
      float shelf = smooth(5.7f, 2.7f, root(sq(x - lx) + sq(z - lz)));
      H[i] = clamp(mix(y, 2.25f + .08f * rough, shelf), -8, 22);
      // A tidal rock with a flat inner ward, a lower landing and a broken
      // granite rim. The same editable heightfield drives picking and water.
      if (initial && sq(x - 8) + sq(z - 29) < 64) {
        float radius = root(sq((x - 8) * .94f) + sq((z - 29) * 1.09f));
        float coast = radius + smooth(3.0f, 5.5f, radius) *
            (.61f * noise(x, z, 2) + .23f * noise(z, x, .74f));
        float rock = 2.16f + .055f * rough - .52f * smooth(2.85f, 4.3f, coast)
                     - 2.36f * smooth(4.4f, 5.88f, coast)
                     + .33f * crags * smooth(3.6f, 5.6f, radius);
        H[i] = mix(H[i], rock, smooth(7.2f, 5.75f, coast));
      }
      H[i] = mix(H[i], -8, smooth(41, 49, maxf(absf(x), absf(z))));
    }
  for (int row = 3; row < N - 3; row++)
    for (int col = 3; col < N - 3; col++) {
      int i = row * N + col;
      float x = col * step - 50, z = row * step - 50;
      if (H[i] < .85f || H[i] > 7.6f || grade(i) > .76f)
        continue;
      // Keep a clear approach from the bridge to the gate.
      if (initial && x > 8 && x < 14 && z > 26.6f && z < 32.4f)
        continue;
      float grove =
          smooth(-.18f, .47f, noise(x + 64, z, 5) + .32f * noise(x, z, 2));
      if (hash(i * 11) < .004f + .155f * grove)
        plant(i, x, z);
    }
}
static float surface(const float *grid, float x, float z);
API void brush(int tool, float x, float z, float radius, float power) {
  int x0 = maxf(3, (x - radius + 50) / step),
      x1 = minf(N - 4, (x + radius + 50) / step);
  int z0 = maxf(3, (z - radius + 50) / step),
      z1 = minf(N - 4, (z + radius + 50) / step);
  if (tool == 2 && (!editing || !hasLevel)) {
    level = surface(editing ? reference : H, x, z);
    hasLevel = true;
  }
  for (int j = z0; j <= z1; j++)
    for (int k = x0; k <= x1; k++) {
      int i = j * N + k;
      float u = k * step - 50, v = j * step - 50,
            d2 = (sq(u - x) + sq(v - z)) / sq(radius);
      if (d2 >= 1)
        continue;
      float f = power * sq(1 - d2);
      switch (tool) {
      case 0:
        H[i] = minf(24, H[i] + f);
        break;
      case 1:
        H[i] = maxf(-8, H[i] - f);
        break;
      case 2: {
        // Keep the strongest coverage in this stroke. Overlapping stamps
        // cannot widen the plateau or pull an already level point back up.
        float original = editing ? reference[i] : H[i];
        float weight = clamp(power) * smooth(1, .64f, root(d2));
        float next = weight == 1 ? level : mix(original, level, weight);
        if (absf(next - level) < absf(H[i] - level))
          H[i] = next;
        break;
      }
      case 3:
        P[i] = minf(1, P[i] + f);
        break;
      case 4: {
        // Cut a rounded bed with a sloping intertidal shelf. Repeated stamps
        // converge on the same profile instead of excavating vertical walls.
        float f = root(d2);
        float bed = minf(0, sea) - 1.38f + 2.58f * sq(f) + 1.87f * sq(f) * sq(f);
        float target = mix(minf(H[i], bed), H[i], smooth(.72f, 1, f));
        H[i] = mix(H[i], target, clamp(power * 2.8f));
        break;
      }
      case 5:
        if (hash(i * 19) < minf(.32f, f * .54f))
          plant(i, u, v);
        break;
      case 6:
        T[i] = 0;
        break;
      }
      if (H[i] < .12f || (tool == 4 && grade(i) > 1.15f))
        T[i] = 0;
    }
}
// Exact triangle interpolation matches Three's PlaneGeometry diagonal.
static float surface(const float *grid, float x, float z) {
  float a = clamp((x + 50) / step, 0, N - 1.001f),
        b = clamp((z + 50) / step, 0, N - 1.001f);
  int i = int(b) * N + int(a);
  a -= int(a);
  b -= int(b);
  return a + b <= 1
             ? grid[i] + a * (grid[i + 1] - grid[i]) +
                   b * (grid[i + N] - grid[i])
             : grid[i + N + 1] + (1 - a) * (grid[i + N] - grid[i + N + 1]) +
                   (1 - b) * (grid[i + 1] - grid[i + N + 1]);
}
API float sample(float x, float z) { return surface(H, x, z); }
// Traverse both triangle boundaries of each cell along the view ray.
API float pick(float x, float y, float z, float dx, float dy, float dz) {
  if (dy >= 0)
    return -1;
  float start = maxf(0, (24 - y) / dy), end = (sea - y) / dy;
  for (int axis = 0; axis < 2; axis++) {
    float o = axis ? z : x, d = axis ? dz : dx;
    if (absf(d) < 1e-7f) {
      if (absf(o) > 49)
        return -1;
      continue;
    }
    float a = (-49 - o) / d, b = (49 - o) / d;
    start = maxf(start, minf(a, b));
    end = minf(end, maxf(a, b));
  }
  if (start > end)
    return -1;
  auto gap = [&](float t) {
    return y + dy * t -
           surface(editing ? reference : H, x + dx * t, z + dz * t);
  };
  float t = start, g = gap(t);
  for (int iter = 0; t < end && iter < 1400; iter++) {
    float dt = end - t;
    auto cross = [&](float o, float d) {
      if (absf(d) < 1e-7f)
        return;
      float cell = (o + d * t) / step;
      float bound = d > 0 ? __builtin_floorf(cell + .0001f) + 1
                          : __builtin_ceilf(cell - .0001f) - 1;
      dt = minf(dt, (bound - cell) * step / d);
    };
    cross(x, dx);
    cross(z, dz);
    cross(x + z, dx + dz);
    float next = t + dt, ng = gap(next);
    if (ng <= 0)
      return g <= 0 ? t : t + dt * g / (g - ng);
    g = ng;
    t = next;
  }
  return end == ((sea - y) / dy) ? end : -1;
}

#include "hydro.h"
