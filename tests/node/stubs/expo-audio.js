// A fake expo-audio player that "plays" instantly on demand: tests drive
// time with player.__tick(sec) and endings with player.__finish().
export const players = [];
export async function setAudioModeAsync() {}
export function createAudioPlayer(source) {
  const listeners = new Set();
  const p = {
    uri: source.uri, currentTime: 0, duration: 10, playing: false, isLoaded: true, removed: false,
    addListener(ev, fn) { listeners.add(fn); return { remove: () => listeners.delete(fn) }; },
    play() { p.playing = true; p.__emit({}); },
    pause() { p.playing = false; p.__emit({}); },
    async seekTo(sec) { p.currentTime = sec; },
    setPlaybackRate() {},
    remove() { p.removed = true; listeners.clear(); },
    __emit(extra) { listeners.forEach(fn => fn({ isLoaded: true, playing: p.playing, currentTime: p.currentTime, duration: p.duration, ...extra })); },
    __tick(sec) { p.currentTime = sec; p.__emit({}); },
    __finish() { p.currentTime = p.duration; p.playing = false; p.__emit({ didJustFinish: true }); },
  };
  players.push(p);
  return p;
}
