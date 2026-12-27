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
        <span className="flex w-fit items-center gap-spacing-2xs py-spacing-3xs px-spacing-md rounded-full border border-others-gray-light bg-others-gray-gray-zero text-label-sm font-label-sm-strong! text-others-gray-dark">
          Not assessed
          <Info size={12} className="text-others-gray-default" />
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-60">{reason}</TooltipContent>
    </Tooltip>
  );
}
