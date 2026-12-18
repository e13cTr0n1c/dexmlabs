// 3D city. The street is a real mesh, and each hole is punched through it with the stencil buffer.

import * as THREE from 'three';
import { skinById } from './data.mjs';

const UP = new THREE.Vector3(0, 1, 0);
const YAW = new THREE.Quaternion();
const TIP = new THREE.Quaternion();
const ROLL = new THREE.Quaternion();
const AXIS = new THREE.Vector3();
const NOSE = new THREE.Vector3();

const PAL = [
  ['#f28b6a', '#c45a42', '#8e4634', '#d7ecf8'],
  ['#ffd36b', '#d9a441', '#b07f2a', '#fff4d4'],
  ['#7ec8e3', '#3e8eae', '#2c6e8a', '#f4fbff'],
  ['#90d18a', '#4f9458', '#3d7844', '#f3fff0'],
  ['#f3efe6', '#c9c2b4', '#a39c90', '#8eb7d4'],
  ['#e38bba', '#b45a86', '#8a3d68', '#fff0f6'],
  ['#c0a6ee', '#7d62b4', '#624c90', '#f7f3ff'],
  ['#f0a36e', '#c46d3c', '#8f512c', '#ffe8d2']
];

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    stencil: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true
  });
  renderer.setClearColor('#c5e6f6', 1);
  renderer.autoClear = false;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#c5e6f6', 80, 900);

  const camera = new THREE.PerspectiveCamera(48, 1, 0.4, 8000);
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(UP, 0);
  const hit = new THREE.Vector3();
  const ndc = new THREE.Vector2();

  const hemi = new THREE.HemisphereLight('#fff6e4', '#c8b89a', 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff3d2', 1.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.35;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 2000;
  scene.add(sun);
  scene.add(sun.target);
  const fill = new THREE.DirectionalLight('#d7e6ff', 0.35);
  fill.position.set(40, 30, -20);
  scene.add(fill);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshLambertMaterial({ color: '#efece6' })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.layers.set(1);
  ground.material.stencilWrite = true;
  ground.material.stencilRef = 0;
  ground.material.stencilFunc = THREE.EqualStencilFunc;
  ground.material.stencilZPass = THREE.KeepStencilOp;
  ground.material.stencilFail = THREE.KeepStencilOp;
  ground.material.stencilZFail = THREE.KeepStencilOp;
  scene.add(ground);
  hemi.layers.enableAll();
  sun.layers.enableAll();
  fill.layers.enableAll();
  const camAim = new THREE.Vector3();
  let camReady = false;

  const masks = [];
  const shafts = [];
  const floors = [];
  const rims = [];
  for (let i = 0; i < 6; i++) {
    const maskMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      stencilWrite: true,
      stencilRef: i + 1,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp,
      stencilFail: THREE.ReplaceStencilOp,
      stencilZFail: THREE.ReplaceStencilOp
    });
    const mask = new THREE.Mesh(new THREE.CircleGeometry(1, 48), maskMat);
    mask.rotation.x = -Math.PI / 2;
    mask.layers.set(2);
    mask.renderOrder = 0;
    scene.add(mask);
    masks.push(mask);

    const shaftMat = new THREE.MeshBasicMaterial({
      color: '#100c16',
      side: THREE.BackSide,
      stencilWrite: true,
      stencilRef: i + 1,
      stencilFunc: THREE.EqualStencilFunc,
      stencilZPass: THREE.KeepStencilOp
    });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.92, 1, 32, 1, true), shaftMat);
    shaft.layers.set(3);
    scene.add(shaft);
    shafts.push(shaft);

    const floorMat = new THREE.MeshBasicMaterial({
      color: '#05040a',
      stencilWrite: true,
      stencilRef: i + 1,
      stencilFunc: THREE.EqualStencilFunc,
      stencilZPass: THREE.KeepStencilOp
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 32), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.layers.set(3);
    scene.add(floor);
    floors.push(floor);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.045, 10, 48),
      new THREE.MeshLambertMaterial({ color: '#c4b5fd' })
    );
    rim.rotation.x = Math.PI / 2;
    rim.layers.set(0);
    rim.castShadow = false;
    scene.add(rim);
    rims.push(rim);
  }

  const props = new THREE.Group();
  props.layers.set(0);
  scene.add(props);
  const byId = new Map();
  let built = null;
  const texCache = new Map();
  const matCache = new Map();
  const geo = sharedGeos();

  function lambert(color, extra) {
    const key = color + JSON.stringify(extra || {});
    if (matCache.has(key)) return matCache.get(key);
    const mat = new THREE.MeshLambertMaterial({ color, ...extra });
    matCache.set(key, mat);
    return mat;
  }

  function winMat(front, win, roof) {
    const key = 'w' + front + win;
    if (texCache.has(key)) return texCache.get(key);
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 192;
    const g = c.getContext('2d');
    g.fillStyle = front;
    g.fillRect(0, 0, 128, 192);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(0, 0, 128, 8);
    for (let y = 16; y < 176; y += 18) {
      for (let x = 10; x < 118; x += 16) {
        const lit = (x + y) % 48 !== 0;
        g.fillStyle = lit ? ((x * 3 + y) % 64 === 0 ? '#ffe7b0' : win) : '#243044';
        g.fillRect(x, y, 9, 11);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const mat = new THREE.MeshLambertMaterial({ map: tex });
    const roofMat = lambert(roof);
    texCache.set(key, { mat, roofMat });
    return texCache.get(key);
  }

  function paintGround(city) {
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 2048;
    const g = c.getContext('2d');
    const s = 2048 / city.world;
    g.fillStyle = '#efece4';
    g.fillRect(0, 0, 2048, 2048);
    const X = (v) => v * s;
    const Y = (v) => v * s;
    for (const yard of city.yards) {
      g.fillStyle = '#e4e0d8';
      g.fillRect(X(yard.x), Y(yard.y), yard.w * s, yard.h * s);
    }
    for (const p of city.parks) {
      g.fillStyle = '#74c85a';
      roundRect(g, X(p.x), Y(p.y), p.w * s, p.h * s, 10);
      g.fill();
      g.fillStyle = '#62b84a';
      for (const b of p.blobs) {
        g.beginPath();
        g.ellipse(X(b.x), Y(b.y), b.rx * s, b.ry * s, 0, 0, Math.PI * 2);
        g.fill();
      }
      if (p.path) {
        g.strokeStyle = '#e6d3ae';
        g.lineWidth = 7;
        g.beginPath();
        g.moveTo(X(p.path.x1), Y(p.path.y1));
        g.lineTo(X(p.path.x2), Y(p.path.y2));
        g.stroke();
      }
      if (p.pond) {
        g.fillStyle = '#7fd4ea';
        g.beginPath();
        g.ellipse(X(p.pond.x), Y(p.pond.y), p.pond.rx * s, p.pond.ry * s, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#3aa8c8';
        g.beginPath();
        g.ellipse(X(p.pond.x), Y(p.pond.y), p.pond.rx * s * 0.7, p.pond.ry * s * 0.66, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = '#d7d4cc';
    for (const r of city.roads) g.fillRect(X(r.x), Y(r.y), r.w * s, r.h * s);
    g.fillStyle = '#c9c6be';
    for (const r of city.roads) {
      if (r.vertical) g.fillRect(X(r.x) + 5, Y(r.y), r.w * s - 10, r.h * s);
      else g.fillRect(X(r.x), Y(r.y) + 5, r.w * s, r.h * s - 10);
    }
    g.strokeStyle = 'rgba(255,255,255,0.92)';
    g.lineWidth = 2;
    g.setLineDash([10, 12]);
    g.beginPath();
    for (const m of city.marks) {
      g.moveTo(X(m.x1), Y(m.y1));
      g.lineTo(X(m.x2), Y(m.y2));
    }
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#ffffff';
    for (const cross of city.crossings) {
      const span = 14 * s;
      for (let i = -3; i <= 3; i++) {
        g.fillRect(X(cross.x) - span, Y(cross.y) + i * 4.2 * s - s, span * 2, 2.2 * s);
      }
    }
    for (const water of city.waters) {
      const grd = g.createLinearGradient(0, Y(water.y), 0, Y(water.y + water.h));
      grd.addColorStop(0, '#9fd8ea');
      grd.addColorStop(1, '#1f7ea0');
      g.fillStyle = grd;
      g.fillRect(X(water.x), Y(water.y), water.w * s, water.h * s);
      g.fillStyle = '#e7d3b0';
      g.fillRect(X(water.x), Y(water.y) - 6, water.w * s, 8);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  function build(state) {
    for (const group of byId.values()) {
      props.remove(group);
      group.traverse((n) => { if (n.geometry) n.geometry.dispose(); });
    }
    byId.clear();
    if (ground.material.map) ground.material.map.dispose();
    const tex = paintGround(state.city);
    ground.material.map = tex;
    ground.material.color.set('#ffffff');
    ground.material.needsUpdate = true;
    ground.scale.set(state.city.world, state.city.world, 1);
    ground.position.set(state.city.world / 2, 0, state.city.world / 2);
    for (const obj of state.objects) addProp(obj);
    built = state;
    camReady = false;
  }

  function addProp(obj) {
    const group = makeProp(obj, geo, lambert, winMat);
    group.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = obj.tier >= 2 || obj.group === 'vehicle' || obj.group === 'plant';
        n.receiveShadow = true;
        n.layers.set(0);
      }
    });
    props.add(group);
    byId.set(obj.id, group);
  }

  function placeHoles(state) {
    const list = [state.hole, ...state.rivals.filter((r) => r.down <= 0)];
    const skin = skinById(state.skin);
    for (let i = 0; i < 6; i++) {
      const h = list[i];
      const on = !!h;
      masks[i].visible = on;
      shafts[i].visible = on;
      floors[i].visible = on;
      rims[i].visible = on;
      if (!on) continue;
      const r = Math.max(1, h.displayR);
      const depth = Math.max(48, r * 1.35);
      masks[i].position.set(h.x, 0.15, h.y);
      masks[i].scale.set(r, r, r);
      shafts[i].position.set(h.x, -depth / 2, h.y);
      shafts[i].scale.set(r, depth, r);
      floors[i].position.set(h.x, -depth + 0.4, h.y);
      floors[i].scale.set(r * 0.92, r * 0.92, 1);
      rims[i].position.set(h.x, 0.35, h.y);
      rims[i].scale.set(r, r, r);
      const colour = h.isPlayer ? skin.rim : h.colour;
      rims[i].material.color.set(colour);
      rims[i].material.emissive = rims[i].material.emissive || new THREE.Color();
      rims[i].material.emissive.set(colour);
      rims[i].material.emissiveIntensity = state.combo >= 2 && h.isPlayer ? 0.35 : 0.05;
    }
  }

  function placeProps(state, time) {
    const live = new Set();
    for (const obj of state.objects) {
      live.add(obj.id);
      let group = byId.get(obj.id);
      if (!group) {
        addProp(obj);
        group = byId.get(obj.id);
      }
      const bob = obj.group === 'person' && obj.phase === 'idle' ? Math.sin(time * 8 + obj.id) * 0.35 : 0;
      const wob = obj.wobble > 0 ? Math.sin(time * 22 + obj.id) * obj.wobble * 0.16 : 0;
      group.position.set(obj.x, obj.py + bob, obj.y);
      YAW.setFromAxisAngle(UP, -obj.facing);
      if ((obj.phase === 'fall' || obj.phase === 'pull') && obj.tilt > 0.01 && obj.eater) {
        const dx = obj.eater.x - obj.x;
        const dz = obj.eater.y - obj.y;
        const len = Math.hypot(dx, dz) || 1;
        AXIS.set(dz / len, 0, -dx / len);
        TIP.setFromAxisAngle(AXIS, obj.tilt);
        NOSE.set(dx / len, 0, dz / len);
        ROLL.setFromAxisAngle(NOSE, obj.roll);
        group.quaternion.copy(TIP).multiply(ROLL).multiply(YAW);
      } else {
        YAW.setFromAxisAngle(UP, -obj.facing + wob);
        group.quaternion.copy(YAW);
      }
    }
    for (const [id, group] of byId) {
      if (live.has(id)) continue;
      props.remove(group);
      group.traverse((n) => { if (n.geometry && n.geometry !== geo.box && !n.geometry.shared) n.geometry.dispose(); });
      byId.delete(id);
    }
  }

  function frameCamera(state, time, menu) {
    const h = state.hole;
    const pitch = 52 * Math.PI / 180;
    const dist = h.displayR * 2.35 + (menu ? 210 : 32);
    const height = Math.sin(pitch) * dist;
    const back = Math.cos(pitch) * dist;
    const sh = state.shake || 0;
    const amp = (h.displayR * 0.012 + 0.35) * (sh / 10);
    const tx = h.x + Math.sin(time * 42) * amp;
    const tz = h.y + back + Math.cos(time * 36) * amp * 0.6;
    const ty = height + Math.sin(time * 33) * amp * 0.4;
    camAim.set(tx, ty, tz);
    if (!camReady) {
      camera.position.copy(camAim);
      camReady = true;
    } else camera.position.lerp(camAim, menu ? 0.12 : 0.2);
    const ahead = menu ? -back * 0.55 : h.displayR * 0.05;
    camera.lookAt(h.x, menu ? 0 : Math.min(4, h.displayR * 0.04), h.y - ahead);
    const farFog = dist * 4.2 + 200;
    scene.fog.near = dist * 0.85;
    scene.fog.far = farFog;
    const span = h.displayR * 3.2 + 50;
    sun.position.set(h.x - span, span * 1.5, h.y + span * 0.45);
    sun.target.position.set(h.x, 0, h.y);
    const cam = sun.shadow.camera;
    cam.left = -span;
    cam.right = span;
    cam.top = span;
    cam.bottom = -span;
    cam.updateProjectionMatrix();
  }

  function renderPasses() {
    const layers = camera.layers;
    renderer.clear(true, true, true);
    layers.set(2);
    renderer.render(scene, camera);
    layers.set(1);
    renderer.render(scene, camera);
    layers.set(3);
    renderer.render(scene, camera);
    layers.set(0);
    renderer.render(scene, camera);
  }

  const pops = document.getElementById('pops');

  return {
    resize() {
      const w = canvas.clientWidth || 2;
      const h = canvas.clientHeight || 2;
      const pr = Math.min(2, window.devicePixelRatio || 1);
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    },
    groundPoint(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const ok = raycaster.ray.intersectPlane(groundPlane, hit);
      if (!ok) return null;
      return { x: hit.x, y: hit.z };
    },
    show(state, time, menu) {
      if (!state) return;
      if (built !== state) build(state);
      placeHoles(state);
      placeProps(state, time);
      frameCamera(state, time, menu);
      renderPasses();
      paintPops(pops, state, camera, canvas);
    }
  };
}

function paintPops(el, state, camera, canvas) {
  if (!el) return;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const v = new THREE.Vector3();
  let html = '';
  for (const p of state.popups) {
    v.set(p.x, 6 + (0.85 - p.life) * 10, p.y);
    v.project(camera);
    if (v.z > 1) continue;
    const x = (v.x * 0.5 + 0.5) * w;
    const y = (-v.y * 0.5 + 0.5) * h;
    const color = p.kind === 'hurt' ? '#ffb4a8' : p.kind === 'combo' ? '#d6ff00' : '#fffaf2';
    html += '<span class="pop" style="left:' + x.toFixed(0) + 'px;top:' + y.toFixed(0) + 'px;color:' + color + ';opacity:' + Math.max(0, p.life).toFixed(2) + '">' + escapeText(p.text) + '</span>';
  }
  el.innerHTML = html;
}

function escapeText(s) {
  return String(s).replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));
}

function roundRect(g, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}

function sharedGeos() {
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  box.shared = true;
  return { box };
}

function makeProp(obj, geo, lambert, winMat) {
  const g = new THREE.Group();
  const pal = PAL[obj.variant % PAL.length];
  const kind = obj.kind;
  if (kind === 'cone') cone(g, obj, lambert);
  else if (kind === 'bollard') bollard(g, lambert);
  else if (kind === 'hydrant') hydrant(g, lambert);
  else if (kind === 'bin') bin(g, obj, lambert);
  else if (kind === 'sign') sign(g, obj, lambert);
  else if (kind === 'pedestrian') person(g, obj, lambert);
  else if (kind === 'bush') bush(g, lambert);
  else if (kind === 'bench') bench(g, lambert);
  else if (kind === 'lamp') lamp(g, obj, lambert);
  else if (kind === 'letterbox') post(g, lambert);
  else if (kind === 'stall') stall(g, obj, lambert);
  else if (kind === 'scooter') scooter(g, obj, lambert);
  else if (kind === 'fence') fence(g, lambert);
  else if (kind === 'hedge') hedge(g, lambert);
  else if (kind === 'tree') tree(g, obj, lambert);
  else if (kind === 'car' || kind === 'taxi' || kind === 'van' || kind === 'bus' || kind === 'lorry') vehicle(g, obj, lambert);
  else if (kind === 'busstop') busStop(g, lambert);
  else if (kind === 'phonebox') phone(g, lambert);
  else if (kind === 'kiosk') shopMesh(g, obj, lambert, winMat, true);
  else if (kind === 'house') house(g, obj, lambert, winMat);
  else if (kind === 'shop') shopMesh(g, obj, lambert, winMat, false);
  else if (kind === 'fountain') fountain(g, lambert);
  else if (kind === 'statue') statue(g, lambert);
  else if (kind === 'crane') crane(g, obj, lambert);
  else if (kind === 'mast') mast(g, obj, lambert);
  else if (kind === 'stadium') stadium(g, obj, lambert, pal);
  else if (kind === 'clock') tower(g, obj, lambert, winMat, true);
  else block(g, obj, lambert, winMat, pal);
  return g;
}

function addBox(g, w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}

function cone(g, obj, lambert) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(5.5, obj.h, 7), lambert(obj.variant % 2 ? '#ff9a1f' : '#ffd23a'));
  m.position.y = obj.h / 2;
  g.add(m);
  addBox(g, 11, 1.4, 1.4, lambert('#ffffff'), 0, 4, 0);
}

