// Page technique (non liée) : rend un seul équipement 3D du synoptique, fond transparent, pour
// générer les vignettes de la vue Backend (scripts/machine-thumbs.mjs -> public/machines/*.png).

import { Suspense } from "react";
import MachineThumb from "./MachineThumb";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MachineThumb />
    </Suspense>
  );
}
