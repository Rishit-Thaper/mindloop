import { ArrowUpRight } from 'lucide-react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { LibraryArt } from './LibraryArt';

type DailyBannerProps = {
  heading: string;
  detail: string;
  to: string;
  action: string;
};

export function DailyBanner({ heading, detail, to, action }: DailyBannerProps) {
  return (
    <section className="daily-banner">
      <div className="daily-banner-copy">
        <h2>{heading}</h2>
        <p>{detail}</p>
        <Link to={to} className="daily-banner-action">
          {action} <ArrowUpRight size={16} />
        </Link>
      </div>
      <LibraryArt art="daily" className="daily-banner-art" />
    </section>
  );
}