function bollard(g, lambert) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 12, 8), lambert('#2c2c2c'));
  pole.position.y = 6;
  g.add(pole);
  addBox(g, 5.2, 1.6, 5.2, lambert('#ffffff'), 0, 9, 0);
  addBox(g, 5.2, 1.4, 5.2, lambert('#ffb703'), 0, 3, 0);
}

function hydrant(g, lambert) {
  const body = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3, 10, 8), lambert('#e23b3b'));
  body.position.y = 5;
  g.add(body);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), lambert('#f2f2f2'));
  cap.position.y = 11;
  g.add(cap);
  addBox(g, 8, 1.4, 1.4, lambert('#b42323'), 0, 7, 0);
}

function bin(g, obj, lambert) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.4, 12, 10), lambert(obj.variant % 2 ? '#2f6f4e' : '#3d4c5c'));
  m.position.y = 6;
  g.add(m);
  addBox(g, 11, 1.2, 11, lambert('#d5d8de'), 0, 12, 0);
}

function sign(g, obj, lambert) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, obj.h, 6), lambert('#8d8a84'));
  pole.position.y = obj.h / 2;
  g.add(pole);
  addBox(g, 14, 8, 1.2, lambert(obj.variant % 2 ? '#2457c5' : '#1f7a43'), 0, obj.h - 2, 0);
}

