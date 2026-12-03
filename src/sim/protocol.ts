// What the page and its background workers say to each other (src/sim/simWorker.ts does the work).
import type { Project } from '../core/model';
import type { AirProps, AirLoad } from '../core/air';
import type { Vec3 } from '../core/math';
import type { DriveReading, SpringReading, TorsionReading } from './runtime';
import type { LineReading } from './lines';
import type { TunnelReading, TunnelSetup } from './windTunnel';

export type ToWorker =
  /** build the world and get ready to play; `run` numbers this Play, so late answers of an older one are ignored */
  | { t: 'play'; run: number; project: Project; gravity: number; ground: boolean; air: (AirProps & { wind: Vec3 }) | null; /** hold the model in the wind tunnel (sim/windTunnel.ts) */ tunnel?: TunnelSetup | null }
  /** the tunnel's wind speed while playing, m/s */
  | { t: 'tunnelSpeed'; speed: number }
  /** move on by this much simulated time (s), as far as the time budget allows (paused: one step, or posing by hand) */
  | { t: 'advance'; dt: number }
  /** keep moving on by itself at `speed` simulated seconds per real second, sending poses as it goes, until 'stop' */
  | { t: 'run'; speed: number } | { t: 'stop' }
  | { t: 'grab'; part: string; point: Vec3 } | { t: 'pull'; target: Vec3 } | { t: 'release' }
  /** tell a motor or servo what to do (Device.set), or switch it on or off */
  | { t: 'drive'; id: string; set: number; on: boolean }
  | { t: 'reset' }
  /** air on the whole model held still (World → Lift & drag) */
  | { t: 'air'; key: string; /** the same for models the air can't tell apart */ shape: string; project: Project; air: AirProps; wind: Vec3; about: Vec3 };

export interface ReadyInfo {
  /** bodies in the order their poses are sent */
  bodies: { id: string; anchored: boolean }[];
  /** every part: which body it belongs to and its matrix in that body's frame (mm, column-major) */
  parts: { id: string; body: number; local: number[] }[];
  warnings: string[];
}

export type FromWorker =
  | { t: 'progress'; run: number; text: string }
  | { t: 'ready'; run: number; info: ReadyInfo; poses: Float32Array }
  /** poses: 7 numbers per body (position mm, quaternion); `did` = simulated seconds done, `ms` = the time it took */
  | { t: 'poses'; run: number; poses: Float32Array; time: number; did: number; ms: number; hand: { from: Vec3; force: number } | null; drives: DriveReading[]; lines: LineReading[]; springs: SpringReading[]; torsions: TorsionReading[]; tunnel?: TunnelReading | null }
  | { t: 'error'; run: number; message: string }
  | { t: 'airResult'; key: string; load: Pick<AirLoad, 'F' | 'M'> | null };
