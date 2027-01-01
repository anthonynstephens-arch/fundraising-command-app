// Render only the current page viewport. Never request access to the user's display.
export async function pageCanvas() {
  const { default: render } = await import("html2canvas-pro");
  const width = innerWidth,
    height = innerHeight;
  return render(document.documentElement, {
    width,
    height,
    x: scrollX,
    y: scrollY,
    windowWidth: width,
    windowHeight: height,
    scale: Math.min(2, devicePixelRatio, 1900 / Math.max(width, height)),
    useCORS: true,
    allowTaint: false,
    logging: false,
    imageTimeout: 4500,
    ignoreElements: (el) =>
      el.matches(
        ".mkHelp,iframe,video,[data-private],[data-help-private],script",
      ),
    onclone: (doc) => {
      doc
        .querySelectorAll<HTMLElement>(
          'input,textarea,select,[contenteditable],[data-sensitive],form [role="textbox"]',
        )
        .forEach((el) => {
          el.style.setProperty("visibility", "hidden", "important");
          if (el.matches("input,textarea")) {
            (el as HTMLInputElement).value = "";
            el.removeAttribute("value");
          }
        });
    },
  });
}
export function encode(canvas: HTMLCanvasElement) {
  for (const q of [0.89, 0.72, 0.5]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.startsWith("data:image/jpeg;base64,") && url.length < 3000000)
      return url;
  }
  throw Error("Unable to encode page");
}
function studio(frame: HTMLIFrameElement) {
  const url = new URL(frame.src);
  const nonce = url.searchParams.get("fundraiserNonce"),
    id = crypto.randomUUID();
  if (url.origin !== "https://detroit-design-studio.vercel.app" || !nonce)
    throw Error();
  return new Promise<string>((resolve, reject) => {
    function stop() {
      clearTimeout(timer);
      window.removeEventListener("message", receive);
    }
    function receive(e: MessageEvent) {
      if (
        e.source !== frame.contentWindow ||
        e.origin !== url.origin ||
        e.data?.type !== "mk:help-image" ||
        e.data.id !== id ||
        e.data.nonce !== nonce
      )
        return;
      stop();
      const img = e.data.image;
      if (
        typeof img === "string" &&
        img.startsWith("data:image/jpeg;base64,") &&
        img.length < 3000000
      )
        resolve(img);
      else reject(Error());
    }
    const timer = setTimeout(() => {
      stop();
      reject(Error());
    }, 15000);
    window.addEventListener("message", receive);
    frame.contentWindow?.postMessage(
      { type: "mk:help-capture", nonce, id },
      url.origin,
    );
  });
}
export async function screenshot() {
  const frame = document.querySelector<HTMLIFrameElement>(
    "iframe.store-studio-frame",
  );
  const rect = frame?.getBoundingClientRect();
  if (
    !frame ||
    !rect ||
    !rect.width ||
    !rect.height ||
    rect.top >= innerHeight ||
    rect.bottom <= 0 ||
    getComputedStyle(frame).visibility === "hidden"
  )
    return encode(await pageCanvas());
  const [canvas, src] = await Promise.all([pageCanvas(), studio(frame)]);
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = canvas.width / innerWidth;
  canvas.getContext("2d")!.resetTransform();
  canvas
    .getContext("2d")!
    .drawImage(
      img,
      rect.left * scale,
      rect.top * scale,
      rect.width * scale,
      rect.height * scale,
    );
  return encode(canvas);
}