function person(g, obj, lambert) {
  const shirt = ['#e23b3b', '#3d7ee8', '#f4f4f6', '#2f9e6b', '#f08a24', '#6b5bd6'][obj.variant % 6];
  addBox(g, 3.2, 5.5, 2.2, lambert(shirt), 0, 3.2, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 6), lambert('#f3c8a4'));
  head.position.y = 10;
  g.add(head);
  addBox(g, 1.1, 3.4, 1.1, lambert('#3a2a22'), -0.8, 0, 0);
  addBox(g, 1.1, 3.4, 1.1, lambert('#3a2a22'), 0.8, 0, 0);
}

function bush(g, lambert) {
  const a = new THREE.Mesh(new THREE.SphereGeometry(5, 8, 6), lambert('#3e8f3a'));
  a.position.y = 4;
  g.add(a);
  const b = new THREE.Mesh(new THREE.SphereGeometry(3.4, 8, 6), lambert('#67c45a'));
  b.position.set(2, 6, 1);
  g.add(b);
}

function bench(g, lambert) {
  addBox(g, 22, 1.4, 7, lambert('#c9844a'), 0, 3.2, 0);
  addBox(g, 22, 6, 1.2, lambert('#a86b38'), 0, 4.2, -3);
  addBox(g, 1.4, 3.4, 1.4, lambert('#8a5a32'), -9, 0, 2);
  addBox(g, 1.4, 3.4, 1.4, lambert('#8a5a32'), 9, 0, 2);
}

