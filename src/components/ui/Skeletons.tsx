import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

interface SkeletonBoneProps {
  className?: string;
}

const SkeletonBone: React.FC<SkeletonBoneProps> = ({ className = '' }) => (
  <div aria-hidden="true" className={`artverse-skeleton ${className}`} />
);

interface ArtworkCardSkeletonProps {
  aspectClass?: string;
}

const ArtworkCardSkeleton: React.FC<ArtworkCardSkeletonProps> = ({
  aspectClass = 'aspect-[4/5]',
}) => {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col bg-white border border-[#E6DFD3] rounded-2xl overflow-hidden"
    >
      {/* Artwork plate frame */}
      <div className={`relative ${aspectClass} bg-[#EFEAE0]`}>
        <SkeletonBone className="w-full h-full" />
        <div className="absolute top-3.5 right-3.5 w-10 h-10 rounded-full bg-[#FAF8F3]/85 border border-[#E6DFD3]" />
      </div>

      {/* Metadata & pricing body matching ArtworkCard 1:1 */}
      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <SkeletonBone className="h-3 w-16 rounded-md" />
            <SkeletonBone className="h-3 w-10 rounded-md" />
          </div>
          <SkeletonBone className="h-6 w-4/5 rounded-md" />
          <SkeletonBone className="h-4 w-2/5 rounded-md" />
          <SkeletonBone className="h-3 w-3/5 rounded-md" />
        </div>

        <div className="pt-3.5 border-t border-[#EFEAE0] flex items-end justify-between gap-3">
          <div className="space-y-1.5">
            <SkeletonBone className="h-5 w-24 rounded-md" />
            <SkeletonBone className="h-3 w-32 rounded-md" />
          </div>
          <SkeletonBone className="h-4 w-14 rounded-md" />
        </div>
      </div>
    </div>
  );
};

interface ArtworkGridSkeletonProps {
  count?: number;
  columnsClass?: string;
  aspectClass?: string;
}

export const ArtworkGridSkeleton: React.FC<ArtworkGridSkeletonProps> = ({
  count = 6,
  columnsClass = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7',
  aspectClass = 'aspect-[4/5]',
}) => {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      role="status"
      aria-busy="true"
      aria-label="Loading catalogue artworks"
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
      transition={{ duration: 0.18 }}
      className={`grid ${columnsClass}`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <ArtworkCardSkeleton key={idx} aspectClass={aspectClass} />
      ))}
      <span className="sr-only">Loading artworks...</span>
    </motion.div>
  );
};
