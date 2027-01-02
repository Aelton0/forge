import { useEffect, useRef } from 'react';

interface LiquidGlassBackdropProps {
  containerRef: React.RefObject<HTMLElement | null>;
  refreshKey?: string | number | boolean;
}

const VERT_SRC = `
  attribute vec2 aPos;
  void main() {
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;

  uniform vec2 uRes;
  uniform float uDpr;
  uniform int uCount;
  uniform vec4 uRects[24];
  uniform vec4 uMeta[24]; // x = radius, y = type (1=capsule, 2=pill, 3=circle, 4=frosted, 5=card, 6=nav)

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  float foldCurveX(float y) {
    float t = clamp(y / max(uRes.y, 1.0), 0.0, 1.0);
    return (0.2435 + 0.077 * t + 0.6795 * pow(t, 1.85)) * uRes.x;
  }

  vec3 sampleScene(vec2 p) {
    vec3 col = vec3(0.015, 0.023, 0.019);

    vec2 domeCenter = vec2(uRes.x * 0.159, 368.0);
    float domeDist = length((p - domeCenter) * vec2(0.88, 1.02));
    float domeGlow = exp(-pow(domeDist / 165.0, 2.0));
    col += vec3(0.18, 0.25, 0.19) * domeGlow * 0.85;

    float arcDist = abs(domeDist - 192.0);
    float arcMask = smoothstep(185.0, 250.0, p.y);
    col += vec3(0.32, 0.42, 0.34) * exp(-arcDist * arcDist / 26.0) * 0.22 * arcMask;

    float fx = foldCurveX(p.y);
    float d = p.x - fx;

    float causticIntensity = smoothstep(155.0, 265.0, p.y);

    if (d < 0.0) {
      float fan = exp(d / 110.0);
      col += vec3(0.15, 0.22, 0.16) * fan * (0.14 + 0.44 * causticIntensity);
    }

    float shadow = smoothstep(-2.0, 18.0, d) * exp(-max(d, 0.0) / 42.0);
    col *= (1.0 - (0.35 + 0.40 * causticIntensity) * shadow);

    float topEdge = exp(-(d * d) / 4.0) * (1.0 - causticIntensity);
    col += vec3(0.14, 0.18, 0.15) * topEdge * 0.45;

    float bloom = exp(-(d * d) / 480.0);
    col += vec3(0.28, 0.38, 0.29) * bloom * 0.58 * causticIntensity;

    float crest = exp(-(d * d) / 14.0);
    col += vec3(0.84, 0.90, 0.82) * crest * 0.65 * causticIntensity;

    return col;
  }

  vec3 sampleSceneFrosted(vec2 p) {
    vec3 col = vec3(0.088, 0.110, 0.094);

    vec2 domeCenter = vec2(uRes.x * 0.159, 368.0);
    float domeDist = length((p - domeCenter) * vec2(0.88, 1.02));
    float broadDome = exp(-pow(domeDist / 230.0, 2.0));
    col += vec3(0.055, 0.078, 0.058) * broadDome;

    float fx = foldCurveX(p.y);
    float d = p.x - fx;
    float causticIntensity = smoothstep(140.0, 290.0, p.y);
    float broadBloom = exp(-(d * d) / 9200.0);
    col += vec3(0.11, 0.145, 0.115) * broadBloom * causticIntensity;

    return col;
  }

  vec3 blurScene(vec2 p, float radius) {
    vec3 acc = sampleScene(p) * 1.4;
    float total = 1.4;
    for (int i = 0; i < 6; i++) {
      float a = float(i) * 1.04719755;
      vec2 dir = vec2(cos(a), sin(a));
      acc += sampleScene(p + dir * radius * 0.48) * 1.0;
      acc += sampleScene(p + dir * radius * 0.96) * 0.75;
      total += 1.75;
    }
    return acc / total;
  }

  vec2 sdfGrad(vec2 p, vec2 center, vec2 halfSize, float radius) {
    float eps = 0.75;
    float dx = sdRoundedBox(p + vec2(eps, 0.0) - center, halfSize, radius)
             - sdRoundedBox(p - vec2(eps, 0.0) - center, halfSize, radius);
    float dy = sdRoundedBox(p + vec2(0.0, eps) - center, halfSize, radius)
             - sdRoundedBox(p - vec2(0.0, eps) - center, halfSize, radius);
    vec2 g = vec2(dx, dy);
    float len = length(g);
    return len > 0.0001 ? g / len : vec2(0.0, -1.0);
  }

  void main() {
    vec2 p = vec2(gl_FragCoord.x / uDpr, uRes.y - (gl_FragCoord.y / uDpr));
    vec3 col = sampleScene(p);

    for (int i = 0; i < 24; i++) {
      if (i >= uCount) break;
      vec4 rect = uRects[i];
      vec4 meta = uMeta[i];
      vec2 center = rect.xy;
      vec2 halfSize = rect.zw;
      float radius = meta.x;
      float gtype = meta.y;

      float d = sdRoundedBox(p - center, halfSize, radius);
      if (d > 14.0) continue;

      if (d > 0.6) {
        float sh = exp(-d * 0.24) * 0.34;
        col *= (1.0 - sh);
        continue;
      }

      float shapeAlpha = smoothstep(0.6, -0.6, d);
      vec2 n = sdfGrad(p, center, halfSize, radius);
      vec3 glassCol = col;

      if (gtype < 1.5) {
        float edge = smoothstep(-14.0, 0.0, d);
        vec2 refr = -n * pow(edge, 1.8) * 5.5;
        vec3 bg = blurScene(p + refr, 5.5);
        glassCol = mix(bg, vec3(0.055, 0.070, 0.060), 0.38);

        float tl = max(dot(n, normalize(vec2(-0.78, -0.62))), 0.0);
        float br = max(dot(n, normalize(vec2(0.78, 0.62))), 0.0);
        float rimDir = 0.08 + 0.92 * (pow(tl, 1.45) + 0.88 * pow(br, 1.65));
        float rimMask = smoothstep(-1.5, -0.55, d) * smoothstep(0.35, -0.35, d);
        glassCol += vec3(0.95, 0.97, 0.96) * rimMask * rimDir * 0.86;
      } else if (gtype < 3.5) {
        float bezel = gtype > 2.5 ? 16.0 : 18.0;
        float edge = smoothstep(-bezel, 0.0, d);
        float refractPow = gtype < 2.5 ? 16.0 : 11.0;
        vec2 refr = -n * pow(edge, 1.75) * refractPow;

        float rCh = blurScene(p + refr * 1.06, 1.6).r;
        float gCh = blurScene(p + refr, 1.6).g;
        float bCh = blurScene(p + refr * 0.94, 1.6).b;
        glassCol = vec3(rCh, gCh, bCh);

        glassCol = mix(glassCol * 0.88, glassCol * 1.18 + vec3(0.03, 0.04, 0.03), edge);

        float tl = max(dot(n, normalize(vec2(-0.76, -0.65))), 0.0);
        float br = max(dot(n, normalize(vec2(0.76, 0.65))), 0.0);
        float rimDir = 0.14 + 0.86 * (pow(tl, 1.6) + 0.82 * pow(br, 1.8));
        float rimMask = smoothstep(-1.55, -0.55, d) * smoothstep(0.35, -0.35, d);
        glassCol += vec3(0.95, 0.98, 0.96) * rimMask * rimDir * 0.78;

        float innerSheen = smoothstep(-10.0, 0.0, d) * max(-n.y, 0.0);
        glassCol += vec3(0.14, 0.16, 0.15) * innerSheen * 0.35;
      } else if (gtype < 5.5) {
        glassCol = sampleSceneFrosted(p);
      } else {
        vec3 frosted = blurScene(p, 14.0);
        vec3 navTint = vec3(0.035, 0.048, 0.040);
        glassCol = mix(frosted, navTint, 0.78);
        float topLine = smoothstep(-1.4, -0.1, d) * max(-n.y, 0.0);
        glassCol += vec3(0.22, 0.25, 0.23) * topLine;
      }

      col = mix(col, glassCol, shapeAlpha);
    }

    col += (hash12(gl_FragCoord.xy) - 0.5) * (1.2 / 255.0);
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

const TYPE_MAP: Record<string, number> = {
  capsule: 1,
  pill: 2,
  circle: 3,
  frosted: 4,
  card: 5,
  nav: 6,
};

export function LiquidGlassBackdrop({
  containerRef,
  refreshKey,
}: LiquidGlassBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderRef = useRef<() => void>(() => {});

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return;
    }

    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uDpr = gl.getUniformLocation(prog, 'uDpr');
    const uCount = gl.getUniformLocation(prog, 'uCount');
    const uRects = gl.getUniformLocation(prog, 'uRects');
    const uMeta = gl.getUniformLocation(prog, 'uMeta');

    document.body.classList.add('webgl-active');

    let rafId = 0;
    let disposed = false;
    const draw = () => {
      rafId = 0;
      if (disposed) return;
      const canvasBox = canvas.getBoundingClientRect();
      if (canvasBox.width <= 0 || canvasBox.height <= 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pxW = Math.round(canvasBox.width * dpr);
      const pxH = Math.round(canvasBox.height * dpr);
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
      }

      const resW = pxW / dpr;
      const resH = pxH / dpr;

      const rects = new Float32Array(24 * 4);
      const meta = new Float32Array(24 * 4);
      let count = 0;

      const nodes = container.querySelectorAll<HTMLElement>('[data-gl-glass]');
      for (const el of nodes) {
        if (count >= 24) break;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;

        const left = r.left - canvasBox.left;
        const top = r.top - canvasBox.top;
        if (
          top + r.height < -20 ||
          top > resH + 20 ||
          left + r.width < -20 ||
          left > resW + 20
        ) {
          continue;
        }

        const kind = el.dataset.glGlass ?? 'card';
        const typeId = TYPE_MAP[kind] ?? 5;
        const rad =
          kind === 'circle' || kind === 'pill'
            ? Math.min(r.width, r.height) * 0.5
            : kind === 'capsule'
              ? Math.min(r.width, r.height) * 0.38
              : kind === 'nav'
                ? 0
                : kind === 'frosted'
                  ? 16
                  : 20;

        const idx = count * 4;
        rects[idx] = left + r.width * 0.5;
        rects[idx + 1] = top + r.height * 0.5;
        rects[idx + 2] = r.width * 0.5;
        rects[idx + 3] = r.height * 0.5;

        meta[idx] = rad;
        meta[idx + 1] = typeId;
        meta[idx + 2] = 0;
        meta[idx + 3] = 0;
        count += 1;
      }

      gl.viewport(0, 0, pxW, pxH);
      gl.uniform2f(uRes, resW, resH);
      gl.uniform1f(uDpr, dpr);
      gl.uniform1i(uCount, count);
      gl.uniform4fv(uRects, rects);
      gl.uniform4fv(uMeta, meta);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const scheduleDraw = () => {
      if (disposed || rafId) return;
      rafId = window.requestAnimationFrame(draw);
    };

    renderRef.current = scheduleDraw;
    scheduleDraw();

    const observer = new MutationObserver(scheduleDraw);
    observer.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-gl-glass', 'class'],
    });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(scheduleDraw)
        : null;
    resizeObserver?.observe(container);
    resizeObserver?.observe(canvas);

    container.addEventListener('animationend', scheduleDraw, true);
    container.addEventListener('transitionend', scheduleDraw, true);
    window.addEventListener('scroll', scheduleDraw, { passive: true, capture: true });
    window.addEventListener('resize', scheduleDraw, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleDraw, { passive: true });
    window.visualViewport?.addEventListener('scroll', scheduleDraw, { passive: true });

    void document.fonts?.ready.then(() => {
      if (!disposed) scheduleDraw();
    });

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver?.disconnect();
      container.removeEventListener('animationend', scheduleDraw, true);
      container.removeEventListener('transitionend', scheduleDraw, true);
      window.removeEventListener('scroll', scheduleDraw, true);
      window.removeEventListener('resize', scheduleDraw);
      window.visualViewport?.removeEventListener('resize', scheduleDraw);
      window.visualViewport?.removeEventListener('scroll', scheduleDraw);
      document.body.classList.remove('webgl-active');
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [containerRef]);

  useEffect(() => {
    renderRef.current();
  }, [refreshKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-1/2 z-0 h-full w-full max-w-[430px] -translate-x-1/2"
    />
  );
}