function lamp(g, obj, lambert) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, obj.h, 6), lambert('#4b5563'));
  pole.position.y = obj.h / 2;
  g.add(pole);
  addBox(g, 10, 0.8, 0.8, lambert('#4b5563'), 4, obj.h - 1, 0);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), lambert('#ffe7a8', { emissive: '#ffe7a8', emissiveIntensity: 0.6 }));
  bulb.position.set(8, obj.h, 0);
  g.add(bulb);
}

function post(g, lambert) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 16, 10), lambert('#d21f2b'));
  m.position.y = 8;
  g.add(m);
  addBox(g, 4, 1.2, 0.4, lambert('#f2d15a'), 0, 10, 3.4);
}

function stall(g, obj, lambert) {
  addBox(g, 22, 8, 12, lambert('#c9844a'), 0, 0, 0);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(16, 8, 4), lambert(obj.variant % 2 ? '#e23b3b' : '#2f6fed'));
  roof.position.y = 12;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
}

function scooter(g, obj, lambert) {
  const col = ['#e23b3b', '#3d7ee8', '#22262c', '#f5c400'][obj.variant % 4];
  addBox(g, 14, 3, 4, lambert(col), 0, 2.2, 0);
  const w = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 1.2, 8), lambert('#222'));
  w.rotation.z = Math.PI / 2;
  w.position.set(-5, 2, 0);
  g.add(w);
  const w2 = w.clone();
  w2.position.x = 6;
  g.add(w2);
  addBox(g, 1, 6, 1, lambert('#d9dde3'), 5, 4, 0);
}

