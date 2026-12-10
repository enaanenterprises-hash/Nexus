import { FloatingWaitlistPill } from "./FloatingWaitlistPill";
import { GalleryFooter } from "./GalleryFooter";
import { LandingScenes } from "./LandingScenes";
import { HeroStage } from "./HeroStage";

export function LandingPage() {
  return (
    <div className="landing-gallery flex min-h-[100svh] flex-1 flex-col">
      <main className="flex flex-col">
        <HeroStage />
        <LandingScenes />
      </main>
      <GalleryFooter />
      <FloatingWaitlistPill />
    </div>
  );
}
