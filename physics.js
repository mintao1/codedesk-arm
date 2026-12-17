// 浏览器内的 MuJoCo 运行器：与本地 Python 版 physics.py 共用同一份 MJCF 与动作表。
import loadMujoco from './lib/mujoco.js';

const DT = .001;          // 物理步长，秒
const FPS = 50;           // 回放帧率
const HOME = [-.061, .066, .173];
const START = -.09;       // 书本初始中心 x，米
const GOAL = .145;        // 书本目标中心 x，米
const HEIGHT = .045;      // 杯壁半高
const RADIUS = .028;      // 杯底半径
const CAMERA = [-.118, -.180];

const PLANS = {
  fast: ['直接抽书', .26, null],
  slow: ['缓慢抽书', 1.60, null],
  near: ['移杯至前方', .84, [-.023, -.133]],
  left: ['移杯至左侧', .84, [-.258, .060]],
};

let mujoco = null;

// 自行下载 wasm 以便显示进度；失败时退回模块内置的加载方式。
async function fetchEngine(onProgress) {
  try {
    const res = await fetch(new URL('./lib/mujoco.wasm', import.meta.url));
    if (!res.ok) throw new Error(res.status + '');
    const total = Number(res.headers.get('content-length')) || 0;
    if (res.body && total && onProgress) {
      const reader = res.body.getReader();
      const chunks = [];
      let got = 0, read;
      while (!(read = await reader.read()).done) {
        chunks.push(read.value);
        got += read.value.length;
        onProgress(Math.min(1, got / total));
      }
      const binary = new Uint8Array(got);
      let off = 0;
      for (const c of chunks) { binary.set(c, off); off += c.length; }
      return binary;
    }
    return new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    console.warn('物理引擎下载失败，改用模块内置加载', e);
    return null;
  }
}

export async function initPhysics(onProgress) {
  if (mujoco) return mujoco;
  const binary = await fetchEngine(onProgress);
  mujoco = await loadMujoco(binary
    ? { wasmBinary: binary }
    : { locateFile: (p) => new URL('./lib/' + p, import.meta.url).href });
  return mujoco;
}

export function version() {
  return mujoco ? mujoco.mj_versionString() : '';
}

const round = (v, n) => { const f = 10 ** n; return Math.round(v * f + (v >= 0 ? 1e-9 : -1e-9)) / f; };

export function parseWorld(data) {
  const keys = ['offset', 'friction', 'zone', 'fixed'];
  if (!data || typeof data !== 'object' || Object.keys(data).some((k) => !keys.includes(k)))
    throw new Error('无法识别场景参数');
  const w = { offset: data.offset, friction: data.friction, zone: data.zone, fixed: data.fixed };
  if (!Number.isInteger(w.offset) || w.offset < -55 || w.offset > 30
      || typeof w.friction !== 'number' || !(w.friction >= .08 && w.friction <= 1.2)
      || !Number.isInteger(w.zone) || w.zone < 0 || w.zone > 180
      || typeof w.fixed !== 'boolean')
    throw new Error('场景参数超出实验范围');
  return w;
}

export function compileWorld(w) {
  const verts = [];
  for (const [z, r] of [[-HEIGHT, RADIUS], [HEIGHT, .031]])
    for (let i = 0; i < 24; i++)
      verts.push(`${round(r * Math.cos(i * Math.PI / 12), 7)} ${round(r * Math.sin(i * Math.PI / 12), 7)} ${z}`);
  return `<mujoco model="CodeDesk">
  <option timestep="${DT}" gravity="0 0 -9.81" cone="elliptic" integrator="implicitfast"/>
  <default>
    <geom solref=".005 1" friction=".45 .002 .0001" condim="3"/>
  </default>
  <asset><mesh name="cup_shell" vertex="${verts.join(' ')}"/></asset>
  <worldbody>
    <geom name="desk" type="box" size=".355 .23 .018" pos="0 0 -.018"/>
    <geom name="camera" contype="3" conaffinity="3" type="box" size=".040 .030 .032" pos="${CAMERA[0]} ${CAMERA[1]} .032"/>
    <body name="book" pos="${START} 0 .010">
      <joint name="rail" type="slide" axis="1 0 0"/>
      <geom name="cover" contype="2" conaffinity="2" mass=".18" type="box" size=".09 .055 .010" rgba=".08 .29 .8 1"/>
    </body>
    <body name="tool" mocap="true" pos="${START + w.offset / 1000} 0 .065"/>
    <body name="cup" pos="${START + w.offset / 1000} 0 .065">
      <freejoint/>
      <geom name="ceramic" type="mesh" mesh="cup_shell" mass=".065"/>
    </body>
  </worldbody>
  <contact>
    <pair geom1="cover" geom2="ceramic" condim="3" solref=".005 1"
          friction="${w.friction} ${w.friction} .002 .0001 .0001"/>
  </contact>
  <equality>
    <weld body1="tool" body2="cup" active="false" solref=".004 1" torquescale=".05"/>
  </equality>
</mujoco>`;
}

