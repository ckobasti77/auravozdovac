import { IMG } from "./nav";

// Slide order verified against the source site's carousel deck (gallery-deck.json)
// and matches the dictionary key order in gallery.images.*.
export const gallerySlides = [
  { key: "exterior1", src: `${IMG}/ulica.jpg` },
  { key: "terrace1", src: `${IMG}/terasa.png` },
  { key: "reception", src: `${IMG}/interior-7.jpg` },
  { key: "entrance1", src: `${IMG}/interior-5.jpg` },
  { key: "entrance2", src: `${IMG}/interior-6.jpg` },
  { key: "bedroom1", src: `${IMG}/interior-1.jpg` },
  { key: "dining1", src: `${IMG}/interior-2.jpg` },
  { key: "dining2", src: `${IMG}/interior-9.jpg` },
  { key: "living", src: `${IMG}/interior-3.jpg` },
  { key: "bedroom2", src: `${IMG}/interior-4.jpg` },
  { key: "bathroom", src: `${IMG}/interior-11.jpg` },
  { key: "courtyard1", src: `${IMG}/dvoriste.jpg` },
  { key: "garage", src: `${IMG}/garaza.jpg` },
  { key: "aerial", src: `${IMG}/perspektiva.jpg` },
  { key: "terrace2", src: `${IMG}/terasa2.jpg` },
  { key: "exterior2", src: `${IMG}/fasada-eksterijer-zamena.jpg` },
  { key: "courtyard2", src: `${IMG}/dvoriste3.jpg` },
  { key: "courtyard3", src: `${IMG}/dvoriste2.jpg` },
] as const;

export type GalleryKey = (typeof gallerySlides)[number]["key"];