import * as T from "./vendor/three/three.module.min.js";
import { createRouletteScene } from "./roulette-scene.js?v=arena5";
const live = new Set();
export function dispose3D() {
  for (const close of [...live]) close();
}
const clamp = (x) => Math.max(0, Math.min(1, x)),
  tau = Math.PI * 2;
const mat = (color, metalness = 0, roughness = 0.5) =>
  new T.MeshStandardMaterial({ color, metalness, roughness });
function mesh(parent, g, m, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}
function tex(draw) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  draw(c.getContext("2d"));
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
const pips = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};
function dieMaterial(n) {
  return new T.MeshStandardMaterial({
    map: tex((c) => {
      c.fillStyle = "#f8edd4";
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = n === 1 ? "#b83f46" : "#152f31";
      for (const i of pips[n]) {
        const x = 56 + ((i - 1) % 3) * 72,
          y = 56 + Math.floor((i - 1) / 3) * 72;
        c.beginPath();
        c.arc(x, y, 19, 0, tau);
        c.fill();
      }
    }),
    roughness: 0.35,
  });
}
function coinMaterial(label) {
  return new T.MeshStandardMaterial({
    map: tex((c) => {
      c.fillStyle = "#e2ac4f";
      c.fillRect(0, 0, 256, 256);
      c.strokeStyle = "#825020";
      c.lineWidth = 8;
      c.beginPath();
      c.arc(128, 128, 112, 0, tau);
      c.stroke();
      c.fillStyle = "#68421c";
      c.textAlign = "center";
      c.font = "bold 17px serif";
      c.fillText("OLYMPIADE", 128, 66);
      c.font = "bold 96px Georgia";
      c.fillText(label === "Kopf" ? "♛" : "1", 128, 161);
      c.font = "bold 22px serif";
      c.fillText(label.toUpperCase(), 128, 198);
    }),
    metalness: 0.55,
    roughness: 0.32,
  });
}
function build(scene, camera, anim) {
  const type = anim.type;
  if (type === "plinko") {
    camera.position.set(0, 0, 14);
    camera.lookAt(0, 0, 0);
    mesh(scene, new T.BoxGeometry(9.4, 7.7, 0.25), mat(0x163d36), 0, 0, -0.35);
    const peg = mat(0xc2d8cd, 0.65, 0.25);
    for (let r = 0; r < 8; r++)
      for (let k = 0; k <= r; k++)
        mesh(
          scene,
          new T.SphereGeometry(0.095, 12, 10),
          peg,
          (k - r / 2) * 1.02,
          2.9 - r * 0.79,
          0,
        );
    const factors = [3, 2, 0.5, 1, 0.5, 1, 0.5, 2, 3];
    for (let i = 0; i < 9; i++) {
      const x = (i - 4) * 1.02;
      mesh(
        scene,
        new T.BoxGeometry(0.91, 0.52, 0.17),
        mat(i === anim.bin ? 0xd7b75e : 0x355b50, 0.15),
        x,
        -3.45,
        0.08,
      );
      const label = tex((c) => {
        c.fillStyle = i === anim.bin ? "#281e15" : "#d3e9db";
        c.textAlign = "center";
        c.font = "bold 100px system-ui";
        c.fillText("×" + factors[i], 128, 158);
      });
      mesh(
        scene,
        new T.PlaneGeometry(0.82, 0.47),
        new T.MeshBasicMaterial({ map: label, transparent: true }),
        x,
        -3.45,
        0.18,
      );
    }
    const ball = mesh(
      scene,
      new T.SphereGeometry(0.22, 24, 18),
      mat(0xffc75c, 0.65, 0.18),
      0,
      3.5,
      0.35,
    );
    let x = 0;
    const path = [new T.Vector3(0, 3.5, 0.35)];
    anim.path.forEach((r, i) => {
      x += r ? 0.51 : -0.51;
      path.push(new T.Vector3(x, 2.6 - i * 0.76, 0.35));
    });
    path.push(new T.Vector3((anim.bin - 4) * 1.02, -3.05, 0.35));
    return (t) => {
      const f = clamp(t) * (path.length - 1),
        i = Math.min(path.length - 2, Math.floor(f)),
        u = f - i;
      ball.position.lerpVectors(path[i], path[i + 1], u);
      ball.position.y += Math.sin(u * Math.PI) * 0.11;
    };
  }
  camera.position.set(0, 7.9, 6.2);
  camera.lookAt(0, 0, 0);
  mesh(
    scene,
    new T.BoxGeometry(8.8, 0.32, 5.2),
    mat(0x26574b, 0, 0.9),
    0,
    -0.25,
    0,
  );
  const edge = mat(0x815d3a, 0.15, 0.55);
  for (const [w, h, d, x, z] of [
    [9, 0.44, 0.22, 0, -2.65],
    [9, 0.44, 0.22, 0, 2.65],
    [0.22, 0.44, 5.4, -4.45, 0],
    [0.22, 0.44, 5.4, 4.45, 0],
  ])
    mesh(scene, new T.BoxGeometry(w, h, d), edge, x, 0.02, z);
  if (type === "coin") {
    const ball = mesh(
      scene,
      new T.CylinderGeometry(1.48, 1.48, 0.24, 96),
      [mat(0x9b6428, 0.8, 0.2), coinMaterial("Kopf"), coinMaterial("Zahl")],
      0,
      0.13,
      0,
    );
    const ring = new T.Mesh(
      new T.TorusGeometry(1.42, 0.035, 10, 90),
      mat(0xf1d287, 0.8, 0.2),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.13;
    ball.add(ring);
    return (t) => {
      const end = anim.winner === "Zahl" ? Math.PI : 0;
      ball.position.y = 0.14 + 2.9 * Math.sin(Math.PI * t) ** 1.25;
      ball.rotation.set(
        (tau * 4 + end) * (1 - (1 - t) ** 1.6),
        0.55 * Math.sin(Math.PI * t),
        0.12 * Math.sin(Math.PI * t * 3),
      );
    };
  }
  const normals = {
    1: [0, 1, 0],
    2: [1, 0, 0],
    3: [0, 0, 1],
    4: [0, 0, -1],
    5: [-1, 0, 0],
    6: [0, -1, 0],
  };
  const materials = [2, 5, 1, 6, 3, 4].map(dieMaterial);
  const dice = anim.values.map((n, i) => {
    const m = mesh(
      scene,
      new T.BoxGeometry(1.12, 1.12, 1.12),
      materials,
      (i - (anim.values.length - 1) / 2) * 2.15,
      0.58,
      0,
    );
    const end = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(...normals[n]),
      new T.Vector3(0, 1, 0),
    );
    return { m, end, x: m.position.x };
  });
  return (t) =>
    dice.forEach(({ m, end, x }, i) => {
      const u = clamp((t - i * 0.12) / 0.72);
      m.position.set(
        x - 1.0 * (1 - u),
        0.58 + Math.abs(Math.sin(u * Math.PI * 3)) * (1 - u) * 2.1,
        0.55 * Math.sin(u * Math.PI * 2) * (1 - u),
      );
      const q = new T.Quaternion().setFromEuler(
        new T.Euler((u * 3 + i) * tau, u * 2 * tau + 0.4, u * tau),
      );
      if (u > 0.66) q.slerp(end, clamp((u - 0.66) / 0.34));
      m.quaternion.copy(q);
    });
}
export function mount3D(root, anim, playing, elapsed, duration, clock) {
  if (
    !["dice", "coin", "plinko", "roulette"].includes(anim.type) ||
    (anim.type === "roulette" && !anim.standard)
  )
    return;
  root.dataset.ready = "false";
  const body = root.querySelector(".os-stage-body");
  const host = document.createElement("div");
  host.className = "os-webgl";
  host.dataset.scene = anim.type;
  body.append(host);
  let renderer,
    observer,
    frame = 0,
    roulette,
    closed = false;
  const fail = () => {
    close();
  };
  const close = () => {
    if (closed) return;
    closed = true;
    live.delete(close);
    cancelAnimationFrame(frame);
    observer?.disconnect();
    roulette?.dispose();
    if (renderer) {
      renderer.domElement.removeEventListener("webglcontextlost", fail);
      scene?.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [].concat(o.material || [])) {
          m.map?.dispose();
          m.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
    }
    host.remove();
    body.classList.remove("has-webgl");
    root.dataset.ready = "true";
  };
  let scene;
  live.add(close);
  requestAnimationFrame(() => {
    if (closed || !root.isConnected) {
      close();
      return;
    }
    try {
      if (anim.type === "roulette") {
        roulette = createRouletteScene(
          host,
          fail,
          undefined,
          playing && clock ? { elapsed: clock, forceMotion: true } : undefined,
        );
        roulette.update({
          phase: playing ? "spinning" : "result",
          outcome: anim.number,
          history: [],
          bets: [],
          startedAt: Date.now() - elapsed,
          settings: { duration: duration / 1000 },
        });
        host.querySelector("canvas").dataset.scene = anim.type;
        body.classList.add("has-webgl");
        root.dataset.ready = "true";
        return;
      }
      renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      renderer.outputColorSpace = T.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.domElement.dataset.scene = anim.type;
      renderer.domElement.setAttribute("role", "img");
      renderer.domElement.setAttribute(
        "aria-label",
        `3D ${anim.type === "dice" ? "Würfel" : anim.type === "coin" ? "Münzwurf" : "Plinko"}`,
      );
      host.append(renderer.domElement);
      scene = new T.Scene();
      scene.background = new T.Color(0x0e2824);
      const camera = new T.PerspectiveCamera(
        anim.type === "plinko" ? 35 : 42,
        1,
        0.1,
        60,
      );
      scene.add(new T.HemisphereLight(0xfff2d6, 0x203e35, 2.5));
      const sun = new T.DirectionalLight(0xffe1ae, 3.5);
      sun.position.set(-4, 8, 6);
      sun.castShadow = true;
      sun.shadow.mapSize.set(512, 512);
      scene.add(sun);
      const update = build(scene, camera, anim);
      const now = performance.now();
      const draw = () => {
        if (closed || !root.isConnected) {
          close();
          return;
        }
        const t = playing
          ? clamp(
              (clock ? clock() : elapsed + performance.now() - now) / duration,
            )
          : 1;
        update(t);
        renderer.domElement.dataset.progress = String(t);
        renderer.render(scene, camera);
        if (t < 1) frame = requestAnimationFrame(draw);
      };
      const resize = () => {
        const w = host.clientWidth,
          h = host.clientHeight;
        if (w && h) {
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          if (anim.type === "plinko")
            camera.position.z = Math.max(14, 16 / camera.aspect);
          camera.updateProjectionMatrix();
          renderer.render(scene, camera);
        }
      };
      resize();
      observer = new ResizeObserver(resize);
      observer.observe(host);
      renderer.domElement.addEventListener("webglcontextlost", fail);
      body.classList.add("has-webgl");
      draw();
      root.dataset.ready = "true";
    } catch {
      close();
    }
  });
}
