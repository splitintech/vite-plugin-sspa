import "./site.css";

const headings = new Map([["/", "Hello"], ["/about", "About"], ["/guides/install", "Install"]]);
const root = document.querySelector("#root");

function render() {
  const path = location.pathname.replace(/\/$/, "") || "/";
  const title = headings.get(path) ?? (path === "/app" || path.startsWith("/app/") ? "App" : "Page not found");
  const main = document.createElement("main");
  const h1 = document.createElement("h1");
  h1.textContent = title;
  main.append(h1);
  const nav = document.createElement("nav");
  nav.setAttribute("aria-label", "Example pages");
  for (const [url, label] of [...headings, ["/app/jobs", "App"]]) {
    const link = document.createElement("a");
    link.href = url;
    link.textContent = label;
    nav.append(link);
  }
  root.replaceChildren(main, nav);
  root.dataset.mounted = "true";
  document.title = title;
}

root.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  history.pushState(null, "", link.href);
  render();
});
addEventListener("popstate", render);
render();
