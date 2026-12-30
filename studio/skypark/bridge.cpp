// Irradiance transfer for the bridge shell and operator equipment, in metres.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
constexpr float eps = .00009f;
constexpr float farPlane = 48.f;
#include "../_shared/trace.h"

struct Chart {
  float x, y, width, height;
  V start, u, v, normal;
};
struct Source {
  V center, u, v, normal;
  float display;
};
struct Return {
  float occlusion, sky, fixture, display;
  Return operator+(Return s) const {
    return {occlusion + s.occlusion, sky + s.sky, fixture + s.fixture, display + s.display};
  }
  Return operator*(float s) const { return {occlusion * s, sky * s, fixture * s, display * s}; }
};

V basis(V n) { return unit(cross(n, std::abs(n.y) < .8f ? V{0, 1, 0} : V{1, 0, 0})); }
float power(V v) { return .73f + .27f * v.y; }
V lift(V n, V u, V sample) { return u * sample.x + cross(n, u) * sample.y + n * sample.z; }

struct Room {
  Geometry scene;
  std::vector<V> dirs;
  std::vector<Source> lights;

  // An inaccessible texel under a bezel should not dim a strip of exposed paint.
  bool seen(V p) const {
    if (std::abs(std::abs(p.x) - 2.70f) < .61f && p.z > -3.61f && p.z < -2.22f && p.y < 0)
      return true;
    for (float x : {0.f, -.145f, .145f}) {
      V d = V{x, 0, .43f} - p;
      if (!scene.cast({p, d}, 1, true).triangle) return true;
    }
    return false;
  }

  // The inboard diffusers have a directional lobe aimed at the watch stations.
  // Integrate their length so the seat, keyboard and slide shadows stay attached.
  float watch(V p, V n) const {
    float side = p.x < 0 ? -1.f : 1.f;
    V lamp{1.55f * side, 1.71f, -1.84f};
    V direction = unit(lamp - V{2.65f * side, -.71f, -3.46f});
    V to = lamp - p;
    float d2 = dot(to, to);
    if (d2 < .05f || d2 > 32) return 0;
    V l = to * (1 / std::sqrt(d2));
    float beam = saturate((dot(l, direction) - .81f) / .17f);
    float face = dot(l, n);
    if (beam <= 0 || face <= 0) return 0;
    float visible = 0;
    for (int i = 0; i < 8; i++) {
      V ray = to + V{i % 2 ? .049f : -.049f, 0, .094f * (i - 3.5f)};
      if (!scene.cast({p, ray}, 1, true).triangle) visible += .125f;
    }
    return .82f * face * beam * beam * (3 - 2 * beam) * visible / (1.60f + d2);
  }

  float exchange(const Source& light, V p, V n) const {
    V c = light.center - p;
    float from = -dot(light.normal, c);
    float toward = dot(n, c);
    if (from <= 0 || toward + .5f * (std::abs(dot(n, light.u)) + std::abs(dot(n, light.v))) <= 0)
      return 0;
    float span = std::sqrt(dot(light.u, light.u));
    float width = std::sqrt(dot(light.v, light.v));
    float r = std::sqrt(dot(c, c));
    int count = std::clamp(int(span / std::max(.01f, r - .42f * span) * 2) + 1, 1, 16);
    float sum = 0;
    for (int i = 0; i < count; ++i) {
      V d = c + light.u * ((i + .5f) / count - .5f);
      float facing = dot(n, d);
      if (facing <= 0) continue;
      float d2 = dot(d, d);
      float area = span * width / count;
      float transfer = facing * from * area / (d2 * (3.14159265f * d2 + area));
      if (transfer < .000023f) continue;
      if (!scene.cast({p, d}, 1 - .0003f / std::sqrt(d2), true).triangle) sum += transfer;
    }
    return sum;
  }

  Return trace(V p, V n) const {
    Return v{};
    V u = basis(n);
    int i = 0;
    for (auto sample : dirs) {
      V d = lift(n, u, sample);
      auto hit = scene.cast({p, d});
      v.occlusion += hit.t / (hit.t + .079f);
      if (!hit.triangle)
        v.sky += power(d);
      else {
        const Tri& obstacle = *hit.triangle;
        V normal = obstacle.n;
        if (dot(normal, d) > 0) normal = normal * -1;
        V q = p + d * hit.t + normal * (2 * eps);
        V reflected = lift(normal, basis(normal), dirs[(i * 37 + 11) % dirs.size()]);
        if (!scene.cast({q, reflected}, farPlane, true).triangle)
          v.sky += energy(obstacle.pigment) * power(reflected);
      }
      ++i;
    }
    v = v * (1.f / dirs.size());
    v.fixture = watch(p, n);
    for (const auto& light : lights) {
      float k = exchange(light, p, n);
      if (light.display)
        v.display += k;
      else
        v.fixture += k;
    }
    return v;
  }
};

