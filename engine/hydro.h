// A priority flood builds a drainage tree once per terrain change. Visiting
// cells in order of their lowest possible outlet elevation resolves pits and
// plateaux without ever changing the sculpted terrain.
namespace drainage {
constexpr int delta[] = {1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1};
static int parent[Count], heap[Count], path[Count], size;
static float spill[Count], water[Count], wear[Count];
static byte lake[Count];

static bool edge(int i) {
  return i < N || i >= Count - N || i % N == 0 || i % N == N - 1;
}
static void visit(int i, int next, float floor) {
  parent[i] = next;
  spill[i] = maxf(H[i], floor);
  int j = size++;
  while (j && spill[heap[(j - 1) / 2]] > spill[i]) {
    heap[j] = heap[(j - 1) / 2];
    j = (j - 1) / 2;
  }
  heap[j] = i;
}
static int pop() {
  int first = heap[0], last = heap[--size], j = 0;
  while (2 * j + 1 < size) {
    int k = 2 * j + 1;
    if (k + 1 < size && spill[heap[k + 1]] < spill[heap[k]])
      ++k;
    if (spill[last] <= spill[heap[k]])
      break;
    heap[j] = heap[k];
    j = k;
  }
  heap[j] = last;
  return first;
}

API void hydroBegin() {
  size = 0;
  for (int i = 0; i < Count; ++i) {
    parent[i] = -2;
    water[i] = -32;
    lake[i] = 0;
    wear[i] = 0;
    if (edge(i))
      visit(i, -1, -1.f); // Route below the beach for receding tides.
  }
  while (size) {
    int i = pop();
    if (edge(i)) {
      // Boundary cells only propagate inward; corners have no unvisited
      // neighbours.
      int d = i < N ? N : i >= Count - N ? -N : i % N ? -1 : 1;
      if (parent[i + d] == -2)
        visit(i + d, i, spill[i]);
      continue;
    }
    for (int d : delta)
      if (parent[i + d] == -2)
        visit(i + d, i, spill[i]);
  }
}

static void fillLake(int i) {
  // Reuse the now-empty flood heap as a queue. Each lake cell is queued once.
  int tail = 0;
  lake[i] = 1;
  heap[tail++] = i;
  for (int head = 0; head < tail; head++) {
    int j = heap[head];
    water[j] = spill[i];
    if (edge(j))
      continue;
    for (int d : delta) {
      int k = j + d;
      if (H[k] >= spill[i])
        water[k] = maxf(water[k], spill[i]);
      if (!lake[k] && H[k] < spill[i] && spill[k] == spill[i]) {
        lake[k] = 1;
        heap[tail++] = k;
      }
    }
  }
}

static int descend(int i) {
  // Follow the steepest permitted descent, using the tree to break ties.
  int next = parent[i];
  if (edge(i))
    return next;
  float best = 0;
  for (int d : delta) {
    float slope = (spill[i] - spill[i + d]) *
                  (d == 1 || d == -1 || d == N || d == -N ? 1.f : .7071f);
    if (slope > best) {
      best = slope;
      next = i + d;
    }
  }
  return next;
}
API int hydroTrace(float x, float z) {
  if (absf(x) > 49 || absf(z) > 49)
    return 0;
  int i = int((x + 50) / step + .5f) + int((z + 50) / step + .5f) * N;
  if (H[i] <= 0 && spill[i] <= 0)
    return 0;
  int n = 0;
  while (i >= 0 && n < Count) {
    path[n++] = i;
    int j = descend(i);
    if (spill[i] > H[i] && spill[i] > 0 && !lake[i])
      fillLake(i);
    float drop = j < 0 ? 0 : maxf(0, spill[i] - spill[j]);
    // A cup-shaped cross section, with a wider apron below steep drops.
    float plunge = n < 2 ? 0 : maxf(0, spill[path[n - 2]] - spill[i]);
    float radius = (n == 1 ? 2.25f : 1.87f) + .52f * clamp(plunge) +
                   .32f * noise(i % N, i / N, 7);
    for (int r = -3; r <= 3; r++)
      for (int c = -3; c <= 3; c++) {
        if (i % N + c < 0 || i % N + c >= N)
          continue;
        int k = i + r * N + c;
        float f = 1 - (r * r + c * c) / sq(radius);
        if (k < 0 || k >= Count || lake[k])
          continue;
        if (f < 0) {
          // Signed depth outside the bed makes the triangle-waterline
          // intersection smooth.
          water[k] = maxf(water[k], H[k] + .137f * f);
          continue;
        }
        float depth = .137f * f;
        water[k] = maxf(water[k], H[k] + depth);
        wear[k] = maxf(wear[k], sq(f) * (.14f + .22f * clamp(drop * 2)));
      }
    if (H[i] <= -1 && spill[i] <= -1)
      break;
    i = j;
  }
  return n;
}
API int *hydroPath() { return path; }
API float *hydroSurface() { return water; }
API void hydroErode() {
  for (int i = 0; i < Count; i++)
    if (wear[i] > 0 && !edge(i)) {
      H[i] = maxf(-8, H[i] - wear[i]);
      if (H[i] < .12f)
        T[i] = 0;
    }
}
} // namespace drainage
