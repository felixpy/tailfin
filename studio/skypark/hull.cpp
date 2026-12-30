// Offline irradiance loss at hull vertices. Units are metres throughout.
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
    V p[3];
    if (std::fread(p, sizeof(V), 3, src) != 3) return 4;
    mesh.add(p[0], p[1], p[2], one, false);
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
  std::vector<uint8_t> values(probes.size());
  // Some two-sided sheets have inward winding. Integrate both hemispheres,
  // then use the one that actually opens to the sky.
  parallel(static_cast<int>((probes.size() + 127) / 128), [&](int block) {
    for (int i = block * 128; i < std::min(sizes[1], block * 128 + 128); ++i) {
      const Probe& p = probes[i];
      float visibility[2] = {}, weight[2] = {};
      for (auto ray : directions) {
        const float c = dot(p.normal, ray);
        if (std::abs(c) < .045f) continue;
        int side = c > 0;
        V origin = p.point + p.normal * (side ? 3 * eps : -3 * eps);
        const float d = mesh.cast({origin, ray}, 4 * range).t / range;
        const float strength = std::abs(c) * (1 + 0.27f * ray.y);
        visibility[side] += strength * d * (5.f / 4.f) / (1.f + d);
        weight[side] += strength;
      }
      float open = weight[0] && weight[1] ?
          std::max(visibility[0] / weight[0], visibility[1] / weight[1]) : 1;
      values[i] = static_cast<uint8_t>(std::round(saturate(open) * 15));
    }
  });
  FILE* dst = std::fopen(argv[2], "wb");
  if (!dst) return 6;
  const auto written = std::fwrite(values.data(), 1, values.size(), dst);
  return std::fclose(dst) || written != values.size() ? 7 : 0;
}
