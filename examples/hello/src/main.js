const path = globalThis.location?.pathname || "/";
const heading = path.startsWith("/about") ? "About" : path.startsWith("/app") ? "App" : "Hello";
document.querySelector("#root").innerHTML = `<main><h1>${heading}</h1></main>`;
