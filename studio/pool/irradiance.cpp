// Static diffuse transport for the two pool pavilions. Run with bake-irradiance.mjs.
#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <limits>
#include <thread>
#include <vector>

constexpr float pi = 3.14159265359f;
constexpr float eps = 0.0012f;
constexpr float farPlane = 50.f;

#include "../_shared/trace.h"

struct Random {
  uint32_t bits;
  float next() {
    bits ^= bits << 13;
    bits ^= bits >> 17;
    bits ^= bits << 5;
    return static_cast<float>(bits >> 8) / 16777216.f;
  }
  V hemisphere(V n) {
    V u = unit(cross(n, std::abs(n.y) > .9f ? V{1, 0, 0} : V{0, 1, 0}));
    float t = 2 * pi * next(), f = next();
    return n * std::sqrt(1 - f) + (u * std::cos(t) + cross(n, u) * std::sin(t)) * std::sqrt(f);
  }
};

struct Flux {
  V sky{}, lamp{}, key{};
  float window = 0, floor = 0, floorReturn = 0;
  std::array<float, 9> sun{};
};

struct Strip {
  V centre;
  float length, flux, width;
  bool gallery;
  V axis() const { return gallery ? V{0, 0, 1} : V{1, 0, 0}; }
  bool contains(V p) const {
    V v = p - centre;
    return std::abs(v.y) < .055f && std::abs(gallery ? v.x : v.z) < .065f &&
           std::abs(dot(axis(), v)) < length * .5f + .014f;
  }
};

struct Scene {
  Geometry mesh, shell, windows, floor;
  Bounds water;
  float height;
  bool orbit;
  int bays;
  std::vector<Strip> strips;
  float pitch() const { return strips[1].centre.z - strips[0].centre.z; }
  int nearestBay(float z) const {
    return std::clamp(int(std::floor((z - strips[0].centre.z) / pitch() + .5f)), 0, bays - 1);
  }
  float ceilingReach() const { return orbit ? 2.95f : 2.65f; }
  // The corner direction is shared by the end wall and the barrel vault.
  std::array<V, 9> directions;
  V relocate(V p) const {
    // Wall pockets are narrower than a voxel. Sample the room side of
    // solid surfaces rather than blending exterior probes into the room.
    auto inset = [&](V axis, float distance) {
      if (distance <= 0) return;
      V start = p - axis * distance;
      Hit h = shell.cast(Ray(start, axis), distance + .064f);
      if (h.triangle) p = start + axis * std::max(0.f, h.t - .064f);
    };
    if (p.y >= 0) {
      V across{std::copysign(1.f, p.x), 0, 0};
      // Start at the occupied side of each curved soffit. After crossing
      // the slab a side ray would hit the back of the next room's skin.
      const bool lounge = orbit && p.x < -4.38f;
      const bool salon = lounge && p.x < -7.24f && p.z > -7.84f;
      const float aisle = lounge && p.y < 10.74f ? (p.y < 6.69f ? 10.34f : 8.5f) : 4.2f;
      if (lounge && p.y < 6.69f) {
        inset({0, -1, 0}, 1.44f - p.y);
        inset({0, 1, 0}, p.y - 3.53f);
      } else if (salon && p.y < 10.74f) {
        p.z = p.z < -.572f ? std::clamp(p.z, -7.56f, -.83f) : std::clamp(p.z, -.31f, 9.65f);
        inset({0, -1, 0}, 8.25f - p.y);
        inset({0, 1, 0}, p.y - 8.25f);
      }
      if (orbit && p.y > 10.74f && p.x < -6.9f) {
        const float x = p.x;
        p.x = -4.2f;
        inset({0, 1, 0}, p.y - height + ceilingReach());
        p.x = x;
      }
      if (!orbit) {
        // The room's bounding grid extends past the curved glazing near the eave.
        if (p.x < -2.2f) {
          const V inside = {-2.2f, 1.48f, p.z};
          const V d = p - inside;
          const float reach = std::sqrt(dot(d, d));
          Hit pane = windows.cast(Ray(inside, unit(d)), reach + .064f);
          if (pane.triangle) p = inside + unit(d) * std::max(0.f, pane.t - .064f);
        }
        // Keep the first interior probe above both the deck and its raised timber apron.
        if (p.x > 3.865f) inset({0, -1, 0}, .35f - p.y);
        inset({0, 1, 0}, p.y - height + ceilingReach());
      }
      inset(across, std::abs(p.x) - aisle);
      // A corner ray along the wall can start inside a door or bench.
      // Reject a move into that pocket if it loses sight of the aisle.
      V side = p;
      const float passage = lounge && p.z < 0 ? 8.42f : 7.6f;
      inset({0, 0, std::copysign(1.f, p.z)}, std::abs(p.z) - passage);
      float reach = std::abs(p.x) - aisle;
      if (p.z != side.z && reach > 0 &&
          shell.cast(Ray(p - across * reach, across), reach, true).triangle)
        p = side;
      if (!orbit || p.x > -6.9f) inset({0, 1, 0}, p.y - height + ceilingReach());
      if (orbit && p.z > 9.4f && std::abs(p.x) < 1.8f) inset({0, 0, 1}, p.z - 7.6f);
    } else {
      p.x = std::clamp(p.x, -3.72f, 3.72f);
      p.z = std::clamp(p.z, -8.92f, 5.92f);
    }
    return p;
  }
  V transmission(const Ray& ray, float t) const {
    V a = (water.lo - ray.o) * ray.inv, b = (water.hi - ray.o) * ray.inv;
    float depth = std::min(base(high(a, b)), t) - std::max(top(low(a, b)), 0.f);
    if (depth <= 0) return one;
    return {std::exp(-.47f * depth), std::exp(-.20f * depth), std::exp(-.145f * depth)};
  }

