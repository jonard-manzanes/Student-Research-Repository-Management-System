import { Smartphone } from "lucide-react";
import { MOBILE_APP_URL } from "../../config/mobileApp";

// Mobile app prompt shared by the public Home and Verify pages; shows "Coming soon" until MOBILE_APP_URL is set.
export function MobileAppDownload({ id, title }: { id: string; title: string }) {
  return <section className="public-app-download" aria-labelledby={id}>
    <Smartphone size={28} aria-hidden="true" />
    <div><h2 id={id}>{title}</h2>
      <p>Get the EVSU Research Repository app to scan manuscript QR codes and browse research from your phone.</p></div>
    {MOBILE_APP_URL ? <a className="public-button public-button-primary" href={MOBILE_APP_URL} target="_blank" rel="noopener noreferrer">Download the app</a>
      : <span className="public-app-download-soon">Coming soon</span>}
  </section>;
}
