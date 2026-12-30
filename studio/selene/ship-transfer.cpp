// Local irradiance transfer in orbital habitat coordinates, in metres.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>

constexpr float eps = .004f;
constexpr float farPlane = 60000.f;
#include "../_shared/trace.h"

struct Probe {
  V point, normal;
  float span;
};

int main(int argc, char** argv) {
  if (argc != 5) return 1;
  const int samples = std::max(8, std::atoi(argv[3]));
  const float range = std::atof(argv[4]);
  FILE* src = std::fopen(argv[1], "rb");
  if (!src || range <= 0) return 2;
  int sizes[2];
  if (std::fread(sizes, sizeof(int), 2, src) != 2 ||
      sizes[0] <= 0 || sizes[1] <= 0 || sizes[0] > 6000000 || sizes[1] > 6000000) return 3;
  Geometry mesh;
  mesh.tris.reserve(sizes[0]);
  for (int i = 0; i < sizes[0]; ++i) {
    V p[4];
    if (std::fread(p, sizeof(V), 4, src) != 4) return 4;
    mesh.add(p[0], p[1], p[2], p[3], false);
  }
  std::vector<Probe> probes(sizes[1]);
  if (std::fread(probes.data(), sizeof(Probe), probes.size(), src) != probes.size()) return 5;
  std::fclose(src);
  mesh.build(0, static_cast<int>(mesh.tris.size()));
  std::vector<V> directions;
  for (int i = 0; i < 2 * samples; ++i) {
    float h = (i + .5f) / samples - 1.f, r = std::sqrt(1 - h * h);
    directions.push_back({r * std::cos(2.39996323f * i), h, r * std::sin(2.39996323f * i)});
  }
  std::vector<uint16_t> values(probes.size());
  const auto blocked = [range](const Hit& hit) {
    return hit.triangle ? saturate(1 - 1.25f * hit.t / (range + hit.t)) : 0.f;
  };
  // Cosine-weighted secondary directions from a uniformly sampled sphere.
  // Follow two returns, retaining colour while leaving sky and sun to WebGPU.
  const auto indirect = [&](const Hit& hit, V origin, V ray, int sequence) {
    V returned{}, energy = one;
    Hit surface = hit;
    for (int i = 0; i < 2; ++i) {
      const Tri& face = *surface.triangle;
      energy = energy * face.pigment;
      const V n = dot(ray, face.n) > 0 ? face.n * -1 : face.n;
      origin = origin + ray * surface.t + n * (3 * eps);
      sequence = (sequence * 47 + 19) % (2 * samples);
      ray = unit(n + directions[sequence]);
      surface = mesh.cast({origin, ray}, 4 * range);
      const float occlusion = blocked(surface);
      returned += energy * (1 - occlusion);
      if (occlusion <= 0) break;
      energy = energy * occlusion;
    }
    return returned;
  };
  // Some two-sided sheets have inward winding. Integrate both hemispheres,
  // then use the one that actually opens to the sky.
  parallel(static_cast<int>((probes.size() + 127) / 128), [&](int block) {
    for (int i = block * 128; i < std::min(sizes[1], block * 128 + 128); ++i) {
      const Probe& p = probes[i];
      float dark[2] = {}, weight[2] = {};
      V colour[2]{};
      for (int j = 0; j < 2 * samples; ++j) {
        const V ray = directions[j];
        const float c = dot(p.normal, ray);
        if (std::abs(c) < .045f) continue;
        int side = c > 0;
        V origin = p.point + p.normal * (side ? 3 * eps : -3 * eps);
        const Hit hit = mesh.cast({origin, ray}, 4 * range);
        const float influence = std::abs(c) * blocked(hit);
        weight[side] += std::abs(c);
        if (influence <= 0) continue;
        dark[side] += influence;
        colour[side] += indirect(hit, origin, ray, j) * influence;
      }
      int side = dark[0] * weight[1] < dark[1] * weight[0] ? 0 : 1;
      // Do not spread a thin joint over hundreds of metres of uninterrupted plate.
      const float fade = .36f + .64f / std::sqrt(1 + sq(p.span / (1.4f * range)));
      const float scale = weight[side] ? fade / weight[side] : 0;
      const V fill = colour[side] * scale;
      auto quantise = [](float x) { return int(std::round(saturate(x) * 15)); };
      values[i] = quantise(1 - dark[side] * scale) |
                  (quantise(std::sqrt(fill.x)) << 4) |
                  (quantise(std::sqrt(fill.y)) << 8) |
                  (quantise(std::sqrt(fill.z)) << 12);
    }
  });
  FILE* dst = std::fopen(argv[2], "wb");
  if (!dst) return 6;
  const auto written = std::fwrite(values.data(), sizeof(uint16_t), values.size(), dst);
  return std::fclose(dst) || written != values.size() ? 7 : 0;
}
