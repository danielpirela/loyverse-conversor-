import { CircleHelp } from "lucide-react";

import type { WorkflowTutorialAvailability } from "./workflow-tutorial-availability";

interface WorkflowTutorialEntryProps {
  availability: WorkflowTutorialAvailability;
  className: string;
  descriptionId: string;
  onOpen: () => void;
}

export function WorkflowTutorialEntry({
  availability,
  className,
  descriptionId,
  onOpen,
}: WorkflowTutorialEntryProps) {
  return (
    <>
      <button
        aria-describedby={availability.isBlocked ? descriptionId : undefined}
        aria-disabled={availability.isBlocked || undefined}
        className={className}
        data-tutorial="open-guide"
        type="button"
        onClick={onOpen}
      >
        <CircleHelp aria-hidden="true" size={18} />
        Guía paso a paso
      </button>
      {availability.isBlocked ? (
        <p className="workflow-tutorial-entry__status" id={descriptionId}>
          {availability.message}
        </p>
      ) : null}
    </>
  );
}