function fence(g, lambert) {
  for (let i = -3; i <= 3; i++) addBox(g, 1.1, 10, 1.1, lambert('#d8d2c6'), i * 4, 0, 0);
  addBox(g, 26, 1, 1, lambert('#d8d2c6'), 0, 7, 0);
  addBox(g, 26, 1, 1, lambert('#d8d2c6'), 0, 3, 0);
}

function hedge(g, lambert) {
  addBox(g, 28, 10, 8, lambert('#2f8a3e'), 0, 0, 0);
  addBox(g, 22, 4, 6, lambert('#46a854'), 0, 9, 0);
}

function tree(g, obj, lambert) {
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 16, 6), lambert('#6b4428'));
  trunk.position.y = 8;
  g.add(trunk);
  const greens = ['#2f8a3a', '#3e9a44', '#49a84c'];
  const a = new THREE.Mesh(new THREE.SphereGeometry(9, 10, 8), lambert(greens[obj.variant % 3]));
  a.position.y = 22;
  g.add(a);
  const b = new THREE.Mesh(new THREE.SphereGeometry(6.5, 8, 6), lambert('#49a84c'));
  b.position.set(-4, 18, 2);
  g.add(b);
  const c = new THREE.Mesh(new THREE.SphereGeometry(5.5, 8, 6), lambert('#2f8a3a'));
  c.position.set(4, 17, -1);
  g.add(c);
}