const smooth = (u) => u * u * u * (10 + u * (-15 + 6 * u));

// 分段平滑的夹具目标轨迹。只有书本和临时夹持被驱动。
function schedule(w, pid) {
  const [, seconds, dest] = PLANS[pid];
  const steps = [];
  const add = (name, duration, xyz, gap, hold = false, pull = false) =>
    steps.push({ name, count: Math.round(duration / DT), end: xyz, gap, hold, pull });
  const x = START + w.offset / 1000;
  if (dest) {
    add('接近空杯', .56, [x, 0, .065], .090);
    add('合拢夹具', .16, [x, 0, .065], .060);
    add('提起空杯', .40, [x, 0, .149], .060, true);
    add('转移空杯', .62, [...dest, .149], .060, true);
    add('放下空杯', .46, [...dest, .0455], .060, true);
    add('释放空杯', .16, [...dest, .0455], .095);
    add('抬升夹具', .38, [...dest, .16], .126);
  }
  add('对准书边', .48, [START + .075, 0, .151], .135);
  add('接近书本', .38, [START + .075, 0, .012], .135);
  add('合拢夹具', .14, [START + .075, 0, .012], .110);
  add('向右抽书', seconds, [GOAL + .075, 0, .012], .110, false, true);
  add('释放书本', .16, [GOAL + .075, 0, .012], .14);
  add('抬升夹具', .40, [GOAL + .075, 0, .148], .14);
  add('稳定观察', 1., [GOAL + .075, 0, .148], .14);
  return steps;
}

// 轴对齐矩形占地到相机矩形占地的间隙，米。
function clearance(x, y, rx, ry) {
  return Math.hypot(Math.max(0, Math.abs(x - CAMERA[0]) - .040 - rx),
                    Math.max(0, Math.abs(y - CAMERA[1]) - .030 - ry));
}

