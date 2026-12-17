import { useState } from 'react';

export const STUDIO_LOGO_PATH =
  '/assets/aistudio/Generated_Image_November_17__2026_-_6_12PM_ab79667d.png';
export const TEACHER_SIGNATURE = 'GV: Trần Hữu Thị Duy Anh';

type LogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'hero';

interface StudioLogoProps {
  size?: LogoSize;
  rounded?: 'lg' | 'xl' | 'full';
  className?: string;
}

const SIZE_CLASSES: Record<LogoSize, string> = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9',
  md: 'w-12 h-12',
  lg: 'w-20 h-20',
  hero: 'w-44 h-44 sm:w-52 sm:h-52',
};

const ROUNDED_CLASSES: Record<'lg' | 'xl' | 'full', string> = {
  lg: 'rounded-lg',
  xl: 'rounded-2xl',
  full: 'rounded-full',
};

export function StudioLogo({
  size = 'sm',
  rounded = 'full',
  className = '',
}: StudioLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden bg-[#fafafa] border border-slate-200/90 shrink-0 select-none ${SIZE_CLASSES[size]} ${ROUNDED_CLASSES[rounded]} ${className}`}
    >
      {!imgFailed ? (
        <img
          src={STUDIO_LOGO_PATH}
          alt="Logo AI Math Video Studio Pro"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center scale-[2.1] -translate-y-[1%]"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-slate-900 text-white font-display font-bold text-sm">
          πA
        </div>
      )}
    </div>
  );
}