function vehicle(g, obj, lambert) {
  const kind = obj.kind;
  const len = obj.r * (kind === 'bus' || kind === 'lorry' ? 1.15 : 0.9);
  const wid = kind === 'bus' ? 16 : kind === 'lorry' ? 16 : 12;
  const tall = kind === 'bus' ? 16 : kind === 'van' ? 12 : 7;
  let body = ['#e23b3b', '#3d7ee8', '#f4f4f6', '#2f9e6b', '#f08a24', '#6b5bd6', '#22262c'][obj.variant % 7];
  if (kind === 'taxi') body = '#f5c400';
  if (kind === 'bus') body = '#d21f2b';
  if (kind === 'lorry') body = '#f4f4f6';
  addBox(g, len, tall, wid, lambert(body), 0, 2.2, 0);
  if (kind === 'bus') addBox(g, len * 0.92, 8, wid * 0.92, lambert('#b41922'), 0, tall + 1.6, 0);
  else if (kind === 'lorry') {
    addBox(g, len * 0.62, 12, wid * 0.95, lambert('#94a3b8'), len * 0.12, 2.2, 0);
    addBox(g, len * 0.28, 10, wid * 0.8, lambert('#2457c5'), -len * 0.34, 2.2, 0);
  } else addBox(g, len * 0.42, tall * 0.7, wid * 0.82, lambert(kind === 'taxi' ? '#1f2937' : '#d7ecf8'), -len * 0.02, tall + 1.4, 0);
  const wheel = new THREE.CylinderGeometry(2.3, 2.3, 1.4, 8);
  const wmat = lambert('#1f2937');
  for (const [x, z] of [[-len * 0.32, wid * 0.48], [len * 0.32, wid * 0.48], [-len * 0.32, -wid * 0.48], [len * 0.32, -wid * 0.48]]) {
    const m = new THREE.Mesh(wheel, wmat);
    m.rotation.z = Math.PI / 2;
    m.position.set(x, 2.3, z);
    g.add(m);
  }
}

