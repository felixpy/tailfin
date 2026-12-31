// Room-space probe field and prefiltered reflection source. Positions are metres.
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>
constexpr float eps = .00015f;
constexpr float farPlane = 18.f;
#include "../_shared/trace.h"

struct Fixture {
  V location, axis;
  float flux, radius;
};
struct Probe {
  float ao = 1, sky = 1, visibility = 1, direct = 0;
};

int main(int argc, char **argv) {
  if (argc != 2) return 1;
  const int steps = std::max(24, std::atoi(argv[1]));
  int header[7];
  if (std::fread(header, sizeof(int), 7, stdin) != 7) return 2;
  const int nx=header[0], ny=header[1], nz=header[2], spacing=header[3],
            faces=header[4], lamps=header[5], width=header[6];
  if (std::min({nx,ny,nz,spacing,faces,lamps,width}) < 1 ||
      std::max({nx,ny,nz,spacing}) > 255 || faces > 5000000 ||
      lamps > 1024 || width > 2048 || width%2 != 0) return 3;
  std::vector<Fixture> lights(lamps);
  if (std::fread(lights.data(),sizeof(Fixture),lamps,stdin) != size_t(lamps)) return 4;
  const float h = spacing * .001f;
  const V offset = {(nx - 1)*.5f, -.5f, (nz - 1)*.5f};
  const int cells=nx*ny*nz;
  Geometry scene;
  scene.tris.reserve(faces);
  std::vector<uint8_t> active(cells), result(cells*2+width*width*2);
  for(int i=0;i<faces;i++) {
    V p[4];
    float emitter;
    if(std::fread(p,sizeof(V),4,stdin)!=4 || std::fread(&emitter,sizeof(float),1,stdin)!=1) return 4;
    scene.add(p[0],p[1],p[2],p[3],emitter>0,true);
    // Leave a three-cell apron for normal bias and trilinear filtering.
    V lo = low(p[0],low(p[1],p[2]))*(1/h)+offset-one*2.86f;
    V hi = high(p[0],high(p[1],p[2]))*(1/h)+offset+one*2.86f;
    for(int z=std::max(0,int(lo.z)); z<=std::min(nz-1,int(hi.z)); ++z)
      for(int y=std::max(0,int(lo.y)); y<=std::min(ny-1,int(hi.y)); ++y)
        for(int x=std::max(0,int(lo.x)); x<=std::min(nx-1,int(hi.x)); ++x)
          active[(z*ny+y)*nx+x]=1;
  }
  if(scene.tris.empty()) return 5;
  scene.build(0,static_cast<int>(scene.tris.size()));
  std::vector<V> dirs;
  for (int i=0;i<steps;++i) {
    const float y=(i+.5f)*2/steps-1.f;
    const float r=std::sqrt(1-y*y), t=i*2.39996323f;
    dirs.push_back({r*std::cos(t),y,r*std::sin(t)});
  }
  auto point = [&](int i) {
    return (V{float(i%nx),float(i/nx%ny),float(i/(nx*ny))}-offset)*h;
  };
  auto voxel = [&](V hit) {
    V k=hit*(1/h)+offset+one*.5f;
    return (std::clamp(int(k.z),0,nz-1)*ny + std::clamp(int(k.y),0,ny-1))*nx +
           std::clamp(int(k.x),0,nx-1);
  };

  // Integrate fixture visibility by solid angle. A hidden reading light close
  // to the bed should count more than the row of distant ceiling fittings.
  std::vector<Probe> field(cells);
  parallel(cells/32+1,[&](int b) {
    for(int i=b*32;i<std::min((b+1)*32,cells);++i) {
      if(!active[i]) continue;
      const V at=point(i);
      float total=0, visible=0;
      for(const auto &light:lights) {
        const V d=light.location-at;
        const float len2=dot(d,d), len=std::sqrt(len2);
        const V dir=d*(1/std::max(len,1.e-6f));
        const float weight=light.flux*(.08f+.92f*saturate(-dot(dir,light.axis)))/(len2+sq(light.radius)+.03f);
        if(weight<.004f) continue;
        total+=weight;
        if(len<=light.radius || !scene.cast({at,dir},len-.002f,true).triangle) visible+=weight;
      }
      float clear=0,sky=0;
      for(const V d:dirs) {
        const auto hit=scene.cast({at,d},11.f);
        clear+=hit.t/(hit.t+.322f);
        if(!hit.triangle && (d.z < 0 || d.y < -.56f)) sky+=.83f+.17f*d.y;
      }
      field[i]={saturate((clear/steps-.089f)*1.95f),saturate(sky/steps*3.36f),
                total>0 ? visible/total : 1.f, visible};
    }
  });

  // Return light from real surfaces, including the simulated bedding. An
  // offset toward the incident ray keeps thin wood panels from leaking.
  auto pack=[](float x){return uint8_t(std::round(saturate(x)*15));};
  parallel(cells/32+1,[&](int b) {
    for(int i=b*32;i<std::min((b+1)*32,cells);++i) {
      const auto& probe=field[i];
      float returnLight=0, returnSky=0;
      if (active[i]) {
        const V at=point(i);
        const int rays=std::min(steps,48);
        for (int j=0;j<rays;j++) {
          const V d=dirs[(j*steps)/rays];
          const auto hit=scene.cast({at,d},11.f);
          if(!hit.triangle || hit.triangle->emitter) continue;
          const auto& other=field[voxel(at+d*std::max(0.f,hit.t-h*1.1f))];
          const float k=energy(hit.triangle->pigment)*other.ao;
          returnLight+=k*std::min(other.direct,4.f);
          returnSky+=k*other.sky;
        }
        returnLight/=rays;
        returnSky/=rays;
      }
      result[i]=pack(probe.ao) | (pack(std::sqrt(probe.sky+.52f*returnSky))<<4);
      result[i+cells]=pack(probe.visibility) | (pack(std::sqrt(3.2f*returnLight))<<4);
    }
  });

  // The panorama is projected onto the cabin bounds at runtime. Keep the
  // aperture dark here, so the moving sky and the luminous trim can be
  // exposed independently when the sun sets.
  constexpr float pi=3.14159265359f;
  auto byte=[](float t) {return uint8_t(std::round(std::sqrt(saturate(t))*255));};
  parallel(width/2,[&](int y) {
    for(int x=0;x<width;++x) {
      V base={0,0,0};
      float glow=0;
      for(int s=0;s<4;++s) {
        const float az=((x+(s%2)*.5f+.25f)/width-.5f)*2*pi;
        const float el=((y+(s/2)*.5f+.25f)*2/width-.5f)*pi;
        const V at={0,1.56f,0};
        const V d={std::cos(az)*std::cos(el),std::sin(el),std::sin(az)*std::cos(el)};
        const auto hit=scene.cast({at,d},11.f);
        if(!hit.triangle) continue;
        const auto& t=*hit.triangle;
        const int index=voxel(at+d*(hit.t-h*1.1f));
        const auto& p=field[index];
        base+=t.pigment*((.097f+.47f*p.sky+.26f*std::min(p.direct,3.f))*p.ao*.25f);
        if(t.emitter) glow+=.25f;
      }
      auto pixel=&result[cells*2+(y*width+x)*4];
      pixel[0]=byte(base.x);
      pixel[1]=byte(base.y);
      pixel[2]=byte(base.z);
      pixel[3]=uint8_t(std::round(glow*255));
    }
  });
  return std::fwrite(result.data(),1,result.size(),stdout)==result.size()?0:6;
}
