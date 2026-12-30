// c++ -O3 -std=c++17 -pthread studio/selene/ship-gallery.cpp -o /tmp/selene-gallery
// /tmp/selene-gallery | magick ppm:- -quality 89 src/plugins/builtin/selene/ship-gallery.webp
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>

constexpr float eps = .0006f, farPlane = 100, pi = 3.14159265f;
#include "../_shared/trace.h"

namespace {
constexpr V ceramic{.74f, .72f, .67f}, titanium{.29f, .34f, .38f}, steel{.11f, .14f, .16f},
    rubber{.02f, .024f, .025f}, elm{.54f, .31f, .17f}, bronze{.40f, .23f, .08f},
    jade{.026f, .16f, .13f}, marine{.03f, .09f, .16f};
constexpr V linen{4.2f, 3.6f, 2.8f}, frost{2.7f, 3.3f, 3.8f}, light{3.8f, 3.8f, 3.7f};
constexpr float halfWidth = 14.4f, halfHeight = 7.6f, depth = 14.4f;
struct Source {
  V p, intensity;
};
struct Hall : Geometry {
  std::vector<Source> sources;
  void panel(V p, V u, V v, V c) {
    bool lit = top(c) > 1;
    add(p - u - v, p + u - v, p + u + v, c, lit, true);
    add(p - u - v, p + u + v, p - u + v, c, lit, true);
  }
  void box(V p, V size, V c) {
    const V u{.5f * size.x, 0, 0}, v{0, .5f * size.y, 0}, w{0, 0, .5f * size.z};
    for (float d : {-1.f, 1.f}) {
      panel(p + u * d, v, w, c);
      panel(p + v * d, w, u, c);
      panel(p + w * d, u, v, c);
    }
  }
  void bar(V p, V q, float r, V c, int n = 8) {
    const V axis = unit(q - p);
    const V a = unit(cross(axis, std::abs(axis.y) < .9f ? V{0, 1, 0} : V{1, 0, 0}));
    const V b = unit(cross(a, axis));
    auto ring = [&](int i) {
      float t = 2 * pi * i / n;
      return (a * std::cos(t) + b * std::sin(t)) * r;
    };
    for (int i = 0; i < n; ++i) {
      V u = ring(i), v = ring(i + 1);
      add(p + u, p + v, q + v, c, false);
      add(p + u, q + v, q + u, c, false);
      add(p, p + v, p + u, c, false);
      add(q, q + u, q + v, c, false);
    }
  }
  void shell(int id) {
    panel({0, 0, depth}, {halfWidth, 0, 0}, {0, halfHeight, 0}, ceramic * .63f);
    panel({0, -halfHeight, 7.2f}, {halfWidth, 0, 0}, {0, 0, 7.2f}, steel);
    panel({0, halfHeight, 7.2f}, {halfWidth, 0, 0}, {0, 0, 7.2f}, titanium);
    for (float side : {-1.f, 1.f}) {
      panel({side * halfWidth, 0, 7.2f}, {0, halfHeight, 0}, {0, 0, 7.2f}, ceramic * .51f);
      for (float z = 1.8f; z < 14; z += 3.6f)
        box({side * 14.28f, 0, z}, {.29f, 15.2f, .53f}, steel);
    }
    const V finish = id % 3 == 1 ? titanium : id % 3 == 2 ? elm : ceramic;
    for (int j = -2; j <= 2; j++) {
      float x = j * 6.f;
      box({x, 0, 14.12f}, {.45f, 15.2f, .56f}, finish);
      box({x, 7.25f, 7.2f}, {.46f, .7f, 14.4f}, finish);
      bar({x, 5.6f, 13.98f}, {x, 7.14f, 11.1f}, .18f, steel);
      if ((id + j) % 2 == 0) {
        panel({x, 6.886f, 7.27f}, {.13f, 0, 0}, {0, 0, 4.14f}, light);
        sources.push_back({{x, 6.6f, 7.2f}, one * 59});
      }
    }
    for (float y = -1; y <= 5; y += 3.f) box({0, y, 14.28f}, {28.8f, .105f, .27f}, steel);
    for (float sign : {-1.f, 1.f})
      sources.push_back({{sign * 6, -3.3f, 6.8f}, V{1, .95f, .91f} * 38});
  }
  void balcony(float mid, float width, float y, float z) {
    box({mid, y - .18f, z + 2.4f}, {width, .37f, 4.8f}, titanium);
    box({mid, y - .09f, z - .06f}, {width, .17f, .16f}, bronze);
    const V a{mid - width * .5f, y, z}, b{mid + width * .5f, y, z};
    for (float h : {.5f, 1.1f}) bar(a + V{0, h, 0}, b + V{0, h, 0}, .055f, steel, 6);
    for (float x = a.x; x <= b.x; x += 1.5f) box({x, y + .55f, z}, {.09f, 1.14f, .1f}, titanium);
  }
  void stair(float x, float y, float z, float dir) {
    // One inhabited deck per flight. Box treads sit on inclined stringers.
    for (int k = 0; k < 20; k++)
      box({x + k * dir * .32f, y + .19f * k, z}, {.34f, .18f, 2.1f}, elm);
    for (float d : {-.91f, .91f}) {
      const V a{x, y - .19f, z + d}, b = a + V{6.1f * dir, 3.63f, 0};
      for (float h : {0.f, 1.24f}) bar(a + V{0, h, 0}, b + V{0, h, 0}, h ? .07f : .15f, steel, 6);
      for (int k = 0; k <= 5; k++) {
        V c = a + (b - a) * (.2f * k);
        bar(c, c + V{0, 1.26f, 0}, .05f, titanium, 5);
      }
    }
  }
  void lift(float x, float y) {
    box({x, y + 1.55f, 13.41f}, {3.14f, 3.16f, .45f}, steel);
    for (float s : {-1.f, 1.f})
      box({x + .61f * s, y + 1.42f, 13.174f}, {1.16f, 2.84f, .03f}, titanium);
    panel({x, y + 3, 13.17f}, {.78f, 0, 0}, {0, .052f, 0}, linen);
  }
  void skylight(float x, float y, float z, float w) {
    box({x, y, z}, {w, .20f, .4f}, steel);
    panel({x, y, z - .211f}, {w * .47f, 0, 0}, {0, .071f, 0}, linen);
    for (float d : {-.35f, .35f})
      box({x + d * w, (7.6f + y) / 2, z}, {.052f, 7.6f - y, .052f}, titanium);
  }
  void promenade(int id) {
    const float hand = id % 2 ? 1.f : -1.f;
    const V fabric = id == 1 ? marine : id == 2 ? jade : elm * .42f;
    // A galleried library with open stairs and a lower reading room.
    const int decks = id == 2 ? 1 : id == 3 ? 3 : 2;
    for (int k = 0; k < decks; k++) {
      const float d = hand * (k % 2 ? -1 : 1), y = -3.8f + 3.8f * k;
      balcony(d * 8.78f, 11.14f, y, 9.5f);
      stair(-3.12f * d, y - 3.65f, 10.73f, d);
      lift(d * 5, y);
      for (int i = 0; i < 7; i++) {
        float x = d * (7.36f + i * .96f);
        box({x, y + 1.56f, 13.65f}, {.91f, 3.12f, 1.1f}, elm * .41f);
        for (int j = 0; j < 7; j++) {
          box({x, y + j * .42f + .24f, 13.03f}, {.89f, .075f, .26f}, elm);
          for (int g = 0; g < 4; g++) {
            V tone = (g + j + i) % 3 == 0 ? marine : (g + i) % 3 == 1 ? bronze : ceramic * .83f;
            box({x - .31f + g * .21f, y + j * .42f + .42f, 13.068f}, {.19f, .29f, .16f}, tone);
          }
        }
      }
      panel({d * 10.2f, y + 3.29f, 13.1f}, {3.34f, 0, 0}, {0, .06f, 0}, linen);
      sources.push_back({{d * 10, y + 3.2f, 12.36f}, V{1, .88f, .66f} * 16});
    }
    lift(-6 * hand, -7.6f);
    lift(5 * hand, -7.6f);
    skylight(-4 * hand, 4.94f, 10, 7);
    for (float n = -2; n <= 2; n++) {
      float x = n * 3.76f;
      bar({x, -7.64f, 7.73f}, {x, -6.86f, 7.73f}, .13f, steel);
      bar({x, -6.86f, 7.73f}, {x, -6.76f, 7.73f}, .86f, ceramic, 12);
      for (float d : {-1.f, 1.f}) {
        box({x + 1.17f * d, -7.3f, 7.73f}, {.63f, .59f, .84f}, fabric);
        box({x + 1.48f * d, -6.98f, 7.73f}, {.24f, 1.04f, .84f}, fabric);
      }
    }
    for (int k = -2; k <= 2; k++) {
      float x = (k + .41f) * 3.38f, y = 2.1f + std::cos(1.42f * k + id) * 1.83f;
      bar({x, y, 8.26f}, {x, 7.55f, 8.26f}, .046f, steel, 5);
      bar({x, y - .07f, 8.26f}, {x, y + .14f, 8.26f}, .92f, bronze, 12);
      box({x, y - .185f, 8.26f}, {1.24f, .33f, 1.17f}, linen);
    }
  }
  void transit(int id) {
    // Double-height concourses and glazed transfer bridges alternate.
    const float y = (id % 2) ? 0 : -3.8f;
    balcony(0, 28.8f, y, 9.55f);
    for (int k = -2; k <= 2; k++) {
      const float x = k * 5.45f;
      const float a = y + (id == 7 ? 1.8f : 3.6f);
      box({x, a, 13.76f}, {5.06f, a * 2 - 2 * y, .42f}, id == 4 ? marine : steel);
      for (float d : {-1.f, 1.f}) {
        box({x + d * 1.1f, a, 13.5f}, {1.99f, a * 2 - 2 * y - .55f, .16f},
            id == 6 ? jade : titanium);
        panel({x + d * 1.1f, a + 1.16f, 13.41f}, {.79f, 0, 0}, {0, .058f, 0}, frost);
      }
      lift(x, -7.6f);
    }
    for (float s : {-1.f, 1.f}) {
      float x = s * (id % 2 ? 7.84f : 4.28f);
      box({x, 0, 8.88f}, {.67f, 15.2f, .67f}, ceramic);
      box({x, -4, 8.88f}, {.89f, 7.25f, .89f}, elm);
      bar({x, y + 3.7f, 8.88f}, {.41f * x, y + .2f, 9.53f}, .105f, titanium);
      sources.push_back({{x * .7f, y + 3.2f, 11.3f}, one * 22});
    }
    if (id == 5 || id == 6) {
      stair(3.1f, -7.44f, 9.29f, -1);
      if (id == 5) {
        balcony(-8.49f, 11.2f, -3.8f, 8.35f);
        stair(-3.1f, -3.65f, 8.05f, 1);
      }
      for (int k = -2; k <= 2; k++) {
        float x = k * 5.f;
        skylight(x, 4.6f - std::cos(.73f * x) * 1.82f, 7.2f, 3.92f);
      }
    } else {
      const float offset = (id % 2 ? 1.f : -1.f) * 2.81f;
      box({offset, 3.2f, 7.8f}, {8.34f, 2.64f, .38f}, rubber);
      for (float s : {-1.f, 1.f})
        box({offset + s * 2.7f, 5.42f, 7.8f}, {.12f, 4.4f, .12f}, titanium);
      for (int i = 0; i < 5; i++)
        for (int j = 0; j < 7; j++) {
          float w = .43f + .21f * std::cos(j * 3.08f + i * 1.34f);
          panel({offset - 3.15f + 1.03f * j, 4 - i * .4f, 7.59f}, {w * .5f, 0, 0}, {0, .048f, 0},
                j == 1 ? linen : frost);
        }
    }
    for (int i = -5; i <= 5; i++) {
      if (i == 0 || i == 1) continue;
      float x = i * 1.08f;
      box({x, -7.36f, 6.1f}, {.21f, .51f, .52f}, steel);
      box({x, -7.04f, 6.1f}, {.98f, .17f, .81f}, jade);
      box({x, -6.69f, 6.45f}, {.98f, .77f, .19f}, jade);
    }
    skylight(2, 6.51f, 11.2f, 17);
  }
  void garden(int id) {
    // Ribbed ceiling over two irrigated beds and a rear service gallery.
    balcony(0, 28.76f, -3.8f, 9.47f);
    lift(0, -3.8f);
    for (int j = 0; j < 18; j++) {
      const float x = (j - 8.5f) * 1.56f;
      box({x, 6.65f, 8.65f}, {.16f, 1.88f, 10.85f}, elm);
      if (j % 3 == 0) box({x, 5.68f, 8.65f}, {.17f, .2f, 8.92f}, linen);
    }
    const V leaf{.12f, .275f, .066f};
    for (float y : {-7.6f, -3.8f})
      for (float d : {-1.f, 1.f}) {
        if (id == 10 && y < -6) continue;
        if (id == 11 && d * y > 0) continue;
        float z = y < -6 ? 7.1f : 11.59f;
        box({d * 7.54f, y + .48f, z}, {11.34f, .97f, 1.88f}, id % 2 ? elm : titanium);
        for (int k = 0; k < 6; k++) {
          const float angle = k * 1.28f + id * 2.7f + d * .67f;
          const float x = d * (2.72f + 1.65f * k);
          const float h = (id == 9 ? 5.8f : 3.67f) + 1.55f * std::cos(angle);
          V b{x, y + .95f, z}, t{x + .38f * std::cos(k * 2.4f), y + h, z};
          bar(b, t, .10f, elm * .43f, 6);
          for (int i = 0; i < 23; i++) {
            float a = i * 2.39996f + angle;
            V lobe{std::cos(a), 0, std::sin(a)};
            V across = cross(lobe, {0, 1, 0});
            V root = t - V{0, .061f * i, 0};
            V crest = root + lobe * (.43f + .19f * std::sin(i * 5.f)) + V{0, .87f, .0f};
            V end = root + lobe * 1.15f + V{0, .32f + .5f * std::sin(k + i * .25f), 0};
            for (float s : {-1.f, 1.f}) {
              V edge = crest + across * (s * .33f) - V{0, .2f, 0};
              add(root, edge, crest, leaf * (.9f + s * .16f), false);
              add(edge, end, crest, leaf * (1 + s * .35f), false);
            }
          }
        }
      }
    for (float d : {-1.f, 1.f}) {
      box({d * 8.3f, .65f, 13.94f}, {9.92f, 8.63f, .44f}, jade * .29f);
      if (id % 2 == 0) {
        for (int j = 0; j < 6; j++)
          panel({d * (4.2f + j * 1.46f), 1.3f, 13.704f}, {.12f, 0, 0}, {0, 3.2f, 0}, frost);
      } else {
        for (int j = 0; j < 3; j++)
          box({d * 8.3f, .44f + 1.94f * j, 13.45f}, {9.4f, .3f, .5f}, elm);
      }
      if (id == 11) lift(-d * 8.8f, -3.8f);
      sources.push_back({{d * 6.7f, 3.2f, 10.55f}, V{.86f, 1, .86f} * 41});
    }
  }
  void service(int id) {
    const float sign = id % 2 ? 1.f : -1.f, x = sign * 3.49f;
    for (int i = 0; i < 6; i++) {
      float y = 1.34f + i * .52f;
      bar({-14.4f, y, 13.1f}, {14.4f, y, 13.1f}, .23f, i % 3 ? steel : bronze);
    }
    for (float d : {-1.f, 1.f}) {
      for (int k = 0; k < 3; k++) {
        const V a{d * (7.72f + k * 2.34f), -7.6f, 10.87f};
        bar(a, a + V{0, 10.3f, 0}, .88f, k == 0 ? elm : titanium, 18);
        for (float y : {.43f, 3.82f, 9.1f, 10.31f})
          bar(a + V{0, y - .21f, 0}, a + V{0, y, 0}, .96f, steel, 16);
        bar(a + V{0, 10.3f, 0}, a + V{0, 15.2f, 0}, .22f, bronze);
      }
      sources.push_back({{d * 7, 2.4f, 7.23f}, frost * 8});
      box({d * 5.62f, 0, 7.68f}, {.36f, 15.2f, .62f}, ceramic);
    }
    if (id == 13 || id == 14) {
      for (int j = -2; j <= 2; j++) {
        const float u = j * 2.4f;
        const float end = j % 2 == 0 ? -2 : 1;
        box({u, end * .5f - 1.42f, 11.53f}, {1.9f, 10.54f + end, 2.2f},
            j % 2 == 0 ? titanium : ceramic);
        for (float h = -5.3f; h < end + 3.6f; h += 1.64f) {
          box({u, h, 10.32f}, {1.83f, 1.08f, .22f}, steel);
          panel({u - .54f, h + .34f, 10.19f}, {.22f, 0, 0}, {0, .065f, 0},
                id == 14 ? frost : linen);
        }
      }
      balcony(0, 28.78f, id == 13 ? -3.8f : 0, 7.37f);
      skylight(sign * 2.6f, 5.23f, 9.01f, 10);
      if (id == 13) stair(-4, -7.42f, 6.86f, 1);
      return;
    }
    const float y = id < 14 ? -2.f : -1.31f;
    const V a{x * .45f, y, 12.7f}, b = a - V{0, 0, 1.7f};
    bar(a, b, 3.49f, titanium, 24);
    bar(b, b - V{0, 0, .41f}, 3.07f, steel, 24);
    bar(b, b - V{0, 0, .55f}, 2.45f, ceramic, 24);
    for (int k = 0; k < 12; k++) {
      V r{2.73f * std::cos(k * pi / 6), 2.73f * std::sin(k * pi / 6), -.52f};
      box(b + r, {.24f, .24f, .28f}, k % 4 ? bronze : linen);
    }
    box(b - V{0, 0, .76f}, {.14f, 4.97f, .63f}, steel);
    balcony(0, 28.8f, y - 2.49f, 8.3f);
    skylight(0, 5.51f, 7.97f, 11);
    if (id == 15) stair(-4, -7.42f, 8.49f, 1);
  }
  explicit Hall(int id) {
    shell(id);
    switch (id / 4) {
      case 0:
        promenade(id);
        break;
      case 1:
        transit(id);
        break;
      case 2:
        garden(id);
        break;
      default:
        service(id);
    }
    build(0, static_cast<int>(tris.size()));
  }

