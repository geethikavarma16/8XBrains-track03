import React, { useState } from 'react';
import { IndianRupee } from 'lucide-react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  onDark?: boolean;
  framed?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  onDark = false,
  framed = true,
}) => {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === 'sm'
      ? framed
        ? 'h-9 w-9 p-1.5'
        : 'h-7 w-7'
      : size === 'lg'
        ? framed
          ? 'h-14 w-14 p-2'
          : 'h-12 w-12'
        : framed
          ? 'h-11 w-11 p-1.5'
          : 'h-9 w-9';

  if (!framed) {
    return imgError ? (
      <IndianRupee className={`${dims} shrink-0 text-[#9A5A00]`} aria-hidden="true" />
    ) : (
      <img
        src="/assets/aistudio/Untitled_Design__1__4a42a1ad.png"
        alt="PennyWise logo — hands holding rupee coins"
        className={`${dims} shrink-0 object-contain`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
      />
    );
  }

  return (
    <div
      className={`${dims} shrink-0 rounded-xl flex items-center justify-center transition-colors ${
        onDark
          ? 'bg-[#FDFBF5] ring-1 ring-white/20'
          : 'bg-[#FDF8EE] ring-1 ring-[#EFE3CE]'
      }`}
    >
      {imgError ? (
        <IndianRupee className="h-5 w-5 text-[#9A5A00]" aria-hidden="true" />
      ) : (
        <img
          src="/assets/aistudio/Untitled_Design__1__4a42a1ad.png"
          alt="PennyWise logo — hands holding rupee coins"
          className="h-full w-full object-contain"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
        />
      )}
    </div>
  );
};