  // Recessed cups use a narrower beam than the diffusers upstairs. The
  // 4 cos^6 lobe integrates to the same projected power as a Lambert source.
  float radiance(const Tri& t, V toward) const {
    if (orbit && t.mid.x < -8 && t.mid.y > 2 && t.mid.y < 5 && t.n.y < -.94f) {
      float c2 = sq(std::max(0.f, -dot(t.n, toward)));
      return 6.8f * 4 * c2 * c2 * c2;
    }
    return 3.4f;
  }

  // Sample the narrow physical strips by area. Paths that subsequently hit
  // an emitter terminate without counting the same contribution twice.
  V lamp(V p, V n, Random& rng) const {
    if (mesh.lamps.empty()) return {};
    float key = mesh.area * rng.next();
    const auto& t =
        std::lower_bound(mesh.lamps.begin(), mesh.lamps.end(), key, [](const Lamp& l, float v) {
          return l.cdf < v;
        })->face;
    float a = rng.next(), b = rng.next();
    if (a + b > 1) {
      a = 1 - a;
      b = 1 - b;
    }
    V d = (t.origin - p) + t.u * a + t.v * b;
    float dist = std::sqrt(dot(d, d));
    if (dist < .01f) return {};
    d = d * (1.f / dist);
    float cosine = dot(n, d) * std::max(0.f, -dot(t.n, d));
    if (cosine <= 0) return {};
    Ray shadow(p, d);
    if (mesh.cast(shadow, dist - 2 * eps, true).triangle) return {};
    float weight = std::min(1.5f, mesh.area * cosine / (pi * sq(dist)));
    return t.pigment * transmission(shadow, dist) * (weight * radiance(t, d));
  }

  // Sample the angle subtended by the strip at the first diffuse hit.
  // Sampling in metres instead overweights rare paths near the ends.
  V stripReturn(V p, V n, Random& rng) const {
    if (orbit || p.y < 0 || (p.x < 3.86f && p.z > -8.78f)) return {};
    int index = p.x > 3.75f ? nearestBay(p.z) : (p.x < -4.01f ? bays : bays + 1);
    const Strip& strip = strips[index];
    V ray = strip.centre - p;
    float l = dot(ray, strip.axis()), h = strip.length * .5f;
    if (ray.y <= 0 || std::abs(l) > h + .504f) return {};
    V radial = ray - strip.axis() * l;
    float q = std::sqrt(dot(radial, radial) + .012f);
    float start = std::atan((l - h) / q);
    float span = std::atan((l + h) / q) - start;
    V d = radial + strip.axis() * (q * std::tan(start + rng.next() * span));
    float dist = std::sqrt(dot(d, d));
    d = d * (1.f / dist);
    float mu = dot(n, d);
    if (mu <= 0 || mesh.cast(Ray(p, d), dist - 2 * eps, true).triangle) return {};
    float e = strip.flux * mu * ray.y * span / (pi * q * dist);
    V tint = index == bays ? V{1, .864f, .689f} : V{1, .742f, .51f};
    return tint * (std::min(.84f, e) / 2.65f);
  }

