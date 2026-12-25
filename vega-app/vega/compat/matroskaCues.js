const CUE_POINT = 0xbb;
const CUE_TIME = 0xb3;
const CUE_TRACK_POSITIONS = 0xb7;
const CUE_TRACK = 0xf7;
const CUE_CLUSTER_POSITION = 0xf1;
const CUES_AT_ONCE = 400;

// Fills segment.cuePoints from the bytes of a Cues element, leaving out subtitle entries, with a pause every few
// hundred entries. Works on the bytes directly because every object made here is made tens of thousands of times.
export async function readMatroskaCues(segment, slice) {
  const bytes = slice.bytes;
  const end = slice.end - slice.offset;
  let at = slice.bufferPos;
  let id = 0;
  let size = 0;

  const header = (limit) => {
    if (at >= limit) return false;
    let first = bytes[at];
    let mask = 0x80;
    let extra = 0;
    while (extra < 4 && !(first & mask)) {
      mask >>= 1;
      extra += 1;
    }
    if (extra > 3 || at + extra + 1 >= limit) return false;
    id = first;
    at += 1;
    for (; extra > 0; extra -= 1) id = id * 256 + bytes[at++];
    first = bytes[at++];
    if (!first) return false;
    mask = 0x80;
    while (!(first & mask)) {
      mask >>= 1;
      extra += 1;
    }
    if (at + extra > limit) return false;
    size = first & (mask - 1);
    for (; extra > 0; extra -= 1) size = size * 256 + bytes[at++];
    return at + size <= limit;
  };
  const number = () => {
    let value = 0;
    for (let i = 0; i < size; i += 1) value = value * 256 + bytes[at + i];
    return value;
  };

  // Without the track list (the index came first) every entry is kept.
  const wanted = segment.tracks.length
    ? new Set(
        segment.tracks
          .filter((track) => track.info && track.info.type !== "subtitle")
          .map((track) => track.id)
      )
    : null;
  let count = 0;
  while (header(end)) {
    const pointEnd = at + size;
    if (id === CUE_POINT) {
      let time = -1;
      while (header(pointEnd)) {
        const next = at + size;
        if (id === CUE_TIME) {
          time = number();
        } else if (id === CUE_TRACK_POSITIONS && time >= 0) {
          let trackId = -1;
          let position = -1;
          while (header(next)) {
            if (id === CUE_TRACK) trackId = number();
            else if (id === CUE_CLUSTER_POSITION) position = number();
            at += size;
          }
          if (trackId >= 0 && position >= 0 && (!wanted || wanted.has(trackId))) {
            segment.cuePoints.push({
              time,
              trackId,
              clusterPosition: segment.dataStartPos + position
            });
          }
        }
        at = next;
      }
      count += 1;
      if (count % CUES_AT_ONCE === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    at = pointEnd;
  }
}
