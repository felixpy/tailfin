#pragma once

struct V {
  float x, y, z;
  float operator[](int i) const { return i == 0 ? x : i == 1 ? y : z; }
  V operator+(V v) const { return {x + v.x, y + v.y, z + v.z}; }
  V operator-(V v) const { return {x - v.x, y - v.y, z - v.z}; }
  V operator*(V v) const { return {x * v.x, y * v.y, z * v.z}; }
  V operator*(float f) const { return {x * f, y * f, z * f}; }
  V& operator+=(V v) { return *this = *this + v; }
};

float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
V unit(V a) { return a * (1.f / std::sqrt(std::max(dot(a, a), 1e-30f))); }
V low(V a, V b) { return {std::min(a.x, b.x), std::min(a.y, b.y), std::min(a.z, b.z)}; }
V high(V a, V b) { return {std::max(a.x, b.x), std::max(a.y, b.y), std::max(a.z, b.z)}; }
float energy(V c) { return dot(c, {.2126f, .7152f, .0722f}); }
float top(V v) { return std::max({v.x, v.y, v.z}); }
float base(V v) { return std::min({v.x, v.y, v.z}); }
float sq(float n) { return n * n; }
float saturate(float n) { return std::clamp(n, 0.f, 1.f); }
V one = {1, 1, 1};

struct Ray {
  V o, d, inv;
  Ray(V p, V v) : o(p), d(v) {
    auto r = [](float a) { return 1.f / (std::abs(a) < 1e-9f ? 1e-9f : a); };
    inv = {r(v.x), r(v.y), r(v.z)};
  }
};
struct Bounds {
  V lo = {farPlane, farPlane, farPlane}, hi = {-farPlane, -farPlane, -farPlane};
  void expand(V p) {
    lo = low(lo, p);
    hi = high(hi, p);
  }
  bool intersects(const Ray& r, float end) const {
    V a = (lo - r.o) * r.inv, b = (hi - r.o) * r.inv;
    return std::max(top(low(a, b)), 0.f) <= std::min(base(high(a, b)), end);
  }
};
struct Tri {
  V origin, u, v, n, pigment, mid;
  bool emitter;
  float hit(const Ray& r) const {
    V p = cross(r.d, v);
    float det = dot(u, p);
    if (std::abs(det) < 1e-10f) return farPlane;
    float inv = 1.f / det;
    V t = r.o - origin;
    float a = dot(t, p) * inv;
    if (a < 0 || a > 1) return farPlane;
    V q = cross(t, u);
    float b = dot(r.d, q) * inv;
    if (b < 0 || a + b > 1) return farPlane;
    float result = dot(v, q) * inv;
    return result > eps ? result : farPlane;
  }
};
struct Branch {
  Bounds box;
  int left = 0, right = 0, first = 0, count = 0, axis = 0;
};
struct Hit {
  float t = farPlane;
  const Tri* triangle = nullptr;
};
struct Lamp {
  Tri face;
  float cdf;
  bool analytic;
};

struct Geometry {
  std::vector<Tri> tris;
  std::vector<Lamp> lamps;
  std::vector<Branch> nodes;
  float area = 0;
  void add(V a, V b, V c, V pigment, bool emitter, bool integrated = false, bool analytic = false) {
    V n = cross(b - a, c - a);
    float size = .5f * std::sqrt(dot(n, n));
    if (size < 1e-10f) return;
    Tri t = {a, b - a, c - a, unit(n), pigment, (a + b + c) * (1.f / 3), emitter};
    if (emitter && !integrated) {
      area += size;
      lamps.push_back({t, area, analytic});
    }
    tris.push_back(t);
  }
  int build(int first, int last) {
    int node = static_cast<int>(nodes.size());
    nodes.emplace_back();
    Branch b;
    Bounds centroids;
    for (int i = first; i < last; ++i) {
      const auto& t = tris[i];
      b.box.expand(t.origin);
      b.box.expand(t.origin + t.u);
      b.box.expand(t.origin + t.v);
      centroids.expand(t.mid);
    }
    if (last - first <= 6) {
      b.first = first;
      b.count = last - first;
    } else {
      V extent = centroids.hi - centroids.lo;
      int axis =
          extent.x >= extent.y ? (extent.x >= extent.z ? 0 : 2) : (extent.y >= extent.z ? 1 : 2);
      int mid = (first + last) / 2;
      std::nth_element(tris.begin() + first, tris.begin() + mid, tris.begin() + last,
                       [axis](const Tri& a, const Tri& b) { return a.mid[axis] < b.mid[axis]; });
      b.left = build(first, mid);
      b.right = build(mid, last);
      b.axis = axis;
    }
    nodes[node] = b;
    return node;
  }
  Hit cast(const Ray& r, float limit = farPlane, bool any = false) const {
    Hit hit{limit, nullptr};
    int stack[64] = {0}, ptr = 1;
    while (ptr) {
      const auto& b = nodes[stack[--ptr]];
      if (!b.box.intersects(r, hit.t)) continue;
      if (b.count) {
        for (int i = b.first; i < b.first + b.count; ++i) {
          float t = tris[i].hit(r);
          if (t < hit.t) {
            hit = {t, &tris[i]};
            if (any) return hit;
          }
        }
      } else {
        bool fwd = r.d[b.axis] > 0;
        stack[ptr++] = fwd ? b.right : b.left;
        stack[ptr++] = fwd ? b.left : b.right;
      }
    }
    return hit;
  }
};

template <class F>
void parallel(int count, F fn) {
  std::atomic<int> next{0};
  auto worker = [&] {
    int i;
    while ((i = next.fetch_add(1)) < count) fn(i);
  };
  std::thread one(worker), two(worker), three(worker);
  worker();
  one.join();
  two.join();
  three.join();
}