function busStop(g, lambert) {
  addBox(g, 1.2, 16, 1.2, lambert('#6b7280'), -8, 0, 0);
  addBox(g, 1.2, 16, 1.2, lambert('#6b7280'), 8, 0, 0);
  addBox(g, 20, 1.2, 8, lambert('#dbe7ef'), 0, 16, 0);
  addBox(g, 20, 1.4, 8, lambert('#ef4444'), 0, 17.2, 0);
}

function phone(g, lambert) {
  addBox(g, 10, 22, 10, lambert('#d21f2b'), 0, 0, 0);
  addBox(g, 6, 12, 0.4, lambert('#f8e7c2'), 0, 6, 5);
  addBox(g, 11, 1.4, 11, lambert('#f2d15a'), 0, 22, 0);
}

function house(g, obj, lambert, winMat) {
  const w = obj.r * 1.15;
  const h = obj.h;
  const pack = winMat(PAL[obj.variant % PAL.length][0], PAL[obj.variant % PAL.length][3], PAL[obj.variant % PAL.length][2]);
  addBox(g, w, h, w * 0.8, pack.mat, 0, 0, 0);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.72, h * 0.42, 4), pack.roofMat);
  roof.position.y = h + h * 0.18;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  addBox(g, w * 0.16, h * 0.28, 1, lambert('#5b3a28'), 0, 0, w * 0.4);
}

