import { FloatingWaitlistPill } from "./FloatingWaitlistPill";
import { GalleryFooter } from "./GalleryFooter";
import { LandingScenes } from "./LandingScenes";
import { LandingStage } from "./LandingStage";

export function LandingPage() {
  return (
    <div className="landing-gallery flex min-h-[100svh] flex-1 flex-col">
      <main className="flex flex-col">
        <LandingStage />
        <LandingScenes />
      </main>
      <GalleryFooter />
      <FloatingWaitlistPill />
    </div>
  );
}
