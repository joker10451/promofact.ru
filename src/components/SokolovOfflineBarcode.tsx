import Image from "next/image";
import { SOKOLOV_OFFLINE } from "@/lib/sokolovOfflineOffer";

// Preserve the original Code128 bitmap, including its quiet zones.
export default function SokolovOfflineBarcode() {
  return (
    <Image src={SOKOLOV_OFFLINE.imagePath}
      alt={`Штрихкод Code128 ${SOKOLOV_OFFLINE.code}`}
      width={246} height={100} unoptimized
      className="block h-auto w-full max-w-[246px] bg-white" />
  );
}
