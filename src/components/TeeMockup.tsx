import { useImagesReady } from "../lib/useImagesReady";

type Props = {
  colorHex: string;
  imageUrl?: string;
  alt: string;
  className?: string;
};

// Both layers come from the same photo of a real shirt (credit in README): its silhouette, and its folds and
// fabric texture as transparent light and shadow. Any `colorHex` works without needing a photo per color.
const SHAPE = "/camiseta/camiseta-forma.webp";
const FABRIC = "/camiseta/camiseta-tela.webp";

/** Photo of the base t-shirt, dyed with `colorHex`, with the design printed on the chest. */
export function TeeMockup({ colorHex, imageUrl, alt, className = "" }: Props) {
  const ready = useImagesReady(imageUrl ? [SHAPE, FABRIC, imageUrl] : [SHAPE, FABRIC]);
  return (
    <div role="img" aria-label={alt} data-cargando={ready ? undefined : ""} className={`tee tee-size relative ${className}`}>
      <div
        className="absolute inset-0 transition-colors duration-200"
        style={{ backgroundColor: colorHex, mask: `url(${SHAPE}) center / 100% 100% no-repeat` }}
      />
      {imageUrl && (
        <img src={imageUrl} alt="" className="absolute top-[24%] left-[32%] aspect-square w-[36%] object-contain" />
      )}
      {/* On top of the print, so folds and texture show through the ink too */}
      <img src={FABRIC} alt="" className="absolute inset-0 h-full w-full" />
    </div>
  );
}
