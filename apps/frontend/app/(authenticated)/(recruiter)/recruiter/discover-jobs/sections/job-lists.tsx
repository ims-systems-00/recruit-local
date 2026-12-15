'use client';
import React from 'react';

import { Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useInfinitePublicJobs } from '@/services/jobs/jobs.client';
import JobItemSkelaton from './job-item-skelaton';
import CardJobItem from './card-job-item';
import EmptyBox from '../../../../../../components/empty-box';
import { useInfiniteScroll } from '@/hooks/useInfiniteScroll';
import { JobListFilters } from '@/services/jobs/job.type';

export default function JobLists({ filters }: { filters: JobListFilters }) {
  // The public list: every organisation's open jobs. An employer's `/jobs`
  // returns only their own organisation's.
  const {
    data,
    isLoading: isJobLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useInfinitePublicJobs(filters);

  const jobs = data?.pages.flatMap((page) => page.docs) ?? [];
  const isSearching = Boolean(filters.clientSearch);

  const sentinelRef = useInfiniteScroll({
    enabled: hasNextPage && !isFetchingNextPage && jobs.length > 0,
    onLoadMore: fetchNextPage,
  });

  return (
    <div>
      {isJobLoading ? (
        <div className=" grid grid-cols-1 sm:grid-cols-2 gap-spacing-4xl">
          {[1, 2, 3, 4].map((item) => (
            <JobItemSkelaton key={item} />
          ))}
        </div>
      ) : Boolean(jobs?.length) ? (
        <div className=" grid grid-cols-1 sm:grid-cols-2 gap-spacing-4xl">
          {jobs?.map((item) => (
            <CardJobItem key={item._id} job={item} isShowAppliedBtn={false} />
          ))}
        </div>
      ) : (
        <EmptyBox
          title={
            isSearching ? 'No jobs match your search' : 'No Jobs Posted Yet!'
          }
          description={
            isSearching
              ? 'Try a different keyword.'
              : 'Currently, there are no job postings available.'
          }
        >
          <Button className=" bg-bg-brand-solid-primary h-10 text-white! rounded-lg text-label-sm font-label-sm-strong!">
            <Filter />
            <span>Find Job Now</span>
          </Button>
        </EmptyBox>
      )}

      {Boolean(jobs?.length) && (
        <div ref={sentinelRef} aria-hidden="true">
          {isFetchingNextPage && (
            <div className=" grid grid-cols-1 sm:grid-cols-2 py-spacing-4xl gap-spacing-4xl">
              {[1, 2].map((item) => (
                <JobItemSkelaton key={`loading-${item}`} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