  bool embedded(V p) const {
    constexpr V axes[] = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};
    int exits = 0;
    for (V d : axes) {
      Hit h = mesh.cast(Ray(p, d), 2.1f);
      if (h.triangle && dot(d, h.triangle->n) > .04f) ++exits;
    }
    return exits >= 3;
  }

  Flux trace(V origin, V dir, Random& rng, float& blocked, bool embedded, bool sealed) const {
    Flux flux;
    V throughput = one;
    for (int bounce = 0; bounce <= 4; ++bounce) {
      Ray ray(origin, dir);
      Hit hit = mesh.cast(ray);
      // Interpolating black probes embedded in a column erases the light on
      // its skin. Project the first ray to the exit face in its own direction.
      // Subsequent bounces and shadow rays always see the whole opaque volume.
      if (!bounce && embedded) {
        float travel = 0;
        const float limit = sealed ? shell.cast(ray, 1.75f).t : 1.75f;
        bool exited = !sealed;
        for (int i = 0; i < 8 && hit.triangle; ++i) {
          if (dot(dir, hit.triangle->n) > 0)
            exited = true;
          else if (exited)
            break;
          travel += hit.t + 2 * eps;
          if (travel > limit) break;
          origin = origin + dir * (hit.t + 2 * eps);
          ray.o = origin;
          hit = mesh.cast(ray);
        }
      }
      if (!bounce) blocked = 1.f / (1.f + sq(hit.t / .66f));
      V trans = transmission(ray, hit.t);
      flux.sky += throughput * (one - trans) * V{.027f, .194f, .23f};
      throughput = throughput * trans;
      if (!hit.triangle) {
        // A miss through a joint in the cladding is not a sky sample.
        // Keep paths through the pool bottom separate for the deep shaft.
        bool side = (!orbit || dir.z < 0) && windows.cast(ray, farPlane, true).triangle;
        bool below = !side && dir.y < 0 && floor.cast(ray, farPlane, true).triangle;
        if (side || below) {
          if (!bounce) {
            if (side)
              flux.window = energy(throughput);
            else
              flux.floor = energy(throughput);
          } else {
            V sky = orbit ? V{.125f, .204f, .29f} : V{.53f, .688f, .87f};
            V ground = orbit ? V{.36f, .59f, .84f} : V{.32f, .406f, .48f};
            float down = saturate(.48f - dir.y * .94f);
            if (side)
              flux.sky += throughput * (sky * (1 - down) + ground * down);
            else
              flux.floorReturn += energy(throughput * ground);
          }
        }
        break;
      }
      const Tri& t = *hit.triangle;
      if (t.emitter || bounce == 4) break;
      V n = dot(t.n, dir) > 0 ? t.n * (-1.f) : t.n;
      origin = origin + dir * hit.t + n * (eps * 1.5f);
      throughput = throughput * t.pigment;
      if (top(throughput) < .002f) break;
      flux.lamp += throughput * lamp(origin, n, rng);
      flux.lamp += throughput * stripReturn(origin, n, rng);
      for (int i = 0; i < (orbit ? 1 : int(directions.size())); i++) {
        V light = directions[i];
        float mu = dot(n, light);
        if (mu <= 0) continue;
        Ray shadow(origin, light);
        if (!windows.cast(shadow, farPlane, true).triangle ||
            mesh.cast(shadow, farPlane, true).triangle)
          continue;
        V contribution = throughput * transmission(shadow, farPlane) * mu;
        if (orbit)
          flux.key += contribution;
        else
          flux.sun[i] += energy(contribution);
      }
      dir = rng.hemisphere(n);
    }
    return flux;
  }
};

