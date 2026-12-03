// Charts draw themselves when they first scroll into view: bars grow from
// their baseline, columns rise, the probability marker settles into place.
// Each chart animates once. Nothing moves for users who ask for reduced
// motion, and printing always shows the finished charts (see styles.css).
const CHARTS = [
  ".split-bar", ".bar-list", ".column-chart", ".interval-plot",
  ".timing-bars", ".prob-scale", ".factor-row", ".gauge", ".activity-chart",
].join(",");

export function startChartReveal() {
  if (!("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("motion");

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add("seen");
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.2, rootMargin: "0px 0px -6% 0px" });

  const watchNew = () => {
    document.querySelectorAll(CHARTS).forEach((el) => {
      if (!el.dataset.reveal) {
        el.dataset.reveal = "1";
        observer.observe(el);
      }
    });
  };
  watchNew();
  new MutationObserver(watchNew).observe(document.body, { childList: true, subtree: true });
}
