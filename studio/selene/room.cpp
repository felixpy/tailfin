// Directional daylight stays live. This field records the return after that
// light strikes the room, independently of the built-in practicals.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>

constexpr float eps = .00025f;
constexpr float farPlane = 22.f;
constexpr float pi = 3.14159265f;
#include "../_shared/trace.h"


struct Random {
  uint32_t seed;
  float next() {
    seed ^= seed << 13;
    seed ^= seed >> 17;
    seed ^= seed << 5;
    return float(seed >> 8) / 16777216.f;
  }
  V cosine(V n) {
    const V u = unit(cross(n, std::abs(n.y) < .9f ? V{0, 1, 0} : V{1, 0, 0}));
    const float t = next() * (2 * pi), f = next();
    const V radial = u * std::cos(t) + cross(n, u) * std::sin(t);
    return n * std::sqrt(1 - f) + radial * std::sqrt(f);
  }
};

struct Probe {
  V sky{}, fixtures{};
  float exposure = 0, clearance = 0;
  void accumulate(const Probe& p, float w) {
    sky += p.sky * w;
    fixtures += p.fixtures * w;
    exposure += p.exposure * w;
    clearance += p.clearance * w;
  }
};

struct Scene {
  Geometry mesh;
  V key, beam, earth;

  bool clear(V p, V shift, float d) const {
    return !mesh.cast({p, shift * (1.f / d)}, d - .0006f, true).triangle;
  }

  static V port(float u, float v) {
    return {5.82f * (u - .5f), .161f + 1.574f * v, -3.61f};
  }

  V lamplight(V p, V n, Random& rng, bool ambient) const {
    const float t = rng.next() * mesh.area;
    const auto it = std::lower_bound(mesh.lamps.begin(), mesh.lamps.end(), t,
      [](const Lamp& l, float f) { return l.cdf < f; });
    if (it == mesh.lamps.end()) return {};
    const Tri& lamp = it->face;
    const float a = std::sqrt(rng.next()), b = rng.next();
    const V toward = lamp.origin + lamp.u * (a * (1 - b)) + lamp.v * (a * b) - p;
    const float d2 = dot(toward, toward), d = std::sqrt(d2);
    if (d < .002f) return {};
    const float cosine = (ambient ? .5f : dot(n, toward) / d) * std::max(0.f, -dot(toward, lamp.n) / d);
    if (cosine <= 0 || !clear(p, toward, d)) return {};
    return lamp.pigment * std::min(4.2f, cosine * mesh.area * 6.4f / (pi * (d2 + .037f)));
  }

  V daylight(V p, V n, Random& rng) const {
    const float u = rng.next(), v = rng.next();
    const V toward = port(u, v) - p;
    const float d2 = dot(toward, toward), d = std::sqrt(d2);
    V light{};
    const float sky = -toward.z * dot(toward, n);
    if (d > .012f && sky > 0 && toward.z < 0 && clear(p, toward, d)) {
      const float solid = std::min(2.f, sky * (5.82f * 1.574f) / (pi * d2 * (d2 + .02f)));
      light += earth * solid;
    }
    const float incident = dot(n, key);
    if (incident > 0 && !mesh.cast({p, key}, 14, true).triangle) light += beam * incident;
    return light;
  }

  Probe sample(V centre, int count, int index) const {
    Random rng{(uint32_t(index) + 1u) * 0x9e3779b9u};
    const float phase = rng.next() * 2 * pi;
    Probe result;
    float available = 0;
    for (int i = 0; i < count; i++) {
      const float u = (i + .5f) / count;
      const V window = port(u, std::fmod(i * .61803398875f + .5f, 1.f)) - centre;
      const float d = std::sqrt(dot(window, window));
      const float weight = 1 / (d * d * d + .031f);
      if (clear(centre, window, d)) result.exposure += weight;
      available += weight;
      result.fixtures += lamplight(centre, {}, rng, true);

      const float y = 2 * u - 1.f;
      const float r = std::sqrt(1 - y * y), angle = phase + i * 2.39996323f;
      V dir = {r * std::cos(angle), y, r * std::sin(angle)};
      V p = centre, response = one;
      for (int depth = 0; depth < 3; depth++) {
        const Hit hit = mesh.cast({p, dir});
        if (depth == 0) {
          result.clearance += hit.t / (hit.t + .228f);
          // Suppress re-injection of a close surface's own radiance.
          response = response * (1.34f * hit.t / (hit.t + .18f));
        }
        if (!hit.triangle || hit.triangle->emitter) break;
        V n = hit.triangle->n;
        if (dot(n, dir) > 0) n = n * (-1);
        p += dir * hit.t + n * .00064f;
        response = response * low(hit.triangle->pigment, one * .88f);
        if (top(response) < .008f) break;
        result.sky += response * daylight(p, n, rng);
        result.fixtures += response * lamplight(p, n, rng, false);
        dir = rng.cosine(n);
      }
    }
    result.sky = result.sky * (1.f / count);
    result.fixtures = result.fixtures * (1.f / count);
    result.exposure /= available;
    result.clearance = saturate((result.clearance / count - .10f) * 1.72f);
    return result;
  }
};

