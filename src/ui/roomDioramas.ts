/**
 * Bespoke decoupled pixel-art room dioramas across all 9 rooms of the S.S. Synergy.
 *
 * Every room sits inside an aspect-locked 640x360 `.rstage` with:
 *  - Cut-out brass porthole glass backed by a clean static blue backing (`.rd-sea` / `.lp-sea`)
 *  - Offline pre-baked brightness & saturation grading (`filter: none` at runtime)
 *  - Ambient shipboard motion (swaying lamps/utensils/headsets, turning steam valves, live telemetry, steam & drips)
 *  - Water-level-aware Archimedes buoyant props (`b-skim`, `b-mid`, `b-high`, `b-flood`) driven strictly by `transform` & `opacity`.
 */

const DIORAMA_ROOMS = new Set<string>([
  'promenade', 'lounge', 'comms',
  'server', 'galley', 'platform',
  'infra', 'bilge', 'cargo',
]);

export function hasRoomDiorama(roomId: string): boolean {
  return DIORAMA_ROOMS.has(roomId);
}

let prefetchedRoomBgs = false;

/**
 * Prefetch and async-decode all 9 room background WebPs (~470 KB total) ahead of Voyage 1
 * (typically during the wave-wipe transition) so rooms never flash blank on first paint.
 */
export function prefetchRoomBackgrounds(): void {
  if (prefetchedRoomBgs || typeof Image === 'undefined') return;
  prefetchedRoomBgs = true;
  for (const id of DIORAMA_ROOMS) {
    const img = new Image();
    img.decoding = 'async';
    img.src = id === 'lounge' ? 'assets/rooms/lounge/bg.webp?v=3' : `assets/rooms/${id}/bg.webp?v=1`;
    if (typeof img.decode === 'function') {
      void img.decode().catch(() => undefined);
    }
  }
}

const LOUNGE_HTML = `<div class="rstage rstage-lounge" aria-hidden="true">
    <div class="lp-sea"></div>
    <img class="lp-bg" src="assets/rooms/lounge/bg.webp?v=3" alt="" />
    <div class="lp-screen"><i></i></div>
    <img class="lp-brain" src="assets/rooms/lounge/brain.webp?v=2" alt="" />
    <img class="lp-pend p-left" src="assets/rooms/lounge/pendant_left.webp?v=2" alt="" />
    <img class="lp-pend p-pair" src="assets/rooms/lounge/pendant_pair.webp?v=2" alt="" />
    <img class="lp-pend p-solo" src="assets/rooms/lounge/pendant_solo.webp?v=2" alt="" />
    <div class="lp-steam"><i></i><i></i></div>
    <img class="lp-papers" src="assets/rooms/lounge/papers.webp?v=2" alt="" />
    <img class="lp-stool" src="assets/rooms/lounge/stool.webp?v=2" alt="" />
    <img class="lp-trash" src="assets/rooms/lounge/trash.webp?v=2" alt="" />
    <img class="lp-mug" src="assets/rooms/lounge/mug.webp?v=2" alt="" />
    <img class="lp-beanbag" src="assets/rooms/lounge/beanbag.webp?v=2" alt="" />
    <div class="lp-power"></div>
  </div>`;

