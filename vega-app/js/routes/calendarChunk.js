import { MosaicCalendarScreen } from "../ui/mosaic/mosaicCalendarScreen.js";

const registry =
  typeof globalThis !== "undefined" && globalThis.NuvioRouteChunks
    ? globalThis.NuvioRouteChunks
    : null;

if (!registry || typeof registry.register !== "function") {
  throw new Error("Nuvio route chunk runtime is not available");
}

registry.register("calendar", { CalendarScreen: MosaicCalendarScreen });