function shopMesh(g, obj, lambert, winMat, tiny) {
  const w = tiny ? 24 : obj.r * 1.1;
  const h = tiny ? 22 : obj.h;
  const pack = winMat('#f3efe6', '#d7ecf8', '#a39c90');
  addBox(g, w, h, w * 0.7, pack.mat, 0, 0, 0);
  addBox(g, w * 0.9, 2, w * 0.75, lambert(obj.variant % 2 ? '#e23b3b' : '#2f6fed'), 0, h * 0.62, 0);
  addBox(g, w * 0.5, h * 0.22, 0.6, lambert('#d7ecf8'), 0, h * 0.4, w * 0.35);
}

function fountain(g, lambert) {
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(14, 16, 4, 16), lambert('#d9d3c8'));
  bowl.position.y = 2;
  g.add(bowl);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(10, 10, 1.2, 16), lambert('#7ec8e3'));
  water.position.y = 4;
  g.add(water);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 10, 8), lambert('#c9c2b4'));
  stem.position.y = 8;
  g.add(stem);
  const top = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 6), lambert('#c9e8f4'));
  top.position.y = 14;
  g.add(top);
}

function statue(g, lambert) {
  addBox(g, 10, 3, 10, lambert('#d2cbbf'), 0, 0, 0);
  addBox(g, 3.2, 10, 3.2, lambert('#d2cbbf'), 0, 3, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), lambert('#d2cbbf'));
  head.position.y = 16;
  g.add(head);
}

function crane(g, obj, lambert) {
  addBox(g, 4, obj.h, 4, lambert('#f0b429'), 0, 0, 0);
  addBox(g, obj.r * 0.9, 3, 3, lambert('#f0b429'), obj.r * 0.2, obj.h - 2, 0);
  addBox(g, 10, 6, 6, lambert('#c4841a'), -6, obj.h - 4, 0);
  addBox(g, 3, obj.h * 0.4, 3, lambert('#64748b'), obj.r * 0.45, obj.h * 0.45, 0);
  addBox(g, 6, 4, 6, lambert('#e23b3b'), obj.r * 0.45, obj.h * 0.42, 0);
}

function mast(g, obj, lambert) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.6, obj.h, 6), lambert('#d5d8de'));
  pole.position.y = obj.h / 2;
  g.add(pole);
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 1.2, 12), lambert('#9aa3af'));
  dish.rotation.z = 0.6;
  dish.position.set(4, obj.h * 0.62, 0);
  g.add(dish);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(1.8, 8, 6), lambert('#e23b3b'));
  tip.position.y = obj.h;
  g.add(tip);
}

function stadium(g, obj, lambert, pal) {
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(obj.r * 0.72, obj.r * 0.8, 18, 24), lambert(pal[0]));
  bowl.position.y = 9;
  g.add(bowl);
  const field = new THREE.Mesh(new THREE.CylinderGeometry(obj.r * 0.4, obj.r * 0.4, 4, 20), lambert('#67c45a'));
  field.position.y = 16;
  g.add(field);
}

function tower(g, obj, lambert, winMat, clock) {
  block(g, obj, lambert, winMat, PAL[obj.variant % PAL.length]);
  if (!clock) return;
  const face = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 2, 16), lambert('#f7f4ee'));
  face.rotation.x = Math.PI / 2;
  face.position.set(0, obj.h * 0.72, obj.r * 0.55);
  g.add(face);
}

function block(g, obj, lambert, winMat, pal) {
  const w = obj.r * 1.25;
  const d = obj.r * 0.9;
  const h = obj.h;
  const pack = winMat(pal[0], pal[3], pal[2]);
  addBox(g, w, h, d, pack.mat, 0, 0, 0);
  addBox(g, w * 0.7, 3, d * 0.7, pack.roofMat, 0, h, 0);
  if (obj.tier >= 5 && obj.variant % 2 === 0) {
    addBox(g, w * 0.16, 5, d * 0.16, lambert('#d9dde3'), w * 0.15, h + 2, 0);
    addBox(g, w * 0.1, 3.5, d * 0.12, lambert('#d9dde3'), -w * 0.18, h + 2, d * 0.1);
  }
  if (obj.tier >= 6) {
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 16, 5), lambert('#d5d8de'));
    ant.position.y = h + 11;
    g.add(ant);
  }
}