int main(int argc, char** argv) {
  if (argc != 2) return 1;
  int dims[5];
  if (std::fread(dims, sizeof(int), 5, stdin) != 5) return 2;
  const int width = dims[0], height = dims[1], faces = dims[2], count = dims[3], lamps = dims[4];
  if (*std::min_element(dims, dims + 5) < 1 || width > 4096 || height > 4096 || faces > 500000 ||
      count > 50000 || lamps > 1024)
    return 3;
  Room room;
  std::vector<Chart> charts(count);
  room.lights.resize(lamps);
  if (std::fread(charts.data(), sizeof(Chart), count, stdin) != size_t(count) ||
      std::fread(room.lights.data(), sizeof(Source), lamps, stdin) != size_t(lamps))
    return 4;
  room.scene.tris.reserve(faces);
  for (int i = 0; i < faces; ++i) {
    V f[4];
    if (std::fread(f, sizeof(V), 4, stdin) != 4) return 5;
    room.scene.add(f[0], f[1], f[2], f[3], false);
  }
  if (room.scene.tris.empty()) return 6;
  room.scene.build(0, static_cast<int>(room.scene.tris.size()));
  int samples = std::max(8, std::atoi(argv[1]));
  for (int i = 0; i < samples; ++i) {
    float t = (i + .5f) / samples, a = 2.39996323f * i;
    float r = std::sqrt(t);
    room.dirs.push_back({r * std::cos(a), r * std::sin(a), std::sqrt(1 - t)});
  }

  const int size = width * height;
  std::vector<uint8_t> out(size * 4);
  std::vector<int> owner(size, -1);
  for (int k = 0; k < count; ++k) {
    Chart c = charts[k];
    if (c.x < 0 || c.y < 0 || c.width < 1 || c.height < 1 || c.x + c.width > width ||
        c.y + c.height > height)
      return 7;
    for (int y = 0; y < c.height; y++)
      for (int x = 0; x < c.width; x++) owner[(int(c.y) + y) * width + int(c.x) + x] = k;
  }
  std::vector<Return> samplesAt(size);
  const int blocks = (size + 31) / 32;
  auto sample = [&](int b) {
    for (int j = b * 32; j < std::min(b * 32 + 32, size); ++j) {
      if (owner[j] < 0) continue;
      Chart c = charts[owner[j]];
      float u = (j % width - c.x + .08f) / (c.width - .84f),
            v = (j / width - c.y + .08f) / (c.height - .84f);
      V p = c.start + c.u * u + c.v * v + c.normal * (2 * eps);
      // The pedestal hides part of the deck from the nominal eye. Looking
      // around it must not reveal a bilinear boundary with an untraced texel.
      const bool deck = c.normal.y > .99f && p.y < -1.60f;
      if (c.width == 1 || deck || room.seen(p)) samplesAt[j] = room.trace(p, c.normal);
    }
  };
  if (std::getenv("BRIDGE_SERIAL")) {
    for (int b = 0; b < blocks; ++b) sample(b);
  } else {
    parallel(blocks, sample);
  }
  for (int j = 0; j < size; ++j) {
    if (owner[j] < 0) continue;
    auto v = samplesAt[j];
    Return sum{};
    float weight = 0;
    for (int y = -1; y <= 1; ++y)
      for (int x = -1; x <= 1; ++x) {
        int index = j + y * width + x;
        if (index < 0 || index >= size || owner[index] != owner[j]) continue;
        auto s = samplesAt[index];
        if (s.occlusion <= 0) continue;
        float k = (x || y) ? (x && y ? .5f : 1.f) : 4.f;
        sum = sum + s * k;
        weight += k;
      }
    if (!weight) continue;
    sum = sum * (1 / weight);
    float ao = v.occlusion > 0 ? v.occlusion * .8f + sum.occlusion * .2f : sum.occlusion;
    out[j] = std::round(31 * saturate(ao));
    out[j + size] = std::round(31 * std::sqrt(saturate(sum.sky * 1.8f)));
    out[j + size * 2] = std::round(63 * std::sqrt(saturate(sum.fixture * 3.f)));
    out[j + size * 3] = std::round(15 * std::sqrt(saturate(sum.display * 2.f)));
  }
  return std::fwrite(out.data(), 1, out.size(), stdout) == out.size() ? 0 : 8;
}
