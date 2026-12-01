import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { Window as HappyWindow } from "happy-dom";
import {
  canPromptInstall,
  initPwa,
  isStandaloneApp,
  promptInstall,
  resetPwaForTests,
  serviceWorkerUrl,
  type BeforeInstallPromptEvent,
} from "../remake/src/pwa.ts";

const repoRoot = resolve(import.meta.dirname, "..");

function pngDimensions(path: string): { width: number; height: number } {
  const buf = readFileSync(path);
  expect(buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), path).toBe(true);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

afterEach(() => {
  resetPwaForTests();
});

describe("PWA manifests and icons", () => {
  for (const [label, relPath, expectedStartUrl] of [
    ["remake", "public/remake/manifest.webmanifest", "/penpad-clinergy-workbench/remake/"],
    ["root", "public/manifest.webmanifest", "/penpad-clinergy-workbench/"],
  ] as const) {
    it(`ships a valid ${label} Web App Manifest with verified PNG and SVG icons`, () => {
      const abs = join(repoRoot, relPath);
      const manifest = JSON.parse(readFileSync(abs, "utf8")) as {
        id: string;
        name: string;
        short_name: string;
        start_url: string;
        scope: string;
        display: string;
        theme_color: string;
        background_color: string;
        icons: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
      };

      expect(manifest.start_url).toBe(expectedStartUrl);
      expect(manifest.start_url.startsWith(manifest.scope)).toBe(true);
      expect(manifest.display).toBe("standalone");
      expect(manifest.name.length).toBeGreaterThan(3);
      expect(manifest.short_name.length).toBeGreaterThan(2);
      expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);

      const sizes = new Set(manifest.icons.map((i) => i.sizes));
      expect(sizes.has("192x192")).toBe(true);
      expect(sizes.has("512x512")).toBe(true);
      expect(manifest.icons.some((i) => i.purpose === "maskable")).toBe(true);

      for (const icon of manifest.icons) {
        const iconPath = resolve(dirname(abs), icon.src);
        expect(existsSync(iconPath), iconPath).toBe(true);
        if (icon.type === "image/png") {
          const [w, h] = icon.sizes.split("x").map(Number);
          expect(pngDimensions(iconPath)).toEqual({ width: w, height: h });
        } else if (icon.type === "image/svg+xml") {
          expect(readFileSync(iconPath, "utf8")).toContain("<svg");
        }
      }
    });
  }

  it("ships a 180x180 apple-touch-icon PNG for iPad/iPhone home screens", () => {
    const iconPath = join(repoRoot, "public/remake/pwa/apple-touch-icon.png");
    expect(existsSync(iconPath)).toBe(true);
    expect(pngDimensions(iconPath)).toEqual({ width: 180, height: 180 });
  });
});

describe("HTML PWA metadata and service worker", () => {
  for (const [relPath, manifestHref, appleIconHref] of [
    ["remake/index.html", "./manifest.webmanifest", "./pwa/apple-touch-icon.png"],
    ["index.html", "./manifest.webmanifest", "./remake/pwa/apple-touch-icon.png"],
  ] as const) {
    it(`wires iOS/iPadOS and manifest tags into ${relPath}`, () => {
      const html = readFileSync(join(repoRoot, relPath), "utf8");
      expect(html).toContain('viewport-fit=cover');
      expect(html).toContain('name="theme-color"');
      expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
      expect(html).toContain('name="apple-mobile-web-app-title"');
      expect(html).toContain(`rel="manifest" href="${manifestHref}"`);
      expect(html).toContain(`rel="apple-touch-icon" sizes="180x180" href="${appleIconHref}"`);
    });
  }

  it("ships a syntactically valid root-scoped service worker", () => {
    const sw = readFileSync(join(repoRoot, "public/sw.js"), "utf8");
    expect(() => new Function(sw)).not.toThrow();
    expect(sw).toContain('addEventListener("install"');
    expect(sw).toContain('addEventListener("activate"');
    expect(sw).toContain('addEventListener("fetch"');
    expect(sw).toContain("/local-originals/");
  });
});

describe("PWA runtime helper", () => {
  it("computes the root service worker URL from BASE_URL", () => {
    expect(serviceWorkerUrl("/penpad-clinergy-workbench/")).toBe("/penpad-clinergy-workbench/sw.js");
    expect(serviceWorkerUrl("/penpad-clinergy-workbench")).toBe("/penpad-clinergy-workbench/sw.js");
  });

  it("detects standalone mode and handles beforeinstallprompt / appinstalled", async () => {
    const happy = new HappyWindow();
    const win = happy as unknown as Window;
    const registered: Array<{ url: string; scope?: string }> = [];
    Object.defineProperty(win.navigator, "serviceWorker", {
      value: {
        register: (url: string, opts?: { scope?: string }) => {
          registered.push({ url, scope: opts?.scope });
          return Promise.resolve({});
        },
      },
      configurable: true,
    });

    let changes = 0;
    const unsub = initPwa(() => { changes += 1; }, {
      registerSw: true,
      baseUrl: "/penpad-clinergy-workbench/",
      win,
    });

    expect(isStandaloneApp(win)).toBe(false);
    expect(canPromptInstall(win)).toBe(false);

    // Fire load to verify service worker registration.
    happy.dispatchEvent(new happy.Event("load"));
    expect(registered).toEqual([
      { url: "/penpad-clinergy-workbench/sw.js", scope: "/penpad-clinergy-workbench/" },
    ]);

    // Simulate browser install prompt availability.
    let prompted = false;
    const rawEv = new happy.Event("beforeinstallprompt", { cancelable: true });
    const ev = Object.assign(rawEv, {
      prompt: async () => { prompted = true; },
      userChoice: Promise.resolve({ outcome: "accepted" as const, platform: "web" }),
    }) as unknown as BeforeInstallPromptEvent;
    happy.dispatchEvent(rawEv);
    expect(ev.defaultPrevented).toBe(true);
    expect(canPromptInstall(win)).toBe(true);
    expect(changes).toBe(1);

    const outcome = await promptInstall();
    expect(prompted).toBe(true);
    expect(outcome).toBe("accepted");
    expect(canPromptInstall(win)).toBe(false);
    expect(changes).toBe(2);

    // iOS standalone flag disables install availability.
    Object.defineProperty(win.navigator, "standalone", { value: true, configurable: true });
    expect(isStandaloneApp(win)).toBe(true);

    unsub();
  });
});