int main(int argc, char** argv) {
  static_assert(sizeof(V) == sizeof(float) * 3);
  if (argc != 2) return 1;
  const int paths = std::atoi(argv[1]);
  int header[4];
  float params[11];
  if (std::fread(header, sizeof(int), 4, stdin) != 4 ||
      std::fread(params, sizeof(float), 11, stdin) != 11) return 2;
  const int nx = header[0], ny = header[1], nz = header[2], triangles = header[3];
  if (std::min({nx, ny, nz, triangles, paths}) < 1 ||
      std::max({nx, ny, nz}) > 255 || triangles > 1000000) return 3;
  const int count = nx * ny * nz;
  const float h = params[0], start = params[1];
  Scene scene;
  scene.key = unit({params[2], params[3], params[4]});
  scene.beam = {params[5], params[6], params[7]};
  scene.earth = {params[8], params[9], params[10]};
  scene.mesh.tris.reserve(triangles);
  for (int i = 0; i < triangles; i++) {
    V tri[4];
    float emitter;
    if (std::fread(tri, sizeof(V), 4, stdin) != 4 ||
        std::fread(&emitter, sizeof(float), 1, stdin) != 1) return 4;
    scene.mesh.add(tri[0], tri[1], tri[2], tri[3], emitter > 0);
  }
  if (scene.mesh.tris.empty() || scene.mesh.lamps.empty()) return 5;
  scene.mesh.build(0, int(scene.mesh.tris.size()));
  std::vector<Probe> data(count);
  parallel(count, [&](int i) {
    const V p = {h * (i % nx - (nx - 1) * .5f), start + h * (i / nx % ny),
                 h * (i / (nx * ny) - (nz - 1) * .5f)};
    data[i] = scene.sample(p, paths, i);
  });

  // Guide the filter by aperture and clearance to avoid bleeding a
  // locker lamp through to the shelf below.
  std::vector<uint8_t> bytes(count * 8);
  parallel(count, [&](int i) {
    const int x = i % nx, y = i / nx % ny, z = i / (nx * ny);
    Probe value;
    float total = 0;
    for (int dz = std::max(-1, -z); dz <= std::min(1, nz - z - 1); dz++)
      for (int dy = std::max(-1, -y); dy <= std::min(1, ny - y - 1); dy++)
        for (int dx = std::max(-1, -x); dx <= std::min(1, nx - x - 1); dx++) {
          const Probe& p = data[i + dx + nx * (dy + ny * dz)];
          const float w = std::exp(-.72f * (dx * dx + dy * dy + dz * dz)
            - 8 * sq(p.clearance - data[i].clearance) - 7 * sq(p.exposure - data[i].exposure));
          value.accumulate(p, w);
          total += w;
        }
    auto pack = [&](int j, V color, float coefficient) {
      const auto quantize = [](float x) { return uint8_t(4 * std::round(63 * saturate(x))); };
      for (int k = 0; k < 3; k++) bytes[j + k] = quantize(std::sqrt(color[k] / total * .74f));
      bytes[j + 3] = quantize(coefficient / total);
    };
    pack(4 * i, value.sky, value.exposure);
    pack(4 * (count + i), value.fixtures, value.clearance);
  });
  return std::fwrite(bytes.data(), 1, bytes.size(), stdout) == bytes.size() ? 0 : 6;
}
