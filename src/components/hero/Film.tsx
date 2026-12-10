import { useEffect, useRef, type ReactNode } from "react";

/**
 * The front page's opening: one continuous 3D shot driven by scroll. A messy
 * spreadsheet's cells straighten into a grid, rise into a bar chart of
 * Seattle's real monthly highs, flow into a 48-month line, and assemble into
 * the app itself. Captions change with the stage.
 */

// Real shapes from the Seattle sample (NOAA, via vega-datasets).
const MONTHS = [8.2, 9.9, 12.4, 15, 19.3, 22.4, 26, 26.1, 21.9, 16.4, 11, 8.2];
const TREND = [
  7.1, 9.3, 9.6, 14.9, 17.7, 18.7, 22.9, 25.9, 22.9, 15.8, 11.3, 7.2, 6.1, 9.5, 12.7, 14.2, 19.6, 23.3, 26.1, 26.1, 21.4, 14.2, 12.1, 7, 9.6, 8.2, 12.9, 15.5, 19.9, 21.6, 26.9, 26.4,
  23.2, 18, 11, 10.1, 10.2, 12.5, 14.4, 15.5, 20, 26.1, 28.1, 26.1, 20.3, 17.5, 9.7, 8.4,
];

export function Film({ captions, onFallback }: { captions: ReactNode[]; onFallback?: () => void }) {
  const wrap = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const rail = useRef<HTMLSpanElement>(null);
  const capEls = useRef<(HTMLDivElement | null)[]>([]);
  const stages = captions.length - 1;

  useEffect(() => {
    const el = wrap.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    let raf = 0;
    let alive = true;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { RoundedBoxGeometry } = await import("three/examples/jsm/geometries/RoundedBoxGeometry.js");
      if (!alive) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      } catch {
        onFallback?.();
        return;
      }
      // Laptops with integrated graphics: render at up to 1.25x and drop to 1x if frames run slow.
      let ratio = Math.min(devicePixelRatio, 1.25);
      renderer.setPixelRatio(ratio);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      const scene = new THREE.Scene();
      scene.fog = new THREE.Fog("#050d0c", 7, 15);

      // A small studio of aqua and white light so the tiles read as glass.
      const env = new THREE.Scene();
      env.add(new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial({ color: "#04100e", side: THREE.BackSide })));
      for (const [c, x, y, z, a, b, d] of [
        ["#ffffff", 0, 8, 0, 12, 0.2, 6],
        ["#3fd6b8", -8, 2, 2, 0.2, 6, 8],
        ["#2a8cff", 8, 1, -2, 0.2, 4, 6],
      ] as const) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, d), new THREE.MeshBasicMaterial({ color: c }));
        m.position.set(x, y, z);
        env.add(m);
      }
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(env, 0.03).texture;
      const sun = new THREE.DirectionalLight("#ffffff", 1.2);
      sun.position.set(0, 5, 3);
      scene.add(sun);
      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);

      const COLS = 26,
        ROWS = 16,
        N = COLS * ROWS;
      const world = new THREE.Group();
      scene.add(world);
      // A faint glowing floor and slow dust, so the tiles sit in a space rather than a void.
      const floor = new THREE.GridHelper(14, 56, "#1f6f62", "#0f2e2a");
      floor.position.y = -0.32;
      (floor.material as InstanceType<typeof THREE.LineBasicMaterial>).transparent = true;
      (floor.material as InstanceType<typeof THREE.LineBasicMaterial>).opacity = 0.35;
      world.add(floor);
      const dustN = 260,
        dustPos = new Float32Array(dustN * 3);
      for (let i = 0; i < dustN; i++) dustPos.set([(Math.random() - 0.5) * 12, Math.random() * 4 - 0.3, (Math.random() - 0.5) * 8], i * 3);
      const dustGeo = new THREE.BufferGeometry();
      dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
      const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: "#7fe7d2", size: 0.018, transparent: true, opacity: 0.55, depthWrite: false }));
      world.add(dust);
      const mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.18), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.15 }), N);
      world.add(mesh);

      type Pose = { p: [number, number, number]; s: [number, number, number]; c: InstanceType<typeof THREE.Color>; r: number };
      const col = (h: number, s: number, l: number) => new THREE.Color().setHSL(h, s, l);
      const rnd = (i: number, k: number) => {
        const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
        return x - Math.floor(x);
      };
      const L: Pose[][] = [[], [], [], [], []];
      for (let i = 0; i < N; i++) {
        const c = i % COLS,
          r = Math.floor(i / COLS);
        const head = r === 0 || c === 0;
        const data = !head && (c * 7 + r * 13) % 5 !== 0;
        const gx = (c - COLS / 2 + 0.5) * 0.17,
          gz = (r - ROWS / 2 + 0.5) * 0.17;
        const bad = rnd(i, 1) < 0.12;
        // 0: the mess. Cells out of line, some doubled up, some flagged.
        L[0].push({
          p: [gx + (rnd(i, 2) - 0.5) * 0.22, (rnd(i, 3) - 0.3) * 0.25, gz + (rnd(i, 4) - 0.5) * 0.22],
          s: [0.15, 0.035, 0.15],
          c: bad ? col(0.06, 0.8, 0.5) : data ? col(0.47, 0.55, 0.2 + rnd(i, 5) * 0.12) : col(0.47, 0.3, 0.1),
          r: (rnd(i, 6) - 0.5) * 0.9,
        });
        // 1: the clean sheet.
        L[1].push({ p: [gx, 0, gz], s: [0.15, 0.035, 0.15], c: head ? col(0.47, 0.5, 0.35) : data ? col(0.47, 0.75, 0.22 + ((c * 3 + r) % 7) / 40) : col(0.47, 0.3, 0.1), r: 0 });
      }
      // 2: bars, each month's tiles stacked into a 3x3 column, height by its average high.
      {
        const tot = MONTHS.reduce((a, b) => a + b, 0);
        const per = MONTHS.map((v) => Math.round((v / tot) * N));
        per[7] += N - per.reduce((a, b) => a + b, 0);
        per.forEach((n, m) => {
          for (let k = 0; k < n; k++) {
            const fx = k % 3,
              fz = Math.floor(k / 3) % 3,
              ly = Math.floor(k / 9);
            L[2].push({ p: [(m - 5.5) * 0.38 + (fx - 1) * 0.1, 0.05 + ly * 0.1, (fz - 1) * 0.1], s: [0.095, 0.095, 0.095], c: m === 7 ? col(0.47, 0.85, 0.72) : col(0.47, 0.8, 0.3 + ly * 0.012), r: 0 });
          }
        });
      }
      // 3: the line through 48 months, with one month-to-month drop picked out, as if clicked.
      {
        const at = (t: number) => {
          const f = t * (TREND.length - 1),
            i = Math.floor(f),
            k = f - i;
          return TREND[i] + (TREND[Math.min(i + 1, TREND.length - 1)] - TREND[i]) * k;
        };
        const lo = 32 / 47,
          hi = 34 / 47;
        for (let i = 0; i < N; i++) {
          const on = i < N * 0.6;
          const t = on ? i / (N * 0.6) : (i * 0.618) % 1;
          const x = (t - 0.5) * 4.6,
            yTop = ((at(t) - 4) / 26) * 1.9;
          const y = on ? yTop : ((i * 0.37) % 1) * yTop;
          const z = on ? Math.sin(t * 9) * 0.15 : Math.sin(t * 9) * 0.15 + (((i * 0.71) % 1) - 0.5) * 0.3;
          const picked = t >= lo && t <= hi;
          L[3].push({
            p: [x, y, z],
            s: on ? [0.07, 0.07, 0.07] : [0.04, 0.04, 0.04],
            c: picked ? (on ? col(0.06, 0.85, 0.6) : col(0.06, 0.7, 0.3)) : on ? col(0.47, 0.85, 0.55) : col(0.47, 0.6, 0.16),
            r: 0,
          });
        }
      }
      // 4: the app window, a grid the screenshot fades in over.
      {
        const W = 3.2,
          H = 2;
        for (let i = 0; i < N; i++) {
          const c = i % COLS,
            r = Math.floor(i / COLS);
          L[4].push({ p: [(c / (COLS - 1) - 0.5) * W, 0.95 + (0.5 - r / (ROWS - 1)) * H, 0], s: [(W / COLS) * 0.92, (H / ROWS) * 0.9, 0.02], c: col(0.47, 0.35, 0.14), r: 0 });
        }
      }

      const tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}shots/app.jpg`);
      tex.colorSpace = THREE.SRGBColorSpace;
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0 }));
      panel.position.set(0, 0.95, 0.02);
      world.add(panel);
      const frame = new THREE.Mesh(new RoundedBoxGeometry(3.32, 2.12, 0.06, 3, 0.05), new THREE.MeshPhysicalMaterial({ color: "#0e1d1b", roughness: 0.2, clearcoat: 1, transparent: true, opacity: 0 }));
      frame.position.set(0, 0.95, -0.03);
      world.add(frame);

      const CAM: [number[], number[]][] = [
        [[-1, 2.7, 4.3], [-1, 0, 0.1]],
        [[-0.7, 3.7, 3.9], [-0.7, 0, 0.2]],
        [[2.9, 2.3, 4], [0, 0.45, 0]],
        [[-1.3, 1.3, 4.6], [0, 0.75, 0]],
        [[0.55, 0.75, 6], [0.55, 0.45, 0]],
      ];
      const ease = (t: number) => t * t * (3 - 2 * t);
      const clamp = (t: number) => Math.max(0, Math.min(1, t));
      const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
      const delay = Float32Array.from({ length: N }, (_, i) => ((i * 37) % N) / N);
      const m4 = new THREE.Matrix4(),
        q = new THREE.Quaternion(),
        v = new THREE.Vector3(),
        sc = new THREE.Vector3(),
        tc = new THREE.Color(),
        up = new THREE.Vector3(0, 1, 0),
        look = new THREE.Vector3();
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      let smooth = 0;
      let narrow = false;
      let fit = 1;
      // On narrow screens the scene is centred, so the plain pans lose their sideways offset.
      const cam = (i: number): [number[], number[]] => (narrow && (i === 0 || i === 1 || i === 4) ? [[0, CAM[i][0][1], CAM[i][0][2] * (i === 4 ? 1.2 : 1)], [0, CAM[i][1][1], CAM[i][1][2]]] : CAM[i]);

      const resize = () => {
        const w = cv.clientWidth,
          h = cv.clientHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.fov = w < h ? 62 : 38;
        camera.updateProjectionMatrix();
        narrow = w < 1000;
        // Pull the camera back on screens narrower than 16:9 so the whole scene stays in frame.
        fit = Math.max(1, Math.pow(16 / 9 / (w / h), 0.75));
        world.position.x = narrow ? 0 : 1.15;
        world.position.y = w < h ? 0.55 : 0;
      };
      const ro = new ResizeObserver(resize);
      ro.observe(cv);
      resize();

      let lastT = 0,
        slow = 0;
      const tick = (now: number) => {
        const rect = el.getBoundingClientRect();
        const span = rect.height - innerHeight;
        const target = span > 0 ? clamp(-rect.top / span) : 0;
        // The scene follows the scroll continuously, with a little easing so the wheel's steps don't show.
        const dt = Math.min(0.05, (now - (lastT || now)) / 1000);
        lastT = now;
        // Follows the scroll with light easing even with reduced motion: it only moves when you scroll.
        smooth += (target - smooth) * (1 - Math.exp(-dt * 16));
        slow = slow * 0.95 + (dt > 0.024 ? 1 : 0) * 0.05;
        if (slow > 0.6 && ratio > 1) {
          ratio = 1;
          renderer.setPixelRatio(1);
          resize();
          slow = 0;
        }
        const onScreen = rect.bottom > 0 && rect.top < innerHeight;
        if (onScreen) {
          const s = smooth * stages,
            seg = Math.min(stages - 1, Math.floor(s)),
            local = s - seg;
          const tt = now / 1000;
          for (let i = 0; i < N; i++) {
            const k = ease(clamp(local * 1.3 - delay[i] * 0.3));
            const A = L[seg][i],
              B = L[seg + 1][i];
            const wob = reduce ? 0 : Math.sin(tt * 1.2 + i) * 0.008;
            v.set(lerp(A.p[0], B.p[0], k), lerp(A.p[1], B.p[1], k) + wob, lerp(A.p[2], B.p[2], k));
            sc.set(lerp(A.s[0], B.s[0], k), lerp(A.s[1], B.s[1], k), lerp(A.s[2], B.s[2], k));
            if (seg === stages - 1) sc.multiplyScalar(1 - ease(clamp((local - 0.75) / 0.25)));
            q.setFromAxisAngle(up, lerp(A.r, B.r, k));
            m4.compose(v, q, sc);
            mesh.setMatrixAt(i, m4);
            tc.copy(A.c).lerp(B.c, k);
            mesh.setColorAt(i, tc);
          }
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
          const show = seg === stages - 1 ? ease(clamp((local - 0.6) / 0.4)) : 0;
          (panel.material as InstanceType<typeof THREE.MeshBasicMaterial>).opacity = show;
          (frame.material as InstanceType<typeof THREE.MeshPhysicalMaterial>).opacity = show;
          const ck = ease(local),
            C0 = cam(seg),
            C1 = cam(seg + 1);
          look.set(lerp(C0[1][0], C1[1][0], ck), lerp(C0[1][1], C1[1][1], ck), lerp(C0[1][2], C1[1][2], ck));
          camera.position.set(lerp(C0[0][0], C1[0][0], ck), lerp(C0[0][1], C1[0][1], ck), lerp(C0[0][2], C1[0][2], ck) + (reduce ? 0 : Math.sin(tt * 0.3) * 0.05));
          camera.position.sub(look).multiplyScalar(fit).add(look);
          camera.lookAt(look);
          if (!reduce) dust.rotation.y = tt * 0.02;
          renderer.render(scene, camera);
          const pos = smooth * stages;
          capEls.current.forEach((c, i) => {
            if (!c) return;
            const d = pos - i;
            const o = clamp(1 - Math.abs(d) * 2.2);
            c.style.opacity = String(o);
            c.style.transform = `translateY(${(-d * 60).toFixed(1)}px)`;
            const on = o > 0.5;
            c.style.pointerEvents = on ? "auto" : "none";
            c.toggleAttribute("inert", !on);
            c.setAttribute("aria-hidden", String(!on));
          });
          if (rail.current) rail.current.style.transform = `scaleY(${smooth})`;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      cleanup = () => {
        ro.disconnect();
        renderer.dispose();
        pm.dispose();
      };
    })();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, [stages, onFallback]);

  return (
    <section ref={wrap} className="film" style={{ height: `${stages * 90 + 100}vh` }} aria-label="How Pocket Analyst works">
      <div className="film-stage">
        <canvas ref={canvas} className="film-canvas" aria-hidden="true" />
        <div className="film-caps">
          {captions.map((c, i) => (
            <div
              key={i}
              ref={(el) => {
                capEls.current[i] = el;
              }}
              className="film-cap"
              style={i ? { opacity: 0 } : undefined}
            >
              {c}
            </div>
          ))}
        </div>
        <span className="film-rail" aria-hidden="true">
          <span ref={rail} />
        </span>
      </div>
    </section>
  );
}
