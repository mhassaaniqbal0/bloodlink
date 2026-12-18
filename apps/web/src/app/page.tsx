import Link from "next/link";

const steps = [
  {
    title: "Compatible donors only",
    body: "A request for B+ reaches O−, O+, B− and B+ donors — nobody else is disturbed.",
  },
  {
    title: "Eligible and nearby",
    body: "Donors who gave blood in the last 90 days are skipped. The search starts at 5 km and widens only if needed.",
  },
  {
    title: "Private by default",
    body: "Requesters see “Donor, 2.3 km away”. Phone numbers are shared only after a donor says “I'm going”.",
  },
];

export default function Home() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-16">
      <section className="max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-red-700">Islamabad · Rawalpindi</p>
        <h1 className="mt-3 text-4xl font-bold leading-tight text-stone-900 sm:text-5xl">
          Find eligible blood donors nearby, fast.
        </h1>
        <p className="mt-4 text-lg text-stone-600">
          Instead of posting in WhatsApp groups and hoping, BloodLink sends each urgent request to the donors who can
          actually help: the right blood group, eligible to donate, and close by.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/signup" className="rounded-lg bg-red-700 px-5 py-3 font-semibold text-white hover:bg-red-800">
            Become a donor
          </Link>
          <Link
            href="/login"
            className="rounded-lg border border-stone-300 bg-white px-5 py-3 font-semibold text-stone-800 hover:bg-stone-100"
          >
            Log in
          </Link>
        </div>
      </section>

      <section className="mt-16 grid gap-4 sm:grid-cols-3">
        {steps.map((s) => (
          <div key={s.title} className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="font-semibold text-stone-900">{s.title}</h2>
            <p className="mt-2 text-sm text-stone-600">{s.body}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
