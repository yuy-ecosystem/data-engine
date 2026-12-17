import * as THREE from 'three';

export const scope = {
  THREE,
  Image: globalThis.Image,
  document: globalThis.document,
  atob: globalThis.atob?.bind(globalThis),
  TextDecoder: globalThis.TextDecoder,
  console: globalThis.console,
};
