// Bent room components are sampled in ship space. Integrate the incident
// hemisphere against the first-bounce diffuse albedo of their real neighbours.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
constexpr float eps = .00014f;
constexpr float farPlane = 512.f;
#include "../_shared/trace.h"

struct Sample {
  V p, n;
  float bounce;
};

int main(int argc, char** argv) {
  if (argc != 2) return 1;
  const int steps = std::max(16, std::atoi(argv[1]));
  int header[2];
  if (std::fread(header, sizeof(int), 2, stdin) != 2) return 2;
  const int size = header[0], faces = header[1];
  if (size < 1 || faces < 1 || std::max(size, faces) > 2'000'000) return 3;
  std::vector<Sample> points(size);
  if (std::fread(points.data(), sizeof(Sample), size, stdin) != size_t(size)) return 4;
  std::vector<float> widths(size, 0);
  Geometry scene;
  scene.tris.reserve(faces);
  for (int i = 0; i < faces; ++i) {
    int index[3];
    if (std::fread(index, sizeof(int), 3, stdin) != 3) return 5;
    for (int j : index)
      if (j < 0 || j >= size) return 6;
    for (int j = 0; j < 3; ++j) {
      auto a = index[j], b = index[(j+1)%3];
      auto v = points[a].p - points[b].p;
      widths[a] = std::max(widths[a], dot(v,v));
      widths[b] = std::max(widths[b], dot(v,v));
    }
    const auto& a = points[index[0]];
    scene.add(a.p, points[index[1]].p, points[index[2]].p, one * a.bounce, false);
  }
  if (scene.tris.empty()) return 7;
  scene.build(0, int(scene.tris.size()));

  std::vector<uint8_t> transfer(size, 255);
  std::vector<V> sample;
  for (int i = 0; i < steps; ++i) {
    float u = (i + .5f) / steps;
    float theta = i * 2.39996323f;
    sample.push_back({std::cos(theta)*std::sqrt(u), std::sin(theta)*std::sqrt(u), std::sqrt(1-u)});
  }
  parallel(size/32 + 1, [&](int block) {
    for (int i = block*32; i < std::min((block+1)*32, size); ++i) {
      const V n = unit(points[i].n);
      const V t = unit(cross(n, std::abs(n.y) < .93f ? V{0,1,0} : V{1,0,0}));
      const V b = cross(t,n);
      const V origin = points[i].p + n*.0009f;
      float obscured = 0;
      for (const auto& d : sample) {
        auto hit = scene.cast({origin, t*d.x + b*d.y + n*d.z}, .78f);
        if (!hit.triangle) continue;
        float distance = hit.t;
        float radius = .178f;
        float influence = std::max(0.f, radius/(radius+distance) - radius/(radius+.78f));
        obscured += influence * (1 - .69f*hit.triangle->pigment.x);
      }
      // Do not stretch tiny contact shadows along an entire uncut stile.
      float fade = 1.f / (1.f + widths[i]*1.83f);
      float shade = 1.f - saturate(obscured/steps * 1.46f) * (.23f + .72f*fade);
      transfer[i] = uint8_t(std::round(255*shade));
    }
  });
  return std::fwrite(transfer.data(), 1, size, stdout) == size_t(size) ? 0 : 8;
}