  V sample(V ray, int seed) const {
    constexpr V origin{0, 0, -36};
    Hit hit = cast({origin, ray});
    if (!hit.triangle) return {};
    const Tri& face = *hit.triangle;
    if (face.emitter) return face.pigment;
    V n = dot(ray, face.n) > 0 ? face.n * -1 : face.n;
    V p = origin + ray * hit.t + n * .003f;
    V energy{};
    int j = seed;
    for (const auto& l : sources) {
      float a = (j++ % 17) * 2.3999632f;
      V v = l.p - p + V{.32f * std::sin(a), 0, .32f * std::cos(a)};
      float dist = std::sqrt(dot(v, v));
      V r = v * (1 / dist);
      float falloff = dot(n, r) / (5 + dist * dist);
      if (falloff <= 0 || cast({p, r}, dist, true).triangle) continue;
      energy += l.intensity * falloff;
    }
    V fill{};
    for (int k = 0; k < 3; k++) {
      int index = (seed * 17 + k * 317) % 89;
      const float h = (index + .5f) / 44.5f - 1.f, r = std::sqrt(1 - h * h), a = 2.39996f * index;
      V dir = unit(n + V{r * std::cos(a), h, r * std::sin(a)});
      Hit relay = cast({p, dir}, 3.7f);
      float weight = relay.t / (relay.t + .53f);
      fill +=
          (relay.triangle ? low(relay.triangle->pigment, one) * .31f + one * .46f : one) * weight;
    }
    V bounce = fill * (.119f + .024f * n.y);
    return face.pigment * (energy + bounce);
  }
};
}  // namespace

