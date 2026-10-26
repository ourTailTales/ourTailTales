import type { ComponentProps } from "react";

import { FloralSprite } from "@/components/landing/Florals";
import { PaperFrame } from "@/components/landing/PaperFrame";

export { PaperCard } from "@/components/landing/PaperFrame";

/**
 * `PaperFrame` with the floral sheet on the page, for server components: the
 * flowers are drawn on the server and cost the browser no JavaScript.
 */
export function PaperPage(props: Omit<ComponentProps<typeof PaperFrame>, "sprite">) {
  return <PaperFrame {...props} sprite={<FloralSprite />} />;
}