const ROOM_HTML: Record<string, string> = {
  lounge: LOUNGE_HTML,
  promenade: `<div class="rstage rstage-dio rstage-promenade" aria-hidden="true">
    <div class="rd-sea" style="left:27.344%;top:43.889%;width:4.688%;height:6.944%;"></div>
    <img class="rd-bg" src="assets/rooms/promenade/bg.webp?v=1" alt="" />
    <div class="rd-festoon"><i></i><b></b></div>
    <img class="rd-buoy b-high rd-peg" src="assets/rooms/promenade/buoy_l.webp?v=1" style="left:16.562%;top:44.444%;width:5.000%;height:8.889%;--kcqh:-0.40cqh;--kcqw:-0.23cqw;--cap:0px;--dx0:40%;--dx1:380%;--dx2:720%;--r0:-12deg;--r1:14deg;--fdx0:60%;--fdx1:880%;--fy0:-8cqh;--fy1:-22cqh;--fr0:-35deg;--fr1:45deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/promenade/chair_l.webp?v=1" style="left:18.750%;top:60.278%;width:7.031%;height:15.000%;--kcqh:19.58cqh;--kcqw:11.01cqw;--cap:max(1.5cqh,0.84cqw);--dx0:-30%;--dx1:140%;--dx2:310%;--r0:-14deg;--r1:9deg;--fdx0:-20%;--fdx1:480%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-28deg;--fr1:22deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/promenade/chair_m1.webp?v=1" style="left:41.875%;top:60.000%;width:8.594%;height:15.278%;--kcqh:19.47cqh;--kcqw:10.95cqw;--cap:max(1.5cqh,0.84cqw);--dx0:-150%;--dx1:30%;--dx2:190%;--r0:-11deg;--r1:12deg;--fdx0:-180%;--fdx1:260%;--fy0:-14cqh;--fy1:-26cqh;--fr0:24deg;--fr1:-20deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/promenade/chair_m2.webp?v=1" style="left:52.031%;top:61.944%;width:7.812%;height:13.333%;--kcqh:20.21cqh;--kcqw:11.37cqw;--cap:max(1.5cqh,0.84cqw);--dx0:140%;--dx1:-40%;--dx2:-210%;--r0:13deg;--r1:-10deg;--fdx0:210%;--fdx1:-290%;--fy0:-8cqh;--fy1:-22cqh;--fr0:-20deg;--fr1:28deg;" alt="" />
    <div class="rd-power"></div>
  </div>`,
  comms: `<div class="rstage rstage-dio rstage-comms" aria-hidden="true">
    <div class="rd-sea" style="left:21.406%;top:35.278%;width:7.500%;height:13.611%;"></div>
    <img class="rd-bg" src="assets/rooms/comms/bg.webp?v=1" alt="" />
    <div class="rd-radar"><i></i></div><div class="rd-steam" style="left:78.6%;top:56.8%;width:1.8%;height:4.6%"><i></i><i></i></div>
    <img class="rd-pend p1" src="assets/rooms/comms/headset_l.webp?v=1" style="left:25.000%;top:55.000%;width:3.750%;height:15.000%;" alt="" />
    <img class="rd-pend p2" src="assets/rooms/comms/headset_r.webp?v=1" style="left:29.688%;top:55.000%;width:3.594%;height:15.000%;" alt="" />
    <img class="rd-buoy b-high rd-peg" src="assets/rooms/comms/clipboard.webp?v=1" style="left:19.688%;top:56.667%;width:3.750%;height:8.889%;--kcqh:11.56cqh;--kcqw:6.50cqw;--cap:0px;--dx0:80%;--dx1:520%;--dx2:960%;--r0:-16deg;--r1:14deg;--fdx0:120%;--fdx1:1150%;--fy0:-6cqh;--fy1:-20cqh;--fr0:-32deg;--fr1:28deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/comms/box_l.webp?v=1" style="left:32.344%;top:71.944%;width:7.500%;height:12.778%;--kcqh:30.38cqh;--kcqw:17.09cqw;--cap:0px;--dx0:-40%;--dx1:160%;--dx2:360%;--r0:-9deg;--r1:8deg;--fdx0:-30%;--fdx1:520%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-18deg;--fr1:16deg;" alt="" />
    <img class="rd-buoy b-skim" src="assets/rooms/comms/bin.webp?v=1" style="left:47.500%;top:76.667%;width:3.281%;height:8.056%;--kcqh:30.69cqh;--kcqw:17.27cqw;--cap:max(2.6cqh,1.46cqw);--dx0:-180%;--dx1:90%;--dx2:340%;--r0:-68deg;--r1:-54deg;--fdx0:-260%;--fdx1:480%;--fy0:-8cqh;--fy1:-22cqh;--fr0:-85deg;--fr1:65deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/comms/chair.webp?v=1" style="left:51.562%;top:61.111%;width:9.375%;height:23.611%;--kcqh:23.39cqh;--kcqw:13.16cqw;--cap:max(3.6cqh,2.02cqw);--dx0:-110%;--dx1:45%;--dx2:195%;--r0:-58deg;--r1:-44deg;--fdx0:-160%;--fdx1:240%;--fy0:-8cqh;--fy1:-20cqh;--fr0:-75deg;--fr1:45deg;" alt="" />
    <img class="rd-buoy b-high" src="assets/rooms/comms/mug.webp?v=1" style="left:78.281%;top:61.389%;width:2.500%;height:3.611%;--kcqh:13.56cqh;--kcqw:7.62cqw;--cap:0px;--dx0:-80%;--dx1:-480%;--dx2:-880%;--r0:-14deg;--r1:16deg;--fdx0:-120%;--fdx1:-1600%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-120deg;--fr1:140deg;" alt="" />
    <div class="rd-power"></div>
  </div>`,
  server: `<div class="rstage rstage-dio rstage-server" aria-hidden="true">
    <div class="rd-sea" style="left:81.562%;top:43.889%;width:2.969%;height:12.778%;"></div>
    <img class="rd-bg" src="assets/rooms/server/bg.webp?v=1" alt="" />
    <div class="rd-rack-leds"><i></i><b></b></div>
    <img class="rd-buoy b-mid" src="assets/rooms/server/extinguisher.webp?v=1" style="left:19.219%;top:68.611%;width:2.812%;height:12.778%;--kcqh:25.51cqh;--kcqw:14.35cqw;--cap:max(2.6cqh,1.46cqw);--dx0:80%;--dx1:480%;--dx2:880%;--r0:72deg;--r1:58deg;--fdx0:120%;--fdx1:1200%;--fy0:-8cqh;--fy1:-22cqh;--fr0:110deg;--fr1:210deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/server/ladder.webp?v=1" style="left:23.281%;top:54.444%;width:4.375%;height:26.667%;--kcqh:17.78cqh;--kcqw:10.00cqw;--cap:max(4.2cqh,2.36cqw);--dx0:60%;--dx1:340%;--dx2:640%;--r0:68deg;--r1:56deg;--fdx0:80%;--fdx1:840%;--fy0:-6cqh;--fy1:-18cqh;--fr0:82deg;--fr1:145deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/server/toolbox.webp?v=1" style="left:74.219%;top:69.444%;width:6.719%;height:5.833%;--kcqh:23.29cqh;--kcqw:13.10cqw;--cap:0px;--dx0:-420%;--dx1:-190%;--dx2:20%;--r0:-10deg;--r1:8deg;--fdx0:-640%;--fdx1:-80%;--fy0:-12cqh;--fy1:-25cqh;--fr0:-22deg;--fr1:18deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/server/crate_r.webp?v=1" style="left:74.062%;top:75.278%;width:8.594%;height:9.444%;--kcqh:31.51cqh;--kcqw:17.73cqw;--cap:0px;--dx0:-280%;--dx1:-110%;--dx2:30%;--r0:8deg;--r1:-9deg;--fdx0:-480%;--fdx1:-40%;--fy0:-8cqh;--fy1:-20cqh;--fr0:16deg;--fr1:-20deg;" alt="" />
    <img class="rd-buoy b-skim" src="assets/rooms/server/wrench.webp?v=1" style="left:69.688%;top:82.222%;width:4.375%;height:3.056%;--kcqh:33.99cqh;--kcqw:19.12cqw;--cap:max(2.2cqh,1.24cqw);--dx0:-320%;--dx1:-90%;--dx2:120%;--r0:-12deg;--r1:14deg;--fdx0:-580%;--fdx1:140%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-95deg;--fr1:115deg;" alt="" />
    <div class="rd-power"></div>
  </div>`,
  galley: `<div class="rstage rstage-dio rstage-galley" aria-hidden="true">
    <div class="rd-sea" style="left:27.344%;top:39.722%;width:7.969%;height:13.889%;"></div>
    <img class="rd-bg" src="assets/rooms/galley/bg.webp?v=1" alt="" />
    <div class="rd-steam" style="left:73.2%;top:50.8%;width:3.4%;height:6.5%"><i></i><i></i></div><div class="rd-steam s2" style="left:55.4%;top:53.8%;width:2.0%;height:4.8%"><i></i><i></i></div>
    <img class="rd-pend p1" src="assets/rooms/galley/ladle.webp?v=1" style="left:47.812%;top:29.167%;width:2.656%;height:12.222%;" alt="" />
    <img class="rd-pend p2" src="assets/rooms/galley/pan_l.webp?v=1" style="left:54.844%;top:29.167%;width:4.531%;height:13.056%;" alt="" />
    <img class="rd-pend p3" src="assets/rooms/galley/pan_r.webp?v=1" style="left:60.312%;top:29.167%;width:5.312%;height:13.056%;" alt="" />
    <img class="rd-buoy b-high" src="assets/rooms/galley/boards.webp?v=1" style="left:7.969%;top:56.111%;width:7.500%;height:12.500%;--kcqh:13.86cqh;--kcqw:7.80cqw;--cap:0px;--dx0:40%;--dx1:260%;--dx2:480%;--r0:-14deg;--r1:11deg;--fdx0:60%;--fdx1:640%;--fy0:-6cqh;--fy1:-20cqh;--fr0:-26deg;--fr1:22deg;" alt="" />
    <img class="rd-buoy b-high" src="assets/rooms/galley/plates.webp?v=1" style="left:19.062%;top:63.056%;width:4.531%;height:5.556%;--kcqh:16.72cqh;--kcqw:9.41cqw;--cap:0px;--dx0:-60%;--dx1:220%;--dx2:520%;--r0:9deg;--r1:-11deg;--fdx0:-80%;--fdx1:720%;--fy0:-8cqh;--fy1:-22cqh;--fr0:18deg;--fr1:-24deg;" alt="" />
    <img class="rd-buoy b-high" src="assets/rooms/galley/bottles.webp?v=1" style="left:32.188%;top:60.556%;width:4.688%;height:8.056%;--kcqh:15.39cqh;--kcqw:8.66cqw;--cap:0px;--dx0:-120%;--dx1:180%;--dx2:460%;--r0:-22deg;--r1:18deg;--fdx0:-180%;--fdx1:680%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-65deg;--fr1:75deg;" alt="" />
    <img class="rd-buoy b-high" src="assets/rooms/galley/stockpot.webp?v=1" style="left:71.562%;top:57.778%;width:6.094%;height:10.000%;--kcqh:14.18cqh;--kcqw:7.97cqw;--cap:0px;--dx0:-360%;--dx1:-160%;--dx2:20%;--r0:-10deg;--r1:12deg;--fdx0:-560%;--fdx1:-40%;--fy0:-8cqh;--fy1:-20cqh;--fr0:-24deg;--fr1:20deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/galley/bottles_low.webp?v=1" style="left:65.156%;top:75.556%;width:4.219%;height:9.167%;--kcqh:30.87cqh;--kcqw:17.37cqw;--cap:max(2.2cqh,1.24cqw);--dx0:-480%;--dx1:-210%;--dx2:40%;--r0:-64deg;--r1:-48deg;--fdx0:-680%;--fdx1:80%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-85deg;--fr1:65deg;" alt="" />
    <div class="rd-power"></div>
  </div>`,
  platform: `<div class="rstage rstage-dio rstage-platform" aria-hidden="true">
    <div class="rd-sea" style="left:31.875%;top:35.000%;width:7.656%;height:13.611%;"></div>
    <img class="rd-bg" src="assets/rooms/platform/bg.webp?v=1" alt="" />
    <div class="rd-mon"><i></i></div><div class="rd-steam" style="left:47.2%;top:58.6%;width:1.6%;height:4.8%"><i></i><i></i></div>
    <img class="rd-pend p1" src="assets/rooms/platform/lamp_l.webp?v=1" style="left:29.844%;top:23.056%;width:3.125%;height:8.056%;" alt="" />
    <img class="rd-pend p2" src="assets/rooms/platform/lamp_m.webp?v=1" style="left:50.938%;top:23.056%;width:3.281%;height:8.056%;" alt="" />
    <img class="rd-pend p3" src="assets/rooms/platform/lamp_r.webp?v=1" style="left:72.344%;top:23.056%;width:3.281%;height:8.056%;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/platform/chair_l.webp?v=1" style="left:26.875%;top:56.111%;width:7.344%;height:22.222%;--kcqh:17.67cqh;--kcqw:9.94cqw;--cap:max(3.6cqh,2.02cqw);--dx0:-30%;--dx1:160%;--dx2:340%;--r0:62deg;--r1:48deg;--fdx0:-40%;--fdx1:480%;--fy0:-8cqh;--fy1:-22cqh;--fr0:78deg;--fr1:-42deg;" alt="" />
    <img class="rd-buoy b-high" src="assets/rooms/platform/mug.webp?v=1" style="left:47.031%;top:63.889%;width:1.875%;height:3.611%;--kcqh:16.06cqh;--kcqw:9.03cqw;--cap:0px;--dx0:-220%;--dx1:240%;--dx2:680%;--r0:-15deg;--r1:15deg;--fdx0:-340%;--fdx1:920%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-110deg;--fr1:130deg;" alt="" />
    <img class="rd-buoy b-skim" src="assets/rooms/platform/bin.webp?v=1" style="left:58.281%;top:73.889%;width:3.906%;height:9.167%;--kcqh:28.66cqh;--kcqw:16.12cqw;--cap:max(2.6cqh,1.46cqw);--dx0:-280%;--dx1:-60%;--dx2:160%;--r0:-68deg;--r1:-52deg;--fdx0:-420%;--fdx1:280%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-88deg;--fr1:68deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/platform/rolls.webp?v=1" style="left:69.844%;top:58.889%;width:2.500%;height:12.222%;--kcqh:15.24cqh;--kcqw:8.57cqw;--cap:max(3.2cqh,1.80cqw);--dx0:-520%;--dx1:-240%;--dx2:30%;--r0:-76deg;--r1:-62deg;--fdx0:-780%;--fdx1:80%;--fy0:-12cqh;--fy1:-26cqh;--fr0:-92deg;--fr1:74deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/platform/chair_r.webp?v=1" style="left:72.812%;top:57.500%;width:7.500%;height:22.222%;--kcqh:19.06cqh;--kcqw:10.72cqw;--cap:max(3.6cqh,2.02cqw);--dx0:-320%;--dx1:-140%;--dx2:20%;--r0:-62deg;--r1:-48deg;--fdx0:-480%;--fdx1:40%;--fy0:-8cqh;--fy1:-20cqh;--fr0:-76deg;--fr1:44deg;" alt="" />
    <div class="rd-power"></div>
  </div>`,
  infra: `<div class="rstage rstage-dio rstage-infra" aria-hidden="true">
    <div class="rd-sea" style="left:13.125%;top:24.722%;width:7.812%;height:14.444%;"></div>
    <img class="rd-bg" src="assets/rooms/infra/bg.webp?v=1" alt="" />
    <div class="rd-steam big" style="left:27.2%;top:26.8%;width:2.8%;height:9.2%"><i></i><i></i></div><div class="rd-furnace"></div>
    <img class="rd-valve v1" src="assets/rooms/infra/valve_boil.webp?v=1" style="left:20.781%;top:55.000%;width:3.906%;height:6.667%;" alt="" />
    <img class="rd-valve v2" src="assets/rooms/infra/valve_up1.webp?v=1" style="left:61.406%;top:24.444%;width:4.062%;height:7.222%;" alt="" />
    <img class="rd-valve v3" src="assets/rooms/infra/valve_up2.webp?v=1" style="left:85.469%;top:23.889%;width:4.219%;height:7.500%;" alt="" />
    <img class="rd-valve v1" src="assets/rooms/infra/valve_low.webp?v=1" style="left:91.875%;top:67.778%;width:3.750%;height:6.667%;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/infra/oilcan.webp?v=1" style="left:16.719%;top:77.778%;width:2.812%;height:5.278%;--kcqh:31.05cqh;--kcqw:17.47cqw;--cap:0px;--dx0:40%;--dx1:420%;--dx2:820%;--r0:-18deg;--r1:22deg;--fdx0:80%;--fdx1:1180%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-75deg;--fr1:85deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/infra/toolbox.webp?v=1" style="left:49.062%;top:77.500%;width:5.312%;height:5.556%;--kcqh:31.28cqh;--kcqw:17.59cqw;--cap:0px;--dx0:-180%;--dx1:80%;--dx2:320%;--r0:-9deg;--r1:10deg;--fdx0:-260%;--fdx1:460%;--fy0:-8cqh;--fy1:-22cqh;--fr0:-20deg;--fr1:18deg;" alt="" />
    <img class="rd-buoy b-skim" src="assets/rooms/infra/hardhat.webp?v=1" style="left:72.188%;top:78.611%;width:4.062%;height:4.444%;--kcqh:31.19cqh;--kcqw:17.54cqw;--cap:max(2.0cqh,1.12cqw);--dx0:-340%;--dx1:-80%;--dx2:160%;--r0:-12deg;--r1:14deg;--fdx0:-520%;--fdx1:240%;--fy0:-14cqh;--fy1:-28cqh;--fr0:-28deg;--fr1:32deg;" alt="" />
    <div class="rd-power"></div>
  </div>`,
  bilge: `<div class="rstage rstage-dio rstage-bilge" aria-hidden="true">
    <div class="rd-sea" style="left:83.906%;top:21.944%;width:4.531%;height:14.444%;"></div>
    <img class="rd-bg" src="assets/rooms/bilge/bg.webp?v=1" alt="" />
    <div class="rd-drip" style="left:32.0%;top:18.5%"></div><div class="rd-drip d2" style="left:77.2%;top:17.2%"></div>
    <img class="rd-pend p1" src="assets/rooms/bilge/lamp_l.webp?v=1" style="left:19.531%;top:30.000%;width:3.750%;height:11.111%;" alt="" />
    <img class="rd-beacon" src="assets/rooms/bilge/beacon_r.webp?v=1" style="left:75.781%;top:31.667%;width:3.125%;height:9.444%;" alt="" />
    <img class="rd-pump" src="assets/rooms/bilge/valve_top.webp?v=1" style="left:31.719%;top:31.944%;width:5.469%;height:3.889%;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/bilge/bucket.webp?v=1" style="left:15.625%;top:76.667%;width:3.438%;height:7.778%;--kcqh:31.33cqh;--kcqw:17.62cqw;--cap:max(2.2cqh,1.24cqw);--dx0:40%;--dx1:380%;--dx2:720%;--r0:58deg;--r1:42deg;--fdx0:80%;--fdx1:980%;--fy0:-10cqh;--fy1:-24cqh;--fr0:85deg;--fr1:-65deg;" alt="" />
    <img class="rd-buoy b-skim" src="assets/rooms/bilge/plank.webp?v=1" style="left:47.188%;top:82.778%;width:7.187%;height:3.056%;--kcqh:34.46cqh;--kcqw:19.38cqw;--cap:max(2.4cqh,1.35cqw);--dx0:-140%;--dx1:90%;--dx2:310%;--r0:-8deg;--r1:9deg;--fdx0:-220%;--fdx1:420%;--fy0:-12cqh;--fy1:-26cqh;--fr0:-22deg;--fr1:20deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/bilge/crate.webp?v=1" style="left:68.750%;top:74.444%;width:6.250%;height:8.333%;--kcqh:29.78cqh;--kcqw:16.75cqw;--cap:0px;--dx0:-360%;--dx1:-150%;--dx2:40%;--r0:-10deg;--r1:8deg;--fdx0:-520%;--fdx1:80%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-20deg;--fr1:18deg;" alt="" />
    <div class="rd-power"></div>
  </div>`,
  cargo: `<div class="rstage rstage-dio rstage-cargo" aria-hidden="true">
    <div class="rd-sea" style="left:34.219%;top:33.056%;width:8.438%;height:14.722%;"></div>
    <img class="rd-bg" src="assets/rooms/cargo/bg.webp?v=1" alt="" />
    <img class="rd-pend p2" src="assets/rooms/cargo/lamp.webp?v=1" style="left:60.781%;top:19.722%;width:4.688%;height:16.667%;" alt="" />
    <img class="rd-buoy b-skim" src="assets/rooms/cargo/rope_l.webp?v=1" style="left:9.219%;top:80.000%;width:8.594%;height:6.111%;--kcqh:33.42cqh;--kcqw:18.80cqw;--cap:max(2.4cqh,1.35cqw);--dx0:20%;--dx1:220%;--dx2:440%;--r0:-8deg;--r1:10deg;--fdx0:40%;--fdx1:620%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-28deg;--fr1:32deg;" alt="" />
    <img class="rd-buoy b-skim" src="assets/rooms/cargo/parcel_l.webp?v=1" style="left:21.562%;top:78.889%;width:7.656%;height:6.111%;--kcqh:32.43cqh;--kcqw:18.24cqw;--cap:max(2.2cqh,1.24cqw);--dx0:-80%;--dx1:190%;--dx2:460%;--r0:9deg;--r1:-11deg;--fdx0:-120%;--fdx1:680%;--fy0:-12cqh;--fy1:-26cqh;--fr0:24deg;--fr1:-26deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/cargo/dolly.webp?v=1" style="left:29.844%;top:58.611%;width:10.156%;height:23.889%;--kcqh:21.03cqh;--kcqw:11.83cqw;--cap:max(3.8cqh,2.14cqw);--dx0:-60%;--dx1:140%;--dx2:320%;--r0:66deg;--r1:52deg;--fdx0:-90%;--fdx1:460%;--fy0:-8cqh;--fy1:-20cqh;--fr0:82deg;--fr1:138deg;" alt="" />
    <img class="rd-buoy b-mid" src="assets/rooms/cargo/crate_sm.webp?v=1" style="left:73.594%;top:72.222%;width:6.562%;height:12.500%;--kcqh:30.22cqh;--kcqw:17.00cqw;--cap:0px;--dx0:-420%;--dx1:-180%;--dx2:30%;--r0:-11deg;--r1:9deg;--fdx0:-620%;--fdx1:60%;--fy0:-10cqh;--fy1:-24cqh;--fr0:-22deg;--fr1:20deg;" alt="" />
    <img class="rd-buoy b-flood" src="assets/rooms/cargo/crate_top.webp?v=1" style="left:75.156%;top:38.611%;width:9.219%;height:12.778%;--kcqh:-3.21cqh;--kcqw:-1.81cqw;--cap:0px;--dx0:0%;--dx1:0%;--dx2:0%;--r0:0deg;--r1:0deg;--fdx0:-380%;--fdx1:40%;--fy0:2cqh;--fy1:-12cqh;--fr0:-18deg;--fr1:16deg;" alt="" />
    <div class="rd-power"></div>
  </div>`,
};

export function renderRoomDiorama(roomId: string): string {
  const raw = ROOM_HTML[roomId] ?? '';
  return raw ? raw.replaceAll('<img ', '<img decoding="async" ') : '';
}
