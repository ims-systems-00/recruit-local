import type { HTMLAttributes } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Calendar, Clock, EllipsisVertical, Grip } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Application } from '@/services/application/application.type';
import {
  notAssessedReason,
  overallMatchPercent,
} from '@/services/application/application.match';
import { NotAssessedBadge } from '../not-assessed-badge';
import { AssessMenuItem } from '../assess-actions';
import { Avatar } from '@/components/ui/avatar';
import { AvatarFallback } from '@radix-ui/react-avatar';
import moment from 'moment';
import Link from 'next/link';

interface Props {
  applicant: Application;
  index: number;
  /**
   * In the default stage, which is read best match first: the card can still be
   * dragged out, but is no drop target, so a drop lands on the column (placed
   * by match) and no gap opens to suggest a slot that will not be kept.
   */
  placedByMatch?: boolean;
}

export function ApplicantCard({ applicant, index, placedByMatch }: Props) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: applicant._id,
    data: {
      applicant,
      index,
    },
    disabled: { droppable: Boolean(placedByMatch) },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <ApplicantCardContent
        applicant={applicant}
        handleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

/**
 * The card's markup with no dnd-kit hooks, for drag overlays. Rendering the
 * sortable `ApplicantCard` there would register a second draggable under the
 * same id as the real card.
 */
export function ApplicantCardContent({
  applicant,
  handleProps,
}: {
  applicant: Application;
  handleProps?: HTMLAttributes<HTMLSpanElement>;
}) {
  const matchPercent = overallMatchPercent(applicant);
  const notAssessed = notAssessedReason(applicant);

  return (
    <div className="bg-bg-gray-soft-primary p-spacing-2xl flex flex-col gap-spacing-4xl rounded-2xl border border-border-gray-secondary shadow-xs">
      {/* Top row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-spacing-sm">
          <span
            {...handleProps}
            className="cursor-grab active:cursor-grabbing touch-none text-fg-gray-secondary"
          >
            <Grip size={20} />
          </span>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="text-fg-gray-secondary">
              <EllipsisVertical size={20} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-32 bg-white">
            <DropdownMenuItem
              asChild
              className=" text-label-sm font-label-sm-strong! text-text-gray-secondary"
            >
              <Link
                href={`/recruiter/job/${applicant.jobId}/applicants/${applicant._id}`}
              >
                View Details
              </Link>
            </DropdownMenuItem>
            <AssessMenuItem application={applicant} />
            {/* <DropdownMenuItem>Edit</DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
            >
              Delete
            </DropdownMenuItem> */}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Avatar + name — status is the column the card sits in */}
      <div className="flex items-center gap-spacing-lg">
        <Avatar className=" size-12 border border-border-gray-primary items-center justify-center">
          {/* <AvatarImage src={row.original.jobProfile.profileImageSrc} /> */}
          <AvatarFallback>
            {applicant.jobProfile?.name?.charAt(0)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 space-y-spacing-3xs">
          <p className="text-label-lg font-label-lg-strong! text-text-gray-primary truncate">
            {applicant.jobProfile?.name}
          </p>
          <p className="text-label-sm text-text-gray-tertiary truncate">
            {applicant.jobProfile?.email}
          </p>
        </div>
      </div>

      {/* Match, and applied date/time */}
      <div className="flex items-center justify-between">
        {/* Left empty until scored; it still holds the dates to the right. */}
        {notAssessed ? (
          <NotAssessedBadge reason={notAssessed} />
        ) : (
          <span className=" text-label-sm font-label-sm-strong! text-text-gray-tertiary">
            {matchPercent != null && `${matchPercent}% match`}
          </span>
        )}
        <div className=" flex gap-spacing-sm items-center">
          <span className="flex items-center gap-spacing-2xs bg-others-gray-gray-zero py-spacing-3xs px-spacing-md rounded-full border border-others-gray-light ">
            <Calendar size={12} className=" text-others-gray-default" />
            <span className=" text-label-sm font-label-sm-strong! text-others-gray-dark">
              {moment(applicant.appliedAt).format('DD MMM')}
            </span>
          </span>
          <span className="flex items-center gap-spacing-2xs bg-others-gray-gray-zero py-spacing-3xs px-spacing-md rounded-full border border-others-gray-light">
            <Clock size={12} className=" text-others-gray-default" />
            <span className=" text-label-sm font-label-sm-strong! text-others-gray-dark">
              {moment(applicant.appliedAt).format('h:mm a')}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}
