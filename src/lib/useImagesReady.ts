import { useEffect, useState } from "react";

const settled = new Set<string>();

function load(url: string): Promise<void> {
  if (settled.has(url)) return Promise.resolve();
  return new Promise((resolve) => {
    const img = new Image();
    // A broken image also counts as settled: better to show the rest than to load forever.
    img.onload = img.onerror = () => {
      settled.add(url);
      resolve();
    };
    img.src = url;
  });
}

/** True once every image in `urls` has loaded. Stays true afterwards, so changing a design doesn't flash. */
export function useImagesReady(urls: string[]): boolean {
  const [ready, setReady] = useState(() => urls.every((url) => settled.has(url)));
  const key = urls.join("\n");

  useEffect(() => {
    if (ready) return;
    let active = true;
    Promise.all(key.split("\n").map(load)).then(() => active && setReady(true));
    return () => {
      active = false;
    };
  }, [key, ready]);

  return ready;
}
