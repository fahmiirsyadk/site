#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_image;
uniform sampler2D u_bayer;
uniform ivec2 u_grid;
uniform float u_time;
uniform float u_reveal;
uniform vec3 u_ink;

out vec4 fragColor;

float hash(vec2 value) {
  vec3 point = fract(vec3(value.xyx) * 0.1031);
  point += dot(point, point.yzx + 33.33);
  return fract((point.x + point.y) * point.z);
}

float animatedNoise(vec2 value, float time) {
  float current = hash(value + floor(time));
  float next = hash(value + floor(time) + 1.0);
  return mix(current, next, smoothstep(0.0, 1.0, fract(time)));
}

void main() {
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  vec4 source = texelFetch(u_image, ivec2(pixel.x, u_grid.y - 1 - pixel.y), 0);
  float gray = dot(source.rgb, vec3(0.299, 0.587, 0.114));
  vec2 uv = gl_FragCoord.xy / vec2(u_grid);
  float edge = smoothstep(0.0, 0.08, uv.x)
    * smoothstep(0.0, 0.08, 1.0 - uv.x)
    * smoothstep(0.0, 0.08, uv.y)
    * smoothstep(0.0, 0.08, 1.0 - uv.y);
  gray = mix(1.0, gray, edge);
  float noise = animatedNoise(gl_FragCoord.xy * 0.15, u_time * 0.8) - 0.5;
  float flicker = 0.08 * sin(u_time * 2.0 + hash(gl_FragCoord.xy * 0.2) * 6.28);
  float threshold = clamp(
    texelFetch(u_bayer, pixel & 3, 0).r - 0.1
      + (noise * 0.1 + flicker) * smoothstep(0.05, 0.3, gray),
    0.001,
    0.999
  );
  float dithered = step(threshold, gray);
  float inkAlpha = (1.0 - dithered) * source.a;
  vec2 cell = floor(gl_FragCoord.xy);
  float rank = hash(cell);
  float loadingGray = hash(cell + vec2(floor(u_time * 20.0) * 37.0));
  float loadingInk = 1.0 - step(threshold, loadingGray);
  float resolved = smoothstep(rank * 0.75, rank * 0.75 + 0.25, u_reveal);
  float alpha = mix(loadingInk, inkAlpha, resolved);
  fragColor = vec4(u_ink * alpha, alpha);
}
