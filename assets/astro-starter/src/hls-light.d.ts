// hls.js publishes no types for its light build (playback only); it has the same API as the full build.
declare module 'hls.js/light' {
  export { default } from 'hls.js';
}
