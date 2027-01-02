import { useImagesReady } from "../lib/useImagesReady";

type Mockup = {
  shape: string;
  light: string;
  /** Where the design is printed, in % of the picture. */
  print: string;
};

// Each product has two layers: its silhouette, and its folds or reflections as transparent light and shadow. They come
// from one photo of the real thing (credits in README), except the plate's, which are drawn. Any color works without needing a photo per color.
const MOCKUPS: Record<string, Mockup> = {
  camiseta: {
    shape: "/camiseta/camiseta-forma.webp",
    light: "/camiseta/camiseta-tela.webp",
    print: "top-[24%] left-[32%] w-[36%]",
  },
  taza: {
    shape: "/taza/taza-forma.webp",
    light: "/taza/taza-luz.webp",
    print: "top-[29%] left-[43%] w-[38%]",
  },
  plato: {
    shape: "/plato/plato-forma.svg",
    light: "/plato/plato-luz.svg",
    print: "top-[29%] left-[27%] w-[46%]",
  },
};

type Props = {
  /** Slug from the `products` table. */
  product: string;
  colorHex: string;
  imageUrl: string;
  alt: string;
  className?: string;
};

/** Photo of a product, dyed with `colorHex`, with the design printed on it. */
export function ProductMockup({ product, colorHex, imageUrl, alt, className = "" }: Props) {
  const { shape, light, print } = MOCKUPS[product] ?? MOCKUPS.camiseta;
  const ready = useImagesReady([shape, light, imageUrl]);
  return (
    <div role="img" aria-label={alt} data-cargando={ready ? undefined : ""} className={`mockup mockup-size relative ${className}`}>
      <div
        className="absolute inset-0 transition-colors duration-200"
        style={{ backgroundColor: colorHex, mask: `url(${shape}) center / 100% 100% no-repeat` }}
      />
      <img src={imageUrl} alt="" className={`absolute aspect-square object-contain ${print}`} />
      {/* On top of the print, so folds and reflections show through the ink too */}
      <img src={light} alt="" className="absolute inset-0 h-full w-full" />
    </div>
  );
}