struct Probe {
  V sky{}, lamp{}, key{}, axis{}, walls{};
  float directShare = 0;
  float blocked = 0, window = 0, floor = 0, floorReturn = 0;
  std::array<float, 9> sun{};
  // The west lounge and platform lighting have no runtime lamp proxies. Integrate the solid angle
  // of the actual emitters, including their direction and occluding shades.
  void practicals(const Scene& scene, V p) {
    if (p.y <= 0) return;
    const float indirect = energy(lamp);
    for (const auto& light : scene.mesh.lamps) {
      const auto& t = light.face;
      if (light.analytic || t.mid.y <= 0) continue;
      // Deck sconces and the mezzanine strip still use the analytic fit.
      if (t.mid.x > -4.38f && t.mid.y < 6.5f) continue;
      V to = t.mid - p;
      float r2 = dot(to, to);
      if (r2 >= sq(5.5f) || r2 < sq(.012f) || dot(t.n, to) >= 0) continue;
      float r = std::sqrt(r2);
      V dir = to * (1 / r);
      if (scene.mesh.cast(Ray(p, dir), r - 2 * eps, true).triangle) continue;
      V a = t.origin - p;
      V u = unit(a), v = unit(a + t.u), w = unit(a + t.v);
      float omega = 2 * std::atan2(std::abs(dot(u, cross(v, w))),
                                    1 + dot(u, v) + dot(v, w) + dot(w, u));
      float fade = saturate(5.5f - r);
      // The probe stores a spatial average. A sample almost touching a
      // pendant must not smear its full surface radiance across a whole cell.
      float footprint = r2 / (r2 + sq(.28f));
      float weight = omega * (scene.radiance(t, dir) / (4 * pi * 2.65f));
      weight *= footprint * sq(fade) * (3 - 2 * fade);
      V add = t.pigment * weight;
      lamp += add;
      axis += dir * energy(add);
    }
    // The orbital sky alpha has no directional sun fit. Keep the fraction
    // of fixture light still visible when the GI comparison is disabled.
    float total = energy(lamp);
    if (total > indirect) directShare = 1 - indirect / total;
  }
  void merge(const Probe& p, float f) {
    sky += p.sky * f;
    lamp += p.lamp * f;
    key += p.key * f;
    axis += p.axis * f;
    walls += p.walls * f;
    blocked += p.blocked * f;
    window += p.window * f;
    floor += p.floor * f;
    floorReturn += p.floorReturn * f;
    for (size_t k = 0; k < sun.size(); ++k) sun[k] += p.sun[k] * f;
  }
  void integrate(const Scene& scene, V p, Random& rng, int samples, bool sealed = false) {
    float phase = 2 * pi * rng.next();
    const float inv = 1.f / samples;
    const bool embedded = sealed || scene.embedded(p);
    for (int i = 0; i < samples; ++i) {
      float h = 1 - 2 * (float(i) + .5f) * inv;
      float a = 2.39996323f * i + phase;
      float r = std::sqrt(1 - h * h);
      V dir = {std::cos(a) * r, h, std::sin(a) * r};
      float occ = 0;
      Flux f = scene.trace(p, dir, rng, occ, embedded, sealed);
      sky += f.sky * inv;
      lamp += f.lamp * inv;
      key += f.key * inv;
      float l = energy(f.sky + f.lamp + f.key) + f.floorReturn;
      for (size_t k = 0; k < sun.size(); ++k) {
        sun[k] += f.sun[k] * inv;
        l += f.sun[k] / float(sun.size());
      }
      blocked += occ * inv;
      window += f.window * inv;
      floor += f.floor * inv;
      floorReturn += f.floorReturn * inv;
      walls += dir * (f.window * inv);
      axis += dir * (l * inv);
    }
  }
  void store(uint8_t* ptr, int stride, bool orbit) const {
    auto byte = [](float x) { return uint8_t(saturate(x) * 255 + .5f); };
    auto gamma = [byte](float x) { return byte(std::sqrt(std::max(0.f, x))); };
    auto rgb = [&](int slot, V c, float a) {
      auto p = ptr + stride * slot;
      p[0] = byte(c.x);
      p[1] = byte(c.y);
      p[2] = byte(c.z);
      p[3] = byte(a);
    };
    auto linear = [](V c) { return V{std::sqrt(c.x), std::sqrt(c.y), std::sqrt(c.z)}; };
    float l = energy(sky + lamp + key) + floorReturn;
    for (float k : sun) l += k / float(sun.size());
    rgb(0, linear(sky), gamma(sun[4] + directShare) / 255.f);
    rgb(1, linear(lamp), gamma(floor) / 255.f);
    rgb(2, axis * (.5f / std::max(.002f, l)) + one * .5f, gamma(floorReturn) / 255.f);
    rgb(3, walls * 1.96f + one * .5f, gamma(window) / 255.f);
    rgb(4, linear(key + V{sun[0], sun[1], sun[2]}), gamma(sun[3]) / 255.f);
    if (!orbit) {
      rgb(5, linear(V{sun[5], sun[6], sun[7]}), gamma(sun[8]) / 255.f);
      // Interpolate square-root radiance. One step here is below the
      // angular fit error, and avoids encoding the integration noise.
      for (int k = 4; k < 6; ++k)
        for (int i = 0; i < 4; ++i) {
          auto& v = ptr[k * stride + i];
          v = std::min(255, (int(v) + 2) / 4 * 4);
        }
    }
  }
};

