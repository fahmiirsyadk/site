#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_image;
uniform ivec2 u_grid;
uniform float u_time;
uniform float u_reveal;
uniform vec3 u_ink;
uniform float u_darkPaper;

out vec4 fragColor;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float order(vec2 cell) {
  return fract(dot(cell, vec2(0.7548776662, 0.5698402910)));
}

float order2(vec2 cell) {
  return fract(dot(cell, vec2(0.5698402910, 0.7548776662)));
}

vec4 sampleAt(ivec2 cell) {
  return texelFetch(u_image, clamp(cell, ivec2(0), textureSize(u_image, 0) - 1), 0);
}

float luminance(vec3 color) {
  return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

float toneAt(ivec2 cell) {
  return luminance(sampleAt(cell).rgb);
}

float meanTone() {
  return luminance(textureLod(u_image, vec2(0.5), 16.0).rgb);
}

float imageInk(ivec2 cell) {
  float tone = toneAt(cell);
  float around = 0.25 * (
    toneAt(cell + ivec2(1, 0)) + toneAt(cell - ivec2(1, 0)) +
    toneAt(cell + ivec2(0, 1)) + toneAt(cell - ivec2(0, 1))
  );
  tone = clamp(tone + 0.6 * (tone - around), 0.0, 1.0);
  float mean = meanTone();
  tone = pow(tone, clamp(log(0.5) / log(clamp(mean, 0.05, 0.95)), 0.75, 1.8));
  tone = mix(tone, smoothstep(0.0, 1.0, tone), 0.5);
  float inkIsLight = u_darkPaper * step(mean, 0.6);
  return mix(1.0 - tone, tone, inkIsLight) * sampleAt(cell).a;
}

float loadingInk(vec2 cell) {
  vec2 drift = vec2(u_time * 0.5, u_time * -0.3);
  float cloud = 0.65 * noise(cell * 0.045 + drift) + 0.35 * noise(cell * 0.11 - drift);
  return 0.45 * smoothstep(0.25, 0.85, cloud);
}

void main() {
  ivec2 cell = ivec2(int(gl_FragCoord.x), u_grid.y - 1 - int(gl_FragCoord.y));
  vec2 point = vec2(cell);
  vec2 toEdge = min(point + 0.5, vec2(u_grid) - point - 0.5) / vec2(u_grid);
  float edge = smoothstep(0.0, 0.05, toEdge.x) * smoothstep(0.0, 0.05, toEdge.y);

  float rank = 0.65 * noise(point * 0.06) + 0.3 * order2(point);
  bool resolved = rank < u_reveal;
  float wanted = (resolved ? imageInk(cell) : loadingInk(point)) * edge;
  float inked = wanted > order(point) ? 1.0 : 0.0;
  fragColor = vec4(u_ink, 1.0) * inked;
}
