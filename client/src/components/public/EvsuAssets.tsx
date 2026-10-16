import seal from '../../assets/412911380_7252823128101476_2404477524907201165_n (1).jpg';
import campusDesktop from '../../assets/evsu-campus-1920.webp';
import campusMobile from '../../assets/evsu-campus-960.webp';

export function EvsuSeal({ watermark = false }: { watermark?: boolean }) {
  return <span className={watermark ? 'public-seal-watermark' : 'public-seal'} aria-hidden={watermark || undefined}>
    <img src={seal} alt={watermark ? '' : 'Eastern Visayas State University seal'} width={1018} height={1018} />
  </span>;
}

/** Responsive campus photograph with an opaque-enough maroon layer below all copy. */
export function CampusBackdrop({ priority = false }: { priority?: boolean }) {
  return <div className="public-campus-backdrop">
    <img src={campusDesktop} srcSet={`${campusMobile} 960w, ${campusDesktop} 1920w`}
      sizes="(max-width: 960px) 100vw, 1120px" width={1920} height={1078}
      alt="EVSU Ormoc Campus main building" fetchPriority={priority ? 'high' : 'auto'} decoding="async" />
    <span className="public-campus-overlay" aria-hidden="true" />
    <svg className="public-academic-pattern" width="100%" height="100%" aria-hidden="true" focusable="false">
      <defs><pattern id="public-academic-dots" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="#F2B705" />
      </pattern></defs>
      <rect width="100%" height="100%" fill="url(#public-academic-dots)" />
    </svg>
  </div>;
}
