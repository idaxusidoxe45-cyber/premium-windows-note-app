// Pointer velocity is projected onto a nearby resting point. The analytical
// underdamped spring is sampled only for the finite compositor animation.
export function coast(el: HTMLElement, dx: number, dy: number) {
  const frames = Array.from({ length: 35 }, (_, i) => {
    const t = i / 60,
      k =
        i === 34
          ? 0
          : Math.exp(-11 * t) * (Math.cos(14 * t) + 0.18 * Math.sin(14 * t));
    return { translate: `${dx * k}px ${dy * k}px` };
  });
  el.animate(frames, { duration: 570, easing: "linear" });
}