int main(int argc, char** argv) {
  if (argc != 2) return 1;
  int samples = std::max(16, std::atoi(argv[1]));
  auto number = []() {
    float x;
    if (std::fread(&x, 4, 1, stdin) != 1) std::abort();
    return x;
  };
  auto vector = [&]() { return V{number(), number(), number()}; };
  Scene scene;
  scene.orbit = number() > 0;
  scene.bays = int(number());
  if (scene.bays < 2) return 1;
  for (int i = 0; i < scene.bays + 2; ++i)
    scene.strips.push_back(Strip{vector(), number(), number(), number(), i < scene.bays});
  for (auto& dir : scene.directions) dir = unit(vector());
  scene.height = number();
  int nx = int(number()), ny = int(number()), nz = int(number());
  int w = int(number()), h = int(number());
  float left = number(), sz = number();
  const float right = number(), front = number();
  const float span = right - left, roomDepth = 10.f - front;
  scene.water = {{-3.8f, number(), -9}, {3.8f, -.072f, 6}};
  std::vector<float> columns(nx);
  for (auto& column : columns) column = number();
  std::vector<float> levels(ny);
  for (auto& level : levels) level = number();
  int nt = int(number());
  for (int i = 0; i < nt; ++i) {
    V a = vector(), b = vector(), c = vector(), rgb = vector();
    int flags = int(number());
    if (flags & 4) {
      // The mezzanine balustrade shares the glazing material. A ray
      // passing through its glass still has to reach the exterior.
      if (!scene.orbit || std::max({a.z, b.z, c.z}) < -9.42f)
        scene.windows.add(a, b, c, rgb, false);
    } else if (flags & 8)
      scene.floor.add(a, b, c, rgb, false);
    else {
      bool integrated = !scene.orbit && (flags & 1) &&
          std::any_of(scene.strips.begin(), scene.strips.end(),
                      [&](const Strip& s) { return s.contains((a + b + c) * (1.f / 3)); });
      scene.mesh.add(a, b, c, rgb, flags & 1, integrated, flags & 16);
      if (flags & 2) scene.shell.add(a, b, c, rgb, false);
    }
  }
  auto& mesh = scene.mesh;
  for (Geometry* g : {&mesh, &scene.shell, &scene.windows, &scene.floor}) {
    if (g->tris.empty()) return 2;
    g->build(0, int(g->tris.size()));
  }
  std::fprintf(stderr, "%zu triangles, %zu emitters (%.2f m²), %d paths/probe\n", mesh.tris.size(),
               mesh.lamps.size(), mesh.area, samples);
  int count = nx * ny * nz;
  std::vector<Probe> probes(count);
  std::vector<V> positions(count);
  int contacts = w * h * (scene.orbit ? 6 : 5) / 2;
  const int probeBytes = count * (scene.orbit ? 20 : 24);
  std::vector<uint8_t> bytes(probeBytes + contacts * 2);
  parallel(count, [&](int i) {
    int x = i % nx, y = i / nx % ny, z = i / (nx * ny);
    V p = {columns[x], levels[y], (10.f + front) * .5f + sz * (2.f * z / (nz - 1) - 1)};
    if (p.y < 0 && (std::abs(p.x) > 4.56f || p.z < -9.6f || p.z > 6.53f)) return;
    positions[i] = p = scene.relocate(p);
    Random rng{uint32_t(i) * 14385559u + 9648237u};
    auto& q = probes[i];
    q.integrate(scene, p, rng, samples);
    // Touching laminates can hide the first exit face. Only retrace enclosed
    // samples with no flux, and never cross the room shell.
    float flux = energy(q.sky + q.lamp + q.key) + q.floorReturn + q.window + q.floor;
    for (float v : q.sun) flux += v;
    if (q.blocked > .72f && flux < .0002f) {
      q = Probe{};
      q.integrate(scene, p, rng, samples, true);
    }
    // A thin post or a join between two pieces can enclose the inset
    // sample as well. Relocate to the nearest free point in this cell.
    // Test visibility before spending another full path set there.
    if (p.y >= 0 && q.sky.y + q.lamp.y < .000004f) {
      constexpr V axes[] = {{0,1,0},{1,0,0},{-1,0,0},{0,0,1},{0,0,-1},{0,-1,0}};
      for (float step : {.078f, .158f, .29f}) {
        for (V d : axes) {
          V inside = scene.relocate(p + d * step);
          if (inside.y < 0 || inside.y >= scene.height || scene.embedded(inside)) continue;
          V delta = inside - p;
          float distance = std::sqrt(dot(delta, delta));
          if (distance < .025f || distance > step + .065f) continue;
          Hit wall = scene.shell.cast(Ray(inside, unit(delta) * -1.f), distance);
          if (wall.triangle && wall.t < .036f) continue;
          Probe test;
          test.integrate(scene, inside, rng, 128);
          if (test.sky.y + test.lamp.y < .000016f) continue;
          q = Probe{};
          q.integrate(scene, inside, rng, samples);
          positions[i] = inside;
          return;
        }
      }
    }
  });
  for (int i = 0; i < count; ++i) {
    const Probe& p = probes[i];
    int x = i % nx, y = i / nx % ny, z = i / (nx * ny);
    Probe sum;
    sum.merge(p, 1);
    float total = 1;
    auto add = [&](int k) {
      const Probe& nb = probes[k];
      V delta = positions[k] - positions[i];
      float dist = std::sqrt(dot(delta, delta));
      if (!nb.blocked || !p.blocked || dist > 1.42f) return;
      if (dist > eps && mesh.cast(Ray(positions[i], unit(delta)), dist - eps, true).triangle)
        return;
      float w = .23f / (1 + sq((p.blocked - nb.blocked) * 9) + sq((p.window - nb.window) * 12));
      sum.merge(nb, w);
      total += w;
    };
    if (x > 0) add(i - 1);
    if (x + 1 < nx) add(i + 1);
    if (y > 0) add(i - nx);
    if (y + 1 < ny) add(i + nx);
    if (z > 0) add(i - nx * ny);
    if (z + 1 < nz) add(i + nx * ny);
    Probe avg;
    avg.merge(sum, 1 / total);
    if (scene.orbit) avg.practicals(scene, positions[i]);
    avg.store(&bytes[i * 4], count * 4, scene.orbit);
  }

  // Project the six shell faces into one contact atlas. Depth rejects
  // unrelated faces under the same texel (a chair in front of a wall).
  int rays = std::clamp(samples / 6, 24, 96);
  parallel(contacts, [&](int i) {
    int x = i % w, y = i / w;
    float u = (x + .5f) / w, v = (y + .5f) / h;
    V p, n;
    float depth = 0;
    if (y < h) {
      p = {left + u * span, .014f, front + v * roomDepth};
      n = {0, 1, 0};
      if (std::abs(p.x) < 3.78f && p.z > -8.98f && p.z < 5.98f) return;
      if (!scene.orbit && p.x > 3.865f) {
        Hit hit = scene.shell.cast(Ray({p.x, .35f, p.z}, {0, -1, 0}), .408f);
        if (hit.triangle && std::abs(hit.triangle->n.y) > .55f) {
          depth = .35f - hit.t;
          p.y = depth + .009f;
        }
      }
      if (scene.orbit && p.x < -4.38f) {
        Hit hit = scene.shell.cast(Ray({p.x, 1.44f, p.z}, {0, -1, 0}), 1.54f);
        if (hit.triangle && std::abs(hit.triangle->n.y) > .55f) {
          depth = 1.44f - hit.t;
          p.y = depth + .009f;
        }
      }
    } else {
      V start, direction;
      float end;
      if (y < h * 3 / 2) {
        start = {left + u * span, scene.height - scene.ceilingReach(), front + (v - 1.f) * 2.f * roomDepth};
        direction = {0, 1, 0};
        end = scene.ceilingReach();
      } else if (y >= h * 5 / 2) {
        start = {left + u * span, 3.45f, (v - 2.75f) * 40};
        direction = {0, 1, 0};
        end = 3.1f;
      } else {
        float horizontal = ((x % (w / 2)) + .5f) / float(w / 2) - .5f;
        float level = ((y % (h / 2)) + .5f) / float(h / 2) * scene.height;
        float s = x < w / 2 ? -1.f : 1.f;
        if (y < h * 2) {
          float x0 = scene.orbit && s < 0 ? -9.82f : 0;
          start = {x0, level, front + (horizontal + .5f) * roomDepth};
          direction = {s, 0, 0};
          end = s < 0 ? x0 - left : right;
        } else {
          start = {left + (horizontal + .5f) * span, level, 0};
          direction = {0, 0, s};
          end = s < 0 ? -front : 10.f;
        }
      }
      Hit hit = scene.shell.cast(Ray(start, direction), end + .16f);
      if (!hit.triangle || end - hit.t > 2.95f) return;
      n = hit.triangle->n;
      if (dot(n, direction) > 0) n = n * (-1.f);
      if (dot(n, direction) > -.55f) return;
      p = start + direction * hit.t + n * .009f;
      depth = end - hit.t;
    }
    Random rng{uint32_t(i) * 896771u + 532517u};
    float sum = 0, angle = rng.next() * 2 * pi;
    V tangent = unit(cross(n, std::abs(n.y) > .9f ? V{1, 0, 0} : V{0, 1, 0}));
    V bitangent = cross(n, tangent);
    for (int j = 0; j < rays; j++) {
      float a = angle + j * 2.39996323f, t = (j + .5f) / rays, r = std::sqrt(t);
      V dir = n * std::sqrt(1 - t) + (tangent * std::sin(a) + bitangent * std::cos(a)) * r;
      float d = mesh.cast(Ray(p, dir), .85f).t;
      sum += sq(1 - d / .85f);
    }
    uint8_t occ = uint8_t(saturate(sum / rays) * 95 + .5f);
    if (!occ) return;
    bytes[probeBytes + 2 * i] = uint8_t(occ * 255.f / 95 + .5f);
    bytes[probeBytes + 2 * i + 1] = uint8_t(saturate((depth + .16f) / 3.2f) * 255 + .5f);
  });
  // Radial depth and spread let the slats and mullions cast a soft penumbra.
  if (!scene.orbit) {
    int base = int(bytes.size());
    bytes.resize(base + 2 * w * 768);
    parallel(w * 768, [&](int i) {
      int row = i / w;
      bool gallery = row < 384;
      bool wide = row >= 512;
      const auto& frontStrip = scene.strips[scene.bays + int(wide)];
      float t = gallery ? scene.strips[0].centre.z + ((row + .5f) * scene.bays / 384 - .5f) * scene.pitch()
                        : frontStrip.centre.x + ((row + .5f - (wide ? 512 : 384)) / (wide ? 256 : 128) - .5f) * frontStrip.length;
      const auto& strip = gallery ? scene.strips[scene.nearestBay(t)] : frontStrip;
      float column = (i % w + .5f) / w;
      float a = (column - .375f) * 1.6f;
      float slope = a / std::max(.04f, 1 - std::abs(a));
      V dir = unit(gallery ? V{slope, -1, 0} : V{0, -1, -slope});
      V side = gallery ? V{1, 0, 0} : V{0, 0, 1};
      float centre = dot(strip.axis(), strip.centre);
      float mean = 0, moment = 0;
      constexpr int count = 16;
      for (int j = 0; j < count; ++j) {
        float along = (j + .5f) / count - .5f;
        float across = std::fmod((j + .5f) * .61803399f, 1.f) - .5f;
        float z = std::clamp(t - centre + along * (gallery ? .19f : .092f),
                             -.5f * strip.length, .5f * strip.length);
        V p = strip.centre + strip.axis() * z + side * (strip.width * across);
        p.y -= .004f;
        float distance = mesh.cast(Ray(p, dir), 3.6f).t;
        mean += distance;
        moment += distance * distance;
      }
      mean /= count;
      float deviation = std::sqrt(std::max(0.f, moment / count - mean * mean));
      bytes[base + 2 * i] = uint8_t(saturate(mean / 3.6f) * 255 + .5f);
      bytes[base + 2 * i + 1] = uint8_t(saturate((deviation - .009f) / 1.2f) * 127 + .5f) * 2;
    });
  }
  return std::fwrite(bytes.data(), 1, bytes.size(), stdout) == bytes.size() ? 0 : 3;
}
