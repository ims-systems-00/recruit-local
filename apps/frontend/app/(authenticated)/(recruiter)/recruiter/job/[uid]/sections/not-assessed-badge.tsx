import { Info } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export function NotAssessedBadge({ reason }: { reason: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="flex w-fit items-center gap-spacing-2xs py-spacing-3xs px-spacing-md rounded-full border border-others-warning-light bg-others-warning-light text-label-sm font-label-sm-strong! text-others-warning-dark">
          Not assessed
          <Info size={12} />
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-60">{reason}</TooltipContent>
    </Tooltip>
  );
}
