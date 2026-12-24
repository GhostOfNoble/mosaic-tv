// Mum mode: a simpler, bigger Mosaic, switched on per profile and kept on this TV only (Android: core/mum/SimpleMode.kt).
import { createMosaicProfileStore } from "./mosaicProfileStore.js";

const store = createMosaicProfileStore("mosaicSimpleMode", () => ({ on: false }));

export const SimpleMode = {
  isActive: () => store.get().on === true,
  set: (on) => store.set({ on: Boolean(on) })
};