int main(int argc, char** argv) {
  const int ss = argc > 1 ? std::clamp(std::atoi(argv[1]), 1, 6) : 4;
  constexpr int w = 384, h = 256, cols = 4, rows = 4;
  std::vector<uint8_t> image(w * h * cols * rows * 3);
  // The rear wall occupies the middle half of each room tile. The other
  // four surfaces unfold radially around it in ship-gallery.ts.
  for (int id = 0; id < cols * rows; id++) {
    const Hall scene(id);
    parallel(h, [&](int y) {
      for (int x = 0; x < w; x++) {
        V c{};
        for (int j = 0; j < ss; j++)
          for (int i = 0; i < ss; i++) {
            float u = 2 * (x + (i + .5f) / ss) / w - 1, v = 2 * (y + (j + .5f) / ss) / h - 1;
            float border = std::max({.5f, std::abs(u), std::abs(v)});
            V p{u * halfWidth / border, v * halfHeight / border, 2 * (1 - border) * depth};
            c += scene.sample(unit(p + V{0, 0, 36}), ((x * y + x) * 1721 + j * 31 + i * 7) % 997);
          }
        const int dst = ((y + (id / cols) * h) * cols * w + x + (id % cols) * w) * 3;
        for (int k = 0; k < 3; k++) {
          float response = c[k] / (ss * ss) * .25f;
          image[dst + k] = uint8_t(std::round(255 * std::sqrt(saturate(response))));
        }
      }
    });
  }
  std::printf("P6\n%d %d\n255\n", cols * w, rows * h);
  return std::fwrite(image.data(), 1, image.size(), stdout) == image.size() ? 0 : 1;
}
