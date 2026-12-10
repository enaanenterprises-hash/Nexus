import { ArchitecturePrinciple } from "./ArchitecturePrinciple";
import { IntegrationsAtlas } from "./EcosystemAtlas";
import { NodePlatformSection } from "./NodePlatformSection";
import { SecurityAndBetaClose } from "./SecurityAndBetaClose";
import { WorkflowsShowcase } from "./WorkflowsShowcase";

export function LandingScenes() {
  return (
    <div id="dark-realm" data-obsidian-band="true" className="landing-obsidian relative z-[5]">
      <IntegrationsAtlas />
      <NodePlatformSection />
      <WorkflowsShowcase />
      <ArchitecturePrinciple />
      <SecurityAndBetaClose />
    </div>
  );
}
