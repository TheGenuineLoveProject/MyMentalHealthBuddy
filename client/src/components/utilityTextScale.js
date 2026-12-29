// Measure the authored sizes, not just rem text: the application also uses px.
// CSS activation is suspended during measurement to avoid inherited double scaling.
export function installUtilityTextScale() {
  let frame;
  const root = document.documentElement;
  const measure = () => {
    const scale = root.dataset.a11yTextScale;
    delete root.dataset.a11yTextScale;
    document.body.querySelectorAll("*").forEach(element => {
      if (!(element instanceof HTMLElement) || element.matches("script, style, .sr-only, .lumi-sr-only")) return;
      const computed = getComputedStyle(element);
      element.style.setProperty("--a11y-authored-font-size", computed.fontSize);
      element.style.setProperty("--a11y-authored-line-height", computed.lineHeight);
      element.dataset.a11yText = "";
    });
    if (scale) root.dataset.a11yTextScale = scale;
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener("resize", schedule);
  document.fonts?.addEventListener("loadingdone", schedule);
  measure();
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", schedule);
    document.fonts?.removeEventListener("loadingdone", schedule);
  };
}

export function setUtilityTextScale(scale) {
  document.documentElement.style.setProperty("--a11y-font-scale", String(scale));
  document.documentElement.dataset.a11yTextScale = String(scale);
}