function simulate(w0, pid, actual = false) {
  if (!mujoco) throw new Error('物理引擎尚未就绪');
  if (!(pid in PLANS)) throw new Error('未知方案');
  const w = actual ? { ...w0, friction: round(w0.friction * 1.12, 5) } : w0;
  const model = mujoco.MjModel.from_xml_string(compileWorld(w));
  model.opt.timestep = DT;
  const data = new mujoco.MjData(model);
  try {
    for (let i = 0; i < Math.round(.30 / DT); i++) mujoco.mj_step(model, data);
    const toolBody = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_BODY.value, 'tool');
    const tid = model.body_mocapid[toolBody];
    const camera = mujoco.mj_name2id(model, mujoco.mjtObj.mjOBJ_GEOM.value, 'camera');
    const dest = PLANS[pid][2];
    const x0 = START + w0.offset / 1000;
    const frames = [], phases = [], reasons = {};
    let start = HOME.slice(), gap = .135, elapsed = 0, bx = START, released = false;
    let maxAngle = 0, maxShift = 0, maxDrift = 0;
    const stride = Math.round(1 / FPS / DT);
    const reject = (msg) => { if (!(msg in reasons)) reasons[msg] = round(elapsed * DT, 4); };

    // 帧字段：杯心 xyz（毫米）、四元数 wxyz、书本 x（毫米）、夹爪 xyz（毫米）、开合（毫米）、倾角、拖动距离。
    const sample = (q, tool, opening, angle, shift) => {
      frames.push([round(q[1] * 1000, 3), round(q[2] * 1000, 3), round(q[3] * 1000, 3),
        round(q[4], 6), round(q[5], 6), round(q[6], 6), round(q[7], 6), round(bx * 1000, 3),
        round(tool[0] * 1000, 3), round(tool[1] * 1000, 3), round(tool[2] * 1000, 3),
        round(opening * 1000, 2), round(angle, 2), round(shift, 2)]);
    };

    sample(data.qpos, start, gap, 0, 0);
    for (const step of schedule(w0, pid)) {
      phases.push([round(elapsed * DT, 3), step.name]);
      data.eq_active[0] = step.hold ? 1 : 0;
      if (step.name === '释放空杯') {
        released = true;
        if (clearance(dest[0], dest[1], 0, 0) - .031 < w.zone / 1000) reject('杯子落点进入相机禁区');
      }
      for (let j = 1; j <= step.count; j++) {
        const u = smooth(j / step.count);
        const tool = start.map((s, i) => s + u * (step.end[i] - s));
        const opening = gap + u * (step.gap - gap);
        if (step.hold) {
          const mp = data.mocap_pos;
          mp[3 * tid] = tool[0]; mp[3 * tid + 1] = tool[1]; mp[3 * tid + 2] = tool[2];
        }
        const nextX = step.pull ? START + u * (GOAL - START) : bx;
        const qp = data.qpos, qv = data.qvel;
        // 书本沿导轨被驱动：同时给定位置与速度，摩擦才会作用在杯子上。
        qp[0] = bx - START;
        qv[0] = (nextX - bx) / DT;
        mujoco.mj_step(model, data);
        bx = nextX;
        elapsed += 1;
        const q = data.qpos;
        const x = q[1], y = q[2], z = q[3], qx = q[5], qy = q[6];
        const angle = Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (qx * qx + qy * qy)))) * 180 / Math.PI;
        const shift = Math.hypot(x - x0, y) * 1000;
        maxAngle = Math.max(angle, maxAngle);
        maxShift = Math.max(shift, maxShift);
        if (!dest || released) {
          const ref = dest || [x0, 0];
          maxDrift = Math.max(maxDrift, Math.hypot(x - ref[0], y - ref[1]) * 1000);
        }
        if (angle > 5) reject('杯身倾角超过 5°');
        if (w.fixed && (shift > 2 || Math.abs(z - .065) > .002 || angle > 2)) reject('杯子未保持原位');
        if (maxDrift > 15) reject('杯子意外偏移超过 15 mm');
        if (z < .025) reject('杯子失稳或掉落');
        if (data.ncon > 0) {
          const contacts = data.contact;
          for (let k = 0; k < contacts.size(); k++) {
            const c = contacts.get(k);
            if (c && (c.geom1 === camera || c.geom2 === camera)) { reject('碰到相机'); break; }
          }
          contacts.delete();
        }
        if (elapsed % stride === 0) sample(q, tool, opening, angle, shift);
      }
      start = step.end.slice(); gap = step.gap;
    }
    if (Math.abs(bx - GOAL) > .02) reject('书本未进入目标区');
    if (clearance(bx, 0, .09, .055) < w.zone / 1000) reject('书本落点进入相机禁区');
    const qEnd = data.qpos;
    if (dest && clearance(qEnd[1], qEnd[2], 0, 0) - .031 < w.zone / 1000) reject('杯子落点进入相机禁区');
    const v = data.qvel;
    if (Math.hypot(v[1], v[2], v[3]) > .005 || Math.hypot(v[4], v[5], v[6]) > .10)
      reject('观察结束时杯子未静止');
    if (!Number.isFinite(qEnd[1]) || Math.abs(data.time - (.3 + elapsed * DT)) > .01)
      throw new Error('仿真不稳定，请重置场景');
    return { id: pid, name: PLANS[pid][0], ok: !Object.keys(reasons).length, reasons, frames, phases,
      duration: round(elapsed * DT, 3), peak: round(maxAngle, 2), shift: round(maxShift, 2),
      drift: round(maxDrift, 2), dest, friction: w.friction, fps: FPS };
  } finally {
    model.delete(); data.delete();
  }
}

export function plan(w) {
  const runs = Object.keys(PLANS).map((pid) => simulate(w, pid));
  // 先满足约束，再按少搬物品、移杯距离短、用时少排序。
  const cost = (r) => {
    const dist = r.dest ? Math.hypot(w.offset / 1000 + START - r.dest[0], -r.dest[1]) : 0;
    return [r.dest ? 1 : 0, dist, r.duration, r.peak];
  };
  const ok = runs.filter((r) => r.ok);
  ok.sort((a, b) => { const ca = cost(a), cb = cost(b);
    for (let i = 0; i < ca.length; i++) if (ca[i] !== cb[i]) return ca[i] - cb[i];
    return 0; });
  const best = ok[0] ? ok[0].id : null;
  return { world: w, runs, best, version: version(), xml: compileWorld(w) };
}

export function execute(w) {
  const p = plan(w);
  if (!p.best) throw new Error('当前没有满足条件的方案');
  return simulate(w, p.best, true);
}
