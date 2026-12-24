import { Link } from "@tanstack/react-router";
import lockupImage from "@/assets/ngabo-mma-lockup.jpg";

// The supplied lockup already carries the NGABO circle mark and the
// "NGABO (MMA) NETWORK" wordmark, so the header shows it as a single image.
export function AuthBrandHeader() {
  return (
    <header className="border-b border-border/70 bg-background/90 backdrop-blur">
      <div className="mx-auto flex min-h-[76px] max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link
          to="/"
          aria-label="NGABO (MMA) Network & Ministries home"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <img src={lockupImage} alt="NGABO (MMA) Network" className="h-[68px] w-auto" />
        </Link>
      </div>
    </header>
  );
}
