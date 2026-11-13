import { ArrowLeft, BusFront } from "lucide-react";
import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
        <BusFront className="size-6" />
      </span>
      <h1 className="font-display text-2xl font-bold text-ink">This stop does not exist</h1>
      <p className="max-w-sm text-sm text-ink-muted">
        The page you followed is not part of CampusRide. Head back to the homepage or open the
        student dashboard.
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <ArrowLeft className="size-4" /> Home
        </Link>
        <Link
          to="/student"
          className="inline-flex h-10 items-center rounded-xl border border-hairline bg-white px-4 text-sm font-semibold text-ink hover:border-brand-200"
        >
          Student dashboard
        </Link>
      </div>
    </div>
  );
}
