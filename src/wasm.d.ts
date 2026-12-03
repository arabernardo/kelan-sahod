// Types for the generated WebAssembly module (built by `npm run wasm` into src/wasm/).
// Once it is built, its own kelan_sahod_web.d.ts is used instead; this fallback only lets the
// type check pass on machines that have not built it (it is not needed for the desktop app).
declare module '*/kelan_sahod_web.js' {
  export default function init(): Promise<unknown>
  export function payday_info_json(
    scheduleJson: string,
    today: string,
    remoteJson: string | undefined,
    verifiedRecently: boolean,
  ): string
  export function holidays_json_is_valid(json: string): boolean
}
